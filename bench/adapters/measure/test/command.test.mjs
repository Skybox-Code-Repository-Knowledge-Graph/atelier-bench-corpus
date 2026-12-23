import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import process from "node:process";
import { test } from "node:test";

import { runToEnd } from "../command.mjs";

const { env } = process;

test("a command gets its input, and its output and status come back", async () => {
    const result = await runToEnd("sh", ["-c", "cat; echo problem >&2; exit 3"], { env, input: "given", limitMs: 10000 });
    assert.deepEqual(result, { stdout: "given", stderr: "problem\n", status: 3, timedOut: false });
});

test("a command that cannot start says why", async () => {
    const { status, stderr } = await runToEnd("/nonexistent/tool", [], { env, limitMs: 10000 });
    assert.equal(status, null);
    assert.match(stderr, /ENOENT/);
});

test("the limit ends what a launcher started too, not only the launcher", async () => {
    const started = performance.now();
    const { timedOut, stdout } = await runToEnd("sh", ["-c", "echo begun; sleep 20 & wait"], { env, limitMs: 500 });
    assert.equal(timedOut, true);
    assert.equal(stdout, "begun\n");
    assert.ok(performance.now() - started < 10000, "the child of the launcher kept the output open");
});
