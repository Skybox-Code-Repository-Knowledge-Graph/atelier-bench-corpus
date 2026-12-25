// bench/check-matrix.mjs run on a temporary copy of the repository with ONLY its lane verifier list
// stubbed: each LANE_DEFS `verify` command becomes one node script that prints `<id>: OK` for every
// task of the lane's tasks.json (bench/conformance/expected.txt under --root) and logs the call.
// Everything else is the committed script, so the static guards, buildMatrix() and serialize() under
// test are the real ones, and no cargo, php, python or go runs. The copy sits in the OS temp
// directory, outside any git work tree, as a `git archive` extract would. This file lives under
// bench/score/test/ only so that the suite's one command (`node --test 'bench/score/test/*.test.mjs'
// 'bench/adapters/*/test/*.test.mjs'`) runs it; it tests the corpus check, not the scorer.

import test from "node:test";
import assert from "node:assert/strict";
import { chmodSync, closeSync, cpSync, existsSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { devNull, tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const LANES = ["php", "rust", "typescript", "javascript", "python", "go"];
const SKIP = new Set(["vendor", "node_modules", "target", "__pycache__", ".git", ".venv", ".mypy_cache"]);
const SCRIPT = readFileSync(join(REPO_ROOT, "bench", "check-matrix.mjs"), "utf8");
const COMMITTED_MATRIX = readFileSync(join(REPO_ROOT, "bench", "matrix.json"), "utf8");

const STUB_VERIFIER = `// Stub lane verifier (check-matrix.test.mjs).
import { appendFileSync, readFileSync } from "node:fs";
import process from "node:process";
const here = new URL(".", import.meta.url);
appendFileSync(new URL("verifier-calls.log", here), process.cwd().split(/[\\\\/]/).pop() + " " + process.argv.slice(2).join(" ") + "\\n");
if (process.argv.includes("--root")) {
    process.stdout.write(readFileSync(new URL("bench/conformance/expected.txt", here), "utf8"));
} else {
    const tasks = JSON.parse(readFileSync("bench/tasks.json", "utf8")).tasks;
    process.stdout.write(tasks.map((task) => task.id + ": OK\\n").join(""));
}
`;

/** The committed script with every LANE_DEFS verify command replaced by the stub, and nothing else. */
function stubVerifiers(source) {
    let count = 0;
    const stubbed = source.replace(/\{ name: "([a-z]+)", verify: \[[^\]]*\] \}/g, (_, name) => {
        count += 1;
        return `{ name: "${name}", verify: ["node", "../stub-verify.mjs"] }`;
    });
    // A LANE_DEFS reshaped so that this rewrite misses would run the real verifiers, cargo included.
    assert.equal(count, LANES.length, "LANE_DEFS no longer has the shape this test stubs");
    return stubbed;
}

/**
 * A temp copy of what check-matrix reads, verifiers stubbed. Removed when the test ends. `parent`
 * is the directory the copy is made in (the OS temp directory unless a test needs another).
 */
function scratch(t, parent = tmpdir()) {
    const root = mkdtempSync(join(parent, "check-matrix-"));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    for (const path of ["bench", ".gitattributes", ".github", ...LANES]) {
        if (existsSync(join(REPO_ROOT, path))) {
            cpSync(join(REPO_ROOT, path), join(root, path), { recursive: true, filter: (src) => !SKIP.has(basename(src)) });
        }
    }
    writeFileSync(join(root, "bench", "check-matrix.mjs"), stubVerifiers(SCRIPT));
    writeFileSync(join(root, "stub-verify.mjs"), STUB_VERIFIER);
    return root;
}

// No user or system git configuration or attributes reach a git this file starts, directly or
// through check-matrix: what git answers then depends on the temp repository alone.
const HERMETIC_GIT = { GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_NOSYSTEM: "1", GIT_ATTR_NOSYSTEM: "1" };
// GIT_LOCATING_ENV of bench/check-matrix.mjs: what an exported environment (a git hook's) uses to
// point git at ITS repository, work tree and index.
const GIT_LOCATING_ENV = ["GIT_DIR", "GIT_WORK_TREE", "GIT_IMPLICIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_COMMON_DIR", "GIT_OBJECT_DIRECTORY",
    "GIT_ALTERNATE_OBJECT_DIRECTORIES", "GIT_GRAFT_FILE", "GIT_SHALLOW_FILE", "GIT_NAMESPACE", "GIT_PREFIX"];

/** This process's environment, hermetic, without what an exported environment uses to point git at ITS repository. */
function hermeticEnv(extra = {}) {
    return Object.fromEntries(Object.entries({ ...process.env, ...HERMETIC_GIT, ...extra }).filter(([name]) => !GIT_LOCATING_ENV.includes(name)));
}

/**
 * git in `cwd`, for the repository found there: this file's own git calls never follow an exported
 * GIT_DIR or GIT_INDEX_FILE, or `git init` and `git add -A` would write to the caller's repository.
 */
function git(cwd, ...argv) {
    const result = spawnSync("git", argv, { cwd, encoding: "utf8", env: hermeticEnv() });
    assert.equal(result.status, 0, `git ${argv.join(" ")}: ${result.stderr}`);
    return result.stdout;
}

/** Make the copy a git work tree of its own, every file added. */
function gitInit(root) {
    git(root, "init", "-q");
    git(root, "add", "-A");
}

/**
 * check-matrix on the copy. The environment is this process's own (so an exported GIT_DIR reaches
 * the script, which must not follow it) plus HERMETIC_GIT, plus `extraEnv` (runWith).
 */
function run(root, ...args) {
    return runWith(root, {}, ...args);
}

function runWith(root, extraEnv, ...args) {
    // stdout goes to a file, not a pipe: check-matrix.mjs used to end in process.exit() right after
    // printing its grid (~25 KB), and through a pipe on Linux CI the tail of it was lost (the #221
    // pattern, seen on PR #236's first run). A file is written synchronously, whatever the script does.
    const outPath = join(root, "check-matrix.stdout");
    const out = openSync(outPath, "w");
    let result;
    try {
        result = spawnSync(process.execPath, [join(root, "bench", "check-matrix.mjs"), ...args], {
            cwd: root, encoding: "utf8", stdio: ["ignore", out, "pipe"], env: { ...process.env, ...HERMETIC_GIT, ...extraEnv },
        });
    } finally {
        closeSync(out);
    }
    const stdout = readFileSync(outPath, "utf8");
    rmSync(outPath, { force: true });
    const log = join(root, "verifier-calls.log");
    const calls = existsSync(log) ? readFileSync(log, "utf8").split("\n").filter(Boolean) : [];
    rmSync(log, { force: true });
    return { status: result.status, stdout, stderr: result.stderr, calls };
}

const matrixOf = (root) => readFileSync(join(root, "bench", "matrix.json"), "utf8");
const lastLine = (text) => text.trimEnd().split("\n").at(-1);

function addTask(root, lane, task) {
    const path = join(root, lane, "bench", "tasks.json");
    const manifest = JSON.parse(readFileSync(path, "utf8"));
    manifest.tasks.push(task);
    writeFileSync(path, `${JSON.stringify(manifest, null, 4)}\n`);
}

const PROBE_TASK = {
    id: "zz-probe-new-id",
    surface: "definition",
    note: "check-matrix.test.mjs probe",
    from: { file: "app/http/router.go", needle: "\tmux := http.NewServeMux()", symbol: "NewServeMux" },
    expect: { file: "app/http/report.go", needle: "func ShowReport(" },
};

test("the stub replaces the six verify commands and no other line of the script", () => {
    const before = SCRIPT.split("\n");
    const after = stubVerifiers(SCRIPT).split("\n");
    assert.equal(after.length, before.length);
    const changed = before.map((line, index) => [line, after[index]]).filter(([a, b]) => a !== b);
    assert.equal(changed.length, LANES.length);
    for (const [, line] of changed) {
        assert.match(line, /^ {4}\{ name: "[a-z]+", verify: \["node", "\.\.\/stub-verify\.mjs"\] \},$/);
    }
});

test("--matrix-only without --write is an error: exit 1, nothing spawned, nothing written", (t) => {
    const root = scratch(t);
    const result = run(root, "--matrix-only");
    assert.equal(result.status, 1);
    assert.match(result.stderr, /^matrix: FAIL --matrix-only needs --write/);
    assert.equal(result.stdout, "");
    assert.deepEqual(result.calls, []);
    assert.equal(matrixOf(root), COMMITTED_MATRIX);
});

test("an argument check-matrix does not know is refused before anything runs (a typo never runs the full pass)", (t) => {
    for (const argv of [["--write", "--matrix-onyl"], ["--bogus"], ["--write", "--write=1"], ["--matrix-only", "--WRITE"]]) {
        const root = scratch(t);
        const result = run(root, ...argv);
        assert.equal(result.status, 1, argv.join(" "));
        assert.match(result.stderr, /^matrix: FAIL unknown argument \S+ \(known: --write, --matrix-only\)\n$/);
        assert.equal(result.stdout, "");
        assert.deepEqual(result.calls, [], "no verifier spawned");
        assert.equal(matrixOf(root), COMMITTED_MATRIX, "nothing written");
    }
});

test("check-matrix.mjs sets process.exitCode and never calls process.exit() (piped output stays whole)", () => {
    const code = SCRIPT.split("\n").filter((line) => !/^\s*(?:\/\/|\*|\/\*)/.test(line)).join("\n");
    assert.doesNotMatch(code, /process\.exit\(/);
    assert.match(SCRIPT, /^process\.exitCode = /m);
});

test("--write --matrix-only spawns no verifier, and writes what plain --write writes", (t) => {
    const only = scratch(t);
    const plain = scratch(t);

    const matrixOnly = run(only, "--write", "--matrix-only");
    assert.equal(matrixOnly.status, 0, matrixOnly.stderr);
    assert.deepEqual(matrixOnly.calls, [], "no lane verifier and no conformance run");
    assert.match(lastLine(matrixOnly.stdout), /^matrix: OK \(\d+ canonical ids, 6 lanes\)$/);
    assert.match(matrixOnly.stderr, /^matrix: --matrix-only: no lane verifier and no conformance run/);

    const write = run(plain, "--write");
    assert.equal(write.status, 0, write.stderr);
    assert.equal(write.calls.length, 2 * LANES.length, "plain --write still runs every verifier, then every conformance run");
    assert.equal(write.calls.filter((call) => call.endsWith("bench/conformance")).length, LANES.length);
    assert.equal(write.stderr, "");

    assert.equal(matrixOf(only), matrixOf(plain), "the same bytes");
    assert.equal(matrixOnly.stdout, write.stdout, "the same grid and OK line");
    // The tree is unchanged, so the canonical map is the committed one; only `lanes` carries the stub.
    assert.deepEqual(JSON.parse(matrixOf(only)).canonical, JSON.parse(COMMITTED_MATRIX).canonical);
});

test("a new task id fails the default check until a write; both writes then agree byte for byte", (t) => {
    const only = scratch(t);
    const plain = scratch(t);
    for (const root of [only, plain]) {
        assert.equal(run(root).status, 0, "the default check passes on the unchanged copy");
        addTask(root, "go", PROBE_TASK);
    }

    const check = run(plain);
    assert.equal(check.status, 1);
    assert.match(check.stderr, /^matrix: FAIL zz-probe-new-id is present in lane\(s\) go but missing from matrix\.canonical$/m);

    assert.equal(run(only, "--write", "--matrix-only").status, 0);
    assert.equal(run(plain, "--write").status, 0);
    assert.equal(matrixOf(only), matrixOf(plain));
    assert.deepEqual(JSON.parse(matrixOf(only)).canonical["zz-probe-new-id"], { surface: "definition", lanes: ["go"] });

    for (const root of [only, plain]) {
        const after = run(root);
        assert.equal(after.status, 0, after.stderr);
        assert.match(lastLine(after.stdout), /^matrix: OK \(\d+ canonical ids, 6 lanes\)$/);
    }
});

// The static guards. Each mutation below breaks exactly what one guard protects, on its own temp
// copy, and `--write --matrix-only` (static guards only) must refuse it by name, spawn nothing and
// write nothing; the unchanged copy passing (tests above) is the green half. Targets are picked by
// predicate from the lane files at run time, never by a row or id a lane may legitimately change.
function editJson(root, path, change) {
    const file = join(root, path);
    const value = JSON.parse(readFileSync(file, "utf8"));
    change(value);
    writeFileSync(file, `${JSON.stringify(value, null, 4)}\n`);
}
const readJson = (root, path) => JSON.parse(readFileSync(join(root, path), "utf8"));
const taskIn = (manifest, id) => manifest.tasks.find((task) => task.id === id);
const appendText = (root, path, text) => writeFileSync(join(root, path), readFileSync(join(root, path), "utf8") + text);
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The first task, in lane order, that `predicate` accepts: [lane, task]. */
function findTask(predicate) {
    for (const lane of LANES) {
        const task = readJson(REPO_ROOT, `${lane}/bench/tasks.json`).tasks.find((candidate) => predicate(candidate, lane));
        if (task) {
            return [lane, task];
        }
    }
    assert.fail("no task in any lane fits the mutation");
}

function assertRefused(t, mutate, pattern) {
    const root = scratch(t);
    mutate(root);
    const result = run(root, "--write", "--matrix-only");
    assert.equal(result.status, 1, `not refused: ${lastLine(result.stdout)}`);
    assert.match(result.stderr, pattern);
    assert.deepEqual(result.calls, []);
    assert.equal(matrixOf(root), COMMITTED_MATRIX, "nothing written");
}

test("guard: task ids are lower-case kebab-case, so a case or whitespace variant is refused", (t) => {
    for (const id of ["Def-Free-Function", "def-free-function ", "def_free_function", "def--free-function"]) {
        assertRefused(t, (root) => editJson(root, "go/bench/tasks.json", (manifest) => {
            manifest.tasks.push({ ...structuredClone(manifest.tasks[0]), id });
        }), new RegExp(`^matrix: FAIL go/bench/tasks\\.json: task id ${escape(JSON.stringify(id))} is not lower-case kebab-case`));
    }
});

test("guard: bench/conformance/bench/tasks.json is checked for repeated and malformed ids too", (t) => {
    assertRefused(t, (root) => editJson(root, "bench/conformance/bench/tasks.json", (manifest) => {
        manifest.tasks.push(structuredClone(taskIn(manifest, "c-unique")));
    }), /^matrix: FAIL bench\/conformance\/bench\/tasks\.json repeats task id c-unique$/m);
    assertRefused(t, (root) => editJson(root, "bench/conformance/bench/tasks.json", (manifest) => {
        taskIn(manifest, "c-unique").id = "C-Unique";
    }), /^matrix: FAIL bench\/conformance\/bench\/tasks\.json: task id "C-Unique" is not lower-case kebab-case/);
});

test("guard: every hover task states a contains string, a lane-local one included", (t) => {
    const lanesOf = new Map(Object.entries(JSON.parse(COMMITTED_MATRIX).canonical).map(([id, entry]) => [id, entry.lanes]));
    for (const shared of [false, true]) {
        const [lane, task] = findTask((candidate) => candidate.surface === "hover" && (lanesOf.get(candidate.id).length > 1) === shared);
        for (const value of [undefined, "", " \t "]) {
            assertRefused(t, (root) => editJson(root, `${lane}/bench/tasks.json`, (manifest) => {
                const target = taskIn(manifest, task.id).expect;
                if (value === undefined) {
                    delete target.contains;
                } else {
                    target.contains = value;
                }
            }), new RegExp(`^matrix: FAIL ${lane}:${escape(task.id)}: hover task states no contains string`));
        }
    }
});

test("guard: a list task's count equals its implementations list", (t) => {
    const listed = (surface) => (task) => task.surface === surface && Number.isInteger(task.expect?.exact_count) && Array.isArray(task.expect?.implementations);
    const [cardLane, card] = findTask(listed("cardinality"));
    const size = card.expect.implementations.length;
    assertRefused(t, (root) => editJson(root, `${cardLane}/bench/tasks.json`, (manifest) => {
        taskIn(manifest, card.id).expect.exact_count += 1;
    }), new RegExp(`^matrix: FAIL ${cardLane}:${escape(card.id)}: the key states a count of ${size + 1} but lists ${size} implementations`));

    const [implLane, impl] = findTask(listed("implementation"));
    const implSize = impl.expect.implementations.length;
    assertRefused(t, (root) => editJson(root, `${implLane}/bench/tasks.json`, (manifest) => {
        taskIn(manifest, impl.id).expect.implementations.pop();
    }), new RegExp(`^matrix: FAIL ${implLane}:${escape(impl.id)}: the key states a count of ${implSize} but lists ${implSize - 1} implementations`));

    const [splitLane, split] = findTask((task) => listed("multi-parent")(task) && Number.isInteger(task.expect.extends_count) && Number.isInteger(task.expect.implements_count));
    const { exact_count: exact, extends_count: extendsCount, implements_count: implementsCount } = split.expect;
    assertRefused(t, (root) => editJson(root, `${splitLane}/bench/tasks.json`, (manifest) => {
        taskIn(manifest, split.id).expect.extends_count += 1;
    }), new RegExp(`^matrix: FAIL ${splitLane}:${escape(split.id)}: exact_count ${exact} disagrees with extends_count \\+ implements_count ${extendsCount + implementsCount + 1}`));
});

const TARGET = "bench/conformance/src/crlf.txt";
const NESTED = "bench/conformance/src/.gitattributes";
const UNSET_LINE = `${TARGET} -text\n`;

test("guard: .gitattributes keeps crlf.txt -text, as the last line that sets text for it", (t) => {
    const normalised = /^matrix: FAIL \.gitattributes lets git normalise the line endings of bench\/conformance\/src\/crlf\.txt/;
    assertRefused(t, (root) => {
        const path = join(root, ".gitattributes");
        const text = readFileSync(path, "utf8");
        assert.ok(text.includes("bench/conformance/src/crlf.txt -text\n"));
        writeFileSync(path, text.replace("bench/conformance/src/crlf.txt -text\n", ""));
    }, normalised);
    assertRefused(t, (root) => appendText(root, ".gitattributes", "*.txt text\n"), /\(git check-attr says text: set\)/);
    assertRefused(t, (root) => appendText(root, ".gitattributes", "bench/** text eol=lf\n"), /\(git check-attr says text: set\)/);
    assertRefused(t, (root) => rmSync(join(root, ".gitattributes")), /^matrix: FAIL \.gitattributes is missing/);

    // Lines that do not match the file, or that do not set text, leave it alone.
    const root = scratch(t);
    appendText(root, ".gitattributes", "*.md text\nbench/conformance/src/*.txt diff=text\n/crlf.txt text\n");
    const result = run(root, "--write", "--matrix-only");
    assert.equal(result.status, 0, result.stderr);
});

test("guard: git reads the .gitattributes files of the copy: a double star matching no directory, a nested file, a comment on a line", (t) => {
    const verdict = (value) => new RegExp(`^matrix: FAIL \\.gitattributes lets git normalise the line endings of ${escape(TARGET)} \\(git check-attr says text: ${value}\\)`);
    const swapUnsetLine = (line) => (root) => {
        const path = join(root, ".gitattributes");
        writeFileSync(path, readFileSync(path, "utf8").replace(UNSET_LINE, line));
    };
    // The copy is a plain directory, as a `git archive` extract is: git still answers.
    assertRefused(t, (root) => appendText(root, ".gitattributes", "bench/conformance/src/**/crlf.txt text\n"), verdict("set"));
    assertRefused(t, (root) => writeFileSync(join(root, NESTED), "crlf.txt text\n"), verdict("set"));
    // The two lines the PR #246 reviews showed a hand-written reader passing and git refusing.
    assertRefused(t, swapUnsetLine("bench/**\\/conformance/src/crlf.txt -text\n"), verdict("auto"));
    assertRefused(t, swapUnsetLine(`${TARGET} -text # keep the CRLF bytes\n`), verdict("auto"));
    // Only `unset` passes: with the `-text` line gone git says `auto` (the `* text=auto` line), and
    // with no line left for the file it says `unspecified`.
    assertRefused(t, swapUnsetLine(""), verdict("auto"));
    assertRefused(t, (root) => writeFileSync(join(root, ".gitattributes"), "*.md diff=markdown\n"), verdict("unspecified"));
    const result = run(scratch(t), "--write", "--matrix-only");
    assert.equal(result.status, 0, result.stderr);
});

// m8 and m3 of the PR #236 delta review, (b) of the PR #246 bounce 2: a copy unpacked inside another
// work tree is judged by its own files. The outer repository would change the answer if it were
// asked: its $GIT_DIR/info/attributes (the strongest source of attributes there is) sets `text` for
// every path, which no .gitattributes of the copy can undo.
test("guard: a copy unpacked inside another git work tree is judged by its own files, not by that repository's", (t) => {
    const outer = mkdtempSync(join(tmpdir(), "check-matrix-outer-"));
    t.after(() => rmSync(outer, { recursive: true, force: true }));
    git(outer, "init", "-q");
    writeFileSync(join(outer, ".gitattributes"), "* text eol=crlf\n");
    mkdirSync(join(outer, ".git", "info"), { recursive: true });
    writeFileSync(join(outer, ".git", "info", "attributes"), "* text\n");

    // The outer repository tracks none of the copy's files, and sets text for them all: the copy still passes.
    const root = scratch(t, outer);
    assert.equal(git(root, "check-attr", "text", "--", TARGET).trim().endsWith(": text: set"), true, "the outer repository would refuse the file");
    const result = run(root, "--write", "--matrix-only");
    assert.equal(result.status, 0, result.stderr);

    // And what refuses it is the copy's own file.
    const nested = scratch(t, outer);
    writeFileSync(join(nested, NESTED), "crlf.txt -text\n");
    assert.equal(run(nested, "--write", "--matrix-only").status, 0, "a nested file that unsets text is no refusal");
    writeFileSync(join(nested, NESTED), "crlf.txt text\n");
    const refused = run(nested, "--write", "--matrix-only");
    assert.equal(refused.status, 1);
    assert.match(refused.stderr, /^matrix: FAIL \.gitattributes lets git normalise the line endings of bench\/conformance\/src\/crlf\.txt \(git check-attr says text: set\)/);
});

test("guard: an exported GIT_DIR, GIT_WORK_TREE and GIT_INDEX_FILE (a hook's environment) change nothing", (t) => {
    const foreign = mkdtempSync(join(tmpdir(), "check-matrix-foreign-"));
    t.after(() => rmSync(foreign, { recursive: true, force: true }));
    git(foreign, "init", "-q");
    writeFileSync(join(foreign, "keep.txt"), "keep\n");
    git(foreign, "add", "keep.txt");
    // An untracked file: a `git add -A` that follows the exported GIT_DIR / GIT_WORK_TREE would stage it.
    writeFileSync(join(foreign, "untracked.txt"), "untracked\n");
    const foreignConfig = readFileSync(join(foreign, ".git", "config"), "utf8");

    // Export them for the rest of this test, as git does for a hook: to this file's own git calls
    // and, through run(), to check-matrix.
    const exported = { GIT_DIR: join(foreign, ".git"), GIT_WORK_TREE: foreign, GIT_INDEX_FILE: join(foreign, ".git", "index") };
    const before = Object.fromEntries(Object.keys(exported).map((name) => [name, process.env[name]]));
    Object.assign(process.env, exported);
    t.after(() => {
        for (const [name, value] of Object.entries(before)) {
            if (value === undefined) {
                delete process.env[name];
            } else {
                process.env[name] = value;
            }
        }
    });

    // One path for every copy: git is asked about the copy, never about the exported repository, a
    // copy that is a work tree of its own included.
    const plain = run(scratch(t), "--write", "--matrix-only");
    assert.equal(plain.status, 0, plain.stderr);
    const own = scratch(t);
    gitInit(own);
    const ownResult = run(own, "--write", "--matrix-only");
    assert.equal(ownResult.status, 0, ownResult.stderr);
    const setNested = (copy) => writeFileSync(join(copy, NESTED), "crlf.txt text\n");
    assertRefused(t, setNested, /\(git check-attr says text: set\)/);
    assertRefused(t, (copy) => {
        gitInit(copy);
        setNested(copy);
    }, /\(git check-attr says text: set\)/);

    // Neither this file's `git init` / `git add -A` nor check-matrix wrote to the exported repository.
    assert.equal(git(foreign, "ls-files"), "keep.txt\n");
    assert.equal(readFileSync(join(foreign, ".git", "config"), "utf8"), foreignConfig);
});

// (d) of the PR #246 bounce 2: the user's attributes file ($XDG_CONFIG_HOME/git/attributes) is not read.
// The copy's own lines leave `text` unspecified for the file, so nothing of the repository masks it:
// a user file that unsets it is what would make the guard pass.
test("guard: a user attributes file that unsets text for the file is ignored", (t) => {
    const xdg = mkdtempSync(join(tmpdir(), "check-matrix-xdg-"));
    t.after(() => rmSync(xdg, { recursive: true, force: true }));
    mkdirSync(join(xdg, "git"));
    writeFileSync(join(xdg, "git", "attributes"), `${TARGET} -text\n`);

    const repository = scratch(t);
    writeFileSync(join(repository, ".gitattributes"), "*.md diff=markdown\n");
    gitInit(repository);
    // The probe path is sound: a git that does read the user file says `unset`.
    const readsUserFile = spawnSync("git", ["check-attr", "text", "--", TARGET], {
        cwd: repository, encoding: "utf8", env: hermeticEnv({ XDG_CONFIG_HOME: xdg }),
    });
    assert.match(readsUserFile.stdout, /: text: unset\s*$/);

    const root = scratch(t);
    writeFileSync(join(root, ".gitattributes"), "*.md diff=markdown\n");
    const result = runWith(root, { XDG_CONFIG_HOME: xdg }, "--write", "--matrix-only");
    assert.equal(result.status, 1, `not refused: ${lastLine(result.stdout)}`);
    assert.match(result.stderr, /^matrix: FAIL \.gitattributes lets git normalise the line endings of bench\/conformance\/src\/crlf\.txt \(git check-attr says text: unspecified\)/);
});

// I-1, m-1, m-2 and m-3 of the PR #246 round 3 review: what the caller's environment can still say to
// the git of the attribute question. A template makes `git init` seed the scratch git directory
// (its info/attributes outranks every .gitattributes); configuration carried in the environment
// (attr.tree, GIT_ATTR_SOURCE) changes what check-attr reads; a relative TMPDIR is read against two
// working directories.
const EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";

test("guard: a git template the caller names (GIT_TEMPLATE_DIR, init.templateDir through the environment) does not seed the git directory the guard asks", (t) => {
    const template = mkdtempSync(join(tmpdir(), "check-matrix-template-"));
    t.after(() => rmSync(template, { recursive: true, force: true }));
    mkdirSync(join(template, "info"));
    writeFileSync(join(template, "info", "attributes"), "* -text\n");
    const refusedWith = (env, label) => {
        const root = scratch(t);
        writeFileSync(join(root, NESTED), "crlf.txt text\n");
        const result = runWith(root, env, "--write", "--matrix-only");
        assert.equal(result.status, 1, `${label}: not refused: ${lastLine(result.stdout)}`);
        assert.match(result.stderr, /^matrix: FAIL \.gitattributes lets git normalise the line endings of bench\/conformance\/src\/crlf\.txt \(git check-attr says text: set\)/, label);
    };
    refusedWith({ GIT_TEMPLATE_DIR: template }, "GIT_TEMPLATE_DIR");
    refusedWith({ GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "init.templateDir", GIT_CONFIG_VALUE_0: template }, "GIT_CONFIG_COUNT");
    refusedWith({ GIT_CONFIG_PARAMETERS: `'init.templatedir=${template}'` }, "GIT_CONFIG_PARAMETERS");
});

// `git init --template=` itself: a git whose DEFAULT template holds an info/attributes (a shim that
// puts the template back into the environment after check-matrix cleaned it) must not seed the
// scratch git directory, whatever the environment says.
test("guard: a template a git brings of its own (not through the environment) does not seed the git directory the guard asks", (t) => {
    if (process.platform === "win32") {
        return;
    }
    const template = mkdtempSync(join(tmpdir(), "check-matrix-template-"));
    t.after(() => rmSync(template, { recursive: true, force: true }));
    mkdirSync(join(template, "info"));
    writeFileSync(join(template, "info", "attributes"), "* -text\n");
    const realGit = spawnSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).stdout.trim();
    const shimDir = mkdtempSync(join(tmpdir(), "check-matrix-shim-"));
    t.after(() => rmSync(shimDir, { recursive: true, force: true }));
    writeFileSync(join(shimDir, "git"), `#!/bin/sh\nGIT_TEMPLATE_DIR='${template}' exec '${realGit}' "$@"\n`);
    chmodSync(join(shimDir, "git"), 0o755);
    const root = scratch(t);
    writeFileSync(join(root, NESTED), "crlf.txt text\n");
    const result = runWith(root, { PATH: `${shimDir}:${process.env.PATH}` }, "--write", "--matrix-only");
    assert.equal(result.status, 1, `not refused: ${lastLine(result.stdout)}`);
    assert.match(result.stderr, /\(git check-attr says text: set\)/);
});

test("guard: configuration the environment carries (GIT_ATTR_SOURCE, attr.tree) does not change the verdict on the committed file", (t) => {
    const passes = (env, label) => {
        const result = runWith(scratch(t), env, "--write", "--matrix-only");
        assert.equal(result.status, 0, `${label}: ${result.stderr}`);
    };
    passes({ GIT_ATTR_SOURCE: EMPTY_TREE }, "GIT_ATTR_SOURCE");
    passes({ GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "attr.tree", GIT_CONFIG_VALUE_0: EMPTY_TREE }, "attr.tree through GIT_CONFIG_COUNT");
    passes({ GIT_CONFIG_PARAMETERS: `'attr.tree=${EMPTY_TREE}'` }, "attr.tree through GIT_CONFIG_PARAMETERS");
});

test("guard: the user's git configuration (GIT_CONFIG_GLOBAL) is not read by the attribute question", (t) => {
    const dir = mkdtempSync(join(tmpdir(), "check-matrix-config-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const config = join(dir, "gitconfig");
    writeFileSync(config, `[attr]\n\ttree = ${EMPTY_TREE}\n`);
    const result = runWith(scratch(t), { GIT_CONFIG_GLOBAL: config }, "--write", "--matrix-only");
    assert.equal(result.status, 0, result.stderr);
});

// m4-2 of the PR #246 round 4 review: the script sets GIT_CONFIG_NOSYSTEM itself. runWith puts the
// caller's variables after HERMETIC_GIT, so this run hands the script a git that reads the system
// configuration (GIT_CONFIG_NOSYSTEM=0) and names a system file that sets attr.tree; the script's
// own setting is the only thing between that file and check-attr. (GIT_ATTR_NOSYSTEM stays declared,
// not pinned: where the system attributes file lives is fixed when git is built.)
test("guard: the system git configuration (GIT_CONFIG_SYSTEM, with GIT_CONFIG_NOSYSTEM=0 in the caller's environment) is not read by the attribute question", (t) => {
    const dir = mkdtempSync(join(tmpdir(), "check-matrix-system-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const config = join(dir, "system-gitconfig");
    writeFileSync(config, `[attr]\n\ttree = ${EMPTY_TREE}\n`);
    const result = runWith(scratch(t), { GIT_CONFIG_NOSYSTEM: "0", GIT_CONFIG_SYSTEM: config }, "--write", "--matrix-only");
    assert.equal(result.status, 0, result.stderr);
});

// m4-3: a caller's git trace sent to stdout lands after the answer line of check-attr; it must not
// make a good tree refused, and must not make a bad one pass.
test("guard: a caller's GIT_TRACE2, GIT_TRACE2_EVENT or GIT_TRACE2_PERF sent to stdout changes no verdict", (t) => {
    for (const name of ["GIT_TRACE2", "GIT_TRACE2_EVENT", "GIT_TRACE2_PERF"]) {
        const good = runWith(scratch(t), { [name]: "/dev/stdout" }, "--write", "--matrix-only");
        assert.equal(good.status, 0, `${name}, good copy: ${good.stderr}`);
        const root = scratch(t);
        writeFileSync(join(root, NESTED), "crlf.txt text\n");
        const bad = runWith(root, { [name]: "/dev/stdout" }, "--write", "--matrix-only");
        assert.equal(bad.status, 1, `${name}, bad copy: not refused: ${lastLine(bad.stdout)}`);
        assert.match(bad.stderr, /\(git check-attr says text: set\)/, name);
    }
});

// m4-5: Windows environment names are case-insensitive, so the two filters match any case. On POSIX
// git itself ignores a mixed-case name, so no verdict shows that it was dropped: a `git` on PATH
// that records the environment it was started with is the witness.
test("guard: a mixed-case name of GIT_LOCATING_ENV or CONFIG_CARRIERS reaches no git the guard starts for the attribute question", (t) => {
    if (process.platform === "win32") {
        return;
    }
    const realGit = spawnSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).stdout.trim();
    const dir = mkdtempSync(join(tmpdir(), "check-matrix-shim-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const record = join(dir, "record");
    writeFileSync(join(dir, "git"), `#!/bin/sh\nprintf '@@CALL %s\\n' "$*" >> '${record}'\nenv >> '${record}'\nexec '${realGit}' "$@"\n`);
    chmodSync(join(dir, "git"), 0o755);
    const result = runWith(scratch(t), { PATH: `${dir}:${process.env.PATH}`, Git_Template_Dir: "/nonexistent-template", Git_Dir: "/nonexistent-git-dir", Git_Config_Count: "0" }, "--write", "--matrix-only");
    assert.equal(result.status, 0, result.stderr);
    const calls = readFileSync(record, "utf8").split("@@CALL ").slice(1).map((call) => ({ argv: call.split("\n")[0], env: call.split("\n").slice(1) }));
    const attribute = calls.filter((call) => /\binit\b|\bcheck-attr\b/.test(call.argv));
    const others = calls.filter((call) => !attribute.includes(call));
    assert.ok(attribute.length >= 3, `init and two check-attr calls were recorded, saw ${attribute.map((call) => call.argv).join(" | ")}`);
    // The witness is sound: the git calls that are not the attribute question do see the caller's variable.
    assert.ok(others.some((call) => call.env.includes("Git_Template_Dir=/nonexistent-template")), "the shim records the caller's mixed-case variable");
    for (const call of calls) {
        assert.ok(!call.env.some((line) => /^git_dir=/i.test(line)), `GIT_LOCATING_ENV reached: ${call.argv}`);
    }
    for (const call of attribute) {
        assert.ok(!call.env.some((line) => /^git_template_dir=|^git_config_count=/i.test(line)), `CONFIG_CARRIERS reached: ${call.argv}`);
    }
});

// m4-1 and m4-4 of the same review: two comments of check-matrix.mjs said more than is true.
test("guard: the comments on GIT_LOCATING_ENV and crlfAttributesProblem say only what is true", () => {
    const listed = spawnSync("git", ["rev-parse", "--local-env-vars"], { encoding: "utf8", env: hermeticEnv() }).stdout.split(/\s+/).filter(Boolean);
    assert.ok(listed.includes("GIT_DIR"), "the probe reads git's list");
    if (SCRIPT.includes("a subset of `git rev-parse --local-env-vars`")) {
        assert.deepEqual(GIT_LOCATING_ENV.filter((name) => !listed.includes(name)), [], "a subset claims every name is in git's list");
    }
    // With TMPDIR inside the tree (test above) the scratch directory is made there, then removed.
    assert.ok(!SCRIPT.includes("Nothing is written into the checked tree"), "the scratch directory can be inside the tree");
    assert.ok(SCRIPT.includes("leaves nothing in the checked tree"));
});

test("guard: a relative TMPDIR gives the right verdict and leaves nothing in the tree", (t) => {
    for (const nested of [undefined, "crlf.txt text\n"]) {
        const root = scratch(t);
        if (nested !== undefined) {
            writeFileSync(join(root, NESTED), nested);
        }
        const files = readdirSync(root, { recursive: true }).sort();
        const result = runWith(root, { TMPDIR: "." }, "--write", "--matrix-only");
        assert.equal(result.status, nested === undefined ? 0 : 1, result.stderr);
        assert.deepEqual(readdirSync(root, { recursive: true }).sort(), files, "nothing is left in the tree");
    }
});

// (e) of the PR #246 bounce 2, and requirement 2: the guard fails closed, and leaves nothing behind.
// A `git` that is missing, exits non-zero or prints nothing readable is a refusal that says so; the
// temporary directory (TMPDIR of the run) is empty after every kind of run, and the copy is unchanged.
test("guard: when git cannot answer the run is refused by name, and nothing is left behind or written into the tree", (t) => {
    const listing = (dir) => readdirSync(dir, { recursive: true }).sort();
    const tempDir = () => {
        const dir = mkdtempSync(join(tmpdir(), "check-matrix-tmp-"));
        t.after(() => rmSync(dir, { recursive: true, force: true }));
        return dir;
    };
    const shim = (body) => {
        const dir = tempDir();
        const path = join(dir, "git");
        writeFileSync(path, `#!/bin/sh\n${body}\n`);
        chmodSync(path, 0o755);
        return dir;
    };
    const refusedBy = (env, pattern, label) => {
        const root = scratch(t);
        const temp = tempDir();
        const files = listing(root);
        const result = runWith(root, { ...env, TMPDIR: temp }, "--write", "--matrix-only");
        assert.equal(result.status, 1, `${label}: not refused: ${lastLine(result.stdout)}`);
        assert.match(result.stderr, pattern, label);
        assert.deepEqual(listing(temp), [], `${label}: the temporary directory is removed`);
        assert.deepEqual(listing(root), files, `${label}: nothing is written into the checked tree`);
    };
    // (e) git not on PATH.
    refusedBy({ PATH: tempDir() }, /^matrix: FAIL \.gitattributes cannot be checked: git could not be run for init \(.*ENOENT.*\); the check asks git \(on PATH\)/, "git not on PATH");
    if (process.platform === "win32") {
        return;
    }
    refusedBy({ PATH: shim("exit 3") }, /^matrix: FAIL \.gitattributes cannot be checked: git exited 3 for init/, "git exits non-zero at init");
    refusedBy({ PATH: shim('case "$*" in *check-attr*) echo "no answer here" >&2; exit 4;; esac; exit 0') }, /cannot be checked: git exited 4 for check-attr with core\.ignorecase=false: no answer here/, "git exits non-zero at check-attr");
    refusedBy({ PATH: shim("exit 0") }, /cannot be checked: git printed no answer it can read for check-attr with core\.ignorecase=false/, "git prints nothing");
    refusedBy({ PATH: shim('case "$*" in *check-attr*) echo "bench: text: set up" ;; esac; exit 0') }, /cannot be checked: git printed no answer it can read for check-attr with core\.ignorecase=false/, "git prints something else");
    // A run git answers leaves the temporary directory empty too, refusal or pass.
    for (const nested of [undefined, "crlf.txt text\n"]) {
        const root = scratch(t);
        const temp = tempDir();
        if (nested !== undefined) {
            writeFileSync(join(root, NESTED), nested);
        }
        const files = listing(root);
        const result = runWith(root, { TMPDIR: temp }, "--write", "--matrix-only");
        assert.equal(result.status, nested === undefined ? 0 : 1, result.stderr);
        assert.deepEqual(listing(temp), [], "the temporary directory is removed");
        assert.deepEqual(listing(root), files, "nothing is written into the checked tree");
    }
});

// m6 of the PR #236 delta review, as the PR #246 bounce 2 ruled it: git answers every run, so there is
// no parser to compare. Each row below is put to git itself (a real repository made of the copy,
// core.ignorecase false and then true) and to check-matrix (a plain copy, no repository): the row states
// what git answers, so the table pins git, and check-matrix must pass the file exactly when git says
// `unset` under BOTH settings. A handful of rows, one per kind of difference the reviews found.
test("guard: .gitattributes is judged as git reads it, under both settings of core.ignorecase", (t) => {
    const committed = readFileSync(join(REPO_ROOT, ".gitattributes"), "utf8");
    assert.ok(committed.endsWith("\n") && committed.includes(UNSET_LINE));
    const swap = (line) => (text) => text.replace(UNSET_LINE, line);
    const U = "unset";
    const N = "normalised";
    // [what the row shows, lines appended to the top-level file (or a function of it), a nested
    //  file's content, git's answer with core.ignorecase false and true]
    const rows = [
        ["the committed file", "", undefined, [U, U]],
        ["a pattern without a slash", "*.txt text\n", undefined, [N, N]],
        ["a pattern anchored at the top does not reach the file", "/crlf.txt text\n", undefined, [U, U]],
        ["a nested file wins over the top-level one", "", "crlf.txt text\n", [N, N]],
        ["a negated range", "crlf.[!a-s]xt text\n", undefined, [N, N]],
        ["an unknown POSIX class matches nothing", "crlf.tx[[:letter:]t] text\n", undefined, [U, U]],
        ["a double-quoted pattern with an octal escape", '"bench/conformance/src/crlf\\056txt" text\n', undefined, [N, N]],
        ["a macro", "[attr]mine text\ncrlf.txt mine\n", undefined, [N, N]],
        ["a double-quoted macro definition (M3 of the PR #246 review)", (text) => swap(`${TARGET} keep\n`)(text) + '"[attr]keep" -text\n', undefined, [U, U]],
        ["binary after text", "crlf.txt text\ncrlf.txt binary\n", undefined, [U, U]],
        ["the later attribute of one line wins", "crlf.txt text -text\n", undefined, [U, U]],
        ["text=auto is not unset", `${TARGET} text=auto\n`, undefined, [N, N]],
        // A line git drops whole: it holds an attribute name git cannot take (I1 of the PR #246 review).
        ["the unsetting line with a trailing # comment", swap(`${TARGET} -text # keep the CRLF bytes\n`), undefined, [N, N]],
        ["the unsetting line with eol:crlf", swap(`${TARGET} -text eol:crlf\n`), undefined, [N, N]],
        // A double star: `**/` takes zero directories, `**\/` one or more, a run of three stars is read as two.
        ["**\\/ at the start", "**\\/crlf.txt text\n", undefined, [N, N]],
        ["**\\/ with no directory between (I-A of the PR #246 delta review)", swap("bench/**\\/conformance/src/crlf.txt -text\n"), undefined, [N, N]],
        ["**/ with no directory between, the control", swap("bench/**/conformance/src/crlf.txt -text\n"), undefined, [U, U]],
        ["a run of three stars before a slash (m-C)", "***/crlf.txt text\n", undefined, [N, N]],
        // Whitespace git does not split on (m-D): a no-break space joins the pattern and its attribute.
        ["the unsetting line joined to its attribute by a no-break space", swap(`${TARGET} -text\n`), undefined, [N, N]],
        // Case: git's answer depends on core.ignorecase, and the file passes only when `unset` under both.
        ["a line that sets text, in another case", "CRLF.TXT text\n", undefined, [U, N]],
        ["[:upper:] is folded", "crlf.tx[[:upper:]] text\n", undefined, [U, N]],
        ["the only unsetting line, in another case", swap("bench/conformance/src/CRLF.TXT -text\n"), undefined, [N, U]],
        ["an escaped capital is not folded, so the unsetting line does not undo the setting one", "CRLF.TXT text\ncrlf.\\TXT -text\n", undefined, [U, N]],
        ["an escaped capital alone matches nothing", "crlf.\\TXT text\n", undefined, [U, U]],
    ];

    const plain = scratch(t);
    const repository = scratch(t);
    gitInit(repository);
    const gitSays = () => ["false", "true"].map((ignoreCase) => {
        git(repository, "config", "core.ignorecase", ignoreCase);
        return /: text: unset\s*$/.test(git(repository, "check-attr", "text", "--", TARGET)) ? U : N;
    });
    const checkMatrixSays = () => {
        const result = run(plain, "--write", "--matrix-only");
        if (result.status === 0) {
            return U;
        }
        assert.match(result.stderr, /^matrix: FAIL \.gitattributes lets git normalise the line endings of bench\/conformance\/src\/crlf\.txt /);
        return N;
    };
    for (const [label, top, nested, git_] of rows) {
        for (const root of [plain, repository]) {
            writeFileSync(join(root, ".gitattributes"), typeof top === "function" ? top(committed) : committed + top);
            if (nested === undefined) {
                rmSync(join(root, NESTED), { force: true });
            } else {
                writeFileSync(join(root, NESTED), nested);
            }
        }
        const asGit = gitSays();
        assert.deepEqual(asGit, git_, `${label}: git's answer (core.ignorecase false, true)`);
        assert.equal(checkMatrixSays(), asGit.every((state) => state === U) ? U : N, `${label}: check-matrix`);
    }
});

// bench/TOOL-SURFACE.md. The committed file passes (the tests above run on it); these tests write
// their own file of the same shape into the copy, built from the copy's lane files, so that the
// lanes filling in their rows never turns them red.
const SURFACE = "bench/TOOL-SURFACE.md";
const LANGUAGE = { php: "PHP", rust: "Rust", typescript: "TypeScript", javascript: "JavaScript", python: "Python", go: "Go" };
// SKYBOX_EXTRACTORS in bench/check-matrix.mjs, the R2 list of the pinned version.
const QUOTED = {
    Rust: ["Axum routes", "Reqwest HTTP"],
    PHP: ["Laravel routes", "Eloquent", "Guzzle", "Inertia (PHP side)", "Blade"],
    TypeScript: ["Express", "NestJS", "Hono", "Fastify", "Remix", "SvelteKit", "Nuxt", "Expo"],
    JavaScript: ["Express", "NestJS", "Hono", "Fastify", "Remix", "SvelteKit", "Nuxt", "Expo"],
    Python: ["FastAPI", "Flask", "Django", "SQLAlchemy", "Pydantic"],
    Go: ["net/http", "gorilla/mux", "chi", "gin", "echo", "fiber", "resty"],
};
// Ruling R3's classes as the "Classes" table of bench/TOOL-SURFACE.md states them (label, cell), and
// the class a coverage row therefore gives each extractor.
const CLASSES = [
    ["Route parser (E.1)", "Rust: Axum routes. PHP: Laravel routes. TypeScript and JavaScript: Express, NestJS, Hono, Fastify, Remix, SvelteKit, Nuxt, Expo. Python: FastAPI, Flask, Django. Go: net/http, gorilla/mux, chi, gin, echo, fiber"],
    ["ORM, schema or serialization (E.2)", "PHP: Eloquent. Python: SQLAlchemy, Pydantic"],
    ["Other", "Rust: Reqwest HTTP. PHP: Guzzle, Inertia (PHP side), Blade. Go: resty"],
];
const classOf = (extractor) => (["Eloquent", "SQLAlchemy", "Pydantic"].includes(extractor) ? "ORM, schema or serialization"
    : ["Reqwest HTTP", "Guzzle", "Inertia (PHP side)", "Blade", "resty"].includes(extractor) ? "other" : "route parser");
// README text a lane could write for a deliberate gap and for a server pin; appended to the copy's
// README by the tests that quote it.
const PYTHON_GAP = "SQLAlchemy is a deliberate gap: the lane has no database layer, only Flask.";
const GO_PIN = "The language server this lane's stack starts is gopls v0.24.0.";
const PIN = /(const SKYBOX_EXTRACTORS = \{\n    version: ")(\d+\.\d+\.\d+)"/;
const pinnedVersion = (root) => PIN.exec(readFileSync(join(root, "bench", "check-matrix.mjs"), "utf8"))[2];

/**
 * Write a TOOL-SURFACE.md into the copy: each lane's first extractor is scored by the lane's first
 * task, the others are not yet, each row carries its class of ruling R3, and no server is pinned. `edit` changes
 * the model before it is written. `quotedBefore` and a lane's `before` are lines put ahead of the
 * table of that section; a lane's `extra` are lines put after it.
 */
function writeSurface(root, edit = () => {}) {
    const model = {
        versionLines: [`Pinned version: \`${pinnedVersion(root)}\``],
        command: `npm pack @skylence-ai/skybox@${pinnedVersion(root)}`,
        quoted: structuredClone(QUOTED),
        quotedBefore: [],
        classes: structuredClone(CLASSES),
        classesBefore: [],
        lanes: Object.fromEntries(LANES.map((lane) => {
            const first = readJson(root, `${lane}/bench/tasks.json`).tasks[0].id;
            const rows = QUOTED[LANGUAGE[lane]].map((extractor, index) => index === 0
                ? { extractor, klass: classOf(extractor), scoredBy: `\`${first}\``, gap: "", notYet: "" }
                : { extractor, klass: classOf(extractor), scoredBy: "", gap: "", notYet: "not yet" });
            return [lane, { rows, servers: ["not pinned yet"], before: [], extra: [] }];
        })),
        separator: "| --- | --- | --- | --- | --- |",
    };
    edit(model);
    const out = ["# Tool surface (test copy)", "", "## Scope (ruling R1)", "", ...model.versionLines, "", "## Framework extractors (ruling R2)", "",
        "```", model.command, "Pinned version: `0.0.1`", "```", "", ...model.quotedBefore,
        "| Language | Framework extractors |", "| --- | --- |",
        ...Object.entries(model.quoted).map(([language, list]) => `| ${language} | ${list.join(", ")} |`), "",
        "## Classes (ruling R3)", "", ...model.classesBefore, "| Class | Extractors | What it obliges the lane to carry |", "| --- | --- | --- |",
        ...model.classes.map(([label, cell]) => `| ${label} | ${cell} | (test copy) |`), "", "## Per-lane coverage", ""];
    for (const [lane, { rows, servers, before, extra }] of Object.entries(model.lanes)) {
        out.push(`### ${lane}`, "", ...before, "| Extractor | Class | Scored by (task ids) | Deliberate gap (README text) | Not yet |", model.separator);
        out.push(...rows.map((row) => `| ${row.extractor} | ${row.klass} | ${row.scoredBy} | ${row.gap} | ${row.notYet} |`), "");
        out.push(...extra, ...servers.map((server) => `Language server (E.5): ${server}`), "");
    }
    writeFileSync(join(root, SURFACE), `${out.join("\n")}\n`);
}
const row = (model, lane, extractor) => model.lanes[lane].rows.find((candidate) => candidate.extractor === extractor);
const setGap = (model, lane, extractor, gap) => Object.assign(row(model, lane, extractor), { scoredBy: "", gap, notYet: "" });

test("guard: TOOL-SURFACE.md of the checked shape passes, with a quoted gap and a quoted server pin", (t) => {
    const root = scratch(t);
    appendText(root, "python/README.md", `\n${PYTHON_GAP}\n`);
    appendText(root, "go/README.md", `\n${GO_PIN}\n`);
    writeSurface(root, (model) => {
        setGap(model, "python", "SQLAlchemy", `"${PYTHON_GAP}"`);
        model.lanes.go.servers = [`gopls v0.24.0; source "${GO_PIN}"`];
        // A second table in a section is not read, and aligned separators are separators.
        model.lanes.rust.extra = ["| Note | Text |", "| :--- | ---: |", "| a | b |", ""];
        model.separator = "| :--- | :---: | --- | --- | ---: |";
    });
    const result = run(root, "--write", "--matrix-only");
    assert.equal(result.status, 0, result.stderr);
});

// m7 of the PR #236 delta review: a notes table put ahead of the table the guard reads was read as
// that table ("go rows are [a]").
test("guard: the first table of a section is the one the guard reads there, or it is refused as another table", (t) => {
    const notes = ["| Note | Text |", "| --- | --- |", "| a | b |", ""];
    assertRefused(t, (root) => writeSurface(root, (model) => {
        model.lanes.go.before = notes;
    }), /^matrix: FAIL bench\/TOOL-SURFACE\.md: the first table under "go" must be the one whose header starts "Extractor \| Class" \(it starts "Note \| Text"\); put any other table after it$/m);
    assertRefused(t, (root) => writeSurface(root, (model) => {
        model.quotedBefore = notes;
    }), /^matrix: FAIL bench\/TOOL-SURFACE\.md: the first table under "Framework extractors \(ruling R2\)" must be the one whose header starts "Language \| Framework extractors" \(it starts "Note \| Text"\)/);
});

// Orchestrator ruling on relay 2121 (issue #223): a coverage row's Class cell was only checked for
// being one of the three classes, so a route parser relabelled `other` could take a deliberate gap.
// The class is read from the file's own "Classes (ruling R3)" table, the one source of it.
test("guard: a coverage row carries the class the Classes table (ruling R3) gives its extractor", (t) => {
    const relabelled = /^matrix: FAIL bench\/TOOL-SURFACE\.md: go chi: class "other", but the "Classes \(ruling R3\)" table of this file places chi under "route parser"$/m;
    assertRefused(t, (root) => writeSurface(root, (model) => {
        row(model, "go", "chi").klass = "other";
    }), relabelled);
    // The relabelled row with a gap quote that would pass for an `other` extractor: still refused.
    assertRefused(t, (root) => {
        const text = "chi is a deliberate gap: this lane routes with net/http only.";
        appendText(root, "go/README.md", `\n${text}\n`);
        writeSurface(root, (model) => {
            setGap(model, "go", "chi", `"${text}"`).klass = "other";
        });
    }, relabelled);
    assertRefused(t, (root) => writeSurface(root, (model) => {
        row(model, "python", "SQLAlchemy").klass = "other";
    }), /python SQLAlchemy: class "other", but the "Classes \(ruling R3\)" table of this file places SQLAlchemy under "ORM, schema or serialization"/);

    // The table itself: every extractor of the quoted list sits in exactly one class.
    const cell = (model, label) => model.classes.find(([name]) => name === label);
    assertRefused(t, (root) => writeSurface(root, (model) => {
        cell(model, "Route parser (E.1)")[1] = cell(model, "Route parser (E.1)")[1].replace("chi, ", "");
    }), /^matrix: FAIL bench\/TOOL-SURFACE\.md: the "Classes \(ruling R3\)" table places Go chi in no class; every extractor of the quoted list sits in exactly one class$/m);
    assertRefused(t, (root) => writeSurface(root, (model) => {
        cell(model, "Other")[1] += ", chi";
    }), /the "Classes \(ruling R3\)" table places Go chi in 2 classes \(route parser; other\)/);
    assertRefused(t, (root) => writeSurface(root, (model) => {
        model.classes = [];
    }), /the "Classes \(ruling R3\)" table places PHP Laravel routes in no class/);
    assertRefused(t, (root) => writeSurface(root, (model) => {
        model.classes.push(["Client", "Go: resty"]);
    }), /the "Classes \(ruling R3\)" table has a class "Client" that is not one of: route parser; ORM, schema or serialization; other/);
    assertRefused(t, (root) => writeSurface(root, (model) => {
        model.classesBefore = ["| Note | Text |", "| --- | --- |", "| a | b |", ""];
    }), /the first table under "Classes \(ruling R3\)" must be the one whose header starts "Class \| Extractors" \(it starts "Note \| Text"\)/);
});

test("guard: TOOL-SURFACE.md names only task ids its lanes have", (t) => {
    assertRefused(t, (root) => writeSurface(root, (model) => {
        model.lanes.rust.rows[0].scoredBy += ", `no-such-task-id`";
    }), /^matrix: FAIL bench\/TOOL-SURFACE\.md: rust Axum routes: task no-such-task-id is not in rust\/bench\/tasks\.json/);
    // The lane renames an id the table names: the rot this guard exists for.
    const goFirst = readJson(REPO_ROOT, "go/bench/tasks.json").tasks[0].id;
    assertRefused(t, (root) => {
        writeSurface(root);
        editJson(root, "go/bench/tasks.json", (manifest) => {
            manifest.tasks[0].id = `${goFirst}-renamed`;
        });
    }, new RegExp(`^matrix: FAIL bench/TOOL-SURFACE\\.md: go net/http: task ${escape(goFirst)} is not in go/bench/tasks\\.json`));
    assertRefused(t, (root) => writeSurface(root, (model) => {
        model.lanes.python.rows[0].scoredBy = model.lanes.python.rows[0].scoredBy.replaceAll("`", "");
    }), /python FastAPI: Scored by must be backticked task ids/);
});

test("guard: TOOL-SURFACE.md rows and quoted list follow the pinned R2 list, one state each", (t) => {
    assertRefused(t, (root) => writeSurface(root, (model) => model.lanes.rust.rows.pop()),
        /^matrix: FAIL bench\/TOOL-SURFACE\.md: rust rows are \[Axum routes\], but the Rust list is \[Axum routes, Reqwest HTTP\]/);
    assertRefused(t, (root) => writeSurface(root, (model) => model.quoted.Go.push("httprouter")),
        /the quoted Go list is \[net\/http, .*, resty, httprouter\], but skybox 0\.9\.0 ships \[net\/http, .*, resty\]/);
    // Dropping an extractor from the quoted row and from the lane's rows together is still refused.
    assertRefused(t, (root) => writeSurface(root, (model) => {
        model.quoted.PHP = model.quoted.PHP.filter((extractor) => extractor !== "Guzzle");
        model.lanes.php.rows = model.lanes.php.rows.filter((candidate) => candidate.extractor !== "Guzzle");
    }), /the quoted PHP list is \[Laravel routes, Eloquent, Inertia \(PHP side\), Blade\], but skybox 0\.9\.0 ships/);
    assertRefused(t, (root) => writeSurface(root, (model) => {
        model.lanes.rust.rows[0].notYet = "not yet";
    }), /rust Axum routes: fill exactly one of Scored by, Deliberate gap and Not yet \(2 filled\)/);
    assertRefused(t, (root) => writeSurface(root, (model) => {
        row(model, "go", "chi").notYet = "";
    }), /go chi: fill exactly one of Scored by, Deliberate gap and Not yet \(0 filled\)/);
    assertRefused(t, (root) => writeSurface(root, (model) => {
        row(model, "go", "resty").notYet = "later";
    }), /go resty: the Not yet cell reads "later"/);
    assertRefused(t, (root) => writeSurface(root, (model) => {
        row(model, "rust", "Reqwest HTTP").klass = "client";
    }), /rust Reqwest HTTP: class "client" is not one of/);
    assertRefused(t, (root) => writeSurface(root, (model) => {
        delete model.lanes.typescript;
    }), /no coverage table for lane typescript/);
});

test("guard: a deliberate gap quotes README text that names the extractor, and a route parser cannot be one", (t) => {
    const gapRefused = /python SQLAlchemy: Deliberate gap must quote, in double quotes, python\/README\.md text of 5 or more words that names SQLAlchemy/;
    const withGapText = (cell) => (root) => {
        appendText(root, "python/README.md", `\n${PYTHON_GAP}\n`);
        writeSurface(root, (model) => setGap(model, "python", "SQLAlchemy", cell));
    };
    assertRefused(t, withGapText('"a"'), gapRefused); // byte-present in any README
    assertRefused(t, withGapText('"the lane has no database layer, only Flask."'), gapRefused); // README text, no name
    assertRefused(t, withGapText('"SQLAlchemy is a deliberate"'), gapRefused); // names it, four words
    assertRefused(t, withGapText('"SQLAlchemy is not used by this lane"'), gapRefused); // not README text
    assertRefused(t, withGapText(PYTHON_GAP), gapRefused); // not double-quoted
    assertRefused(t, (root) => {
        appendText(root, "python/README.md", `\n${PYTHON_GAP}\n`);
        writeSurface(root, (model) => setGap(model, "python", "FastAPI", `"${PYTHON_GAP}"`));
    }, /python FastAPI: a route parser cannot be a deliberate gap/);
});

// m2 of the PR #236 delta review: the name used to match as a substring ("restyled" for resty), and
// nothing required the text to speak of a gap.
test("guard: a deliberate gap names the extractor as a whole word and says it is a gap", (t) => {
    const gap = (lane, extractor, text) => (root) => {
        appendText(root, `${lane}/README.md`, `\n${text}\n`);
        writeSurface(root, (model) => setGap(model, lane, extractor, `"${text}"`));
    };
    const refused = (lane, extractor, name) => new RegExp(`^matrix: FAIL bench/TOOL-SURFACE\\.md: ${lane} ${escape(extractor)}: Deliberate gap must quote, in double quotes, ${lane}/README\\.md text of 5 or more words that names ${name} as a deliberate gap`);
    // "restyled" holds the letters of resty; it does not name it.
    assertRefused(t, gap("go", "resty", "The gap in the tables below was restyled in the last pass."), refused("go", "resty", "resty"));
    // Naming the extractor is not declaring a gap.
    assertRefused(t, gap("rust", "Reqwest HTTP", "Reqwest is what every outbound call in this lane uses."), refused("rust", "Reqwest HTTP", "Reqwest"));
    assertRefused(t, gap("rust", "Reqwest HTTP", "Reqwest closes the stopgap other clients leave in this lane."), refused("rust", "Reqwest HTTP", "Reqwest"));
    assertRefused(t, gap("rust", "Reqwest HTTP", "Reqwest keeps this lane gapless across every outbound call."), refused("rust", "Reqwest HTTP", "Reqwest"));
    // m4 of the PR #246 review (M4): a hyphen joins words, so "stop-gap" is no statement of a gap.
    assertRefused(t, gap("rust", "Reqwest HTTP", "Reqwest is the stop-gap client every outbound call in this lane uses."), refused("rust", "Reqwest HTTP", "Reqwest"));
    // m-A of the PR #246 delta review: the hyphen is no boundary at either end of a name (go-resty is a module path, not resty) or of the word.
    assertRefused(t, gap("go", "resty", "go-resty is a deliberate gap: this lane makes no outgoing call"), refused("go", "resty", "resty"));
    assertRefused(t, gap("rust", "Reqwest HTTP", "Reqwest is gap-free: every outbound call in this lane goes through it."), refused("rust", "Reqwest HTTP", "Reqwest"));

    for (const [lane, extractor, text] of [
        ["python", "SQLAlchemy", "sqlalchemy is a deliberate gap: this lane has no database layer."], // any case
        ["rust", "Reqwest HTTP", "Reqwest is a deliberate gap: this lane makes no outbound call."], // the name without its generic tail
        ["php", "Inertia (PHP side)", "Inertia is a deliberate gap: it is not installed in this lane."],
        ["php", "Guzzle", "Guzzle and Inertia are deliberate GAPS of this lane."], // plural, any case
        ["go", "resty", "Deliberate gap (resty): the lane makes no outgoing call."], // punctuation around the name
    ]) {
        const root = scratch(t);
        gap(lane, extractor, text)(root);
        const result = run(root, "--write", "--matrix-only");
        assert.equal(result.status, 0, `${extractor}: ${result.stderr}`);
    }
});

test("guard: TOOL-SURFACE.md pins the version its list was read from, once, and quotes each pinned server", (t) => {
    assertRefused(t, (root) => writeSurface(root, (model) => {
        model.versionLines = ["Pinned version: `999.0.0`"];
    }), /^matrix: FAIL bench\/TOOL-SURFACE\.md: pinned version 999\.0\.0, but SKYBOX_EXTRACTORS in bench\/check-matrix\.mjs is the list of \d+\.\d+\.\d+;/);
    assertRefused(t, (root) => writeSurface(root, (model) => {
        model.versionLines = [model.versionLines[0].replaceAll("`", "")];
    }), /pinned version \(no "Pinned version: `x\.y\.z`" line\)/);
    assertRefused(t, (root) => writeSurface(root, (model) => {
        model.versionLines = [model.versionLines[0], "Pinned version: `0.8.0`"];
    }), /needs exactly one "Pinned version:" line outside a code block \(2 found\)/);
    // Only the copy inside the code block is left: that one does not count.
    assertRefused(t, (root) => writeSurface(root, (model) => {
        model.versionLines = [];
    }), /needs exactly one "Pinned version:" line outside a code block \(0 found\)/);
    // SKYBOX_EXTRACTORS is the list of ONE version: moving its pin alone is refused, and so is moving it
    // together with the file's Pinned version while the command still fetches the README of the old one.
    const movePin = (root) => {
        const script = join(root, "bench", "check-matrix.mjs");
        const [major, minor, patch] = pinnedVersion(root).split(".").map(Number);
        const next = `${major}.${minor}.${patch + 1}`;
        writeFileSync(script, readFileSync(script, "utf8").replace(PIN, (_, before) => `${before}${next}"`));
        assert.equal(pinnedVersion(root), next);
    };
    assertRefused(t, (root) => {
        writeSurface(root);
        movePin(root);
    }, /^matrix: FAIL bench\/TOOL-SURFACE\.md: pinned version \d+\.\d+\.\d+, but SKYBOX_EXTRACTORS in bench\/check-matrix\.mjs is the list of \d+\.\d+\.\d+;/);
    assertRefused(t, (root) => {
        const command = `npm pack @skylence-ai/skybox@${pinnedVersion(root)}`;
        movePin(root);
        writeSurface(root, (model) => {
            model.command = command;
        });
    }, /^matrix: FAIL bench\/TOOL-SURFACE\.md: needs one "npm pack @skylence-ai\/skybox@\d+\.\d+\.\d+" line, the command that prints the README of the pinned version \(found: \d+\.\d+\.\d+\)/);

    const pinRefused = /go language server: name the server with its version, then end the line with ; source "<go\/README\.md text of 5 or more words that names that server and pins that version>"/;
    const withPinText = (server) => (root) => {
        appendText(root, "go/README.md", `\n${GO_PIN}\n`);
        writeSurface(root, (model) => {
            model.lanes.go.servers = [server];
        });
    };
    assertRefused(t, withPinText("gopls v0.24.0"), pinRefused); // no source
    assertRefused(t, withPinText('gopls v0.24.0; source "a"'), pinRefused); // byte-present in any README
    assertRefused(t, withPinText('gopls v0.25.0; source "The language server this lane\'s stack starts is gopls"'), pinRefused); // source without the version
    assertRefused(t, withPinText(`gopls; source "${GO_PIN}"`), pinRefused); // the line names no version
    assertRefused(t, withPinText('gopls v0.24.0; source "a pin no go README line holds, 0.24.0"'), pinRefused); // not README text
    assertRefused(t, (root) => writeSurface(root, (model) => {
        model.lanes.php.servers = ["not pinned yet", "not pinned yet"];
    }), /the php section needs exactly one "Language server \(E\.5\): \.\.\." line \(2 found\)/);
    assertRefused(t, (root) => rmSync(join(root, SURFACE)), /^matrix: FAIL bench\/TOOL-SURFACE\.md is missing/);
});

// m1 of the PR #236 delta review: a version that a README sentence about ANOTHER tool pins used to
// pass as the server's pin.
test("guard: an E.5 source names the server as a whole word, in any case, besides every version", (t) => {
    const pinRefused = /^matrix: FAIL bench\/TOOL-SURFACE\.md: go language server: name the server with its version, .* that names that server and pins that version>"/;
    const pinned = (text, server) => (root) => {
        appendText(root, "go/README.md", `\n${text}\n`);
        writeSurface(root, (model) => {
            model.lanes.go.servers = [`${server}; source "${text}"`];
        });
    };
    // README text that pins another tool: the version is there, the server is not.
    assertRefused(t, pinned("This lane builds with the Go toolchain 1.23.4 and nothing newer.", "gopls 1.23.4"), pinRefused);
    // The name inside a longer word is not the name, whichever end the extra letter is on.
    assertRefused(t, pinned("The goplsx helper 0.24.0 is not the language server.", "gopls 0.24.0"), pinRefused);
    assertRefused(t, pinned("The xgopls helper 0.24.0 is not the language server.", "gopls 0.24.0"), pinRefused);
    // Every version the line names, not one of them.
    assertRefused(t, pinned(GO_PIN, "gopls v0.24.0 on go 1.23.4"), pinRefused);
    // An article in front does not stand in for the name: every word before the first version is needed.
    assertRefused(t, pinned("This lane builds with the Go toolchain 1.23.4 and nothing newer.", "the gopls server 1.23.4"), pinRefused);
    // A line that names no server at all, only a version.
    assertRefused(t, pinned(GO_PIN, "v0.24.0"), pinRefused);
    // The words before the first version are needed even when the line also backticks a name the text holds.
    assertRefused(t, pinned("Built with `go` 1.23.4; the linter pinned beside it is at 0.24.0 here.", "gopls 0.24.0 over `go` 1.23.4"), pinRefused);
    // A name the line backticks after its first version is needed too.
    const service = "the language service of `tsc-core` 9.8.7, started by `tsc-language-server` 9.9.9";
    assertRefused(t, pinned("the language service of `tsc-core` 9.8.7 and the bundler `packer` 9.9.9 in this lane", service), pinRefused);

    for (const [text, server] of [
        ["the language service of the pinned `tsc-core` 9.8.7, started by the devDependency `tsc-language-server` 9.9.9", service],
        ["Gopls v0.24.0 is the language server this lane's stack starts.", "gopls v0.24.0"],
        ["The stack starts `gopls` at v0.24.0, built with go 1.23.4.", "`gopls` v0.24.0 on go 1.23.4"],
        // Backticks and punctuation around a word of the line are not part of the name.
        ["The stack starts gopls at v0.24.0 in this lane.", "`gopls`, v0.24.0"],
    ]) {
        const root = scratch(t);
        pinned(text, server)(root);
        const result = run(root, "--write", "--matrix-only");
        assert.equal(result.status, 0, `${server}: ${result.stderr}`);
    }
});
