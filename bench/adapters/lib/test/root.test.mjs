// `--root` end to end: each adapter's run.mjs against a lane-shaped directory outside the repository,
// with a stand-in for the tool's binary (fake-tool.mjs), then the scorer over the answer file it
// wrote. No tool installed, no network.

import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import process from "node:process";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "..", "..", "..", "..");
const FIXTURE = join(REPO_ROOT, "bench", "score", "test", "fixture", "lane");

const ADAPTERS = {
    skybox: {
        flag: "--skybox",
        version: "0.9.0",
        // context resolves alpha to line 1; the hover text is its signature.
        verdicts: { "s-pass": "PASS", "s-wrong-line": "FAIL", "s-hover-pass": "PASS", "s-hover-miss": "FAIL", "s-callers": "FAIL" },
    },
    "codebase-memory-mcp": {
        flag: "--cbm",
        version: "0.12.1",
        verdicts: { "s-pass": "PASS", "s-wrong-line": "FAIL", "s-docsym": "FAIL", "s-hover-pass": "UNANSWERED" },
    },
};

const node = (...args) => spawnSync(process.execPath, args, { encoding: "utf8" });

for (const [tool, { flag, version, verdicts }] of Object.entries(ADAPTERS)) {
    test(`${tool}: a root outside the repository is asked and scored`, (t) => {
        const dir = mkdtempSync(join(tmpdir(), "atelier-root-"));
        t.after(() => rmSync(dir, { recursive: true, force: true }));

        // The directory's name differs from the lane its tasks.json states ("fixture").
        const root = join(dir, "held-out");
        cpSync(FIXTURE, root, { recursive: true });
        const binary = join(dir, tool);
        writeFileSync(binary, `#!/bin/sh\nexec "${process.execPath}" "${join(HERE, "fake-tool.mjs")}" ${tool} "$@"\n`);
        chmodSync(binary, 0o755);

        const run = (...target) => node(join(REPO_ROOT, "bench", "adapters", tool, "run.mjs"), ...target, flag, binary, "--version", version, "--out", join(dir, "answers.json"));
        const asked = run("--root", root);
        assert.equal(asked.status, 0, asked.stderr);
        const bytes = readFileSync(join(dir, "answers.json"), "utf8");
        assert.equal(JSON.parse(bytes).lane, "fixture");
        assert.ok(!bytes.includes(dir) && !bytes.includes(tmpdir()), "no absolute path in the answer file");

        const scored = node(join(REPO_ROOT, "bench", "score", "score.mjs"), "--root", root, "--answers", join(dir, "answers.json"), "--format", "json");
        assert.equal(scored.status, 0, scored.stderr);
        const report = JSON.parse(scored.stdout);
        assert.equal(report.lane, "fixture");
        const byId = Object.fromEntries(report.results.map((result) => [result.id, result.verdict]));
        for (const [id, verdict] of Object.entries(verdicts)) {
            assert.equal(byId[id], verdict, id);
        }
        assert.ok(!Object.values(byId).includes("ERROR"), scored.stdout);

        assert.equal(run("--root", root).status, 0);
        assert.equal(readFileSync(join(dir, "answers.json"), "utf8"), bytes, "a second run writes the same bytes");

        for (const wrong of [run(), run("--lane", "go", "--root", root), run("--lane", "cobol")]) {
            assert.equal(wrong.status, 2);
            assert.match(wrong.stderr, /usage: run\.mjs \(--lane <lane> \| --root <dir>\)/);
        }
    });
}
