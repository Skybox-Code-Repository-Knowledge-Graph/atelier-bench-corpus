// make.mjs on a small made-up run: what the page and the JSON say is what the reports say, and a report
// of another version stops it.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { decode, encode } from "../data.mjs";
import { changesSince, collect } from "../make.mjs";
import { renderFull, renderPage } from "../page.mjs";

const RESULTS = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const VERSION = "0.0.2";
const COMMIT = "a".repeat(40);
const RUN_KEYS = ["skybox-by-name", "skybox-by-place", "codebase-memory-mcp", "name-only", "language-server"];

// Four questions of one lane. Per run: the outcome of each, as [verdict, outcome].
const PASS = ["PASS", "right"];
const AMONG = ["FAIL", "among_others"];
const NOTHING = ["FAIL", "nothing"];
const CANNOT = ["UNSUPPORTED", "not_asked"];
const UNASKED = ["UNANSWERED", "not_asked"];
const UNSCORED = ["UNSCORABLE", "not_scored"];
const TASKS = [
    { id: "def-a", surface: "definition", rule: "definition/target", class: "exact" },
    { id: "def-b", surface: "definition", rule: "definition/target", class: "exact" },
    { id: "refs-a", surface: "references", rule: "references/sites", class: "exact" },
    { id: "def-c", surface: "definition" },
];
const GO = {
    "skybox-go": { tool: "skybox", version: VERSION, protocol: ["raw", "anchored"], cells: [PASS, AMONG, ["FAIL", "some"], UNSCORED] },
    "skybox-place-go": { tool: "skybox", version: VERSION, protocol: ["place", "unstated"], cells: [NOTHING, PASS, UNASKED, UNSCORED] },
    "cbm-go": { tool: "codebase-memory-mcp", version: "9.9.9", protocol: ["raw", "unstated"], cells: [AMONG, NOTHING, UNASKED, UNSCORED] },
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

/** A directory of made-up artifacts; `edit` changes the files, by path, before they are written. */
function artifacts(t, edit = () => {}) {
    const dir = mkdtempSync(join(tmpdir(), "results-test-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const files = Object.fromEntries(Object.entries(GO).map(([name, run]) => [`${name}/${name}.report.json`, report(run)]));
    // As the skybox jobs leave it: the report of the baseline beside the one of the version under test.
    files["skybox-go/skybox-go.baseline.report.json"] = report({ ...GO["skybox-go"], version: "0.0.1", cells: [NOTHING, NOTHING, NOTHING, UNSCORED] });
    edit(files);
    for (const [path, value] of Object.entries(files)) {
        mkdirSync(dirname(join(dir, path)), { recursive: true });
        writeFileSync(join(dir, path), JSON.stringify(value));
    }
    return dir;
}

const make = (...args) => spawnSync(process.execPath, [join(RESULTS, "make.mjs"), ...args], { encoding: "utf8" });
const makeFrom = (dir, out) => make("--artifacts", dir, "--version", VERSION, "--run", "42", "--commit", COMMIT, "--out", out);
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
            const expected = name === "skybox-place-go" && id === "refs-a" ? undefined : run.cells[index];
            assert.deepEqual(cell && [cell.verdict, cell.outcome], expected, `${id} ${name}`);
        }
    }

    const page = readFileSync(join(out, "README.md"), "utf8");
    assert.equal(rowsUnder(page, "### Told the name only")[0], "| go | 2 | 1 | 1 | 0 | 1 | 1 | 1 |");
    assert.equal(rowsUnder(page, "### Told the place")[0], "| go | 2 | 1 | 0 | 2 | 0 |");
    assert.equal(rowsUnder(page, "### skybox by name")[0], "| go | 1 | 1 | 1 | 0 |");
    assert.equal(rowsUnder(page, "### skybox by place")[0], "| go | 0 | 1 | 0 | 0 |");
    assert.equal(rowsUnder(page, "## Who uses it, what implements it, who calls it, what does it say?")[0], "| go | 0 / 1 / 1 | - | - | - |");
    assert.equal(rowsUnder(page, "## The sets")[0], "| go | go | lane | 4 | 1 | no | gopls 1.2.3 |");
    assert.match(page, /\*\*Questions no rule scores: 1\.\*\*/);
    assert.match(page, /actions\/runs\/42\)/);
    const full = readFileSync(join(out, `${VERSION}.md`), "utf8");
    assert.ok(full.includes("| references | skybox | 1 | 0 | 0 | 1 | 0 | 0 | 0 | 0 |"));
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
        return collect({ artifacts: dir, version: VERSION, run: "42", commit: COMMIT }).problem;
    };
    assert.match(refused((files) => { delete files["cbm-go/cbm-go.report.json"].results[0].outcome; }), /^cbm-go: def-a has no known outcome/);
    assert.match(refused((files) => { files["cbm-go/cbm-go.report.json"].results.pop(); }), /^cbm-go: its tasks are not those of skybox-go$/);
    assert.match(refused((files) => { files["cbm-go/cbm-go.report.json"].lane = "php"; }), /^cbm-go: the report is for php, not for go$/);
    assert.match(refused((files) => { files["cbm-go/cbm-go.report.json"].tool.name = "skybox"; }), /^cbm-go: the report is of skybox, not of codebase-memory-mcp$/);
    assert.match(refused((files) => { for (const path of Object.keys(files)) { delete files[path]; } }), /^no score report in /);
});

test("a report that is not there is named on the page, and its cells are empty", (t) => {
    const dir = artifacts(t, (files) => { delete files["cbm-go/cbm-go.report.json"]; });
    const { doc } = collect({ artifacts: dir, version: VERSION, run: "42", commit: COMMIT });
    assert.ok(doc.missing.includes("cbm-go"));
    assert.ok(doc.missing.includes("real-skybox-gin"));
    const page = renderPage({ ...doc, since: null });
    assert.match(page, /\*\*Not in this run:\*\* no report from .*`cbm-go`/);
    assert.equal(rowsUnder(page, "### Told the name only")[0], "| go | 2 | 1 | 1 | - | - | 1 | 1 |");
});

test("what changed since the version before: the outcome, and apart from it what the key changed", (t) => {
    const { doc: after } = collect({ artifacts: artifacts(t), version: VERSION, run: "42", commit: COMMIT });
    const before = structuredClone(after);
    before.skybox = "0.0.1";
    Object.assign(before.sets.go.tasks["def-a"]["skybox-by-name"], { verdict: "FAIL", outcome: "nothing" });
    before.sets.go.tasks["refs-a"].rule = "references/other";
    const since = changesSince(before, after);
    assert.deepEqual(since.changes, [{ run: "skybox-by-name", set: "go", id: "def-a", before: "nothing", after: "right" }]);
    assert.equal(since.not_compared, 1);
    const page = renderPage({ ...after, since });
    assert.match(page, /^\| go \| `def-a` \| by name \| nothing \| right \|$/m);
    assert.match(page, / Not compared: 1, since /);
});

test("the committed files: every JSON reads back whole, and the page is that of the latest", () => {
    const names = readdirSync(RESULTS).filter((name) => name.endsWith(".json"));
    const docs = names.map((name) => JSON.parse(readFileSync(join(RESULTS, name), "utf8")));
    for (const [index, doc] of docs.entries()) {
        assert.equal(`${doc.skybox}.json`, names[index]);
        assert.deepEqual(encode(decode(doc), doc.runs).committed, doc);
    }
    const page = readFileSync(join(RESULTS, "README.md"), "utf8");
    const latest = docs.sort((left, right) => left.skybox.localeCompare(right.skybox, "en", { numeric: true })).at(-1);
    assert.equal(page, renderPage(decode(latest)));
    assert.equal(readFileSync(join(RESULTS, `${latest.skybox}.md`), "utf8"), renderFull(decode(latest)));
});
