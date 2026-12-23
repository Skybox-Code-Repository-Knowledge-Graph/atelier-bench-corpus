// Stands in for a language server in session.test.mjs and run.test.mjs: `node fake-server.mjs <mode>`.
// It speaks LSP over stdio and answers for the scorer fixture (bench/score/test/fixture/lane), where
// `alpha` is declared on line 1 of src/app.txt. Each mode but "normal" misbehaves in one way. The
// "health-" modes send what rust-analyzer says of itself in `experimental/serverStatus`, the "signal" modes
// a notification of their own when they are ready. "asker" and "helper" are the two servers of a pair,
// "wakes" loads a second time and dies when it is asked meanwhile, "turns-1" and "turns-2" load in turn.

import process from "node:process";

const mode = process.argv[2];
if (mode === "--version") {
    process.stdout.write("fake-server v1.2.3 (built today)\n");
    process.exit(0);
}

/** Framed bodies no client can use: one is not JSON, the other is JSON but no message. */
const UNREADABLE = { "bad-json": "{not json", "null-message": "null" };

const asked = new Map();
let app = null;
let latest = null;
let configuration = null;
let quiescent = true;
const told = new Map();
let buffer = Buffer.alloc(0);

function send(message, { split = false } = {}) {
    const body = Buffer.from(JSON.stringify({ jsonrpc: "2.0", ...message }));
    const framed = Buffer.concat([Buffer.from(`Content-Length: ${body.length}\r\n\r\n`), body]);
    if (split) {
        // Cut inside the body, and inside a multi-byte character when it holds one.
        const cut = framed.findIndex((byte) => byte > 0x7f) + 1 || framed.length - 3;
        process.stdout.write(framed.subarray(0, cut));
        setTimeout(() => process.stdout.write(framed.subarray(cut)), 20);
    } else {
        process.stdout.write(framed);
    }
}
let loading = false;
/** Work-done progress that is open while the server loads. Says nothing when nothing changes. */
function load(on) {
    if (on !== loading) {
        loading = on;
        send({ method: "$/progress", params: { token: 2, value: { kind: on ? "begin" : "end" } } });
    }
}
const status = (health, message) => send({ method: "experimental/serverStatus", params: { health, quiescent, message } });


/** `encoded`: the same file, spelled in another way a file URI allows. */
const spelled = (uri) => (mode === "encoded" ? uri.replace("app.txt", "%61pp.txt") : uri);
const publish = (uri, diagnostics) => send({ method: "textDocument/publishDiagnostics", params: { uri: spelled(uri), diagnostics } });

const place = (line) => ({ uri: app, range: { start: { line: line - 1, character: 0 }, end: { line: line - 1, character: 5 } } });

function receive({ id, method, params, result }) {
    if (method === undefined) {
        configuration = result;
        return;
    }
    asked.set(method, (asked.get(method) ?? 0) + 1);
    if (method === "initialize") {
        send({ id, result: { capabilities: { definitionProvider: true, hoverProvider: true, documentSymbolProvider: mode !== "lazy", referencesProvider: {}, ...(mode === "helper" ? { callHierarchyProvider: true } : {}) } } });
    } else if (method === "initialized") {
        send({ id: "settings", method: "workspace/configuration", params: { items: [{ section: "fake" }, { section: "fake.nested.key" }, { section: "absent" }] } });
        send({ method: "$/progress", params: { token: 1, value: { kind: "begin", title: "indexing" } } });
        if (mode !== "never-ready") {
            setTimeout(() => send({ method: "$/progress", params: { token: 1, value: { kind: "end" } } }), 150);
        }
        if (mode.startsWith("signal")) {
            // Silent for longer than a quiet server is, then ready. "signal-failed" says that it failed and no
            // more; "signal-later" says it when it has been ready for a while.
            quiescent = false;
            setTimeout(() => {
                quiescent = true;
                if (mode === "signal-failed") {
                    send({ method: "fake/status", params: { type: "Error", message: "import failed" } });
                }
                if (mode === "signal" || mode === "signal-later") {
                    send({ method: "fake/status", params: { type: "Ready", message: "x" } });
                }
            }, 1_000);
        }
        if (mode === "wakes") {
            setTimeout(() => load(true), 700);
            setTimeout(() => load(false), 2_500);
        }
        if (mode.startsWith("turns-")) {
            // By the clock both have: 1.4 of every 2.4 seconds each, so one of the two is always loading.
            const shift = mode === "turns-1" ? 0 : 1_200;
            setInterval(() => load((Date.now() + shift) % 2_400 < 1_400), 20);
        }
        if (mode === "status") {
            // Loads for a second and says so once, with no progress open and nothing else sent.
            quiescent = false;
            send({ method: "experimental/serverStatus", params: { health: "ok", quiescent } });
            setTimeout(() => {
                quiescent = true;
                send({ method: "experimental/serverStatus", params: { health: "ok", quiescent } });
            }, 1_000);
        }
        if (mode === "health-error") {
            status("error", "cannot load the workspace\nno manifest in " + process.cwd());
        } else if (mode === "health-warning") {
            status("warning", "proc macros are off");
            status("warning", "proc macros are off");
            status("warning", "no build scripts");
        } else if (mode === "health-cleared") {
            // An error while still loading, gone before the server is done.
            quiescent = false;
            status("error", "cannot load the workspace");
            setTimeout(() => {
                quiescent = true;
                status("ok");
            }, 500);
        } else if (mode === "health-later") {
            status("ok");
        }
    } else if (method === "textDocument/didClose") {
        publish(params.textDocument.uri, []);
    } else if (method === "textDocument/didOpen") {
        // Checks the document opened last and no other, a little later, as phpactor does.
        latest = params.textDocument.uri;
        app = latest.endsWith("src/app.txt") ? latest : app;
        if (mode === "asker") {
            // Three shapes that are no request, one that is answered, and one the command refuses.
            for (const params of [undefined, {}, [[6]], [[7, "kind-of", { uri: latest }]], [[8, "refuse"]]]) {
                send({ method: "fake/ask", params });
            }
        }
        setTimeout((uri) => {
            if (uri === latest && mode !== "silent") {
                const range = place(4).range;
                publish(uri, [{ range, severity: 1, message: "first version" }]);
                publish(uri, [{ range, severity: 1, message: "unclosed" }, { range, severity: 2, message: "unused" }]);
            }
        }, 30, latest);
    } else if (method === "textDocument/definition") {
        const count = asked.get(method);
        if (mode === "health-later" && count === 25) {
            status("error", "lost the workspace");
        }
        if (mode === "signal-later" && count === 25) {
            send({ method: "fake/status", params: { type: "Error", message: "project lost" } });
        }
        if (mode === "wakes" && loading) {
            process.exit(3);
        }
        if (mode === "crash" && count === 25) {
            process.stderr.write("fatal: out of memory\n");
            process.exit(3);
        } else if (Object.hasOwn(UNREADABLE, mode) && count === 25) {
            process.stdout.write(`Content-Length: ${UNREADABLE[mode].length}\r\n\r\n${UNREADABLE[mode]}`);
        } else if (mode === "hang" || (mode === "flaky" && count % 2 === 1)) {
            return;
        } else if (mode === "busy" && count % 2 === 1) {
            send({ id, error: { code: -32801, message: "content modified" } });
        } else {
            // Nothing on the first request: a server still loading. Only the second pass may count.
            send({ id, result: count === 1 || !quiescent ? null : place(1) });
        }
    } else if (method === "fake/told") {
        params.forEach(([key, body]) => told.set(key, body));
    } else if (method === "workspace/executeCommand" && params.arguments[0] === "refuse") {
        send({ id, error: { code: -32603, message: "refused" } });
    } else if (method === "workspace/executeCommand") {
        send({ id, result: { body: `${params.command} ${params.arguments[0]}` } });
    } else if (method === "textDocument/prepareCallHierarchy") {
        send({ id, result: [{ name: "alpha", uri: app, range: place(1).range, selectionRange: place(1).range }] });
    } else if (mode === "helper" && method === "callHierarchy/incomingCalls") {
        send({ id, result: [{ from: params.item, fromRanges: [place(3).range] }] });
    } else if (mode === "asker" && method === "textDocument/hover") {
        send({ id, result: { contents: ["asker", JSON.stringify([...told])] } });
    } else if (mode === "helper" && method === "textDocument/hover") {
        send({ id, result: { contents: "helper" } });
    } else if (method === "textDocument/hover") {
        send({ id, result: { contents: { kind: "markdown", value: `alpha declaration, é, ${JSON.stringify(configuration)}` } } }, { split: true });
    } else if (mode === "helper" && method === "textDocument/references") {
        send({ id, result: [place(3)] });
    } else if (method === "textDocument/references" || method === "callHierarchy/incomingCalls") {
        send({ id, error: { code: -32601, message: "Unhandled method" } });
    } else if (method === "textDocument/documentSymbol") {
        send({ id, error: { code: -32603, message: `cannot list ${app}\nat somewhere` } });
    } else if (method === "shutdown") {
        send({ id, result: null });
    } else if (method === "exit") {
        process.exit(0);
    }
}

process.stdin.on("data", (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    for (;;) {
        const end = buffer.indexOf("\r\n\r\n");
        const length = end === -1 ? NaN : Number(/Content-Length: (\d+)/.exec(buffer.toString("latin1", 0, end))[1]);
        if (end === -1 || buffer.length < end + 4 + length) {
            return;
        }
        const message = JSON.parse(buffer.toString("utf8", end + 4, end + 4 + length));
        buffer = buffer.subarray(end + 4 + length);
        receive(message);
    }
});
