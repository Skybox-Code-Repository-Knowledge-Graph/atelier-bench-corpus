// Stands in for a tool's binary in root.test.mjs: `node fake-tool.mjs <tool> <the tool's own arguments>`.
// It answers the command lines the adapters use with fixed replies, in the formats recorded from
// skybox 0.9.0 and codebase-memory-mcp 0.12.1 (see each adapter's ask.test.mjs), written for the
// scorer fixture: `alpha` is declared on line 1 of src/app.txt. It refuses to index a directory that
// is not the fixture's copy or that holds an index of its own, and to answer for a name it did not
// index.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { createInterface } from "node:readline";
import process from "node:process";

const [tool, ...args] = process.argv.slice(2);
const OWN_STATE = { skybox: ".skybox", "codebase-memory-mcp": ".codebase-memory" }[tool];

function index(state, directory, name) {
    if (basename(directory) !== "lane-fixture" || !existsSync(join(directory, "src", "app.txt"))) {
        process.stderr.write(`not the fixture's copy: ${basename(directory)}\n`);
        process.exit(1);
    }
    if (existsSync(join(directory, OWN_STATE))) {
        process.stderr.write(`the copy holds an earlier index: ${OWN_STATE}\n`);
        process.exit(1);
    }
    mkdirSync(state, { recursive: true });
    writeFileSync(join(state, "indexed"), name);
}

const indexedName = (state) => readFileSync(join(state, "indexed"), "utf8");

if (args[0] === "--version") {
    process.stdout.write(tool === "skybox" ? "skybox 0.9.0\n" : "codebase-memory-mcp 0.12.1\n");
} else if (tool === "skybox" && args[0] === "index") {
    index(process.env.SKYBOX_HOME, args[1], args[args.indexOf("--name") + 1]);
} else if (tool === "skybox") {
    createInterface({ input: process.stdin }).on("line", (line) => {
        const { id, method, params } = JSON.parse(line);
        if (id === undefined) {
            return;
        }
        const text = method === "tools/call" ? skybox(params.name, params.arguments) : null;
        const result = method === "tools/list" ? toolsPage(params) : text === null ? {} : { content: [{ type: "text", text }], isError: text.startsWith("Symbol not found") };
        process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id, result })}\n`);
    });
} else {
    const request = JSON.parse(readFileSync(0, "utf8"));
    const envelope = { content: [{ type: "text", text: JSON.stringify(codebaseMemory(args[2], request)) }], isError: false };
    process.stdout.write(`${JSON.stringify(envelope)}\n`);
}

/** The tools FAKE_TOOLS names, one to a page, so that a client that reads one page misses the rest. */
function toolsPage({ cursor = "0" }) {
    const names = process.env.FAKE_TOOLS.split(",");
    const next = Number(cursor) + 1;
    return { tools: [{ name: names[next - 1] }], ...(next < names.length ? { nextCursor: String(next) } : {}) };
}

function skybox(name, { repo, name: symbol, query }) {
    if (name === "skybox_guide") {
        return "guide_ack: gack_0123abcd";
    }
    if (repo !== indexedName(process.env.SKYBOX_HOME)) {
        return `Repository "${repo}" not found`;
    }
    if (name === "definition") {
        const row = { uid: "Function:src/app.txt:alpha:1", name: "alpha", kind: "Function", filePath: "src/app.txt", startLine: 1, endLine: 1, nameLine: 1, nameColumn: 1 };
        const reply = symbol === "alpha" ? { status: "found", column: 1, reason: "declaration", declarations: [row] }
            : { status: "unknown", why: "no-edge", message: "The index does not know what this use refers to.", sameName: [], sameNameTotal: 0 };
        return JSON.stringify(reply, null, 2);
    }
    if (name === "context") {
        return symbol === "alpha" ? JSON.stringify({ callees: [], id: "Function:src/app.txt:alpha:1", name: "alpha" }) : "Symbol not found in index";
    }
    if (query.includes("RETURN n.filePath, n.startLine, n.endLine")) {
        return "| n.filePath | n.startLine | n.endLine |\n| --- | --- | --- |\n| src/app.txt | 1 | 1 |\n\n\n*1 row(s)*";
    }
    if (query.endsWith("RETURN n.signature")) {
        return "| n.signature |\n| --- |\n| alpha declaration |\n\n\n*1 row(s)*";
    }
    return "*0 row(s)*";
}

function codebaseMemory(name, request) {
    const state = process.env.HOME;
    if (name === "index_repository") {
        index(state, request.repo_path, request.name);
        return { status: "indexed", project: request.name, parse_partial: { files: [], count: 0, truncated: false } };
    }
    if (request.project !== indexedName(state)) {
        throw new Error(`project ${request.project} is not indexed`);
    }
    if (name === "search_graph") {
        const rows = request.name_pattern === "^alpha$" ? [["alpha", "Function", "1-1", 0, 0]] : [];
        return { cols: ["name", "label", "lines", "in", "out"], groups: rows.length > 0 ? [{ qn_prefix: "p.src.app", file: "src/app.txt", rows }] : [], total: rows.length, has_more: false, truncated: false };
    }
    return { file_path: request.file_path, cols: ["name", "label", "lines", "qn"], rows: [["alpha", "Function", "1-1", "p.src.app.alpha"]], total: 1, offset: 0, limit: request.limit, returned: 1, has_more: false };
}
