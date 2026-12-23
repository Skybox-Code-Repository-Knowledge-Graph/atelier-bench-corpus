// The client, the warm-up and the two passes, against a stand-in server over real pipes
// (fake-server.mjs). No server installed, no network.

import test from "node:test";
import assert from "node:assert/strict";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import process from "node:process";

import { laneCopy } from "../ask.mjs";
import { askAll } from "../session.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURE = resolve(HERE, "..", "..", "..", "score", "test", "fixture", "lane");
const LIMITS = { requestMs: 2_000, silenceMs: 200, quietMs: 3_000, retryMs: 5 };

const from = { file: "src/app.txt", needle: "gamma uses alpha", symbol: "alpha", line: 3, text: "gamma uses alpha" };
const question = (id, surface, more = {}) => ({ id, surface, kind: null, direction: null, from, ...more });
const definitions = (count) => Array.from({ length: count }, (_, index) => question(`def-${index + 1}`, "definition"));

function session(mode, questions, limits = {}) {
    const config = {
        command: process.execPath,
        args: [join(HERE, "fake-server.mjs"), mode],
        languages: { ".txt": "plaintext" },
        settings: { fake: { nested: { key: 7 } } },
    };
    return askAll(config, laneCopy(FIXTURE), questions, { env: process.env, limits: { ...LIMITS, ...limits } });
}

test("the second pass is recorded, the last diagnostics count, and error replies are told apart", async () => {
    const { answers, problem } = await session("normal", [
        ...definitions(1),
        question("hover", "hover"),
        question("refs", "references"),
        question("symbols", "document_symbol"),
        question("impl", "implementation"),
        question("broken", "diagnostics"),
    ]);
    assert.equal(problem, undefined);
    assert.deepEqual(answers, {
        "def-1": { locations: [{ file: "src/app.txt", line: 1 }] },
        hover: { text: 'alpha declaration, é, [{"nested":{"key":7}},7,null]' },
        refs: { status: "unsupported", note: "method not found (-32601)" },
        symbols: { status: "error", detail: "-32603: cannot list src/app.txt" },
        impl: { status: "unsupported", note: "implementationProvider is not advertised" },
        broken: { parse_errors: [{ file: "src/app.txt", line: 4, message: "unclosed" }] },
    });
});

test("content modified is asked again", async () => {
    const { answers } = await session("busy", definitions(3));
    assert.deepEqual(new Set(Object.values(answers).map((answer) => answer.locations?.length)), new Set([1]));
});

test("a server that crashes in the second pass keeps the answers it gave", async () => {
    const { answers, problem } = await session("crash", definitions(20));
    // 20 requests in the first pass, 4 answered in the second, the 25th ends the server.
    assert.deepEqual(answers["def-4"], { locations: [{ file: "src/app.txt", line: 1 }] });
    assert.deepEqual(answers["def-5"], { status: "error", detail: "server exited (code 3, signal null)" });
    assert.deepEqual(answers["def-20"], answers["def-5"]);
    assert.match(problem, /server exited[^]*out of memory/);
});

test("a server that hangs is stopped after three timeouts, and one that never gets ready is not asked", async () => {
    const hung = await session("hang", definitions(50), { requestMs: 100 });
    assert.equal(Object.keys(hung.answers).length, 50);
    assert.match(hung.answers["def-50"].detail, /server hung: 3 requests in a row/);
    const busy = await session("never-ready", definitions(2), { quietMs: 600 });
    assert.deepEqual(busy.answers["def-2"], { status: "error", detail: "not ready: still busy after 0.6s" });
});

test("a server that cannot be started is an error on every question", async () => {
    const config = { command: join(HERE, "absent"), args: [], languages: {} };
    const { answers } = await askAll(config, laneCopy(FIXTURE), definitions(1), { env: process.env, limits: LIMITS });
    assert.match(answers["def-1"].detail, /server did not start.*ENOENT/);
});
