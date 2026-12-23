// def-new-in-initializer asks one question in four lanes: a construction that passes no argument, whose
// answer is the constructor that holds the default. The class statement is accepted beside it and is
// not the answer alone (README, "Known limit: a construction is keyed two ways").

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { resolveNeedle } from "../lib/resolve.mjs";
import { scoreTask } from "../lib/score.mjs";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

for (const lane of ["php", "javascript", "typescript", "python"]) {
    test(`def-new-in-initializer: the constructor passes, with or without its class; the class alone fails: ${lane}`, () => {
        const root = join(REPO_ROOT, lane);
        const task = JSON.parse(readFileSync(join(root, "bench", "tasks.json"), "utf8")).tasks.find(({ id }) => id === "def-new-in-initializer");
        const at = (pair) => {
            const resolved = resolveNeedle(root, pair);
            assert.ok(resolved.ok, `${lane}: ${pair.needle} does not resolve`);
            return { file: pair.file, line: resolved.line };
        };
        const verdictOf = (...locations) => scoreTask(task, { locations }, { root, lane, scope: "repo" }).verdict;
        assert.equal(task.expect.known_sites?.length, 1);
        const constructor = at(task.expect);
        const statement = at(task.expect.known_sites[0]);
        const asked = at(task.from);
        assert.equal(verdictOf(constructor), "PASS");
        assert.equal(verdictOf(constructor, statement), "PASS");
        assert.equal(verdictOf(statement), "FAIL", "the class alone");
        assert.equal(verdictOf(constructor, asked), "FAIL", "the line asked from");
        assert.equal(verdictOf(), "FAIL");
    });
}
