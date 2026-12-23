// Percentiles, and the tables made of measurement files.

import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";

import { latencyByProtocol, percentile } from "../latency.mjs";
import { render } from "../report.mjs";

test("percentiles are nearest rank", () => {
    const hundred = Array.from({ length: 100 }, (_, index) => index + 1);
    assert.equal(percentile(hundred, 0.5), 50);
    assert.equal(percentile(hundred, 0.95), 95);
    assert.equal(percentile([7], 0.95), 7);
    assert.equal(percentile([1, 2, 3], 0.5), 2);
    assert.equal(percentile([], 0.5), undefined);
});

test("latency is kept per protocol, and a question that ended in an error is only counted", () => {
    const question = (protocol, ms, more = {}) => ({ id: "q", protocol, calls: 2, ms, ...more });
    assert.deepEqual(latencyByProtocol([question("raw", 30), question("file", 5), question("raw", 10), question("raw", 60000, { error: true })]), {
        file: { questions: 1, calls: 2, p50_ms: 5, p95_ms: 5, max_ms: 5, errors: 0 },
        raw: { questions: 2, calls: 4, p50_ms: 10, p95_ms: 30, max_ms: 30, errors: 1 },
    });
});

const runner = { type: "github-hosted, ubuntu24 1", cpu: "A CPU", cpus: 4, memory_bytes: 16 * 2 ** 30, shared: true };
const memory = (mib, processes = 2) => ({ peak_bytes: mib * 2 ** 20, processes });
const lane = {
    type: "lane",
    tool: { name: "tool", version: "1.0.0" },
    runner,
    lane: "go",
    index: [{ seconds: 3, memory: memory(100) }, { seconds: 1, memory: memory(300, 3) }, { seconds: 2.5, memory: memory(200) }],
    latency: { raw: { questions: 9, calls: 9, p50_ms: 1.25, p95_ms: 20.4, max_ms: 30, errors: 1 } },
    server_memory: null,
    freshness: [
        { id: "a", kind: "moved", result: "reflected", update_ms: 900, reflected_ms: 1234 },
        { id: "b", kind: "renamed", result: "stale", update_ms: 800, answers: [] },
        { id: "c", kind: "deleted", result: "not_measurable", answers: [] },
        { id: "d", kind: "caller_added", result: "error", detail: "x" },
    ],
};
const scale = (name, files, index) => ({ type: "scale", tool: lane.tool, runner, repository: { name, commit: "c0ffee", files }, index: [index] });

test("speed, freshness and scale each have a table, and a shared runner is called indicative", () => {
    const text = render([scale("a/small", 10, { seconds: 4, memory: memory(50, 1) }), lane, scale("b/large", 2000, { seconds: 100.4, memory: null, error: "killed" })]);
    assert.match(text, /Runner: github-hosted, ubuntu24 1\. Machines: 4 x A CPU, 16 GiB\. \*\*Shared runners: every figure is indicative\.\*\*/);
    assert.ok(text.includes("| tool 1.0.0 | go | 2.50 s (1.00 s to 3.00 s) | 300 MiB (3) | n/a | 1.3 / 20 (9, 1 errors) | not asked | not asked |"), text);
    assert.ok(text.includes("| tool 1.0.0 | go | yes, 1.23 s | no (update took 0.80 s) | not measurable | error | n/a |"), text);
    assert.ok(text.indexOf("| b/large | `c0ffee` | 2000 | tool 1.0.0 | failed after 100 s | n/a |") < text.indexOf("| a/small | `c0ffee` | 10 | tool 1.0.0 | 4.00 s | 50 MiB (1) |"), text);
});

test("the command prints the tables of the files it is given", (t) => {
    const dir = mkdtempSync(join(tmpdir(), "atelier-report-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    writeFileSync(join(dir, "a.measure.json"), JSON.stringify(lane));
    const { status, stdout, stderr } = spawnSync(process.execPath, [join(import.meta.dirname, "..", "report.mjs"), join(dir, "a.measure.json")], { encoding: "utf8" });
    assert.equal(status, 0, stderr);
    assert.equal(stdout, render([lane]));
});

test("a table without files is left out", () => {
    assert.doesNotMatch(render([scale("a/small", 10, { seconds: 4, memory: null })]), /### (Speed|Freshness)/);
    assert.match(render([]), /No measurement file/);
});
