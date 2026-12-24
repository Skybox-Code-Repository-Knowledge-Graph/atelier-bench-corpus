// reader-copy.mjs on a small task file made here, and its command line on a set of this repository. No network.

import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { tasksPath } from "../fetch.mjs";
import { readerCopy } from "../reader-copy.mjs";

const SCRIPT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "reader-copy.mjs");

const task = (id, surface, expect = { file: "a.js", needle: id }) => ({
    id,
    surface,
    note: `the note of ${id}`,
    from: { file: "src/a.js", needle: `from ${surface}`, symbol: "a" },
    expect,
});

const TASKS = [
    task("def-one", "definition"),
    task("def-two", "definition", { file: "a.js", needle: "two", kind: "string_key" }),
    task("refs-three", "references"),
    task("impl-four", "implementation"),
    task("calls-five", "call_hierarchy"),
    task("hover-six", "hover"),
];

const NOTES = "A site is a line. The answer is in app.js. Comments are no site.";

/** A directory that holds the set `shop`, and a way to write its task file again. */
function setUp(t) {
    const dir = mkdtempSync(join(tmpdir(), "atelier-reader-copy-test-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const write = (tasks) => {
        const path = tasksPath("shop", dir);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, JSON.stringify({ notes: NOTES, tasks }));
    };
    write(TASKS);
    return { dir, write };
}

const asked = ({ numbers }) => Object.values(numbers).sort();

test("the copy holds the number, surface, kind and from of each task, and the map its id", (t) => {
    const { dir } = setUp(t);
    const { copy, numbers } = readerCopy({ name: "shop", real: dir });
    assert.deepEqual(Object.keys(copy), ["notes", "questions"]);
    assert.equal(copy.notes, NOTES);
    assert.deepEqual(copy.questions.map(({ number }) => number), [1, 2, 3, 4, 5, 6]);
    assert.deepEqual(asked({ numbers }), TASKS.map(({ id }) => id).sort());
    for (const { number, ...question } of copy.questions) {
        const { surface, from, expect } = TASKS.find(({ id }) => id === numbers[number]);
        assert.deepEqual(question, { surface, ...(expect.kind && { kind: expect.kind }), from });
    }
});

test("the order of the numbers is not that of the key", (t) => {
    const { dir } = setUp(t);
    const orders = Array.from({ length: 20 }, () => Object.values(readerCopy({ name: "shop", real: dir }).numbers).join());
    // 720 orders: 20 alike would be chance of one in 10^54.
    assert.ok(new Set(orders).size > 1);
});

test("ids narrow the copy, and an id that is no task is refused", (t) => {
    const { dir } = setUp(t);
    assert.deepEqual(asked(readerCopy({ name: "shop", real: dir, ids: ["refs-three", "def-one"] })), ["def-one", "refs-three"]);
    assert.throws(() => readerCopy({ name: "shop", real: dir, ids: ["def-none"] }), /def-none/);
});

test("since takes the tasks added or changed after a commit", (t) => {
    const { dir, write } = setUp(t);
    const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.test", "-c", "commit.gpgsign=false", ...args], { cwd: dir, encoding: "utf8" }).trim();
    git("init", "--quiet");
    git("commit", "--quiet", "--allow-empty", "-m", "none");
    const none = git("rev-parse", "HEAD");
    git("add", ".");
    git("commit", "--quiet", "-m", "one");
    const one = git("rev-parse", "HEAD");
    assert.throws(() => readerCopy({ name: "shop", real: dir, since: one }), /no task to ask/);

    const changed = { ...TASKS[2], note: "another note" };
    write([...TASKS.slice(0, 2), changed, ...TASKS.slice(3), task("def-seven", "definition")]);
    assert.deepEqual(asked(readerCopy({ name: "shop", real: dir, since: one })), ["def-seven", "refs-three"]);
    assert.equal(asked(readerCopy({ name: "shop", real: dir, since: none })).length, 7);
    assert.throws(() => readerCopy({ name: "shop", real: dir, since: "no-such-commit" }), /is no commit/);
});

test("passages are struck from the notes, overlapping ones too, and each must be in them", (t) => {
    const { dir } = setUp(t);
    const notes = (passages) => readerCopy({ name: "shop", real: dir, passages }).copy.notes;
    assert.equal(notes(["The answer is in app.js."]), "A site is a line. Comments are no site.");
    assert.equal(notes(["The answer is in", "is in app.js."]), "A site is a line. Comments are no site.");
    assert.throws(() => notes(["The answer is in b.js."]), /do not hold/);
});

test("the command line writes the copy and the map apart, and refuses what it cannot do", (t) => {
    const { dir } = setUp(t);
    const out = join(dir, "out");
    const map = join(dir, "map");
    const file = (name, text) => {
        writeFileSync(join(dir, name), text);
        return join(dir, name);
    };
    const run = (...args) => spawnSync(process.execPath, [SCRIPT, "--name", "express", ...args], { encoding: "utf8" });
    const [first] = JSON.parse(readFileSync(tasksPath("express"), "utf8")).tasks;

    for (const args of [
        ["--out", out],
        ["--out", out, "--map", out],
        ["--out", out, "--map", join(out, "map")],
        ["--out", out, "--map", map, "--ids", file("ids", first.id), "--since", "HEAD"],
        ["--out", out, "--map", map, "--strike", file("strike", "no note says this\n")],
    ]) {
        const { status, stderr } = run(...args);
        assert.equal(status, 2, args.join(" "));
        assert.equal(stderr.trim().split("\n").length, 1);
    }
    assert.ok(!written(out) && !written(map) && !written(join(out, "map")));

    assert.equal(run("--out", out, "--map", map, "--ids", file("ids", `${first.id}\n\n`)).status, 0);
    const copy = JSON.parse(readFileSync(join(out, "express.questions.json"), "utf8"));
    assert.deepEqual(copy.questions, [{ number: 1, surface: first.surface, from: first.from }]);
    assert.deepEqual(JSON.parse(readFileSync(join(map, "express.map.json"), "utf8")), { 1: first.id });
    assert.equal(run("--out", out, "--map", map).status, 2, "a second run would write the map again");
});

/** A temporary directory and the command line on a set of this repository. */
function commandLine(t) {
    const { dir } = setUp(t);
    const run = (...args) => spawnSync(process.execPath, [SCRIPT, "--name", "express", ...args], { encoding: "utf8" });
    return { dir, out: join(dir, "out"), run };
}

const written = (dir) => existsSync(join(dir, "express.questions.json")) || existsSync(join(dir, "express.map.json"));

test("a flag given twice is refused", (t) => {
    const { dir, out, run } = commandLine(t);
    const strike = join(dir, "strike");
    writeFileSync(strike, "");
    const { status, stderr } = run("--out", out, "--map", join(dir, "map"), "--strike", strike, "--strike", strike);
    assert.equal(status, 2);
    assert.match(stderr, /--strike is given twice/);
    assert.ok(!written(out));
});

test("a map that is the reader's directory under another name is refused", (t) => {
    const { dir, out, run } = commandLine(t);
    mkdirSync(out);
    const link = join(dir, "link");
    symlinkSync(out, link, "junction");
    const names = [link, join(link, "map")];
    // Where the file system takes no account of case, OUT is out.
    if (existsSync(join(dir, "OUT"))) {
        names.push(join(dir, "OUT"), join(dir, "OUT", "map"));
    }
    for (const map of names) {
        assert.equal(run("--out", out, "--map", map).status, 2, map);
        assert.ok(!written(out) && !written(map), map);
    }
});

test("nothing is written when one of the two directories cannot be made", (t) => {
    const { dir, out, run } = commandLine(t);
    const file = join(dir, "file");
    writeFileSync(file, "");
    const map = join(dir, "map");
    for (const [to, numbering] of [[out, file], [out, join(file, "map")], [file, map]]) {
        const { status, stderr } = run("--out", to, "--map", numbering);
        assert.equal(status, 2, numbering);
        assert.equal(stderr.trim().split("\n").length, 1);
        assert.ok(!written(out) && !written(map), numbering);
    }
    assert.equal(run("--out", out, "--map", map).status, 0, "the same --out serves the next run");
});
