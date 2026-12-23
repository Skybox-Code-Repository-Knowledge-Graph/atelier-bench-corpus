// `--root` end to end: each adapter's run.mjs against a lane-shaped directory outside the repository,
// with a stand-in for the tool's binary (fake-tool.mjs), then the scorer over the answer file it
// wrote. No tool installed, no network.

import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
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

/** A temporary directory, and `run(...arguments)` for the adapter with the stand-in as its tool. */
function setUp(t, tool) {
    const { flag, version } = ADAPTERS[tool];
    const dir = mkdtempSync(join(tmpdir(), "atelier-root-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const binary = join(dir, tool);
    writeFileSync(binary, `#!/bin/sh\nexec "${process.execPath}" "${join(HERE, "fake-tool.mjs")}" ${tool} "$@"\n`);
    chmodSync(binary, 0o755);
    const run = (...target) => node(join(REPO_ROOT, "bench", "adapters", tool, "run.mjs"), ...target, flag, binary, "--version", version, "--out", join(dir, "answers.json"));
    return { dir, run };
}

/** The fixture at `root`, already indexed in place by both tools: neither may be given its own index. */
function indexedFixture(root) {
    cpSync(FIXTURE, root, { recursive: true });
    for (const state of [".skybox", ".codebase-memory"]) {
        mkdirSync(join(root, state));
        writeFileSync(join(root, state, "index"), "from an earlier run");
    }
    return root;
}

/** Every file under `dir` with its content. */
function contents(dir) {
    const files = readdirSync(dir, { recursive: true }).sort().filter((path) => statSync(join(dir, path)).isFile());
    return Object.fromEntries(files.map((path) => [path, readFileSync(join(dir, path), "utf8")]));
}

for (const [tool, { verdicts }] of Object.entries(ADAPTERS)) {
    test(`${tool}: a root outside the repository is asked and scored`, (t) => {
        const { dir, run } = setUp(t, tool);
        // The directory's name differs from the lane its tasks.json states ("fixture").
        const root = indexedFixture(join(dir, "held-out"));

        const asked = run("--root", root);
        assert.equal(asked.status, 0, asked.stderr);
        assert.doesNotMatch(asked.stderr, /warning/);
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

        for (const wrong of [run(), run("--lane", "go", "--root", root), run("--lane", "cobol"), run("--root", "")]) {
            assert.equal(wrong.status, 2);
            assert.match(wrong.stderr, /usage: run\.mjs \(--lane <lane> \| --root <dir>\)/);
        }
    });

    test(`${tool}: a root inside, around or at a directory the adapter writes is refused and keeps its files`, (t) => {
        const { dir, run } = setUp(t, tool);
        const work = join(dir, "work");
        const refused = (root, keepWork, name) => {
            const before = contents(root);
            const result = run("--root", root, "--keep-work", keepWork);
            assert.ok(existsSync(root), `${name}: the root is still there`);
            assert.deepEqual(contents(root), before, name);
            assert.equal(result.status, 2, `${name}: ${result.stderr}`);
            assert.match(result.stderr, /overlaps/, name);
            assert.ok(!existsSync(join(dir, "answers.json")), name);
        };

        // --keep-work leaves lane-fixture behind, which can come back as the next --root.
        const equal = indexedFixture(join(work, "lane-fixture"));
        refused(equal, work, "the copy is the root");
        symlinkSync(equal, join(dir, "link"));
        refused(join(dir, "link"), work, "the copy is the root, given as a link");
        refused(indexedFixture(join(work, "lane-fixture", "nested")), work, "the copy contains the root");
        // The tool's own home directory sits beside the copy, and the tool writes its index there.
        refused(indexedFixture(join(dir, "other", "home")), join(dir, "other"), "the tool's home is the root");
        refused(indexedFixture(join(dir, "third", "home", "nested")), join(dir, "third"), "the tool's home contains the root");
        const outer = indexedFixture(join(dir, "outer"));
        refused(outer, outer, "the copy is inside the root");
        refused(outer, join(outer, "not", "yet"), "the copy is inside the root, in a directory that does not exist yet");
    });

    test(`${tool}: a question asked from a file the copy leaves out is warned about, and changes nothing else`, (t) => {
        const { dir, run } = setUp(t, tool);
        const root = indexedFixture(join(dir, "held-out"));
        mkdirSync(join(root, "vendor"));
        writeFileSync(join(root, "vendor", "lib.txt"), "vendored uses alpha\n");
        const path = join(root, "bench", "tasks.json");
        const manifest = JSON.parse(readFileSync(path, "utf8"));
        manifest.tasks.push({ id: "v-from", surface: "definition", from: { file: "vendor/lib.txt", needle: "vendored uses alpha", symbol: "alpha" }, expect: { file: "src/app.txt", needle: "alpha declaration" } });
        writeFileSync(path, JSON.stringify(manifest));

        const asked = run("--root", root);
        assert.equal(asked.status, 0, asked.stderr);
        const warnings = asked.stderr.split("\n").filter((line) => line.includes("warning"));
        assert.equal(warnings.length, 1, asked.stderr);
        assert.match(warnings[0], /1 file\(s\).*: vendor\/lib\.txt$/);
        const bytes = readFileSync(join(dir, "answers.json"), "utf8");
        assert.ok(Object.hasOwn(JSON.parse(bytes).answers, "v-from"), "the question is still asked");
        assert.doesNotMatch(bytes, /warning|vendor/);
    });
}

test("codebase-memory-mcp: a work directory that cannot be removed is reported, and the run still succeeds", (t) => {
    const { dir } = setUp(t, "codebase-memory-mcp");
    // The stand-in leaves a read-only directory in the home the adapter gives it.
    const binary = join(dir, "leaves-a-directory");
    writeFileSync(binary, `#!/bin/sh\nif [ "$1" = cli ] && [ ! -d "$HOME/kept" ]; then mkdir "$HOME/kept" && touch "$HOME/kept/file" && chmod 555 "$HOME/kept"; fi\nexec "${join(dir, "codebase-memory-mcp")}" "$@"\n`);
    chmodSync(binary, 0o755);
    const temp = join(dir, "tmp");
    mkdirSync(temp);

    const root = indexedFixture(join(dir, "held-out"));
    const args = ["--root", root, "--cbm", binary, "--version", ADAPTERS["codebase-memory-mcp"].version, "--out", join(dir, "answers.json")];
    const asked = spawnSync(process.execPath, [join(REPO_ROOT, "bench", "adapters", "codebase-memory-mcp", "run.mjs"), ...args], { encoding: "utf8", env: { ...process.env, TMPDIR: temp } });
    for (const work of readdirSync(temp)) {
        chmodSync(join(temp, work, "home", "kept"), 0o755);
    }

    assert.equal(asked.status, 0, asked.stderr);
    assert.match(asked.stderr, /atelier-cbm-\w+ is not removed: /);
    assert.ok(existsSync(join(dir, "answers.json")));
});
