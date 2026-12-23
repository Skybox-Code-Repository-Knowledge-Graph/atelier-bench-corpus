// What an adapter is pointed at (lib/target.mjs): the six lanes resolve to fixed values, and a
// lane-shaped directory outside the repository resolves to a name the scorer accepts.

import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { copyTarget, resolveTarget, uncopiedWarning } from "../target.mjs";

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
    // An unset shell variable, which must not mean the current directory.
    assert.match(resolveTarget({ root: "" }).problem, /--root is empty/);
    assert.match(resolveTarget({ lane: "go", root: "" }).problem, /--root is empty/);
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

test("a link inside the root is copied as it is written, not as a link into the original", (t) => {
    const dir = temporary(t);
    const root = laneShaped(join(dir, "root"), { tasks: [] });
    writeFileSync(join(root, "app.txt"), "source");
    symlinkSync("app.txt", join(root, "link.txt"));
    copyTarget(root, join(dir, "copy"));
    assert.equal(readlinkSync(join(dir, "copy", "link.txt")), "app.txt");
});

// The copy is replaced, so a copy on top of the root would delete the root.
const OVERLAPS = {
    "is the root": { root: "work/lane-x", copy: "work/lane-x" },
    "contains the root": { root: "work/lane-x/deep/root", copy: "work/lane-x" },
    "is inside the root": { root: "work", copy: "work/lane-x" },
    "is inside the root, under directories that do not exist yet": { root: "work", copy: "work/a/b/lane-x" },
    "is the root, which is given as a link": { root: "link", target: "work/lane-x", copy: "work/lane-x" },
    "is the root, reached through a link": { root: "work/lane-x", target: "work", copy: "link/lane-x" },
    "is inside the root, through a link to a directory that does not exist yet": { root: "work", target: "work/later", copy: "link/lane-x" },
};
for (const [name, { root, target, copy }] of Object.entries(OVERLAPS)) {
    test(`a copy that ${name} is refused, and the root keeps its files`, (t) => {
        const dir = temporary(t);
        const real = laneShaped(join(dir, root === "link" ? target : root), { tasks: [] });
        if (target !== undefined) {
            symlinkSync(join(dir, target), join(dir, "link"));
        }
        const before = readdirSync(dir, { recursive: true }).sort();
        let result;
        try {
            result = copyTarget(join(dir, root), join(dir, copy));
        } catch (error) {
            result = { problem: `threw ${error.code}` };
        }
        assert.ok(existsSync(join(real, "bench", "tasks.json")), "the root is still there");
        assert.match(result?.problem ?? "copied", /overlaps/);
        assert.deepEqual(readdirSync(dir, { recursive: true }).sort(), before, "nothing was written");
    });
}

test("a copy whose name differs from the root's only in case is refused where that is one directory", (t) => {
    const dir = temporary(t);
    const root = laneShaped(join(dir, "Lane-X"), { tasks: [] });
    if (!existsSync(join(dir, "lane-x"))) {
        t.skip("this file system tells the two names apart");
        return;
    }
    assert.match(copyTarget(root, join(dir, "lane-x"))?.problem ?? "copied", /overlaps/);
    assert.ok(existsSync(join(root, "bench", "tasks.json")));
});

test("a sibling whose name starts like the root's is no overlap", (t) => {
    const dir = temporary(t);
    const root = laneShaped(join(dir, "lane-x"), { tasks: [] });
    assert.equal(copyTarget(root, join(dir, "lane-x-2")).problem, undefined);
    assert.deepEqual(readdirSync(join(dir, "lane-x-2")), ["bench"]);
});

test("the files questions are asked from that the copy lacks are named once, sorted", (t) => {
    const dir = temporary(t);
    const root = laneShaped(join(dir, "root"), { tasks: [] });
    for (const path of ["src/a.txt", "vendor/z.txt", "src/target/b.txt"]) {
        mkdirSync(dirname(join(root, path)), { recursive: true });
        writeFileSync(join(root, path), path);
    }
    copyTarget(root, join(dir, "copy"));
    const from = (file) => ({ from: { file } });
    // vendor/absent.txt is not in the root either, so the copy step did not lose it.
    const tasks = [from("vendor/z.txt"), from("src/a.txt"), from("src/target/b.txt"), from("vendor/z.txt"), from("vendor/absent.txt"), {}];
    const warning = uncopiedWarning({ laneRoot: root, tasks }, join(dir, "copy"));
    assert.match(warning, /2 file\(s\).*: src\/target\/b\.txt, vendor\/z\.txt$/);
    assert.equal(uncopiedWarning({ laneRoot: root, tasks: [from("src/a.txt")] }, join(dir, "copy")), null);
});

test("a copy path that cannot be used is a problem, not an exception", (t) => {
    const dir = temporary(t);
    const root = laneShaped(join(dir, "root"), { tasks: [] });
    writeFileSync(join(dir, "file"), "not a directory");
    symlinkSync("loop-b", join(dir, "loop-a"));
    symlinkSync("loop-a", join(dir, "loop-b"));
    assert.match(copyTarget(root, join(dir, "file", "lane-x")).problem, /ENOTDIR.*another --keep-work/);
    assert.match(copyTarget(root, join(dir, "loop-a", "lane-x")).problem, /ELOOP.*another --keep-work/);
    assert.match(copyTarget(root, join(dir, "copy"), [], [join(dir, "file", "home")]).problem, /ENOTDIR/);
    assert.equal(existsSync(join(dir, "copy")), false, "nothing was written");
});

test("an answer file inside the target is refused, also through a link", (t) => {
    const dir = temporary(t);
    const root = laneShaped(join(dir, "root"), { tasks: [] });
    symlinkSync(join(root, "bench"), join(dir, "link"));
    assert.match(resolveTarget({ root, out: join(root, "answers.json") }).problem, /--out .* is inside/);
    assert.match(resolveTarget({ root, out: join(dir, "link", "answers.json") }).problem, /--out .* is inside/);
    assert.match(resolveTarget({ root, out: join(root, "bench", "tasks.json", "x") }).problem, /cannot write --out/);
    assert.equal(resolveTarget({ root, out: join(dir, "answers.json") }).problem, undefined);
});

test("named dependencies are copied whole, at any depth, and the rest is still left out", (t) => {
    const dir = temporary(t);
    const root = laneShaped(join(dir, "root"), { tasks: [] });
    for (const path of ["vendor/a/target/x.txt", "vendor/a/vendor/y.txt", "packages/p/vendor/z.txt", "target/b.txt", "node_modules/c.txt"]) {
        mkdirSync(dirname(join(root, path)), { recursive: true });
        writeFileSync(join(root, path), path);
    }
    copyTarget(root, join(dir, "copy"), [], [], ["vendor"]);
    const files = readdirSync(join(dir, "copy"), { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => entry.name).sort();
    assert.deepEqual(files, ["tasks.json", "x.txt", "y.txt", "z.txt"]);
});
