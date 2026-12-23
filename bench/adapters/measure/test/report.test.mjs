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
    assert.equal(percentile([1, 2, 3, 4, 5], 0.25), 2, "rounded up, never to the nearest");
    assert.equal(percentile([], 0.5), undefined);
});

test("latency is kept per protocol, and a question that ended in an error is only counted", () => {
    const question = (protocol, ms, more = {}) => ({ id: "q", protocol, calls: 2, ms, ...more });
    assert.deepEqual(latencyByProtocol([question("raw", 30), question("file", 5), question("raw", 10), question("raw", 60000, { error: true })]), {
        file: { questions: 1, calls: 2, p50_ms: 5, p95_ms: null, max_ms: 5, errors: 0 },
        raw: { questions: 2, calls: 4, p50_ms: 10, p95_ms: null, max_ms: 30, errors: 1 },
    });
});

test("the 95th percentile is given from 20 questions up", () => {
    const asked = (count) => latencyByProtocol(Array.from({ length: count }, (_, index) => ({ id: "q", protocol: "raw", calls: 1, ms: index + 1 }))).raw;
    assert.equal(asked(19).p95_ms, null);
    assert.equal(asked(20).p95_ms, 19);
    assert.equal(asked(31).p95_ms, 30);
});

const runner = { type: "github-hosted, ubuntu24 1", cpu: "A CPU", cpus: 4, memory_bytes: 16 * 2 ** 30, shared: true };
const memory = (mib, processes = 2) => ({ peak_bytes: mib * 2 ** 20, processes });
const lane = {
    type: "lane",
    tool: { name: "tool", version: "1.0.0" },
    runner,
    lane: "go",
    index: [{ seconds: 3, memory: memory(100) }, { seconds: 1, memory: memory(300, 3) }, { seconds: 2.5, memory: memory(200) }],
    latency: {
        raw: { questions: 90, calls: 90, p50_ms: 1.25, p95_ms: 20.4, max_ms: 30, errors: 1 },
        file: { questions: 2, calls: 2, p50_ms: 11, p95_ms: null, max_ms: 12, errors: 0 },
    },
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
    const text = render([scale("nestjs/nest", 10, { seconds: 4, memory: memory(50, 1), files: 9, nodes: 70, left_out: { files: 3, directories: 1 } }), lane, scale("vercel/next.js", 2000, { seconds: 100.4, memory: memory(14000, 3), error: "killed" })]);
    assert.match(text, /Runner: github-hosted, ubuntu24 1\. Machines: 4 x A CPU, 16 GiB\. \*\*Shared runners: every figure is indicative\.\*\*/);
    assert.ok(text.includes("| tool 1.0.0 | go | 2.50 s (1.00 s to 3.00 s) | 300 MiB (3) | n/a | 1.3 / 20 (90, 1 errors) | 11 / max 12 (2) | not asked |"), text);
    assert.ok(text.includes("| tool 1.0.0 | go | yes, 1.2 s | no (update took 0.8 s) | not measurable | error | n/a |"), text);
    const large = text.indexOf("| vercel/next.js | `c0ffee` | 2000 | tool 1.0.0 | failed after 100 s | 14000 MiB (3), near the machine's 16 GiB | A CPU | not reported | not reported | not reported |");
    const small = text.indexOf("| nestjs/nest | `c0ffee` | 10 | tool 1.0.0 | 4.00 s | 50 MiB (1) | A CPU | 9 | 70 | 3 files, 1 directories |");
    assert.ok(large > 0 && large < small, text);
});

test("the command prints the tables of the files it is given", (t) => {
    const dir = mkdtempSync(join(tmpdir(), "atelier-report-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    writeFileSync(join(dir, "a.measure.json"), JSON.stringify(lane));
    const { status, stdout, stderr } = spawnSync(process.execPath, [join(import.meta.dirname, "..", "report.mjs"), join(dir, "a.measure.json")], { encoding: "utf8" });
    assert.equal(status, 0, stderr);
    assert.equal(stdout, render([lane]));
});

test("a complete report names every file that is missing", () => {
    const text = render([{ ...lane, tool: { name: "skybox", version: "1.0.0" } }], { complete: true });
    assert.match(text, /^\| skybox 1\.0\.0 \| go \| 2\.50 s/m);
    assert.equal(text.match(/^\| skybox \| \w+ \| no measurement file \|/gm).length, 10, "five lanes in two tables");
    assert.equal(text.match(/^\| codebase-memory-mcp \| \w+ \| no measurement file \|/gm).length, 12);
    assert.match(text, /^\| symfony\/symfony \| `\w{40}` \|  \| skybox \| no measurement file \|/m);
    const widths = text.split("\n\n").filter((part) => part.startsWith("|")).map((part) => new Set(part.trim().split("\n").map((line) => line.split("|").length)).size);
    assert.deepEqual(widths, [1, 1, 1], "every row is as wide as its head");
    assert.match(render([], { complete: true }), /no measurement file/);
});

test("a file that cannot be read counts as a missing one", (t) => {
    const dir = mkdtempSync(join(tmpdir(), "atelier-report-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const paths = ["whole", "cut", "empty"].map((name) => join(dir, `${name}.measure.json`));
    const go = { ...lane, tool: { name: "skybox", version: "1.0.0" } };
    writeFileSync(paths[0], JSON.stringify(go));
    writeFileSync(paths[1], JSON.stringify({ ...go, lane: "rust" }).slice(0, 200));
    writeFileSync(paths[2], "");
    const { status, stdout, stderr } = spawnSync(process.execPath, [join(import.meta.dirname, "..", "report.mjs"), "--complete", ...paths], { encoding: "utf8" });
    assert.equal(status, 0, stderr);
    assert.equal(stdout, render([go], { complete: true }));
    assert.match(stderr, /cut\.measure\.json[^]*empty\.measure\.json/);
});

test("what skybox says it indexed stands beside its file nodes, in its own words", () => {
    const reply = "Nodes: 70 total\n  File:     9\n\nIndexed: 7 changed, 0 unchanged (skipped), 0 re-embedded\n";
    const text = render([scale("nestjs/nest", 10, { seconds: 4, memory: memory(50, 1), files: 9, nodes: 70, left_out: null, reply })]);
    assert.ok(text.includes('| A CPU | 9, "Indexed: 7 changed" | 70 | not reported |'), text);
});

test("a table without files is left out", () => {
    assert.doesNotMatch(render([scale("nestjs/nest", 10, { seconds: 4, memory: null })]), /### (Speed|Freshness)/);
    assert.match(render([]), /No measurement file/);
});
