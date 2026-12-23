// The name-only baseline on a small fixture: no tool, no network. The expected lines are written out by
// hand from the rules in bench/adapters/README.md ("The name-only baseline").

import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import process from "node:process";

import { PROTOCOL, askNames } from "../ask.mjs";
import { VERSION, declarationsIn, indexNames } from "../declarations.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURE = join(HERE, "fixture");
const RUN = resolve(HERE, "..", "run.mjs");
const SCORE = resolve(HERE, "..", "..", "..", "score", "score.mjs");

/** Every declaration of each fixture file, as "line:name": anything more or less is a changed rule. */
const DECLARED = {
    "src/shop.go": "6:Rate 6:Fee 9:Open 10:Close 14:Cents 17:Order 18:Base 19:Line 20:ID 20:Ref 21:Total 24:Pricer 25:Price 28:registry 32:Total 40:Price",
    "src/shop.rs": "4:RATE 5:COUNT 7:rule 12:Order 13:total 14:reference 17:Status 18:Open 19:Closed 20:Held 23:Price 24:Output 25:total 29:Output 30:total 38:inner 40:match 42:Raw 43:type",
    "src/shop.php": "5:RATE 7:Order 9:PREFIX 10:total 11:reference 13:__construct 14:clock 21:total 24:Status 26:Open 28:total",
    "src/shop.py": "4:RATE 5:low 5:high 9:Order 10:reference 11:total 14:price 19:total 22:Pair",
    "src/shop.ts": "4:rate 7:Order 8:#count 9:reference 10:total 11:price 17:lines 19:constructor 20:clock 27:Priced 28:total 29:price 32:Shape 33:kind 36:Status 37:Open 38:Closed 42:shopReady 45:Shop 46:open 47:door 50:Alias 52:Documented 59:pending",
    "src/shop.cjs": "5:walk 9:Order 10:total 15:helpers 17:price 22:walk 23:rate 24:reset 26:$menu 28:requireLater",
    "src/shop.vue": "9:TILL 20:props 21:amount 22:kind 27:emit 28:paid 29:closed 34:footer 37:isOpen 39:doubled 41:unlock 46:pay 50:Receipt 51:printed",
    "src/till.vue": "2:props 3:coins 4:notes 10:emit 11:counted 12:emptied 17:label",
    "src/shop.java": "7:Ledger 8:LIMIT 9:low 9:high 10:pages 11:names 17:Ledger 23:entries 28:audit 30:closer 31:run 36:Entry 37:id 41:Book 42:PAGES 43:page 44:close 47:Color 48:RED 48:GREEN 49:BLUE 53:code 55:Color 59:code 62:Page 63:count 65:Page 70:Old 71:since 74:Spread 79:Reports 84:rows 108:after",
    "src/notes.txt": "",
};

for (const [file, expected] of Object.entries(DECLARED)) {
    test(`declaration lines of ${file}`, () => {
        const lines = readFileSync(join(FIXTURE, file), "utf8").split("\n");
        assert.equal(declarationsIn(file, lines).map(({ name, line }) => `${line}:${name}`).join(" "), expected);
    });
}

test("a name is answered with every line that declares it, by file, then line", () => {
    const lookup = indexNames(FIXTURE);
    assert.deepEqual(lookup("Order").map(({ file, line }) => `${file}:${line}`),
        ["src/shop.cjs:9", "src/shop.go:17", "src/shop.php:7", "src/shop.py:9", "src/shop.rs:12", "src/shop.ts:7"]);
    assert.deepEqual(lookup("order"), [], "case counts");
    assert.deepEqual(lookup("alias"), [], "an import alias is no declaration");
    assert.deepEqual(lookup("constructor"), [{ file: "src/shop.ts", line: 19 }]);
    assert.deepEqual(lookup("toString"), [], "a name every object has is looked up like any other");
});

test("the $ of a php variable is not part of its name; elsewhere it is", () => {
    const lookup = indexNames(FIXTURE);
    assert.deepEqual(lookup("$reference"), [{ file: "src/shop.php", line: 11 }]);
    assert.ok(lookup("reference").some(({ file }) => file === "src/shop.php"));
    assert.deepEqual(lookup("$menu"), [{ file: "src/shop.cjs", line: 26 }]);
    assert.deepEqual(lookup("menu"), []);
});

const question = (surface, symbol, kind = null) => ({ id: "t", surface, kind, direction: null, from: { file: "f", needle: "n", symbol, line: 1, text: "n" } });

test("the surfaces of the protocol are asked by name, every other one is unsupported", () => {
    const asked = [];
    const lookup = (name) => {
        asked.push(name);
        return [{ file: "a.go", line: 3 }];
    };
    for (const [surface, kind] of [["definition", null], ["resolution", "mro"], ["import-precision", "glob"], ["direction", "declaration_merge"]]) {
        assert.deepEqual(askNames(question(surface, "Total", kind), lookup).locations, [{ file: "a.go", line: 3 }], surface);
    }
    assert.deepEqual(asked, ["Total", "Total", "Total", "Total"], "one lookup per question, by the bare name");
    for (const [surface, kind] of [["direction", "parent_of"], ["hover", null], ["references", null], ["call_hierarchy", null], ["implementation", null], ["cardinality", null], ["multi-parent", null], ["document_symbol", null], ["parse-negative", "syntax_error"], ["diagnostics", null]]) {
        assert.equal(askNames(question(surface, "Total", kind), lookup).status, "unsupported", surface);
    }
    assert.equal(askNames(question("definition", null), lookup).status, "unsupported", "no single identifier");
    assert.equal(askNames(question("definition", undefined), lookup), undefined, "a task that states no symbol is not asked");
    assert.equal(asked.length, 4, "nothing else was looked up");
});

test("every line the lookup returns is in the answer", () => {
    const both = [{ file: "a.go", line: 3 }, { file: "b.go", line: 5 }];
    assert.deepEqual(askNames(question("definition", "Total"), () => both).locations, both);
});

test("a name nothing declares is an answer with no location, not an error", () => {
    const answer = askNames(question("definition", "Nowhere"), () => []);
    assert.deepEqual(answer.locations, []);
    assert.equal(answer.status, undefined);
});

/** The fixture as a lane in a temporary directory, and the adapter's command line on it. */
function setUp(t) {
    const dir = mkdtempSync(join(tmpdir(), "name-only-test-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const root = join(dir, "lane");
    cpSync(FIXTURE, root, { recursive: true });
    const out = join(dir, "answers.json");
    const run = (...args) => spawnSync(process.execPath, [RUN, ...args, "--out", out], { encoding: "utf8" });
    return { root, out, run, read: () => readFileSync(out, "utf8") };
}

test("run.mjs writes an answer file the scorer reads, the same bytes twice", (t) => {
    const { root, out, run, read } = setUp(t);
    const first = run("--root", root);
    assert.equal(first.status, 0, first.stderr);
    const bytes = read();
    const document = JSON.parse(bytes);
    assert.deepEqual(document.tool, { name: "name-only", version: VERSION });
    assert.equal(document.lane, "name-only-fixture");
    assert.equal(document.scope, "lane");
    assert.deepEqual(document.protocol, PROTOCOL);

    assert.equal(run("--root", root).status, 0);
    assert.equal(read(), bytes, "a second run writes the same bytes");

    const scored = spawnSync(process.execPath, [SCORE, "--root", root, "--answers", out, "--format", "json"], { encoding: "utf8" });
    assert.equal(scored.status, 0, scored.stderr);
    const verdicts = Object.fromEntries(JSON.parse(scored.stdout).results.map(({ id, verdict }) => [id, verdict]));
    assert.deepEqual(verdicts, {
        "f-unique": "PASS",
        "f-ambiguous": "FAIL",
        "f-missing": "FAIL",
        "f-null-symbol": "UNSUPPORTED",
        "f-references": "UNSUPPORTED",
    });
});

test("the answers do not depend on expect or note", (t) => {
    const { root, run, read } = setUp(t);
    assert.equal(run("--root", root).status, 0);
    const bytes = read();
    const path = join(root, "bench", "tasks.json");
    const manifest = JSON.parse(readFileSync(path, "utf8"));
    manifest.notes = "zz";
    for (const task of manifest.tasks) {
        // kind is part of the question (lib/question.mjs); everything else of the key is replaced.
        const kind = task.expect.kind;
        task.expect = { ...(kind === undefined ? {} : { kind }), file: "zz", needle: "zz", must_not_include: ["zz"] };
        task.note = "zz";
    }
    writeFileSync(path, JSON.stringify(manifest));
    assert.equal(run("--root", root).status, 0);
    assert.equal(read(), bytes);
});

test("a directory the copy leaves out declares nothing, and a bad command line exits 2", (t) => {
    const { root, run, read } = setUp(t);
    mkdirSync(join(root, "vendor"));
    writeFileSync(join(root, "vendor", "lib.go"), "package lib\n\nfunc Unique() {}\n\ntype Pricer int\n");
    assert.equal(run("--root", root).status, 0);
    assert.doesNotMatch(read(), /vendor/);
    for (const wrong of [run(), run("--lane", "go", "--root", root), run("--lane", "cobol"), run("--root", root, "--version", "1")]) {
        assert.equal(wrong.status, 2);
        assert.match(wrong.stderr, /usage: run\.mjs \(--lane <lane> \| --root <dir>\) --out <file>/);
    }
});
