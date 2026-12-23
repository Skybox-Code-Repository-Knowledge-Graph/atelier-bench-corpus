// A generic LSP client over stdio: Content-Length framed JSON-RPC 2.0. Node built-ins only. It knows
// no server by name; what differs between servers comes from the configuration (config.mjs).

import { spawn } from "node:child_process";
import process from "node:process";
import { fileURLToPath } from "node:url";

/** What every server is told the client can do. The one part a configuration can change is `definition_links`. */
const CAPABILITIES = {
    general: { positionEncodings: ["utf-16"] },
    window: { workDoneProgress: true },
    workspace: { configuration: true, workspaceFolders: true },
    textDocument: {
        synchronization: { dynamicRegistration: false },
        definition: { dynamicRegistration: false, linkSupport: false },
        implementation: { dynamicRegistration: false, linkSupport: false },
        references: { dynamicRegistration: false },
        hover: { dynamicRegistration: false, contentFormat: ["markdown", "plaintext"] },
        documentSymbol: { dynamicRegistration: false, hierarchicalDocumentSymbolSupport: true },
        callHierarchy: { dynamicRegistration: false },
        typeHierarchy: { dynamicRegistration: false },
        publishDiagnostics: {},
    },
    experimental: { serverStatusNotification: true },
};

export function capabilities({ definition_links: linkSupport = false }) {
    const { textDocument } = CAPABILITIES;
    return { ...CAPABILITIES, textDocument: { ...textDocument, definition: { ...textDocument.definition, linkSupport } } };
}

/** "Content modified" and "server cancelled": the replies LSP defines as "ask again". */
const ASK_AGAIN = new Set([-32801, -32802]);
const MAX_ATTEMPTS = 6;
/** A server that lets this many requests in a row run out has hung, and is stopped. */
const MAX_TIMEOUTS = 3;

export class LspClient {
    /**
     * `settings` answers workspace/configuration by section. `requestMs` bounds one request,
     * `silenceMs` is how long a server says nothing before it counts as quiet, `quietMs` bounds the
     * wait for that. `runMs` bounds the server's whole life, so that one that hangs now and then still
     * leaves an answer file. `ready` is the notification without which the server is not quiet
     * (config.mjs), `onNotification` is given every notification the client has no use for itself.
     */
    constructor(command, args, { cwd, env = process.env, settings = {}, requestMs = 120_000, silenceMs = 10_000, quietMs = 900_000, retryMs = 1_000, runMs = 2_400_000, ready = null, onNotification = () => {} }) {
        this.settings = settings;
        this.limits = { requestMs, silenceMs, quietMs, retryMs };
        this.pending = new Map();
        this.nextId = 1;
        this.buffer = Buffer.alloc(0);
        this.stderr = "";
        this.exited = null;
        this.timeouts = 0;
        this.progress = new Set();
        this.quiescent = true;
        /** The `ready` notification while it has not come; null when it has, or none is configured. */
        this.awaited = ready;
        this.onNotification = onNotification;
        /** Why the server cannot answer, by its own `health`; null when it does not say "error". */
        this.unhealthy = null;
        this.warned = new Set();
        /** Set when the server first counts as ready. */
        this.ready = false;
        this.lastHeard = Date.now();
        /** path to the last diagnostics the server published for it (pathOf) */
        this.diagnostics = new Map();

        // Its own process group: some servers are launchers, and stopping only the launcher would
        // leave the server running.
        this.child = spawn(command, args, { cwd, env, stdio: ["pipe", "pipe", "pipe"], detached: true });
        this.child.stdin.on("error", () => {});
        this.child.stderr.on("data", (chunk) => {
            this.stderr = (this.stderr + chunk).slice(-4000);
        });
        this.child.stdout.on("data", (chunk) => this.#read(chunk));
        this.child.on("error", (error) => this.#ended(`server did not start: ${error.message}`));
        this.child.on("exit", (code, signal) => this.#ended(`server exited (code ${code}, signal ${signal})`));
        this.outOfTime = setTimeout(() => this.#stop(`out of time: the server had ${runMs / 1000}s for the whole run`), runMs);
        this.killOnExit = () => this.#kill();
        process.on("exit", this.killOnExit);
    }

    #ended(reason) {
        this.exited ??= reason;
        for (const { reject, timer } of this.pending.values()) {
            clearTimeout(timer);
            reject(new Error(this.exited));
        }
        this.pending.clear();
    }

    #kill() {
        try {
            process.kill(-this.child.pid, "SIGKILL");
        } catch {
            // The group is already gone, or the server never started.
        }
    }

    #stop(reason) {
        this.#ended(reason);
        this.#kill();
    }

    #read(chunk) {
        if (this.exited !== null) {
            return;
        }
        this.buffer = Buffer.concat([this.buffer, chunk]);
        for (;;) {
            const headerEnd = this.buffer.indexOf("\r\n\r\n");
            if (headerEnd === -1) {
                return;
            }
            const length = Number(/content-length: *(\d+)/i.exec(this.buffer.toString("latin1", 0, headerEnd))?.[1]);
            const bodyStart = headerEnd + 4;
            if (!Number.isInteger(length)) {
                // Not a message (a server that prints to stdout): skip to the next blank line.
                this.buffer = this.buffer.subarray(bodyStart);
                continue;
            }
            if (this.buffer.length < bodyStart + length) {
                return;
            }
            const body = this.buffer.toString("utf8", bodyStart, bodyStart + length);
            this.buffer = this.buffer.subarray(bodyStart + length);
            try {
                this.#receive(JSON.parse(body));
            } catch (error) {
                this.stderr += `\n${error.message}`;
                this.#stop("server sent a message that cannot be read");
                return;
            }
        }
    }

    #receive(message) {
        this.lastHeard = Date.now();
        if (message.method !== undefined && message.id !== undefined) {
            this.#send({ id: message.id, result: this.#answerServer(message) });
        } else if (message.method === "$/progress") {
            const { token, value } = message.params;
            if (value?.kind === "begin") {
                this.progress.add(token);
            } else if (value?.kind === "end") {
                this.progress.delete(token);
            }
        } else if (message.method === "experimental/serverStatus") {
            this.quiescent = message.params?.quiescent !== false;
            this.#health(message.params ?? {});
        } else if (message.method === "textDocument/publishDiagnostics") {
            this.diagnostics.set(pathOf(message.params.uri), message.params.diagnostics ?? []);
        } else if (this.pending.has(message.id)) {
            const { resolve, reject, timer } = this.pending.get(message.id);
            clearTimeout(timer);
            this.timeouts = 0;
            this.pending.delete(message.id);
            if (message.error) {
                reject(Object.assign(new Error(message.error.message), { code: message.error.code }));
            } else {
                resolve(message.result ?? null);
            }
        } else if (message.method !== undefined) {
            this.#signal(message);
            this.onNotification(message);
        }
    }

    /** Is this the notification that says the server is ready, or the one that says it never will be? */
    #signal({ method, params }) {
        const says = (expected) => expected !== undefined && Object.entries(expected).every(([key, value]) => params?.[key] === value);
        if (method !== this.awaited?.method) {
            return;
        }
        if (says(this.awaited.failed)) {
            this.unhealthy = `the server sent ${method} ${JSON.stringify(params)}`;
        } else if (says(this.awaited.params)) {
            this.awaited = null;
        }
    }

    /** `health` in rust-analyzer's `experimental/serverStatus` (bench/adapters/README.md, Warm-up). */
    #health({ health, message = "" }) {
        const text = String(message).replace(/\s+/g, " ").trim();
        const said = `the server reports health "${health}"${text && `: ${text}`}`;
        this.unhealthy = health === "error" ? said : null;
        if (health === "warning" && !this.warned.has(said)) {
            this.warned.add(said);
            process.stderr.write(`lsp adapter: warning: ${said}\n`);
        } else if (this.ready && this.unhealthy !== null) {
            this.#stop(this.unhealthy);
        }
    }

    /** A request from the server must be answered, or the server waits. */
    #answerServer({ method, params }) {
        if (method !== "workspace/configuration") {
            return null;
        }
        return (params?.items ?? []).map(({ section }) =>
            (section ? section.split(".").reduce((value, key) => value?.[key], this.settings) : this.settings) ?? null);
    }

    #send(message) {
        const body = JSON.stringify({ jsonrpc: "2.0", ...message });
        this.child.stdin.write(`Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`);
    }

    notify(method, params) {
        this.#send({ method, params });
    }

    /** The result, or a throw: an Error with `code` for an error reply, without one for a timeout or an exit. */
    async request(method, params) {
        for (let attempt = 1; ; attempt += 1) {
            try {
                return await this.#requestOnce(method, params);
            } catch (error) {
                if (!ASK_AGAIN.has(error.code) || attempt === MAX_ATTEMPTS) {
                    throw error;
                }
                await sleep(this.limits.retryMs);
            }
        }
    }

    #requestOnce(method, params) {
        if (this.exited !== null) {
            return Promise.reject(new Error(this.exited));
        }
        const id = this.nextId++;
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                this.pending.delete(id);
                this.notify("$/cancelRequest", { id });
                reject(new Error(`timed out after ${this.limits.requestMs / 1000}s: ${method}`));
                this.timeouts += 1;
                if (this.timeouts === MAX_TIMEOUTS) {
                    this.#stop(`server hung: ${MAX_TIMEOUTS} requests in a row timed out`);
                }
            }, this.limits.requestMs);
            this.pending.set(id, { resolve, reject, timer });
            this.#send({ id, method, params });
        });
    }

    /** Has the server been quiet for long enough, counted from `from` at the earliest? */
    isQuiet(from = 0) {
        return this.progress.size === 0 && this.quiescent && this.awaited === null && Date.now() - Math.max(from, this.lastHeard) >= this.limits.silenceMs;
    }

    /** Wait until the server is quiet (bench/adapters/README.md, Warm-up). Throws when it never is, or says it is broken. */
    async quiet() {
        const { silenceMs, quietMs } = this.limits;
        const from = Date.now();
        while (!this.isQuiet(from)) {
            if (this.exited !== null) {
                throw new Error(this.exited);
            }
            if (Date.now() - from > quietMs) {
                throw new Error(`not ready: still busy after ${quietMs / 1000}s`);
            }
            await sleep(Math.min(100, silenceMs));
        }
        if (this.unhealthy !== null) {
            this.#stop(this.unhealthy);
            throw new Error(this.unhealthy);
        }
        this.ready = true;
    }

    /** `shutdown` and `exit`, then whatever is left of the process group is killed. */
    async close() {
        if (this.exited === null) {
            this.limits.requestMs = Math.min(this.limits.requestMs, 10_000);
            await this.#requestOnce("shutdown", null).then(() => this.notify("exit", null), () => {});
            for (let waited = 0; this.exited === null && waited < 5_000; waited += 50) {
                await sleep(50);
            }
        }
        clearTimeout(this.outOfTime);
        this.#kill();
        process.removeListener("exit", this.killOnExit);
    }
}

/** The path a file URI names: servers differ in which characters they percent-encode. */
export function pathOf(uri) {
    try {
        return fileURLToPath(uri);
    } catch {
        return uri;
    }
}

function sleep(ms) {
    return new Promise((resolve) => {
        setTimeout(resolve, ms);
    });
}
