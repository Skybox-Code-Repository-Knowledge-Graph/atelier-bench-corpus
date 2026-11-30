/**
 * Recounts three keyed counts of bench/tasks.json from the tree (issue #223, checklist C and F).
 * Nothing in the lane compared them with the code: a fourth EXPORTER_MODULES key, or one more
 * `@param` line typed with the application-state typedef, left the verifier, the tests and the
 * score suite green.
 *
 *   - refs-jsdoc-typedef: every line under packages/ that writes the typedef's name as a word, the
 *     typedef line itself excepted. The name has no runtime form, so each such line is a JSDoc type
 *     position or the `@import` tag; the count is of lines, as the lane notes rule for references.
 *   - def-string-key-require: the classes a key of EXPORTER_MODULES can select, one per key, each in
 *     the module Node resolves the key's specifier to; every other exporter module is in
 *     must_not_include.
 *   - impl-abstract-report: every class under packages/ whose `extends` chain reaches the class the
 *     task starts on. A class no other class extends is concrete and is counted; a class that is
 *     itself extended is a base, listed under optional_sites and not counted.
 *
 * Limits, by name: the first recount matches the name as text, so a line that wrote the typedef's
 * name in prose would count (none does today, and the assertion against the keyed lines would name
 * it; this file therefore never writes the name); the second reads the object literal as written,
 * one `key: "specifier"` entry per line; the third reads `class Name extends Parent` as written on
 * one line and tells classes apart by name, so a parent reached through an expression (a mixin
 * call) or two classes of one name would escape it (the lane has neither under that base today).
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, extname, join, relative } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const LANE = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const manifest = JSON.parse(readFileSync(join(LANE, "bench", "tasks.json"), "utf8"));
const task = (id) => {
    const found = manifest.tasks.find((candidate) => candidate.id === id);
    assert.ok(found, `${id} is not in bench/tasks.json`);

    return found;
};

function sourceFiles(dir, out = []) {
    for (const entry of readdirSync(dir)) {
        if (entry === "node_modules") {
            continue;
        }
        const path = join(dir, entry);
        if (statSync(path).isDirectory()) {
            sourceFiles(path, out);
        } else if ([".js", ".cjs", ".mjs"].includes(extname(entry))) {
            out.push(path);
        }
    }

    return out;
}

const laneRelative = (path) => relative(LANE, path).split("\\").join("/");
const linesOf = (file) => readFileSync(join(LANE, file), "utf8").split(/\r?\n/);

/** `file:line` for every line of `site.file` that holds `site.needle`. */
function linesWith(site) {
    return linesOf(site.file).flatMap((line, index) => (line.includes(site.needle) ? [`${site.file}:${index + 1}`] : []));
}

function oneLine(site) {
    const lines = linesWith(site);
    assert.equal(lines.length, 1, `${site.file}: ${site.needle}`);

    return lines[0];
}

describe("keyed counts follow the tree", () => {
    it("refs-jsdoc-typedef: every line that names the typedef, the typedef line excepted", () => {
        const { from, expect } = task("refs-jsdoc-typedef");
        const name = new RegExp(`(?<![\\w$])${from.symbol}(?![\\w$])`);
        const counted = sourceFiles(join(LANE, "packages"))
            .flatMap((path) => linesOf(laneRelative(path)).flatMap((line, index) => (name.test(line) ? [`${laneRelative(path)}:${index + 1}`] : [])))
            .filter((at) => at !== oneLine(from));

        const keyed = expect.known_sites.map(oneLine);
        for (const group of expect.repeated_sites ?? []) {
            const lines = linesWith(group);
            assert.equal(lines.length, group.lines, `${group.file}: ${group.needle}`);
            keyed.push(...lines);
        }

        assert.deepEqual([...counted].sort(), [...keyed].sort());
        assert.equal(counted.length, expect.exact_count);
    });

    it("def-string-key-require: one class per EXPORTER_MODULES key, every other exporter excluded", () => {
        const { expect } = task("def-string-key-require");
        const commandFile = "packages/app/src/commands/exportReport.js";
        const literal = /const EXPORTER_MODULES = Object\.freeze\(\{\n([\s\S]*?)\n\}\);/.exec(readFileSync(join(LANE, commandFile), "utf8"));
        assert.ok(literal, `${commandFile} no longer declares EXPORTER_MODULES as a frozen object literal`);
        const entries = literal[1].split("\n").map((line) => /^\s*(\w+): "([^"]+)",$/.exec(line));
        assert.ok(entries.every((entry) => entry !== null), "an EXPORTER_MODULES entry is not `key: \"specifier\",` on one line");

        // The module each key selects, as Node resolves it from the command's own file.
        const resolve = createRequire(join(LANE, commandFile)).resolve;
        const selected = entries.map(([, , specifier]) => laneRelative(resolve(specifier)));

        assert.deepEqual([...selected].sort(), expect.known_sites.map((site) => site.file).sort());
        assert.equal(selected.length, expect.exact_count);
        for (const site of expect.known_sites) {
            oneLine(site);
        }

        const exporterDir = "packages/bench/src/exporters";
        const others = readdirSync(join(LANE, exporterDir)).map((entry) => `${exporterDir}/${entry}`).filter((file) => !selected.includes(file));
        assert.deepEqual(others.sort(), [...expect.must_not_include].sort());
    });

    it("impl-abstract-report: the concrete classes under the base, its abstract intermediates beside them", () => {
        const { from, expect } = task("impl-abstract-report");
        const declaration = /\bclass\s+(\w+)\s+extends\s+(\w+)\b/;
        const classes = sourceFiles(join(LANE, "packages")).flatMap((path) =>
            linesOf(laneRelative(path)).flatMap((line, index) => {
                const found = declaration.exec(line);

                return found ? [{ name: found[1], parent: found[2], at: `${laneRelative(path)}:${index + 1}` }] : [];
            }),
        );
        const parentOf = new Map(classes.map((entry) => [entry.name, entry.parent]));
        const reachesBase = (name) => {
            for (let parent = parentOf.get(name); parent !== undefined; parent = parentOf.get(parent)) {
                if (parent === from.symbol) {
                    return true;
                }
            }

            return false;
        };
        const extended = new Set(classes.map((entry) => entry.parent));
        const under = classes.filter((entry) => reachesBase(entry.name));
        const concrete = under.filter((entry) => !extended.has(entry.name)).map((entry) => entry.at);
        const bases = under.filter((entry) => extended.has(entry.name)).map((entry) => entry.at);

        assert.deepEqual([...concrete].sort(), expect.implementations.map(oneLine).sort());
        assert.equal(concrete.length, expect.exact_count);
        assert.deepEqual([...bases].sort(), expect.optional_sites.map(oneLine).sort());
    });
});
