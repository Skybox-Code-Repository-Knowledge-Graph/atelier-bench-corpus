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

function session(mode, questions, limits = {}, more = {}) {
    const config = {
        command: process.execPath,
        args: [join(HERE, "fake-server.mjs"), mode],
        languages: { ".txt": "plaintext" },
        settings: { fake: { nested: { key: 7 } } },
        ...more,
    };
    return askAll(config, laneCopy(FIXTURE), questions, { env: process.env, limits: { ...LIMITS, ...limits } });
}

test("the second pass is recorded, the last diagnostics count, and error replies are told apart", async () => {
    const { answers, problem, differing } = await session("normal", [
        ...definitions(1),
        question("hover", "hover"),
        question("refs", "references"),
        question("symbols", "document_symbol"),
        question("impl", "implementation"),
        question("broken", "diagnostics"),
    ]);
    assert.equal(problem, undefined);
    assert.equal(differing, 1, "def-1, which the first pass got no answer to");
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

test("a message that cannot be read ends the server, and the answers before it are kept", async () => {
    for (const mode of ["bad-json", "null-message"]) {
        const { answers, problem } = await session(mode, definitions(20));
        assert.deepEqual(answers["def-4"], { locations: [{ file: "src/app.txt", line: 1 }] });
        assert.deepEqual(answers["def-5"], { status: "error", detail: "server sent a message that cannot be read" });
        assert.deepEqual(answers["def-20"], answers["def-5"]);
        assert.match(problem, /cannot be read\n[^]*(JSON|null)/, "the reason is told");
    }
});

test("a server that hangs now and then is stopped when the run is out of time", async () => {
    // Never three in a row: every second request is answered. `initialize` has the same bound, so it
    // must be long enough for a busy machine to start the process.
    const { answers } = await session("flaky", definitions(40), { requestMs: 1_000, runMs: 3_000 });
    assert.equal(Object.keys(answers).length, 40);
    assert.deepEqual(answers["def-40"], { status: "error", detail: "out of time: the server had 3s for the whole run" });
});

test("a server that says it is still loading is not asked before it says it is done", async () => {
    const { answers } = await session("status", definitions(2));
    assert.deepEqual(answers["def-2"], { locations: [{ file: "src/app.txt", line: 1 }] });
});

test("diagnostics are found however the server spells the URI, and none published is no clean bill", async () => {
    const broken = [question("broken", "diagnostics")];
    const encoded = await session("encoded", broken);
    assert.deepEqual(encoded.answers.broken, { parse_errors: [{ file: "src/app.txt", line: 4, message: "unclosed" }] });
    // It clears the list when the file is closed, and says nothing when it is opened.
    const silent = await session("silent", broken);
    assert.deepEqual(silent.answers.broken, { status: "error", detail: "the server published no diagnostics for the file" });
});

test("a server that hangs is stopped after three timeouts, and one that never gets ready is not asked", async () => {
    const hung = await session("hang", definitions(50), { requestMs: 1_000 });
    assert.equal(Object.keys(hung.answers).length, 50);
    assert.match(hung.answers["def-50"].detail, /server hung: 3 requests in a row/);
    const busy = await session("never-ready", definitions(2), { quietMs: 600 });
    assert.deepEqual(busy.answers["def-2"], { status: "error", detail: "not ready: still busy after 0.6s" });
});

test("a server that reports health \"error\" when it is done loading is not asked", async () => {
    const { answers, problem } = await session("health-error", definitions(2));
    // The server's own message, on one line and without the path of the copy.
    const detail = "the server reports health \"error\": cannot load the workspace no manifest in .";
    assert.deepEqual(answers, { "def-1": { status: "error", detail }, "def-2": { status: "error", detail } });
    assert.match(problem, /reports health "error"/);
});

test("an error that turns up during the questions leaves no answer after it", async () => {
    const { answers, problem } = await session("health-later", definitions(20));
    // 20 requests in the first pass, 4 answered in the second; the error comes with the 25th.
    const detail = "the server reports health \"error\": lost the workspace";
    assert.deepEqual(answers["def-4"], { locations: [{ file: "src/app.txt", line: 1 }] });
    assert.deepEqual(answers["def-5"], { status: "error", detail });
    assert.deepEqual(answers["def-20"], answers["def-5"]);
    assert.match(problem, /lost the workspace/);
});

test("an error that clears before the server is done loading is no failure", async () => {
    const { answers, problem } = await session("health-cleared", definitions(2));
    assert.equal(problem, undefined);
    assert.deepEqual(answers["def-2"], { locations: [{ file: "src/app.txt", line: 1 }] });
});

test("a warning is told once per message and does not stop the run", async (t) => {
    const written = t.mock.method(process.stderr, "write", () => true);
    const { answers, problem } = await session("health-warning", definitions(2));
    const lines = written.mock.calls.map(({ arguments: [text] }) => String(text)).filter((text) => text.includes("health"));
    written.mock.restore();
    assert.equal(problem, undefined);
    assert.deepEqual(answers["def-2"], { locations: [{ file: "src/app.txt", line: 1 }] });
    assert.deepEqual(lines, [
        "lsp adapter: warning: the server reports health \"warning\": proc macros are off\n",
        "lsp adapter: warning: the server reports health \"warning\": no build scripts\n",
    ]);
});

test("a server with a ready signal is not asked before it, and not at all when it says it failed", async () => {
    const ready = { method: "fake/status", params: { type: "Ready" }, failed: [{ type: "Cancelled" }, { type: "Error" }] };
    const { answers } = await session("signal", definitions(2), {}, { ready });
    assert.deepEqual(answers["def-2"], { locations: [{ file: "src/app.txt", line: 1 }] });
    const failed = await session("signal-failed", definitions(1), {}, { ready });
    assert.deepEqual(failed.answers["def-1"], { status: "error", detail: 'the server sent fake/status {"type":"Error","message":"import failed"}' });
    const never = await session("signal-never", definitions(1), { quietMs: 1_500 }, { ready });
    assert.deepEqual(never.answers["def-1"], { status: "error", detail: "not ready: still busy after 1.5s" });
    // Said when it had been ready for a while: no question from there on is a miss.
    const later = await session("signal-later", definitions(20), {}, { ready });
    assert.deepEqual(later.answers["def-4"], { locations: [{ file: "src/app.txt", line: 1 }] });
    assert.deepEqual(later.answers["def-5"], { status: "error", detail: 'the server sent fake/status {"type":"Error","message":"project lost"}' });
    assert.deepEqual(later.answers["def-20"], later.answers["def-5"]);
});

test("two servers beside each other are both asked, and the requests of the first reach the second", async () => {
    const beside = {
        command: process.execPath,
        args: [join(HERE, "fake-server.mjs"), "helper"],
        languages: { ".txt": "plaintext" },
        forward: { notification: "fake/ask", command: "fake.run", reply: "fake/told" },
    };
    const questions = [...definitions(2), question("hover", "hover"), question("refs", "references"), question("callers", "call_hierarchy", { direction: "callers" }), question("impl", "implementation"), question("broken", "diagnostics")];
    const { answers, problem } = await session("asker", questions, {}, { beside });
    assert.equal(problem, undefined);
    const alpha = { file: "src/app.txt", line: 1 };
    const unclosed = { file: "src/app.txt", line: 4, message: "unclosed" };
    assert.deepEqual(answers, {
        "def-1": { locations: [alpha, alpha] },
        "def-2": { locations: [alpha, alpha] },
        // The one beside comes first; the other was told what the command answered.
        hover: { text: 'helper\nasker\n[[7,"fake.run kind-of"],[8,null]]' },
        // The one beside answered, the other has no such method.
        refs: { status: "error", detail: "-32601: Unhandled method" },
        // Only the one beside has a call hierarchy.
        callers: { locations: [{ file: "src/app.txt", line: 3 }] },
        impl: { status: "unsupported", note: "implementationProvider is not advertised" },
        broken: { parse_errors: [unclosed, unclosed] },
    });
    // A file only one of them is shown is asked of that one alone.
    const apart = await session("asker", definitions(2), {}, { beside: { ...beside, languages: { ".none": "none" } } });
    assert.deepEqual(apart.answers["def-2"], { locations: [alpha] });
});

const besideIn = (mode) => ({ command: process.execPath, args: [join(HERE, "fake-server.mjs"), mode], languages: { ".txt": "plaintext" } });

test("a hierarchy item goes back to the server that gave it, and a ready signal is waited for from its own server", async () => {
    const alpha = { file: "src/app.txt", line: 1 };
    const callers = await session("helper", [question("callers", "call_hierarchy", { direction: "callers" })], {}, { beside: besideIn("normal") });
    assert.deepEqual(callers.answers.callers, { locations: [{ file: "src/app.txt", line: 3 }] });
    const ready = { method: "fake/status", params: { type: "Ready" } };
    const signal = await session("signal", definitions(2), {}, { ready, beside: besideIn("normal") });
    assert.deepEqual(signal.answers["def-2"], { locations: [alpha, alpha] });
});

test("a pair is asked when both are quiet at once, within the time one server has", async () => {
    // Quiet long before the other, and loading again when that one is done.
    const woken = await session("status", definitions(2), { quietMs: 8_000 }, { beside: besideIn("wakes") });
    assert.equal(woken.problem, undefined);
    const turns = await session("turns-1", definitions(1), { silenceMs: 400, quietMs: 4_000, runMs: 12_000 }, { beside: besideIn("turns-2") });
    assert.deepEqual(turns.answers["def-1"], { status: "error", detail: "not ready: still busy after 4s" });
});

test("a pair whose second server ends has no answers from then on", async () => {
    const beside = { command: process.execPath, args: [join(HERE, "fake-server.mjs"), "crash"], languages: { ".txt": "plaintext" } };
    const { answers, problem } = await session("normal", definitions(20), {}, { beside });
    assert.deepEqual(answers["def-5"], { status: "error", detail: "server exited (code 3, signal null)" });
    assert.match(problem, /server exited[^]*out of memory/);
});

test("a server that cannot be started is an error on every question", async () => {
    const config = { command: join(HERE, "absent"), args: [], languages: {} };
    const { answers } = await askAll(config, laneCopy(FIXTURE), definitions(1), { env: process.env, limits: LIMITS });
    assert.match(answers["def-1"].detail, /server did not start.*ENOENT/);
});
