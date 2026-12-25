// make.mjs on a small made-up run: what the page and the JSON say is what the reports say, and a report
// of another version stops it.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

import { decode, encode } from "../data.mjs";
import { changesSince, collect } from "../make.mjs";
import { renderFull, renderPage } from "../page.mjs";

const RESULTS = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const VERSION = "0.0.2";
const RUN_KEYS = ["skybox-by-name", "skybox-by-place", "codebase-memory-mcp", "name-only", "language-server"];

// Four questions of one lane. Per run: the outcome of each, as [verdict, outcome].
const PASS = ["PASS", "right"];
const AMONG = ["FAIL", "among_others"];
const NOTHING = ["FAIL", "nothing"];
const CANNOT = ["UNSUPPORTED", "not_asked"];
const UNASKED = ["UNANSWERED", "not_asked"];
const UNSCORED = ["UNSCORABLE", "not_scored"];
const UNRESOLVED = ["UNRESOLVED", "not_scored"];
const TASKS = [
    { id: "def-a", surface: "definition", rule: "definition/target", class: "exact" },
    { id: "def-b", surface: "definition", rule: "definition/target", class: "exact" },
    { id: "refs-a", surface: "references", rule: "references/sites", class: "exact" },
    { id: "def-c", surface: "definition" },
];
const GO = {
    "skybox-go": { tool: "skybox", version: VERSION, protocol: ["raw", "anchored"], cells: [PASS, AMONG, ["FAIL", "some"], UNSCORED] },
    "skybox-place-go": { tool: "skybox", version: VERSION, protocol: ["place", "unstated"], cells: [NOTHING, PASS, UNASKED, UNSCORED], answers: { "def-a": { locations: [], note: "candidates: calls, two-types; 2 of them" } } },
    "cbm-go": { tool: "codebase-memory-mcp", version: "9.9.9", protocol: ["raw", "unstated"], cells: [AMONG, UNASKED, UNASKED, UNSCORED] },
    "name-only-go": { tool: "name-only", version: "1", protocol: ["raw", "unstated"], cells: [AMONG, PASS, CANNOT, UNSCORED] },
    "lsp-stock-go": { tool: "gopls", version: "1.2.3", protocol: ["position", "position"], cells: [PASS, PASS, PASS, UNSCORED] },
};

function report({ tool, version, protocol, cells }, lane = "go") {
    return {
        version: 1,
        tool: { name: tool, version },
        lane,
        scope: "lane",
        results: TASKS.map((task, index) => ({ ...task, protocol: protocol[task.surface === "definition" ? 0 : 1], verdict: cells[index][0], outcome: cells[index][1] })),
    };
}

/** A repository whose one commit holds the keys of those questions; `edit` changes them before it. */
function corpusOf(edit = () => {}) {
    const corpus = mkdtempSync(join(tmpdir(), "results-corpus-"));
    after(() => rmSync(corpus, { recursive: true, force: true }));
    const tasks = TASKS.map(({ id, surface }) => ({ id, surface, from: { file: "a.go", needle: id, symbol: "a" }, expect: { file: "b.go", needle: id } }));
    edit(tasks);
    mkdirSync(join(corpus, "go", "bench"), { recursive: true });
    writeFileSync(join(corpus, "go", "bench", "tasks.json"), JSON.stringify({ tasks }));
    const git = (...args) => {
        const { status, stdout, stderr } = spawnSync("git", ["-C", corpus, "-c", "user.name=test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false", ...args], { encoding: "utf8" });
        assert.equal(status, 0, stderr);
        return stdout.trim();
    };
    git("init", "-q");
    git("add", "go");
    git("commit", "-qm", "keys");
    return { corpus, commit: git("rev-parse", "HEAD") };
}
const CORPUS = corpusOf();
const COMMIT = CORPUS.commit;
const collected = (dir, corpus = CORPUS) => collect({ artifacts: dir, version: VERSION, run: "42", ...corpus });

/** A directory of made-up artifacts; `edit` changes the files, by path, before they are written. */
function artifacts(t, edit = () => {}) {
    const dir = mkdtempSync(join(tmpdir(), "results-test-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const files = Object.fromEntries(Object.entries(GO).map(([name, run]) => [`${name}/${name}.report.json`, report(run)]));
    for (const [name, { answers }] of Object.entries(GO)) {
        files[`${name}/${name}.json`] = { answers: answers ?? {} };
    }
    // As the skybox jobs leave it: the report of the baseline beside the one of the version under test.
    files["skybox-go/skybox-go.baseline.report.json"] = report({ ...GO["skybox-go"], version: "0.0.1", cells: [NOTHING, NOTHING, NOTHING, UNSCORED] });
    edit(files);
    for (const [path, value] of Object.entries(files)) {
        mkdirSync(dirname(join(dir, path)), { recursive: true });
        writeFileSync(join(dir, path), typeof value === "string" ? value : JSON.stringify(value));
    }
    return dir;
}

const make = (...args) => spawnSync(process.execPath, [join(RESULTS, "make.mjs"), ...args], { encoding: "utf8" });
const makeFrom = (dir, out) => make("--artifacts", dir, "--version", VERSION, "--run", "42", "--commit", COMMIT, "--corpus", CORPUS.corpus, "--out", out);
const rowsUnder = (page, heading) => page.slice(page.indexOf(`${heading}\n`)).split("\n").filter((line) => line.startsWith("| go |"));

test("the page and the JSON say what the reports say", (t) => {
    const dir = artifacts(t);
    const out = join(dir, "out");
    const result = makeFrom(dir, out);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(readdirSync(out).sort(), [`${VERSION}.json`, `${VERSION}.md`, "README.md"]);

    const committed = JSON.parse(readFileSync(join(out, `${VERSION}.json`), "utf8"));
    assert.deepEqual([committed.skybox, committed.run, committed.commit], [VERSION, "42", COMMIT]);
    assert.deepEqual(committed.sets.go.tools["language-server"], { name: "gopls", version: "1.2.3" });
    const { tasks } = decode(committed).sets.go;
    for (const [index, { id }] of TASKS.entries()) {
        for (const [position, [name, run]] of Object.entries(GO).entries()) {
            const cell = tasks[id][RUN_KEYS[position]];
            // The place run has no part in what its protocol does not ask.
            // Its one empty answer listed candidates, which only the answer file says.
            const expected = name !== "skybox-place-go" ? run.cells[index] : { "def-a": ["FAIL", "candidates"], "def-b": PASS, "def-c": UNSCORED }[id];
            assert.deepEqual(cell && [cell.verdict, cell.outcome], expected, `${id} ${name}`);
        }
    }

    const page = readFileSync(join(out, "README.md"), "utf8");
    assert.equal(rowsUnder(page, "### Told the name only")[0], "| go | 2 | 1 | 1 | 1 | 0 | 1 | 1 | 1 |");
    assert.ok(page.includes("| Set | Questions | skybox, by name: right | among others | codebase-memory-mcp: asked | right | among others | name matcher: right | among others |"));
    assert.equal(rowsUnder(page.slice(page.indexOf("### Every answer of skybox")), "By place:")[0], "| go | 1 | 1 |");
    assert.equal(rowsUnder(page, "### Told the place")[0], "| go | 2 | 1 | 0 | 2 | 0 |");
    assert.equal(rowsUnder(page, "### skybox by name")[0], "| go | 1 | 1 | 1 | 0 |");
    assert.equal(rowsUnder(page, "### skybox by place")[0], "| go | 0 | 1 | 0 | 0 |");
    assert.equal(rowsUnder(page, "## Who uses it, what implements it, who calls it, what does it say?")[0], "| go | 0 / 1 / 1 | - | - | - |");
    assert.equal(rowsUnder(page, "## The sets")[0], "| go | go | lane | 4 | 1 | no | gopls 1.2.3 |");
    assert.match(page, /\| No rule scores \|/);
    assert.match(page, /actions\/runs\/42\)/);
    const full = readFileSync(join(out, `${VERSION}.md`), "utf8");
    assert.ok(full.includes("| references | skybox | 1 | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 0 |"));
    assert.ok(!full.includes("| references | name matcher |"));
});

test("both pages are made again from the JSON alone", (t) => {
    const dir = artifacts(t);
    const [out, again] = ["out", "again"].map((name) => join(dir, name));
    assert.equal(makeFrom(dir, out).status, 0);
    assert.equal(make("--page", join(out, `${VERSION}.json`), "--out", again).status, 0);
    for (const name of ["README.md", `${VERSION}.md`]) {
        assert.equal(readFileSync(join(again, name), "utf8"), readFileSync(join(out, name), "utf8"));
    }
});

test("a report of the baseline mixed in is refused", (t) => {
    const mixed = artifacts(t, (files) => {
        files["skybox-go/skybox-go.report.json"] = files["skybox-go/skybox-go.baseline.report.json"];
    });
    const result = makeFrom(mixed, join(mixed, "out"));
    assert.equal(result.status, 2);
    assert.match(result.stderr, /^results: skybox-go: the report is of skybox 0\.0\.1, not of 0\.0\.2\n$/);
});

test("a report that cannot be used is refused, and names itself", (t) => {
    const refused = (edit) => {
        const dir = artifacts(t, edit);
        return collected(dir).problem;
    };
    assert.match(refused((files) => { delete files["cbm-go/cbm-go.report.json"].results[0].outcome; }), /^cbm-go: def-a has no known outcome/);
    assert.match(refused((files) => { files["cbm-go/cbm-go.report.json"].results.pop(); }), /^cbm-go: its tasks are not those of skybox-go$/);
    assert.match(refused((files) => { files["cbm-go/cbm-go.report.json"].lane = "php"; }), /^cbm-go: the report is for php, not for go$/);
    assert.match(refused((files) => { files["cbm-go/cbm-go.report.json"].tool.name = "skybox"; }), /^cbm-go: the report is of skybox, not of codebase-memory-mcp$/);
    assert.match(refused((files) => { for (const path of Object.keys(files)) { delete files[path]; } }), /^no score report in /);
    assert.match(collected(artifacts(t), { ...CORPUS, commit: "a".repeat(40) }).problem, /^go: cannot read go\/bench\/tasks\.json at a{40}/);
    assert.match(collected(artifacts(t), corpusOf((tasks) => tasks.pop())).problem, /^go: def-c has no key at /);
});

test("a run without a report is named on the page, and has a - in every table", (t) => {
    const without = (...names) => {
        const { doc } = collected(artifacts(t, (files) => {
            for (const name of names) {
                delete files[`${name}/${name}.report.json`];
            }
        }));
        for (const name of [...names, "real-skybox-gin"]) {
            assert.equal(doc.missing[name], "no report");
        }
        const page = renderPage({ ...doc, since: null });
        assert.match(page, new RegExp(`\\*\\*Not in this run:\\*\\* no report from .*\`${names[0]}\``));
        return { page, full: renderFull(doc) };
    };
    assert.equal(rowsUnder(without("cbm-go").page, "### Told the name only")[0], "| go | 2 | 1 | 1 | - | - | 1 | 1 |");

    const server = without("lsp-stock-go");
    assert.equal(rowsUnder(server.page, "### Told the place")[0], "| go | 2 | 1 | 0 | - | - |");
    assert.equal(rowsUnder(server.page, "### skybox by place")[0], "| go | - | - | 0 | 0 |");
    assert.deepEqual(rowsUnder(server.page, "## Who uses it, what implements it, who calls it, what does it say?").slice(0, 2), ["| go | 0 / - / 1 | - | - | - |", "| go | - | - | - | - |"]);
    assert.ok(server.full.includes(`| references | language server |${" - |".repeat(9)}`));

    const place = without("skybox-place-go", "lsp-stock-go").page;
    assert.equal(rowsUnder(place, "### Told the place")[0], "| go | 2 | - | - | - | - |");
    assert.ok(!place.slice(place.indexOf("By place:")).split("\n## ")[0].includes("0 in every set"));
});

test("a report that cannot be read is a missing one, named with its reason", (t) => {
    for (const [name, value, reason] of [
        ["cbm-go/cbm-go.report.json", "", "not valid JSON"],
        ["cbm-go/cbm-go.report.json", '{"version": 1, "results": [', "not valid JSON"],
        ["cbm-go/cbm-go.report.json", { version: 1 }, "no tool name"],
        ["skybox-place-go/skybox-place-go.json", "", "its answer file cannot be read"],
    ]) {
        const dir = artifacts(t, (files) => { files[name] = value; });
        const result = makeFrom(dir, join(dir, "out"));
        assert.equal(result.status, 0, result.stderr);
        const page = readFileSync(join(dir, "out", "README.md"), "utf8");
        const artifact = name.split("/")[0];
        assert.ok(page.includes(`\`${artifact}\` has a report that cannot be used (${reason})`), page.slice(0, 900));
    }
});

test("a run that is scored on fewer questions than the set has says so under the table", (t) => {
    const { doc } = collected(artifacts(t, (files) => {
        Object.assign(files["name-only-go/name-only-go.report.json"].results[1], { verdict: UNRESOLVED[0], outcome: UNRESOLVED[1] });
    }));
    const page = renderPage({ ...doc, since: null });
    assert.equal(rowsUnder(page, "### Told the name only")[0], "| go | 2 | 1 | 1 | 1 | 0 | 1 | 1 | 0 | 1 |");
    assert.match(page, /The name matcher is scored on 1 of the 2 questions of go/);
    assert.match(page, /go: the pair with the matcher is over 1 of the 2 questions/);
});

test("what changed since the version before is the outcome of the same question", (t) => {
    const { doc: after } = collected(artifacts(t));
    const before = structuredClone(after);
    before.skybox = "0.0.1";
    Object.assign(before.sets.go.tasks["def-a"]["skybox-by-name"], { verdict: "FAIL", outcome: "nothing" });
    before.sets.go.tasks["refs-a"].rule = "references/other";
    const since = changesSince(before, after);
    assert.deepEqual(since.changes, [{ run: "skybox-by-name", set: "go", id: "def-a", before: "nothing", after: "right" }]);
    assert.deepEqual(since.not_compared, { no_report: 0, changed: 1 });
    const page = renderPage({ ...after, since });
    assert.match(page, /^\| go \| `def-a` \| by name \| nothing \| right \|$/m);
    assert.match(page, / Not compared: 1 because the question/);
});

test("a corrected key is not a change of skybox", (t) => {
    const { doc: before } = collected(artifacts(t));
    // The same answer under a key that asks for another place: the outcome differs, the rule does not.
    const { doc: after } = collected(artifacts(t, (files) => {
        Object.assign(files["skybox-go/skybox-go.report.json"].results[0], { verdict: "FAIL", outcome: "elsewhere" });
    }), corpusOf((tasks) => { tasks[0].expect.needle = "another"; }));
    const since = changesSince({ ...before, skybox: "0.0.1" }, after);
    assert.deepEqual(since.changes, []);
    // Once by name and once by place.
    assert.deepEqual(since.not_compared, { no_report: 0, changed: 2 });
});

test("a version without a report is not compared, and the page says that this is why", (t) => {
    const { doc: whole } = collected(artifacts(t));
    const { doc: without } = collected(artifacts(t, (files) => { delete files["skybox-go/skybox-go.report.json"]; }));
    for (const [before, after] of [[whole, without], [without, whole]]) {
        const since = changesSince({ ...before, skybox: "0.0.1" }, after);
        assert.deepEqual(since.not_compared, { no_report: 4, changed: 0 });
        const page = renderPage({ ...after, since });
        assert.match(page, / Not compared: 4 because one of the two runs has no report for them\./);
        assert.ok(!page.includes("because the question"));
    }
});

test("the committed files: every JSON reads back whole, and README.md is the page of the latest", () => {
    const names = readdirSync(RESULTS).filter((name) => name.endsWith(".json"));
    const docs = names.map((name) => JSON.parse(readFileSync(join(RESULTS, name), "utf8")));
    for (const [index, doc] of docs.entries()) {
        assert.equal(`${doc.skybox}.json`, names[index]);
        assert.deepEqual(encode(decode(doc), doc.runs).committed, doc);
        assert.equal(readFileSync(join(RESULTS, `${doc.skybox}.md`), "utf8"), renderFull(decode(doc)));
    }
    const page = readFileSync(join(RESULTS, "README.md"), "utf8");
    const latest = docs.sort((left, right) => left.skybox.localeCompare(right.skybox, "en", { numeric: true })).at(-1);
    assert.equal(page, renderPage(decode(latest)));
    assert.ok(readFileSync(join(RESULTS, "..", "..", "README.md"), "utf8").includes(`of skybox ${latest.skybox}`));
});
