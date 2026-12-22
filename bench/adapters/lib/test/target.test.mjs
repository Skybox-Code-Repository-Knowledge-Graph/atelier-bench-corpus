// What an adapter is pointed at (lib/target.mjs): the six lanes resolve to fixed values, and a
// lane-shaped directory outside the repository resolves to a name the scorer accepts.

import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { copyTarget, resolveTarget } from "../target.mjs";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");
const FIXTURE = join(REPO_ROOT, "bench", "score", "test", "fixture", "lane");

function temporary(t) {
    const dir = mkdtempSync(join(tmpdir(), "atelier-target-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    return dir;
}

/** A lane-shaped directory at `dir` whose tasks.json is `manifest`. */
function laneShaped(dir, manifest) {
    mkdirSync(join(dir, "bench"), { recursive: true });
    writeFileSync(join(dir, "bench", "tasks.json"), typeof manifest === "string" ? manifest : JSON.stringify(manifest));
    return dir;
}

// Written out, not computed: these are the values --lane had before --root existed, and the copy
// and index names reach the tool, so a change here can change a tool's answers.
const LANE_VALUES = {
    php: { copyName: "lane-php", repoName: "atelier-php" },
    rust: { copyName: "lane-rust", repoName: "atelier-rust" },
    typescript: { copyName: "lane-typescript", repoName: "atelier-typescript" },
    javascript: { copyName: "lane-javascript", repoName: "atelier-javascript" },
    python: { copyName: "lane-python", repoName: "atelier-python" },
    go: { copyName: "lane-go", repoName: "atelier-go" },
};

for (const [lane, names] of Object.entries(LANE_VALUES)) {
    test(`--lane ${lane} resolves to the lane directory and its fixed names`, () => {
        const { tasks, ...target } = resolveTarget({ lane });
        assert.deepEqual(target, { laneRoot: join(REPO_ROOT, lane), lane, ...names });
        const manifest = JSON.parse(readFileSync(join(REPO_ROOT, lane, "bench", "tasks.json"), "utf8"));
        assert.deepEqual(tasks, manifest.tasks);
        assert.equal(manifest.lane, lane, "the scorer compares the answer file with this field");
        assert.deepEqual(resolveTarget({ root: join(REPO_ROOT, lane) }), { tasks, ...target }, "--root on a lane is that lane");
    });
}

test("a root is named by its tasks.json, not by its directory", () => {
    const { tasks, ...target } = resolveTarget({ root: FIXTURE });
    assert.equal(basename(FIXTURE), "lane");
    assert.deepEqual(target, { laneRoot: FIXTURE, lane: "fixture", copyName: "lane-fixture", repoName: "atelier-fixture" });
    assert.ok(tasks.length > 0);
});

test("a root whose tasks.json states no lane is named by its directory, as the scorer names it", (t) => {
    const root = laneShaped(join(temporary(t), "held-out"), { version: 1, tasks: [] });
    assert.equal(resolveTarget({ root: `${root}/` }).lane, "held-out");
});

test("a lane name that is no directory name is kept in the answer and made safe elsewhere", (t) => {
    const root = laneShaped(join(temporary(t), "x"), { lane: "acme/web app", tasks: [] });
    const target = resolveTarget({ root });
    assert.equal(target.lane, "acme/web app");
    assert.equal(target.copyName, "lane-acme-web-app");
    assert.equal(target.repoName, "atelier-acme-web-app");
});

test("exactly one of --lane and --root, and it must hold tasks", (t) => {
    const dir = temporary(t);
    assert.match(resolveTarget({}).problem, /exactly one of --lane and --root/);
    assert.match(resolveTarget({ lane: "go", root: FIXTURE }).problem, /exactly one of --lane and --root/);
    assert.match(resolveTarget({ lane: "cobol" }).problem, /unknown lane cobol/);
    assert.match(resolveTarget({ root: join(dir, "missing") }).problem, /cannot read .*tasks\.json/);
    assert.match(resolveTarget({ root: laneShaped(join(dir, "broken"), "{") }).problem, /cannot read .*tasks\.json/);
    assert.match(resolveTarget({ root: laneShaped(join(dir, "empty"), {}) }).problem, /has no tasks array/);
});

test("the copy leaves out dependencies, build output, git data and the tool's own state, at any depth", (t) => {
    const dir = temporary(t);
    // The root itself is called like a skipped directory, which must not empty the copy.
    const root = laneShaped(join(dir, "vendor"), { tasks: [] });
    for (const path of ["src/a.txt", "src/target/b.txt", "node_modules/c.txt", ".venv/d.txt", "vendor/e.txt", ".git/f.txt", ".state/g.txt", ".other/h.txt"]) {
        mkdirSync(dirname(join(root, path)), { recursive: true });
        writeFileSync(join(root, path), path);
    }
    const copy = join(dir, "copy");
    mkdirSync(copy);
    writeFileSync(join(copy, "left-over.txt"), "from an earlier run");

    copyTarget(root, copy, [".state"]);
    assert.deepEqual(readdirSync(copy).sort(), [".other", "bench", "src"]);
    assert.deepEqual(readdirSync(join(copy, "src")), ["a.txt"]);
    assert.ok(existsSync(join(root, ".state", "g.txt")), "the target is only read");
});

test("a root given as a link is copied, not linked", (t) => {
    const dir = temporary(t);
    const root = laneShaped(join(dir, "real"), { tasks: [] });
    symlinkSync(root, join(dir, "link"));
    copyTarget(join(dir, "link"), join(dir, "copy"));
    assert.equal(lstatSync(join(dir, "copy")).isSymbolicLink(), false);
    assert.deepEqual(readdirSync(join(dir, "copy")), ["bench"]);
});
