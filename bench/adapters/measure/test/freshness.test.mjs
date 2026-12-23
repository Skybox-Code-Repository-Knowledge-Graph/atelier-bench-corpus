// The edits and their keys against the lanes, and the protocol against a stand-in tool.

import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { copyTarget, resolveTarget } from "../../lib/target.mjs";
import { indexNames } from "../../name-only/declarations.mjs";
import { KINDS, applyEdit, measureEdit, placesOf, readEdits } from "../freshness.mjs";

const EDITS = resolve(dirname(fileURLToPath(import.meta.url)), "..", "edits");
const LANES = ["go", "rust", "python", "php", "typescript", "javascript"];

function temporary(t) {
    const dir = mkdtempSync(join(tmpdir(), "atelier-freshness-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    return dir;
}

for (const lane of LANES) {
    test(`${lane}: every edit applies, and its keys hold in the lane before and after it`, (t) => {
        const edits = readEdits(join(EDITS, `${lane}.json`));
        assert.deepEqual(edits.map(({ kind }) => kind), KINDS);
        const { laneRoot } = resolveTarget({ lane });
        for (const edit of edits) {
            // Two copies, since the matcher reads through the scorer's file cache.
            const roots = { before: join(temporary(t), lane), after: join(temporary(t), lane) };
            copyTarget(laneRoot, roots.before);
            copyTarget(laneRoot, roots.after);
            applyEdit(edit, roots.after);
            // Not where the keys come from, but a second reading of them: the declaration lines of
            // the name, by the matcher of the name-only baseline.
            for (const [state, root] of Object.entries(roots)) {
                const lookup = indexNames(root);
                for (const question of edit.questions) {
                    if (question.definition !== undefined) {
                        const declared = lookup(question.definition).map(({ file, line }) => `${file}:${line}`).sort();
                        assert.deepEqual(placesOf(question[state], root), declared, `${edit.id}, ${state}`);
                    } else {
                        for (const name of question[state]) {
                            assert.ok(lookup(name).length > 0, `${edit.id}, ${state}: ${name} is declared`);
                        }
                    }
                }
            }
            if (edit.kind === "moved") {
                const [{ before, after }] = edit.questions;
                assert.notDeepEqual(placesOf(after, roots.after), placesOf(before, roots.before), `${edit.id}: the line changes`);
            }
            for (const question of edit.questions.filter(({ callers }) => callers !== undefined)) {
                const added = question.after.filter((name) => !question.before.includes(name));
                assert.equal(added.length, 1, edit.id);
                assert.equal(indexNames(laneRoot)(added[0]).length, 0, `${edit.id}: ${added[0]} is new`);
            }
        }
    });
}

const EDIT = {
    id: "e",
    kind: "renamed",
    changes: [{ file: "a.txt", replace: ["def old"], with: ["", "def new"] }],
    questions: [
        { definition: "old", before: [{ file: "a.txt", needle: "def old" }], after: [] },
        { definition: "new", before: [], after: [{ file: "a.txt", needle: "def new" }] },
        { callers: "x", before: ["one"], after: ["one", "two"] },
    ],
};
const FAST = { settleMs: 0, pollMs: 1, staleAfterMs: 20 };

/** A tool that answers from what it read at its last index, taken over `lag` questions later. */
function standIn(root, { lag = 0, update = () => ({}), known = true } = {}) {
    const read = () => readFileSync(join(root, "a.txt"), "utf8").split("\n");
    let served = read();
    let next = null;
    let asked = 0;
    const lines = () => {
        asked += 1;
        if (next !== null && asked > lag) {
            served = next;
        }
        return served;
    };
    return {
        definition: async (name) => {
            const at = known ? lines().indexOf(`def ${name}`) : -1;
            return { locations: at < 0 ? [] : [{ file: "a.txt", line: at + 1 }] };
        },
        callers: async () => (lines().includes("def new") ? ["two", "one"] : ["one"]),
        update: async () => {
            next = read();
            asked = 0;
            return update();
        },
    };
}

function laneWithOneFile(t) {
    const root = temporary(t);
    writeFileSync(join(root, "a.txt"), "head\ndef old\n");
    return root;
}

test("an answer that follows the edit is reflected, at once or some questions later", async (t) => {
    for (const lag of [0, 5]) {
        const root = laneWithOneFile(t);
        const entry = await measureEdit(EDIT, root, standIn(root, { lag }), FAST);
        assert.equal(entry.result, "reflected");
        assert.ok(entry.reflected_ms >= entry.update_ms);
    }
});

test("an answer that never follows is stale, with the last answers", async (t) => {
    const root = laneWithOneFile(t);
    const entry = await measureEdit(EDIT, root, standIn(root, { lag: Infinity }), FAST);
    assert.equal(entry.result, "stale");
    assert.deepEqual(entry.answers, [["a.txt:2"], [], ["one"]]);
});

test("a tool that did not know the construct before is not measurable, and nothing is edited", async (t) => {
    const root = laneWithOneFile(t);
    const entry = await measureEdit(EDIT, root, standIn(root, { known: false }), FAST);
    assert.equal(entry.result, "not_measurable");
    assert.equal(readFileSync(join(root, "a.txt"), "utf8"), "head\ndef old\n");
});

test("a failed update and a failed question are errors, not stale answers", async (t) => {
    const root = laneWithOneFile(t);
    assert.deepEqual(await measureEdit(EDIT, root, standIn(root, { update: () => ({ error: "locked" }) }), FAST), { id: "e", kind: "renamed", result: "error", detail: "locked" });
    const failing = { ...standIn(root), definition: async () => ({ status: "error", detail: "timed out" }) };
    assert.equal((await measureEdit(EDIT, root, failing, FAST)).detail, "timed out");
});

test("an edit whose text is missing or not unique is refused", (t) => {
    const root = temporary(t);
    mkdirSync(join(root, "src"));
    writeFileSync(join(root, "src", "b.txt"), "x\ny\nx\n");
    const edit = (replace) => ({ id: "e", changes: [{ file: "src/b.txt", replace, with: [] }] });
    assert.throws(() => applyEdit(edit(["x"]), root), /occurs 2 times/);
    assert.throws(() => applyEdit(edit(["z"]), root), /occurs 0 times/);
    applyEdit(edit(["y", "x"]), root);
    assert.equal(readFileSync(join(root, "src", "b.txt"), "utf8"), "x\n");
});
