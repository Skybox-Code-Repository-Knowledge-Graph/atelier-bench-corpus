import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import process from "node:process";
import { test } from "node:test";

import { runToEnd } from "../command.mjs";

const { env } = process;

/** A command that leaves a daemon behind: in a group of its own, and holding the output for `ms`. */
const leaving = (ms, then) => [process.execPath, ["-e", `
const { spawn } = require("node:child_process");
spawn(process.execPath, ["-e", "setTimeout(() => {}, ${ms})"], { detached: true, stdio: ["ignore", "inherit", "inherit"] }).unref();
console.log("begun");
${then}`]];

test("a command gets its input, and its output and status come back", async () => {
    const { seconds, ...result } = await runToEnd("sh", ["-c", "cat; echo problem >&2; exit 3"], { env, input: "given", limitMs: 10000 });
    assert.deepEqual(result, { stdout: "given", stderr: "problem\n", status: 3, timedOut: false });
    assert.ok(seconds > 0);
});

test("a command that closes its output is not waited for after its exit", async () => {
    const started = performance.now();
    const { seconds } = await runToEnd("sh", ["-c", "echo done"], { env, limitMs: 10000 });
    assert.ok(performance.now() - started - seconds * 1000 < 800);
});

test("a command that cannot start says why", async () => {
    const { status, stderr } = await runToEnd("/nonexistent/tool", [], { env, limitMs: 10000 });
    assert.equal(status, null);
    assert.match(stderr, /ENOENT/);
});

test("the limit ends what a launcher started too, not only the launcher", async () => {
    const { timedOut, stdout } = await runToEnd("sh", ["-c", "echo $$; sleep 20 & wait"], { env, limitMs: 500 });
    assert.equal(timedOut, true);
    await new Promise((done) => setTimeout(done, 200));
    assert.throws(() => process.kill(-Number(stdout), 0), "the group is gone");
});

test("the limit holds whoever keeps the output open", async () => {
    const started = performance.now();
    const { timedOut, stdout } = await runToEnd(...leaving(8000, "setTimeout(() => {}, 20000);"), { env, limitMs: 1000 });
    assert.equal(timedOut, true);
    assert.equal(stdout, "begun\n");
    assert.ok(performance.now() - started < 4000, "a daemon outside the group held the output");
});

test("the time ends at the command's exit, not when a daemon lets go of the output", async () => {
    const { status, seconds, stdout } = await runToEnd(...leaving(5000, ""), { env, limitMs: 10000 });
    assert.equal(status, 0);
    assert.equal(stdout, "begun\n");
    assert.ok(seconds < 3, `${seconds} s`);
});
