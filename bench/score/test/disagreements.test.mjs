// disagreements.mjs against a small lane: the cells must be the scorer's sites, not the key's raw lists.

import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import process from "node:process";

const SCRIPT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "disagreements.mjs");

test("repeated, optional and known sites are the key's, and results outside the lane are shown", (t) => {
    const root = mkdtempSync(join(tmpdir(), "atelier-disagreements-"));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const at = (needle) => ({ file: "a.txt", needle });
    writeFileSync(join(root, "a.txt"), "declare\nuse one\nrepeat\nrepeat\nmaybe\nstray\nuse two\n");
    const from = { ...at("declare"), symbol: "declare" };
    const references = { known_sites: [at("use one"), at("use two")], repeated_sites: [{ ...at("repeat"), lines: 2 }], optional_sites: [at("maybe")], exact_count: 4 };
    const tasks = [
        { id: "refs-short", surface: "references", from, expect: references },
        { id: "refs-extra", surface: "references", from, expect: references },
        { id: "refs-right", surface: "references", from, expect: references },
        { id: "def-beside", surface: "definition", from, expect: at("use one") },
        { id: "def-known", surface: "definition", from, expect: { ...at("use one"), known_sites: [at("maybe")] } },
        { id: "def-outside", surface: "definition", from, expect: at("use one") },
        { id: "def-empty", surface: "definition", from, expect: at("use one") },
        { id: "def-uninstalled", surface: "definition", from, expect: { file: "vendor/b.txt", needle: "use one" } },
        { id: "dir-both-ways", surface: "direction", from, expect: { kind: "parent_of", candidate: at("use one") } },
    ];
    const lines = (...numbers) => numbers.map((line) => ({ file: "a.txt", line }));
    const answers = {
        "refs-short": { locations: lines(1, 3, 4, 5) },
        "refs-extra": { locations: lines(2, 3, 4, 6, 7) },
        "refs-right": { locations: lines(2, 3, 4, 7) },
        "def-beside": { locations: lines(2, 6) },
        "def-known": { locations: lines(5) },
        "def-outside": { locations: [], unlocated: 1 },
        "def-empty": { locations: [] },
        "def-uninstalled": { locations: lines(6) },
        "dir-both-ways": { locations: lines(2, 1, 5, 6, 7), reverse_locations: lines(2) },
    };
    mkdirSync(join(root, "bench"));
    writeFileSync(join(root, "bench", "tasks.json"), JSON.stringify({ tasks }));
    writeFileSync(join(root, "answers.json"), JSON.stringify({ version: 1, tool: { name: "x" }, answers }));

    const run = spawnSync(process.execPath, [SCRIPT, "--root", root, "--answers", join(root, "answers.json")], { encoding: "utf8" });
    assert.equal(run.status, 0, run.stderr);
    assert.deepEqual(run.stdout.split("\n").filter((line) => line !== ""), [
        "7 fail: 6 with an answer the key does not have or that is incomplete, 1 with nothing returned.",
        "1 unresolved, left out here: a place of the key is not in the tree. Are the lane's dependencies installed?",
        "| Task | Key, not returned | Tool, not in the key |",
        "| --- | --- | --- |",
        "| refs-short | `a.txt:2`, `a.txt:7` | nothing else |",
        "| refs-extra | all returned | `a.txt:6` |",
        "| def-beside | all returned | `a.txt:6` |",
        "| def-known | `a.txt:2` | nothing else |",
        "| def-outside | `a.txt:2` | `1 outside the lane` |",
        "| dir-both-ways | all returned | `a.txt:2 in the opposite direction`, `a.txt:1`, `a.txt:5` +2 |",
        "Nothing returned: `def-empty`",
    ]);
});

test("an input that cannot be read exits 2 with one line", () => {
    const { status, stderr } = spawnSync(process.execPath, [SCRIPT, "--lane", "go", "--answers", "/absent.json"], { encoding: "utf8" });
    assert.equal(status, 2);
    assert.match(stderr, /^disagreements: ENOENT[^\n]*\n$/);
});
