// Stands in for a language server in session.test.mjs and run.test.mjs: `node fake-server.mjs <mode>`.
// It speaks LSP over stdio and answers for the scorer fixture (bench/score/test/fixture/lane), where
// `alpha` is declared on line 1 of src/app.txt. Each mode but "normal" misbehaves in one way.

import process from "node:process";

const mode = process.argv[2];
if (mode === "--version") {
    process.stdout.write("fake-server v1.2.3 (built today)\n");
    process.exit(0);
}

const asked = new Map();
let app = null;
let latest = null;
let configuration = null;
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

const place = (line) => ({ uri: app, range: { start: { line: line - 1, character: 0 }, end: { line: line - 1, character: 5 } } });

function receive({ id, method, params, result }) {
    if (method === undefined) {
        configuration = result;
        return;
    }
    asked.set(method, (asked.get(method) ?? 0) + 1);
    if (method === "initialize") {
        send({ id, result: { capabilities: { definitionProvider: true, hoverProvider: true, documentSymbolProvider: mode !== "lazy", referencesProvider: {} } } });
    } else if (method === "initialized") {
        send({ id: "settings", method: "workspace/configuration", params: { items: [{ section: "fake" }, { section: "fake.nested.key" }, { section: "absent" }] } });
        send({ method: "$/progress", params: { token: 1, value: { kind: "begin", title: "indexing" } } });
        if (mode !== "never-ready") {
            setTimeout(() => send({ method: "$/progress", params: { token: 1, value: { kind: "end" } } }), 150);
        }
    } else if (method === "textDocument/didOpen") {
        // Checks the document opened last and no other, a little later, as phpactor does.
        latest = params.textDocument.uri;
        app = latest.endsWith("src/app.txt") ? latest : app;
        setTimeout((uri) => {
            if (uri === latest) {
                const range = place(4).range;
                send({ method: "textDocument/publishDiagnostics", params: { uri, diagnostics: [{ range, severity: 1, message: "first version" }] } });
                send({ method: "textDocument/publishDiagnostics", params: { uri, diagnostics: [{ range, severity: 1, message: "unclosed" }, { range, severity: 2, message: "unused" }] } });
            }
        }, 30, latest);
    } else if (method === "textDocument/definition") {
        const count = asked.get(method);
        if (mode === "crash" && count === 25) {
            process.stderr.write("fatal: out of memory\n");
            process.exit(3);
        } else if (mode === "hang") {
            return;
        } else if (mode === "busy" && count % 2 === 1) {
            send({ id, error: { code: -32801, message: "content modified" } });
        } else {
            // Nothing on the first request: a server still loading. Only the second pass may count.
            send({ id, result: count === 1 ? null : place(1) });
        }
    } else if (method === "textDocument/hover") {
        send({ id, result: { contents: { kind: "markdown", value: `alpha declaration, é, ${JSON.stringify(configuration)}` } } }, { split: true });
    } else if (method === "textDocument/references") {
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
