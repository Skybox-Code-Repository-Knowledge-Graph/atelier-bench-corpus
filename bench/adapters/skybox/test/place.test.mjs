// The `place` protocol against recorded replies: no skybox, no network. place-recorded.json holds one
// reply per case as the `definition` tool of skybox 0.12.0 gave it over MCP, on a small project made for
// this and not on a lane, with the line it was asked about.

import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import process from "node:process";

import { symbolColumns } from "../../../score/lib/symbol.mjs";
import { questionOf } from "../../lib/question.mjs";
import { askPlace } from "../place.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "..", "..", "..", "..");
const RECORDED = JSON.parse(readFileSync(join(HERE, "place-recorded.json"), "utf8"));

const question = (from, surface = "definition", kind = null) => ({ id: "t", surface, kind, direction: null, from: { file: "a.go", needle: "n", line: 3, ...from } });

/** A tool that gives every call the same reply (an object is sent as JSON), and records the calls. */
function fake(reply, isError = false) {
    const calls = [];
    const call = async (tool, args) => {
        calls.push({ tool, args });
        if (reply instanceof Error) {
            throw reply;
        }
        return { text: typeof reply === "string" ? reply : JSON.stringify(reply, null, 2), isError };
    };
    return { call, calls };
}

/** The answer to a recorded reply, and the arguments the adapter sent. */
async function replay(name) {
    const { args, text, reply } = RECORDED[name];
    const { call, calls } = fake(reply);
    // The file of unknown-not-indexed does not exist, so it has no line.
    const answer = await askPlace(question({ file: args.file, line: args.line, text: text || args.name, symbol: args.name }), call);
    assert.deepEqual(calls.map(({ tool }) => tool), ["definition"], `${name}: one call`);
    return answer;
}

const placed = async (from) => {
    const { call, calls } = fake(RECORDED.outside.reply);
    await askPlace(question(from), call);
    return calls[0].args;
};

test("found: every declaration, at the line of its name", async () => {
    // rate stands behind two decorators, on line 10.
    assert.deepEqual(await replay("found"), { locations: [{ file: "py/deco.py", line: 10 }], note: "found: IMPORTS, 1" });
    assert.deepEqual(await replay("found-declaration"), { locations: [{ file: "php/Board.php", line: 8 }], note: "found: declaration" });
    assert.deepEqual(await replay("found-overloads"), {
        locations: [1, 2, 3].map((line) => ({ file: "ts/over.ts", line })),
        note: "found: CALLS, name-only, 0.3",
    });
});

test("found: nameLine is the answer, not the start of the node; without it startLine is, and the note says so", async () => {
    const row = { uid: "u", name: "f", kind: "Function", filePath: "b.py", startLine: 4, endLine: 9, nameLine: 6, nameColumn: 5 };
    const found = async (...declarations) => askPlace(question({ text: "f()", symbol: "f" }), fake({ status: "found", column: 1, declarations }).call);
    assert.deepEqual((await found(row)).locations, [{ file: "b.py", line: 6 }]);
    assert.deepEqual(await replay("found-component"), {
        locations: [{ file: "vue/UserCard.vue", line: 1 }],
        note: "found: CALLS, scope-resolved, 0.9; 1 without nameLine",
    });
    const { nameLine, nameColumn, ...bare } = row;
    // In the order the tool gave them the rows are not sorted; the answer is.
    assert.deepEqual(await found(row, { ...row, nameLine: 5 }, { ...row, filePath: "a.py" }, bare), {
        locations: [{ file: "a.py", line: 6 }, { file: "b.py", line: 4 }, { file: "b.py", line: 5 }, { file: "b.py", line: 6 }],
        note: "found; 1 without nameLine",
    });
});

test("a row whose lines are missing or of another type is an error, never a miss or another line", async () => {
    const row = { filePath: "b.py", startLine: 4, nameLine: 6 };
    for (const wrong of [{ startLine: undefined }, { startLine: "4" }, { startLine: 0 }, { startLine: null }, { nameLine: "6" }, { nameLine: null }, { nameLine: 0 }, { nameLine: 6.5 }]) {
        const reply = { status: "found", column: 1, declarations: [row, { ...row, ...wrong }] };
        const { status, detail, ...rest } = await askPlace(question({ text: "f()", symbol: "f" }), fake(reply).call);
        assert.equal(status, "error", JSON.stringify(wrong));
        assert.match(detail, /found reply .*declarations/);
        assert.deepEqual(rest, {});
    }
});

test("a field that does not belong to the status is named in the note, and the answer stays", async () => {
    const answer = async (reply) => askPlace(question({ text: "f()", symbol: "f" }), fake(reply).call);
    const found = { status: "found", column: 1, declarations: [{ filePath: "b.py", startLine: 6, nameLine: 6 }] };
    const locations = [{ file: "b.py", line: 6 }];
    assert.deepEqual(await answer({ ...found, declarationsTotal: 9 }), { locations, note: "found; unexpected: declarationsTotal" });
    assert.deepEqual(await answer({ ...found, candidates: [], moved: "yes" }), { locations, note: "found; unexpected: candidates, moved" });
    assert.deepEqual(await answer({ ...RECORDED["unknown-no-edge"].reply, evidence: "import" }), { locations: [], note: "unknown: no-edge; unexpected: evidence" });
    // Of several uses one can be unknown, and the reply then lists the symbols that share the name.
    assert.deepEqual(await answer({ ...RECORDED.several.reply, sameName: [], sameNameTotal: 0 }), await answer(RECORDED.several.reply));
});

test("outside is an answer without a location in the lane", async () => {
    assert.deepEqual(await replay("outside"), { locations: [], unlocated: 1, note: "outside: import" });
});

test("candidates, several and unknown are no answer: the note says why, and no candidate is in it", async () => {
    assert.deepEqual(await replay("candidates"), { locations: [], note: "candidates: CALLS, name-only; 1 of them" });
    assert.deepEqual(await replay("several"), { locations: [], note: "several: the name stands on the line 2 times" });
    assert.deepEqual(await replay("unknown-no-edge"), { locations: [], note: "unknown: no-edge" });
    assert.deepEqual(await replay("unknown-not-on-line"), { locations: [], note: "unknown: not-on-line" });
    assert.deepEqual(await replay("unknown-not-indexed"), { locations: [], note: "unknown: not-indexed" });
});

test("a reply that says the asked file changed is an error: the copy does not change after the index", async () => {
    assert.deepEqual(await replay("moved"), { status: "error", detail: "definition says the asked file changed after it was indexed (moved)" });
    assert.deepEqual(await replay("unknown-file-changed"), { status: "error", detail: "definition says the asked file changed after it was indexed (file-changed)" });
});

test("an unknown status or shape is an error that names it, never a miss", async () => {
    const detailOf = async (reply, isError) => {
        const { status, detail, ...rest } = await askPlace(question({ text: "f()", symbol: "f" }), fake(reply, isError).call);
        assert.equal(status, "error", JSON.stringify(reply));
        assert.deepEqual(rest, {});
        return detail;
    };
    assert.match(await detailOf({ status: "resolved", declarations: [] }), /status "resolved"/);
    assert.match(await detailOf({ answer: 1 }), /status undefined.*"answer": 1/s);
    assert.match(await detailOf("null"), /status undefined/);
    assert.match(await detailOf("Symbol not found in index"), /not JSON: Symbol not found in index/);
    for (const [name, { reply }] of Object.entries(RECORDED)) {
        const required = { found: "declarations", outside: "evidence", candidates: "candidates", several: "uses", unknown: "why" }[reply.status];
        const { [required]: _, ...without } = reply;
        if (!name.includes("moved")) {
            assert.match(await detailOf(without), new RegExp(`${reply.status} reply .*${required}`), name);
        }
    }
    assert.match(await detailOf({ status: "found", declarations: [] }), /found reply .*declarations/);
    assert.match(await detailOf({ status: "found", declarations: [{ name: "f", nameLine: 3 }] }), /found reply .*declarations .*"name":"f"/, "a row without a file");
    assert.match(await detailOf("failed to deserialize parameters: missing field `name`", true), /reported an error: failed to deserialize/);
    assert.equal(await detailOf(new Error("timed out after 60000 ms: tools/call")), "timed out after 60000 ms: tools/call");
});

test("the call holds file, line and name, and the column only when the name stands on the line more than once", async () => {
    assert.deepEqual(await placed({ text: "\treturn money.Sum(xs)", symbol: "Sum" }), { file: "a.go", line: 3, name: "Sum" });
    assert.deepEqual(await placed({ text: "\treturn Sum(Sum(xs))", symbol: "Sum", occurrence: 1 }), { file: "a.go", line: 3, name: "Sum", column: 9 });
    assert.deepEqual(await placed({ text: "\treturn Sum(Sum(xs))", symbol: "Sum", occurrence: 2 }), { file: "a.go", line: 3, name: "Sum", column: 13 });
});

test("a column counts characters, not UTF-16 units", async () => {
    const text = 'f("\u{1F600}é", f(1))';
    assert.equal(symbolColumns(text, "f")[1] + 1, 10, "the UTF-16 column, from 1");
    assert.equal((await placed({ text, symbol: "f", occurrence: 2 })).column, 9);
});

test("a php name is asked without its $, at its own column; elsewhere the $ is part of the name", async () => {
    assert.deepEqual(await placed({ file: "a.php", text: "$total = $total + 1;", symbol: "$total", occurrence: 2 }), { file: "a.php", line: 3, name: "total", column: 11 });
    // Once with its $, twice without: the tool is asked for the one with it.
    assert.deepEqual(await placed({ file: "a.php", text: "$total = total($x);", symbol: "$total" }), { file: "a.php", line: 3, name: "total", column: 2 });
    assert.equal((await placed({ file: "a.vue", text: "$emit('x')", symbol: "$emit" })).name, "$emit");
});

test("the three definition surfaces are asked whatever their kind, path segments too; the others are not", async () => {
    for (const [surface, kind] of [["definition", "mro"], ["resolution", "structural"], ["import-precision", "namespace_import"]]) {
        const { call, calls } = fake(RECORDED["unknown-not-on-line"].reply);
        const answer = await askPlace(question({ text: '\t"example.test/shop/money"', symbol: "money" }, surface, kind), call);
        assert.deepEqual(answer, { locations: [], note: "unknown: not-on-line" }, "a miss, not unsupported");
        assert.deepEqual(calls[0].args, { file: "a.go", line: 3, name: "money" }, "neither surface nor kind reaches the tool");
    }
    const { call, calls } = fake({});
    for (const surface of ["hover", "references", "call_hierarchy", "implementation", "cardinality", "multi-parent", "direction", "document_symbol", "parse-negative", "diagnostics"]) {
        assert.equal(await askPlace(question({ text: "f()", symbol: "f" }, surface, surface === "direction" ? "declaration_merge" : null), call), undefined, surface);
    }
    assert.deepEqual(await askPlace(question({ text: "...", symbol: null }), call), { status: "unsupported", detail: "the question names no symbol, and definition requires a name" });
    assert.equal(calls.length, 0);
});

test("on every lane the column is sent exactly when the task states an occurrence, and points at the symbol", async () => {
    for (const lane of ["go", "typescript", "javascript", "python", "rust", "php"]) {
        for (const task of JSON.parse(readFileSync(join(REPO_ROOT, lane, "bench", "tasks.json"), "utf8")).tasks) {
            const asked = questionOf(task, join(REPO_ROOT, lane));
            if (!["definition", "resolution", "import-precision"].includes(task.surface) || typeof asked?.from.symbol !== "string") {
                continue;
            }
            const { name, column } = await placed(asked.from);
            assert.equal(column !== undefined, asked.from.occurrence !== undefined, `${lane} ${task.id}`);
            if (column !== undefined) {
                assert.ok([...asked.from.text].slice(column - 1).join("").startsWith(name), `${lane} ${task.id}`);
            }
        }
    }
});

/** run.mjs on the scorer's fixture, with the stand-in as skybox. `tools` is what it lists. */
function runAdapter(t, tools, ...flags) {
    const dir = mkdtempSync(join(tmpdir(), "atelier-place-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const binary = join(dir, "skybox");
    writeFileSync(binary, `#!/bin/sh\nexec "${process.execPath}" "${join(REPO_ROOT, "bench", "adapters", "lib", "test", "fake-tool.mjs")}" skybox "$@"\n`);
    chmodSync(binary, 0o755);
    const out = join(dir, "answers.json");
    const work = join(dir, "work");
    const args = ["--root", join(REPO_ROOT, "bench", "score", "test", "fixture", "lane"), "--skybox", binary, "--version", "0.9.0", "--out", out, "--keep-work", work, ...flags];
    const { status, stderr } = spawnSync(process.execPath, [join(HERE, "..", "run.mjs"), ...args], { encoding: "utf8", env: { ...process.env, FAKE_TOOLS: tools } });
    return { status, stderr, out, work };
}

test("run.mjs --protocol place writes an answer file of its own, which scores under place only", (t) => {
    const { status, stderr, out } = runAdapter(t, "context,cypher,definition", "--protocol", "place");
    assert.equal(status, 0, stderr);
    const document = JSON.parse(readFileSync(out, "utf8"));
    assert.deepEqual(document.protocol, { definition: "place", resolution: "place", "import-precision": "place" });
    assert.deepEqual(document.answers["s-pass"], { locations: [{ file: "src/app.txt", line: 1 }], note: "found: declaration" });
    assert.equal(document.run.tool_calls, Object.values(document.answers).filter(({ status }) => status !== "unsupported").length, "one call per question");

    const scored = spawnSync(process.execPath, [join(REPO_ROOT, "bench", "score", "score.mjs"), "--root", join(REPO_ROOT, "bench", "score", "test", "fixture", "lane"), "--answers", out, "--format", "json"], { encoding: "utf8" });
    const { results } = JSON.parse(scored.stdout);
    assert.ok(results.some(({ protocol, verdict }) => protocol === "place" && verdict === "PASS"));
    assert.ok(results.every(({ protocol, verdict }) => protocol === "place" || ["UNANSWERED", "UNSCORABLE", "UNRESOLVED"].includes(verdict)));
});

test("run.mjs --protocol place stops with exit 3 before it indexes when tools/list has no definition", (t) => {
    const { status, stderr, out, work } = runAdapter(t, "context,cypher", "--protocol", "place");
    assert.equal(status, 3, stderr);
    assert.match(stderr, /tools\/list has no definition/);
    assert.ok(!existsSync(out), "no answer file");
    assert.ok(!readdirSync(work, { recursive: true }).some((path) => path.endsWith("indexed")), "nothing was indexed");
});

test("without the flag nothing asks for tools/list or definition, and another protocol name is refused", (t) => {
    const withTool = runAdapter(t, "context,cypher,definition");
    const without = runAdapter(t, "");
    assert.equal(withTool.status, 0, withTool.stderr);
    assert.equal(readFileSync(withTool.out, "utf8"), readFileSync(without.out, "utf8"));
    assert.equal(JSON.parse(readFileSync(without.out, "utf8")).protocol.definition, "raw");
    const wrong = runAdapter(t, "definition", "--protocol", "raw");
    assert.equal(wrong.status, 2);
    assert.match(wrong.stderr, /usage: run\.mjs/);
});
