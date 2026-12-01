/**
 * Recounts the remaining keyed counts of bench/tasks.json from the tree (issue #223, B4), under
 * the lane's own `notes`. Every expected number, anchor and name is read from the manifest: this
 * file names no counted symbol, so it adds no site to any count (the sources are read as syntax
 * trees by the compiler API the lane already carries).
 *
 *   - references (nine ids): the lines where the symbol is an identifier token (code, binding, a
 *     string-literal token for the name_only id) or sits in a type position of a JSDoc tag; prose,
 *     strings and a type-literal key are no site, the from line is never counted.
 *   - implementation / cardinality (seven ids): a class satisfies a contract when every property
 *     its typedef lists resolves along the class, its mixins and its extends chain; a class whose
 *     resolved contract member is a stub that only throws is abstract and is the optional site.
 *     The rule contract adds the plain object literals that carry the members.
 *   - multi-parent (two ids): the extends parent plus the objects Object.assign copies onto the
 *     prototype.
 *   - definition / resolution / import-precision: the files a template-literal require can select,
 *     the methods of the asked name that have a body, the exports behind an `export *`.
 *   - document_symbol (two ids): the names the file declares, held against the key's `symbols`, the
 *     N the note states, and min_symbols = floor(0.75 N).
 *   - call_hierarchy (two ids): distinct innermost functions that hold a call of the asked name.
 *
 * FLOORS, by direction: a caller floor ("at least") goes red when a listed caller stops calling or
 * the tree falls below it, and stays green when a caller is added; the document-symbol lists are
 * exact both ways. Limits, by name: classes are told apart by name (a name shared by two classes is
 * never followed as a parent or a mixin target), a parent reached through an expression is not followed, and only an
 * `Object.assign(X.prototype, ...)` statement is read as a mixin.
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, extname, join, relative, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const ts = createRequire(import.meta.url)("typescript");
const LANE = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const manifest = JSON.parse(readFileSync(join(LANE, "bench", "tasks.json"), "utf8"));
const task = (id) => {
    const found = manifest.tasks.find((candidate) => candidate.id === id);
    assert.ok(found, `${id} is not in bench/tasks.json`);

    return found;
};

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

/** The lines a references key lists: known_sites, plus every line of each repeated_sites entry. */
function keyedLines(expect) {
    const keyed = expect.known_sites.map(oneLine);
    for (const group of expect.repeated_sites ?? []) {
        const lines = linesWith(group);
        assert.equal(lines.length, group.lines, `${group.file}: ${group.needle}`);
        keyed.push(...lines);
    }

    return keyed;
}

const sorted = (list) => [...list].sort();

/** The .js, .cjs and .mjs files under packages/*\/src and packages/*\/tests (the notes' counted tree). */
function countedFiles() {
    const out = [];
    const walk = (dir) => {
        for (const entry of readdirSync(dir)) {
            if (entry === "node_modules") {
                continue;
            }
            const path = join(dir, entry);
            if (statSync(path).isDirectory()) {
                walk(path);
            } else if ([".js", ".cjs", ".mjs"].includes(extname(entry))) {
                out.push(path);
            }
        }
    };
    for (const pkg of readdirSync(join(LANE, "packages"))) {
        for (const part of ["src", "tests"]) {
            try {
                walk(join(LANE, "packages", pkg, part));
            } catch {
                // a package without that directory
            }
        }
    }

    return out;
}

const parsedCache = new Map();
function parse(path) {
    if (!parsedCache.has(path)) {
        const text = readFileSync(path, "utf8");
        parsedCache.set(path, { text, sf: ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS) });
    }

    return parsedCache.get(path);
}

const lineOfNode = (sf, node) => sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
const nameOf = (node) => (node.name && (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name)) ? node.name.text : undefined);

function walkTree(node, visit) {
    visit(node);
    ts.forEachChild(node, (child) => walkTree(child, visit));
}

// ---------------------------------------------------------------- references

/** Lines where `name` is an identifier token, or (asString) a string-literal token. */
function tokenLines(sf, name, asString) {
    const lines = new Set();
    walkTree(sf, (node) => {
        if (asString) {
            if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && node.text === name) {
                lines.add(lineOfNode(sf, node));
            }
        } else if ((ts.isIdentifier(node) || ts.isPrivateIdentifier(node)) && node.text === name) {
            lines.add(lineOfNode(sf, node));
        }
    });

    return lines;
}

/** Lines of a JSDoc tag whose braces hold `name` as a type reference; a `{ name: ... }` key is none. */
function jsdocTypeLines(text, name) {
    const lines = new Set();
    const word = new RegExp(`(?<![\\w$])${name.replace(/[$]/g, "\\$&")}(?![\\w$])(?!\\s*\\??\\s*:)`);
    for (const block of text.matchAll(/\/\*\*[\s\S]*?\*\//g)) {
        const first = text.slice(0, block.index).split("\n").length;
        block[0].split("\n").forEach((line, offset) => {
            const tag = /@(param|returns?|type|property|typedef|import|template|prop)\b/.exec(line);
            if (tag && (line.slice(tag.index).match(/\{[^}]*\}?/g) ?? []).some((braces) => word.test(braces))) {
                lines.add(first + offset);
            }
        });
    }

    return lines;
}

// ---------------------------------------------------------------- classes

/** Every class by name, with the members it writes, its extends parent and the mixins copied on. */
function classTable() {
    const classes = new Map();
    const everyClass = [];
    const objects = new Map();
    const assigns = [];
    for (const path of countedFiles()) {
        const { sf } = parse(path);
        const file = laneRelative(path);
        walkTree(sf, (node) => {
            if ((ts.isClassDeclaration(node) || ts.isClassExpression(node)) && node.name) {
                const members = new Map();
                for (const member of node.members) {
                    const name = nameOf(member);
                    if (ts.isConstructorDeclaration(member) && member.body) {
                        walkTree(member.body, (inner) => {
                            if (
                                ts.isBinaryExpression(inner) &&
                                inner.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
                                ts.isPropertyAccessExpression(inner.left) &&
                                inner.left.expression.kind === ts.SyntaxKind.ThisKeyword
                            ) {
                                members.set(inner.left.name.text, { stub: false });
                            }
                        });
                    } else if (name !== undefined) {
                        const only = member.body?.statements;
                        members.set(name, { stub: Boolean(only && only.length === 1 && ts.isThrowStatement(only[0])) });
                    }
                }
                const heritage = node.heritageClauses?.find((clause) => clause.token === ts.SyntaxKind.ExtendsKeyword);
                const parent = heritage && ts.isIdentifier(heritage.types[0].expression) ? heritage.types[0].expression.text : undefined;
                const entry = { name: node.name.text, file, at: `${file}:${lineOfNode(sf, node)}`, members, parent, mixins: [] };
                everyClass.push(entry);
                // A name shared by two classes is ambiguous: it is never resolved as a parent or a mixin target.
                classes.set(node.name.text, classes.has(node.name.text) ? null : entry);
            } else if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer && ts.isObjectLiteralExpression(node.initializer)) {
                const members = new Map(node.initializer.properties.flatMap((property) => (nameOf(property) ? [[nameOf(property), { stub: false }]] : [])));
                objects.set(node.name.text, { at: `${file}:${lineOfNode(sf, node)}`, members });
            } else if (ts.isCallExpression(node) && node.expression.getText(sf) === "Object.assign") {
                const [target, ...sources] = node.arguments;
                if (target && ts.isPropertyAccessExpression(target) && target.name.text === "prototype" && ts.isIdentifier(target.expression)) {
                    assigns.push({ target: target.expression.text, sources: sources.filter(ts.isIdentifier).map((source) => source.text) });
                }
            }
        });
    }
    for (const { target, sources } of assigns) {
        classes.get(target)?.mixins.push(...sources);
    }

    return { classes, objects, everyClass };
}

/** The first definition of `member` along the class, its mixins and its extends chain. */
function resolveMember(table, entry, member) {
    for (let at = entry; at; at = table.classes.get(at.parent)) {
        if (at.members.has(member)) {
            return at.members.get(member);
        }
        for (const mixin of at.mixins) {
            if (table.objects.get(mixin)?.members.has(member)) {
                return table.objects.get(mixin).members.get(member);
            }
        }
    }

    return undefined;
}

/** The properties the contract's typedef lists, read from the @property lines under the from line. */
function contractMembers(from) {
    const lines = linesOf(from.file);
    const start = lines.findIndex((line) => line.includes(from.needle));
    assert.ok(start >= 0, `${from.file}: ${from.needle}`);
    const names = [];
    for (let index = start + 1; index < lines.length && !lines[index].includes("*/"); index += 1) {
        const property = /@property\s+\{.+\}\s+(\w+)/.exec(lines[index]);
        if (property) {
            names.push(property[1]);
        }
    }
    assert.ok(names.length > 0, `${from.file} lists no @property under ${from.needle}`);

    return names;
}

function contractClasses(from) {
    const table = classTable();
    const members = contractMembers(from);
    const concrete = [];
    const abstract = [];
    for (const entry of table.everyClass) {
        const resolved = members.map((member) => resolveMember(table, entry, member));
        if (resolved.every((found) => found !== undefined)) {
            (resolved.some((found) => found.stub) ? abstract : concrete).push(entry.at);
        }
    }

    return { concrete, abstract, members };
}

/** Plain object literals that carry every member, keyed by the line of the `key` property. */
function literalImplementors(members) {
    const found = [];
    for (const path of countedFiles()) {
        const { sf } = parse(path);
        walkTree(sf, (node) => {
            if (ts.isObjectLiteralExpression(node)) {
                const own = new Map(node.properties.flatMap((property) => (nameOf(property) ? [[nameOf(property), property]] : [])));
                if (members.every((member) => own.has(member))) {
                    found.push(`${laneRelative(path)}:${lineOfNode(sf, own.get(members[0]))}`);
                }
            }
        });
    }

    return found;
}

// ---------------------------------------------------------------- call sites, symbols

/** One entry per innermost enclosing function that holds a call of `symbol`: the call lines it holds. */
function callersOf(symbol) {
    const callers = new Map();
    for (const path of countedFiles()) {
        const { sf } = parse(path);
        walkTree(sf, (node) => {
            if (
                ts.isCallExpression(node) &&
                ((ts.isIdentifier(node.expression) && node.expression.text === symbol) ||
                    (ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === symbol))
            ) {
                let enclosing = node.parent;
                while (enclosing && !ts.isFunctionLike(enclosing)) {
                    enclosing = enclosing.parent;
                }
                const key = `${laneRelative(path)}:${enclosing ? enclosing.getStart(sf) : "module"}`;
                callers.set(key, [...(callers.get(key) ?? []), `${laneRelative(path)}:${lineOfNode(sf, node)}`]);
            }
        });
    }

    return callers;
}

/** The names a file declares: classes with their members, functions, and non-require bindings. */
function declaredSymbols(file) {
    const { sf } = parse(join(LANE, file));
    const names = [];
    const isRequire = (init) => init && ts.isCallExpression(init) && ts.isIdentifier(init.expression) && init.expression.text === "require";
    for (const statement of sf.statements) {
        if (ts.isClassDeclaration(statement) && statement.name) {
            names.push(statement.name.text);
            for (const member of statement.members) {
                const name = ts.isConstructorDeclaration(member) ? "constructor" : nameOf(member);
                if (name !== undefined) {
                    names.push(name);
                }
            }
        } else if (ts.isFunctionDeclaration(statement) && statement.name) {
            names.push(statement.name.text);
        } else if (ts.isVariableStatement(statement)) {
            for (const declaration of statement.declarationList.declarations) {
                if (ts.isIdentifier(declaration.name) && !isRequire(declaration.initializer)) {
                    names.push(declaration.name.text);
                }
            }
        }
    }

    return names;
}

// ---------------------------------------------------------------- the tests

describe("keyed counts follow the tree (references)", () => {
    const ids = [
        "refs-transition-to",
        "refs-consumed-quantity",
        "refs-dataset-seeded",
        "refs-money-class",
        "refs-row-from-cents",
        "refs-report-registry",
        "refs-string-event-name",
        "refs-format-reference",
        "refs-with-reference",
    ];
    for (const id of ids) {
        it(`${id}: every line that carries the symbol under the notes' references rule`, () => {
            const { from, expect } = task(id);
            const asString = expect.kind === "name_only";
            const counted = [];
            for (const path of countedFiles()) {
                const { sf, text } = parse(path);
                const lines = tokenLines(sf, from.symbol, asString);
                if (!asString) {
                    for (const line of jsdocTypeLines(text, from.symbol)) {
                        lines.add(line);
                    }
                }
                counted.push(...[...lines].map((line) => `${laneRelative(path)}:${line}`));
            }
            const sites = counted.filter((at) => at !== oneLine(from));

            assert.deepEqual(sorted(sites), sorted(keyedLines(expect)), `${id}: sites`);
            assert.equal(sites.length, expect.exact_count, `${id}: exact_count`);
        });
    }
});

describe("keyed counts follow the tree (implementors and parents)", () => {
    for (const id of ["impl-invoice-calculator", "impl-notifier-contract", "impl-report-contract", "impl-repository-generic", "impl-exporter-contract", "card-report-contract"]) {
        it(`${id}: the concrete classes that satisfy the contract, the abstract ones beside them`, () => {
            const { from, expect } = task(id);
            const { concrete, abstract } = contractClasses(from);

            assert.deepEqual(sorted(concrete), sorted(expect.implementations.map(oneLine)), `${id}: implementations`);
            assert.equal(concrete.length, expect.exact_count, `${id}: exact_count`);
            assert.deepEqual(sorted(abstract), sorted((expect.optional_sites ?? []).map(oneLine)), `${id}: optional_sites`);
        });
    }

    it("card-rule-contract: the classes and the plain object literals that carry the contract's members", () => {
        const { from, expect } = task("card-rule-contract");
        const { concrete, members } = contractClasses(from);
        const literals = literalImplementors(members);

        assert.equal(concrete.length, expect.nominal_count, "nominal_count");
        assert.equal(literals.length, expect.structural_count, "structural_count");
        assert.equal(concrete.length + literals.length, expect.exact_count, "exact_count");
        assert.deepEqual(sorted([...concrete, ...literals]), sorted(expect.implementations.map(oneLine)), "implementations");
        for (const site of expect.known_sites) {
            oneLine(site);
        }
    });

    for (const id of ["parents-contract-three", "parents-class-one-plus-two"]) {
        it(`${id}: the extends parent plus the objects copied onto the prototype`, () => {
            const { from, expect } = task(id);
            const table = classTable();
            const entry = table.classes.get(from.symbol);
            assert.ok(entry, `${from.symbol} is not a class under packages/`);
            const parents = [];
            if (entry.parent !== undefined) {
                parents.push(table.classes.get(entry.parent)?.at);
            }
            const mixins = entry.mixins.map((mixin) => table.objects.get(mixin)?.at);

            assert.deepEqual(sorted([...parents, ...mixins]), sorted(expect.implementations.map(oneLine)), `${id}: parents`);
            assert.equal(parents.length + mixins.length, expect.exact_count, `${id}: exact_count`);
            if (expect.extends_count !== undefined) {
                assert.equal(parents.length, expect.extends_count, "extends_count");
                assert.equal(mixins.length, expect.implements_count, "implements_count");
            }
        });
    }
});

describe("keyed counts follow the tree (definition, resolution, import)", () => {
    it("def-dynamic-require: every module the template-literal require can select", () => {
        const { from, expect } = task("def-dynamic-require");
        const line = linesOf(from.file).find((candidate) => candidate.includes(from.needle));
        const template = /require\(`([^`$]*)\$\{[^}]*\}([^`]*)`\)/.exec(line);
        assert.ok(template, "the from line no longer requires a template literal");
        const slash = template[1].lastIndexOf("/");
        const directory = resolve(LANE, dirname(from.file), template[1].slice(0, slash));
        const prefix = template[1].slice(slash + 1);
        const selected = readdirSync(directory)
            .filter((entry) => entry.startsWith(prefix) && entry.endsWith(template[2]))
            .map((entry) => laneRelative(join(directory, entry)));

        assert.deepEqual(sorted(selected), sorted(expect.known_sites.map((site) => site.file)));
        assert.equal(selected.length, expect.exact_count);
        for (const site of expect.known_sites) {
            oneLine(site);
        }
    });

    it("resolution-calculate-through-binding: every method of the asked name that has a body", () => {
        const { from, expect } = task("resolution-calculate-through-binding");
        const methods = [];
        for (const path of countedFiles()) {
            const { sf } = parse(path);
            walkTree(sf, (node) => {
                if (ts.isMethodDeclaration(node) && nameOf(node) === from.symbol && node.body) {
                    methods.push(`${laneRelative(path)}:${lineOfNode(sf, node)}`);
                }
            });
        }

        assert.deepEqual(sorted(methods), sorted(expect.known_sites.map(oneLine)));
        assert.equal(methods.length, expect.exact_count);
        assert.ok(methods.includes(oneLine(expect.candidate)), "the candidate is one of the methods");
    });

    it("imp-glob-import: every export of the module behind the `export *`", () => {
        const { from, expect } = task("imp-glob-import");
        const line = linesOf(from.file).find((candidate) => candidate.includes(from.needle));
        const target = /export \* from "([^"]+)"/.exec(line);
        assert.ok(target, "the from line is no longer an `export *`");
        const file = laneRelative(resolve(LANE, dirname(from.file), target[1]));
        const { sf } = parse(join(LANE, file));
        const exported = [];
        for (const statement of sf.statements) {
            if (statement.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)) {
                const declarations = ts.isVariableStatement(statement) ? statement.declarationList.declarations : [statement];
                for (const declaration of declarations) {
                    exported.push(`${file}:${lineOfNode(sf, declaration)}`);
                }
            }
        }

        assert.deepEqual(sorted(exported), sorted(expect.known_sites.map(oneLine)));
        assert.equal(exported.length, expect.exact_count);
        for (const excluded of expect.must_not_include) {
            assert.ok(!exported.some((at) => at.startsWith(`${excluded}:`)), `${excluded} is not the answer`);
        }
    });
});

describe("keyed counts follow the tree (document symbols, call hierarchy)", () => {
    for (const id of ["docsym-repair-order", "docsym-report-registry"]) {
        it(`${id}: the names the file declares, the N the note states, the floor 0.75 N`, () => {
            const { from, note, expect } = task(id);
            const declared = declaredSymbols(from.file);
            const stated = Number(/N = (\d+)/.exec(note)?.[1]);

            assert.deepEqual(declared, expect.symbols, `${id}: symbols`);
            assert.equal(declared.length, stated, `${id}: the N the note states`);
            assert.equal(expect.min_symbols, Math.floor(0.75 * stated), `${id}: min_symbols`);
            for (const name of expect.must_include) {
                assert.ok(declared.includes(name), `${id}: must_include ${name}`);
            }
        });
    }

    for (const [id, exact] of [
        ["hierarchy-incoming-transition", false],
        ["card-complete-hub", true],
    ]) {
        it(`${id}: distinct calling functions, each listed call line in a different one`, () => {
            const { from, expect } = task(id);
            const callers = callersOf(from.symbol);
            const listed = expect.incoming_includes.map(oneLine);
            const holders = listed.map((at) => [...callers].filter(([, lines]) => lines.includes(at)).map(([key]) => key));

            assert.ok(holders.every((keys) => keys.length === 1), `${id}: a listed line is no call line`);
            assert.equal(new Set(holders.flat()).size, listed.length, `${id}: the listed lines share a caller`);
            assert.ok(callers.size >= expect.min_incoming, `${id}: ${callers.size} callers, floor ${expect.min_incoming}`);
            if (exact) {
                assert.equal(callers.size, expect.min_incoming, `${id}: the note states the callers, not a floor`);
            }
        });
    }
});
