// Recounts the keyed counts of bench/tasks.json from the .rs files of the lane, as text
// (issue #223). Run with `node --test bench/keyed-counts.test.mjs` from the lane root; it
// starts no compiler and no language server. The counts were made by hand; the verifier
// checks that exact_count equals the sites a key lists, not that the tree holds no more.
//
// Rules, each the notes' counting rule read as text:
//   - references: a line of a .rs file under crates/ counts when its code names the symbol as a
//     whole identifier, or a doc comment links to it ([`Name`]); the from line, plain comments,
//     backticked names without brackets and string literals do not. Where another symbol has the
//     same name the task is recounted by its path (`Type::name`), or the lines that hold the
//     namesake are listed here with the reason. On a name_only task a site is a line that holds
//     the string literal.
//   - implementation and cardinality on a trait: one `impl Trait for Type` header per site.
//   - multi-parent on a trait declaration: the bounds written after the colon.
//   - resolution with a count (a call several declarations can answer): one `fn name(...) {` line
//     per site; a trait's own declaration of the method ends in a semicolon and is not one.
//
// NOT recounted here, by name, because no line-level reading decides them: card-rule-contract
// (its 48 sites are unit structs, half of them behind one macro and a build feature),
// def-async-trait-method (methods, not impl headers), def-const-generic and def-cfg-gated (one
// impl block and one feature-gated pair, keyed as definitions), parents-class-one-plus-two (a
// trait and its supertraits reached from an impl header), imp-glob-import (the names a glob
// brings in), and the two call_hierarchy floors (hierarchy-incoming-transition,
// card-complete-hub), which count calling functions.

import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const LANE = join(dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(readFileSync(join(LANE, "bench", "tasks.json"), "utf8"));
const task = (id) => {
    const found = manifest.tasks.find((candidate) => candidate.id === id);
    assert.ok(found, `${id} is not in bench/tasks.json`);
    return found;
};

function rustFiles(dir, out = []) {
    for (const entry of readdirSync(join(LANE, dir))) {
        const path = `${dir}/${entry}`;
        if (entry === "target") continue;
        if (statSync(join(LANE, path)).isDirectory()) rustFiles(path, out);
        else if (entry.endsWith(".rs")) out.push(path);
    }
    return out;
}

const FILES = rustFiles("crates").map((file) => [file, readFileSync(join(LANE, file), "utf8").split("\n")]);
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const whole = (name) => `(?<![A-Za-z0-9_])${escape(name)}(?![A-Za-z0-9_])`;
/** The code of a line: nothing for a comment line, string literals emptied, a trailing comment cut. */
const codeOf = (line) => (line.trim().startsWith("//") ? "" : line.replace(/"(?:[^"\\]|\\.)*"/g, '""').replace(/\/\/.*$/, ""));

/** `file:line` of every line for which `matches(line)` holds. */
function linesWhere(matches) {
    return FILES.flatMap(([file, lines]) => lines.flatMap((line, index) => (matches(line) ? [`${file}:${index + 1}`] : [])));
}

function linesOfSite(site) {
    const [, lines] = FILES.find(([file]) => file === site.file) ?? [null, readFileSync(join(LANE, site.file), "utf8").split("\n")];
    return lines.flatMap((line, index) => (line.includes(site.needle) ? [`${site.file}:${index + 1}`] : []));
}

function oneLine(site) {
    const lines = linesOfSite(site);
    assert.equal(lines.length, 1, `${site.file}: ${site.needle}`);
    return lines[0];
}

/** The lines a references key lists: each known site once, each repeated site `lines` times. */
function keyedLines(expect) {
    const keyed = (expect.known_sites ?? []).map(oneLine);
    for (const group of expect.repeated_sites ?? []) {
        const lines = linesOfSite(group);
        assert.equal(lines.length, group.lines, `${group.file}: ${group.needle}`);
        keyed.push(...lines);
    }
    return keyed;
}

// How each references task is read as text. `by` is the path that tells the symbol from a
// namesake; `namesakes` are lines whose only mention is another symbol of the same name.
const REFERENCES = {
    "refs-transition-to": {},
    "refs-consumed-quantity": {},
    "refs-macro-generated-method": {},
    "refs-cfg-gated-type": {},
    "refs-assoc-const-override": {},
    "refs-rule-registry": {},
    "refs-report-registry": {},
    "refs-trait-usage": {},
    "refs-format-reference": {},
    "refs-dataset-seeded": { by: "Dataset::seeded" }, // AppState::seeded is another function
    "refs-row-from-cents": { by: "ReportRow::from_cents" }, // Money::from_cents is another function
    "refs-money-class": {
        namesakes: [
            { file: "crates/atelier-core/src/errors.rs", needle: "Money(#[from] ParseMoneyError),", why: "declares the AtelierError::Money variant" },
            { file: "crates/atelier-core/src/errors.rs", needle: "AtelierError::Money(_)", why: "matches that variant" },
        ],
    },
    "refs-macro-rules-export": {
        namesakes: [{ file: "crates/atelier-core/src/concerns/mod.rs", needle: "pub mod forwards_to_schedule;", why: "declares the module of the same name" }],
    },
};

describe("references counts follow the tree", () => {
    for (const [id, reading] of Object.entries(REFERENCES)) {
        test(id, () => {
            const { from, expect } = task(id);
            const name = new RegExp(whole(reading.by ?? from.symbol));
            const link = new RegExp("\\[`[^`\\]]*" + whole(from.symbol) + "[^`\\]]*`\\]");
            const skipped = new Set([oneLine(from), ...(reading.namesakes ?? []).map(oneLine)]);
            const counted = linesWhere((line) => {
                const text = line.trim();
                return text.startsWith("//") ? /^\/\/[/!]/.test(text) && link.test(text) : name.test(codeOf(line)) || link.test(line);
            }).filter((at) => !skipped.has(at));

            assert.deepEqual([...counted].sort(), keyedLines(expect).sort());
            assert.equal(counted.length, expect.exact_count);
        });
    }

    test("refs-string-event-name: every line that holds the literal, the from line excepted", () => {
        const { from, expect } = task("refs-string-event-name");
        const literal = JSON.stringify(from.symbol);
        const counted = linesWhere((line) => !line.trim().startsWith("//") && line.includes(literal)).filter((at) => at !== oneLine(from));

        assert.deepEqual([...counted].sort(), keyedLines(expect).sort());
        assert.equal(counted.length, expect.exact_count);
    });
});

describe("dispatch counts follow the tree", () => {
    test("resolution-calculate-through-binding: every fn of the asked name that has a body", () => {
        const { from, expect } = task("resolution-calculate-through-binding");
        const withBody = new RegExp(`^\\s*(pub(\\([a-z]+\\))?\\s+)?(async\\s+)?fn\\s+${escape(from.symbol)}\\s*[(<].*\\{\\s*$`);
        const counted = linesWhere((line) => withBody.test(codeOf(line)));

        assert.deepEqual([...counted].sort(), keyedLines(expect).sort());
        assert.equal(counted.length, expect.exact_count);
        assert.ok(counted.includes(oneLine(expect.candidate)));
    });
});

describe("implementation counts follow the tree", () => {
    for (const id of ["impl-invoice-calculator", "impl-report-contract", "impl-notifier-contract", "impl-repository-generic", "impl-extension-trait-primitive", "card-report-contract"]) {
        test(id, () => {
            const { from, expect } = task(id);
            const header = new RegExp(`^\\s*(unsafe\\s+)?impl(<[^>]*>)?\\s+([A-Za-z0-9_]+::)*${escape(from.symbol)}(<[^>]*>)?\\s+for\\s`);
            const counted = linesWhere((line) => header.test(codeOf(line)));

            assert.deepEqual([...counted].sort(), expect.implementations.map(oneLine).sort());
            assert.equal(counted.length, expect.exact_count);
        });
    }
});

describe("supertrait counts follow the trait declaration", () => {
    for (const id of ["parents-contract-three", "parents-supertrait-send-sync"]) {
        test(id, () => {
            const { from, expect } = task(id);
            const declared = new RegExp(`trait\\s+${escape(from.symbol)}\\s*:\\s*([^{]+)\\{`).exec(from.needle);
            assert.ok(declared, `${id}: the from needle is not a trait declaration with supertraits`);
            oneLine(from);

            assert.equal(declared[1].split("+").filter((bound) => bound.trim() !== "").length, expect.exact_count);
        });
    }
});
