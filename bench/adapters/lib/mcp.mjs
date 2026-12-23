// A minimal MCP client over stdio: newline-delimited JSON-RPC 2.0. Node built-ins only.

import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { setTimeout as sleep } from "node:timers/promises";

export class McpStdioClient {
    /**
     * Spawn `command args` with `env`, in `cwd`, and complete the MCP handshake. `group` gives the server
     * a process group of its own, which `end` needs.
     */
    static async start(command, args, { env = process.env, cwd, group = false, clientName = "atelier-bench-adapter", timeoutMs = 60000 } = {}) {
        const client = new McpStdioClient(command, args, env, timeoutMs, cwd, group);
        await client.request("initialize", {
            protocolVersion: "2025-06-18",
            capabilities: {},
            clientInfo: { name: clientName, version: "1" },
        });
        client.notify("notifications/initialized", {});
        return client;
    }

    constructor(command, args, env, timeoutMs, cwd, group) {
        this.timeoutMs = timeoutMs;
        this.pending = new Map();
        this.nextId = 1;
        this.stderr = "";
        this.exited = null;

        this.child = spawn(command, args, { env, cwd, detached: group, stdio: ["pipe", "pipe", "pipe"] });
        this.child.stderr.on("data", (chunk) => {
            this.stderr = (this.stderr + chunk).slice(-4000);
        });
        this.child.on("exit", (code, signal) => {
            this.exited = { code, signal };
            for (const { reject } of this.pending.values()) {
                reject(new Error(`server exited (code ${code}, signal ${signal}): ${this.stderr.slice(-400)}`));
            }
            this.pending.clear();
        });
        createInterface({ input: this.child.stdout }).on("line", (line) => this.#receive(line));
    }

    #receive(line) {
        let message;
        try {
            message = JSON.parse(line);
        } catch {
            return;
        }
        if (message.id === undefined || !this.pending.has(message.id)) {
            return;
        }
        const { resolve, reject, timer } = this.pending.get(message.id);
        clearTimeout(timer);
        this.pending.delete(message.id);
        if (message.error) {
            reject(new Error(`JSON-RPC error ${message.error.code}: ${message.error.message}`));
        } else {
            resolve(message.result);
        }
    }

    request(method, params) {
        if (this.exited) {
            return Promise.reject(new Error(`server already exited (code ${this.exited.code})`));
        }
        const id = this.nextId++;
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                this.pending.delete(id);
                reject(new Error(`timed out after ${this.timeoutMs} ms: ${method}`));
            }, this.timeoutMs);
            this.pending.set(id, { resolve, reject, timer });
            this.child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
        });
    }

    notify(method, params) {
        this.child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method, params })}\n`);
    }

    /**
     * Call a tool. Returns { text, isError }: the text content joined, and whether the server flagged
     * the result as an error. Some servers flag ordinary negative answers ("not found") that way, so
     * the caller decides what a flagged result means. Transport and JSON-RPC failures throw.
     */
    async callTool(name, args) {
        const result = await this.request("tools/call", { name, arguments: args });
        const text = (result?.content ?? []).map((part) => (typeof part.text === "string" ? part.text : "")).join("\n");
        return { text, isError: result?.isError === true };
    }

    close() {
        if (!this.exited) {
            this.child.stdin.end();
            this.child.kill();
        }
    }

    /**
     * Close a server started with `group`, and wait until its whole process group has ended. A group that
     * is still there after `limitMs` is killed, and not waited for longer than that again.
     */
    async end({ limitMs = 5000 } = {}) {
        const signal = (name) => {
            try {
                return process.kill(-this.child.pid, name);
            } catch (error) {
                // Only ESRCH says the group is gone. EPERM says it is there and takes no signal from us:
                // macOS answers so while an ended process waits to be reaped, as does a live process of
                // another user.
                return error.code !== "ESRCH";
            }
        };
        this.close();
        for (const name of ["SIGKILL", null]) {
            for (const until = Date.now() + limitMs; signal(0); await sleep(25)) {
                if (Date.now() > until) {
                    break;
                }
            }
            if (!signal(0) || name === null) {
                return;
            }
            signal(name);
        }
    }
}
