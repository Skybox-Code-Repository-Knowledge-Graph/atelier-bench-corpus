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
// Recounted in the second half of this file (issue #223, B4): card-rule-contract (impl headers
// plus the arms of every invocation of the macro that generates the impls, in any delimiter form), imp-glob-import (the public items of the
// module), def-const-generic, def-cfg-gated, def-async-trait-method, parents-class-one-plus-two,
// the two document_symbol tasks (a line reader of the file's items, held against the key's own
// symbols list and the N its note states) and the two call_hierarchy floors (distinct calling
// functions). A floor stays green when a caller is added and goes red when a listed caller stops
// calling; no key is made exact here.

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

// ---- B4 (issue #223): the counts the first half could not read line by line ----

const fileLines = (file) => (FILES.find(([name]) => name === file) ?? assert.fail(`${file} is not a source file of the lane`))[1];
const atOf = (file, index) => `${file}:${index + 1}`;
const sameSet = (found, keyed, what) => assert.deepEqual([...found].sort(), [...keyed].sort(), what);

/**
 * The text between the delimiter that opens at `col` of line `start` and its match, comments and
 * string literals cut. By default only the top level of the delimiters is kept (what a nested
 * `(...)`, `{...}` or `[...]` holds is dropped); `deep` keeps everything.
 */
function delimitedText(lines, start, col, deep = false) {
    let depth = 0;
    let out = "";
    for (let at = start; at < lines.length; at++) {
        const code = codeOf(lines[at]);
        for (let i = at === start ? col : 0; i < code.length; i++) {
            const char = code[i];
            if ("{([".includes(char)) {
                depth++;
                if (deep && depth > 1) out += char;
                continue;
            }
            if ("})]".includes(char)) {
                depth--;
                if (depth === 0) return out;
                if (deep) out += char;
                continue;
            }
            if (deep || depth === 1) out += char;
        }
        out += "\n";
    }
    return assert.fail(`${lines[start].trim()}: the delimiter that opens here is never closed`);
}

/** The names of the macro_rules! definitions whose whole body matches `pattern`. */
function macrosGenerating(pattern) {
    const names = [];
    for (const [, lines] of FILES) {
        lines.forEach((line, index) => {
            const found = /^\s*macro_rules!\s+(\w+)\s*([{([])/.exec(line);
            if (found && pattern.test(delimitedText(lines, index, found.index + found[0].length - 1, true))) names.push(found[1]);
        });
    }
    return names;
}

/**
 * The top-level text of every invocation `name!(...)`, `name! {...}` or `name![...]` in the lines;
 * the delimiter may stand on a line after the `name!`.
 */
function invocationsOf(lines, name) {
    const texts = [];
    const call = new RegExp(`(?<![A-Za-z0-9_$])${escape(name)}!`, "g");
    lines.forEach((line, index) => {
        if (/^\s*macro_rules!/.test(line)) return;
        for (const found of codeOf(line).matchAll(call)) {
            let at = index;
            let col = found.index + found[0].length;
            let code = codeOf(lines[at]);
            for (;;) {
                while (col < code.length && /\s/.test(code[col])) col++;
                if (col < code.length || at + 1 >= lines.length) break;
                at++;
                col = 0;
                code = codeOf(lines[at]);
            }
            if (col < code.length && "{([".includes(code[col])) texts.push(delimitedText(lines, at, col));
        }
    });
    return texts;
}

describe("cardinality counts split into text and macro", () => {
    test("card-rule-contract: impl headers outside cfg gates plus the arms of the macro invocation", () => {
        const { from, expect } = task("card-rule-contract");
        const header = new RegExp(`^\\s*(unsafe\\s+)?impl\\s+([A-Za-z0-9_]+::)*${escape(from.symbol)}\\s+for\\s+([A-Za-z0-9_]+)\\b`);
        const textual = [];
        const gated = [];
        for (const [file, lines] of FILES) {
            lines.forEach((line, index) => {
                const found = header.exec(codeOf(line));
                if (!found) return;
                const before = lines[index - 1] ?? "";
                (before.trim().startsWith("#[cfg(") ? gated : textual).push(found[3]);
            });
        }
        // the macro that generates the impls is the one whose macro_rules! body holds `impl Trait for`; every
        // invocation of it, in any file and any delimiter form, contributes one implementor per `Name =>` arm
        const generators = macrosGenerating(new RegExp(`\\bimpl\\s+([A-Za-z0-9_]+::)*${escape(from.symbol)}\\s+for\\b`));
        assert.ok(generators.length > 0, "no macro_rules! body generates an impl of the trait");
        const generated = [];
        for (const [, lines] of FILES) {
            for (const generator of generators) {
                for (const text of invocationsOf(lines, generator)) {
                    for (const arm of text.matchAll(/(?:^|,)\s*([A-Z][A-Za-z0-9]*)\s*=>/g)) generated.push(arm[1]);
                }
            }
        }

        const names = expect.implementations.map((site) => {
            oneLine(site);
            return /([A-Z][A-Za-z0-9]*)\s*(?:;|=>)/.exec(site.needle)[1];
        });
        sameSet([...textual, ...generated], names, "implementors by name");
        assert.equal(textual.length, expect.textual_count);
        assert.equal(generated.length, expect.generated_count);
        assert.equal(textual.length + generated.length, expect.exact_count);
        // the excluded ones: the blanket impl has generics and is no header here; the gated impls are named by the key
        const excluded = expect.must_not_include.filter((text) => /^[A-Z][A-Za-z0-9]*$/.test(text));
        sameSet(gated, excluded, "cfg-gated implementors named in must_not_include");
    });
});

describe("glob import counts follow the module", () => {
    test("imp-glob-import: the public items of the globbed module", () => {
        const { from, expect } = task("imp-glob-import");
        const path = /use\s+crate::([\w:]+)::\*;/.exec(from.needle);
        assert.ok(path, "the from needle is not a crate-rooted glob use");
        const crateRoot = from.file.slice(0, from.file.indexOf("/src/") + 5);
        const file = `${crateRoot}${path[1].replaceAll("::", "/")}.rs`;
        const lines = fileLines(file);
        const items = [];
        lines.forEach((line, index) => {
            assert.ok(!/^pub\s+(use|mod)\b/.test(line), `${file}:${index + 1}: a re-export or module this recount does not read`);
            const item = /^pub\s+(?:unsafe\s+)?(?:trait|struct|enum|fn|const|static|type|union)\s+(\w+)/.exec(line);
            if (item) items.push(atOf(file, index));
        });

        assert.equal(items.length, expect.exact_count);
        for (const site of expect.known_sites) {
            assert.ok(items.includes(oneLine(site)), `${site.needle} is not an item of the module`);
        }
    });
});

describe("definition lists follow the tree", () => {
    test("def-const-generic: the inherent impl blocks of the asked type", () => {
        const { from, expect } = task("def-const-generic");
        const inherent = new RegExp(`^\\s*impl(<[^>]*>)?\\s+${escape(from.symbol)}\\b`);
        const counted = linesWhere((line) => inherent.test(codeOf(line)));

        sameSet(counted, expect.implementations.map(oneLine), "impl blocks");
        oneLine(expect);
    });

    test("def-cfg-gated: the type items under a cfg attribute", () => {
        const { expect } = task("def-cfg-gated");
        const counted = [];
        for (const [file, lines] of FILES) {
            lines.forEach((line, index) => {
                if (!/^\s*(pub(\([a-z]+\))?\s+)?(struct|enum|trait|union|static|const|type)\b/.test(line)) return;
                let up = index - 1;
                while (up >= 0 && lines[up].trim().startsWith("#[")) {
                    if (lines[up].trim().startsWith("#[cfg(")) {
                        counted.push(atOf(file, index));
                        break;
                    }
                    up--;
                }
            });
        }

        sameSet(counted, expect.implementations.map(oneLine), "gated items");
    });

    test("def-async-trait-method: the methods of the asked name that the impls of the trait define", () => {
        const { from, expect } = task("def-async-trait-method");
        const withBody = new RegExp(`^\\s*(pub(\\([a-z]+\\))?\\s+)?(async\\s+)?fn\\s+${escape(from.symbol)}\\s*[(<].*\\{\\s*$`);
        const lines = fileLines(from.file);
        const declared = lines.findIndex((line) => line.includes(from.needle));
        const trait = [...lines.slice(0, declared)].reverse().map((line) => /\btrait\s+(\w+)/.exec(line)).find(Boolean)[1];
        const headers = linesWhere((line) => new RegExp(`^\\s*impl\\s+(\\w+::)*${trait}\\s+for\\s`).test(codeOf(line)));
        const counted = linesWhere((line) => withBody.test(codeOf(line)));

        sameSet(counted, expect.implementations.map(oneLine), "methods with a body");
        assert.equal(headers.length, expect.exact_count);
        assert.equal(counted.length, expect.exact_count);
    });
});

describe("parents of an impl follow the trait declarations", () => {
    test("parents-class-one-plus-two: the named trait plus its supertraits", () => {
        const { from, expect } = task("parents-class-one-plus-two");
        const named = /impl\s+(\w+)\s+for\s/.exec(from.needle)[1];
        const declaration = (name) => linesWhere((line) => new RegExp(`^\\s*(pub(\\([a-z]+\\))?\\s+)?trait\\s+${name}\\b`).test(codeOf(line)));
        const [namedAt] = declaration(named);
        assert.ok(namedAt, `${named} has no trait declaration`);
        const [file, line] = [namedAt.slice(0, namedAt.lastIndexOf(":")), Number(namedAt.slice(namedAt.lastIndexOf(":") + 1))];
        const bounds = /trait\s+\w+\s*:\s*([^{]+)\{/.exec(fileLines(file)[line - 1])[1].split("+").map((bound) => bound.trim()).filter(Boolean);

        assert.equal(1, expect.extends_count);
        assert.equal(bounds.length, expect.implements_count);
        assert.equal(expect.extends_count + bounds.length, expect.exact_count);
        sameSet([namedAt, ...bounds.flatMap(declaration)], expect.implementations.map(oneLine), "the declarations of the parents");
    });
});

/** The symbols a Rust file declares, read line by line under the notes' document_symbol rule. */
function symbolsOf(file) {
    const found = [];
    let depth = 0;
    let container; // the kind of the item whose braces are open at depth 1
    for (const raw of fileLines(file)) {
        const code = codeOf(raw);
        const line = code.trim();
        if (depth === 0) {
            const item = /^(?:pub(?:\([a-z]+\))?\s+)?(?:unsafe\s+)?(?:async\s+)?(struct|enum|trait|union|fn|const|static|type|mod)\s+(\w+)/.exec(line);
            const impl = /^(?:unsafe\s+)?impl(?:<[^>]*>)?\s+(.+?)\s*\{?$/.exec(line);
            if (item) {
                found.push(item[2]);
                container = item[1];
            } else if (impl) {
                found.push(`impl ${impl[1]}`);
                container = "impl";
            }
        } else if (depth === 1) {
            if (container === "struct" || container === "union") {
                const field = /^(?:pub(?:\([a-z]+\))?\s+)?(\w+)\s*:/.exec(line);
                if (field) found.push(field[1]);
            } else if (container === "enum") {
                const variant = /^([A-Z]\w*)\b/.exec(line);
                if (variant) found.push(variant[1]);
            } else if (container === "impl" || container === "trait") {
                const member = /^(?:pub(?:\([a-z]+\))?\s+)?(?:async\s+)?(?:fn|const|type)\s+(\w+)/.exec(line);
                if (member) found.push(member[1]);
            }
        }
        depth += (code.match(/\{/g) ?? []).length - (code.match(/\}/g) ?? []).length;
    }
    return found;
}

describe("document symbols follow the file", () => {
    for (const id of ["docsym-repair-order", "docsym-report-registry"]) {
        test(id, () => {
            const { from, note, expect } = task(id);
            const symbols = symbolsOf(from.file);
            const stated = Number(/N = (\d+)/.exec(note)[1]);

            sameSet(symbols, expect.symbols, "the symbols the file declares");
            assert.equal(symbols.length, stated);
            assert.equal(expect.min_symbols, Math.floor(0.75 * symbols.length));
            for (const name of expect.must_include) assert.ok(symbols.includes(name), `${name} is not a symbol of the file`);
        });
    }
});

describe("call-hierarchy floors follow the callers", () => {
    for (const id of ["hierarchy-incoming-transition", "card-complete-hub"]) {
        test(id, () => {
            const { from, expect } = task(id);
            const call = new RegExp(`(?<![A-Za-z0-9_])${escape(from.symbol)}\\s*\\(`);
            const declaration = new RegExp(`\\bfn\\s+${escape(from.symbol)}\\b`);
            const callers = new Set();
            const callLines = new Map();
            for (const [file, lines] of FILES) {
                lines.forEach((line, index) => {
                    const code = codeOf(line);
                    if (!call.test(code) || declaration.test(code)) return;
                    let up = index;
                    while (up >= 0 && !/^\s*(pub(\([a-z]+\))?\s+)?(async\s+)?fn\s+\w+/.test(lines[up])) up--;
                    callers.add(atOf(file, up));
                    callLines.set(atOf(file, index), atOf(file, up));
                });
            }

            const listed = expect.incoming_includes.map(oneLine);
            // the notes: the floor is the number of distinct calling functions the list holds, one call line each
            assert.equal(expect.min_incoming, listed.length);
            assert.equal(new Set(listed.map((at) => callLines.get(at))).size, listed.length, "two listed lines share a caller");
            for (const at of listed) assert.ok(callLines.has(at), `${at} holds no call of the asked name`);
            assert.ok(callers.size >= expect.min_incoming, `${callers.size} callers in the tree, floor ${expect.min_incoming}`);
        });
    }
});
