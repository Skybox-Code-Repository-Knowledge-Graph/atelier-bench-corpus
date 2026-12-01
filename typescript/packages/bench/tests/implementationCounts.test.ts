/**
 * Recounts every `implementation`, `cardinality` and `multi-parent` task of bench/tasks.json from
 * the tree (issue #223, checklist C and F), under the counting rule the lane notes state. Until
 * this file nothing compared those lists with the code: a fourth class naming PriceRule in its
 * implements clause left impl-type-alias-contract at 3 and every gate green.
 *
 * The rule, read off the syntax tree of every .ts and .tsx file under packages/:
 *   - implementation and cardinality: the concrete, non-generic classes that satisfy the asked
 *     contract. Asked from an interface or a type alias, a class satisfies it when the class, or a
 *     class it extends (at any depth), names it in an `implements` clause, directly or through an
 *     interface that extends it. Asked from a class, they are its concrete subclasses at any depth.
 *     On card-rule-contract only, the structural values count too: a constant whose type
 *     annotation, or whose `satisfies` check, is the contract.
 *   - multi-parent: the declarations the asked type names in its own `extends` and `implements`
 *     clauses, with extends_count and implements_count where the key states them.
 * The counted declarations must be exactly the lines the key lists, and as many as it states.
 *
 * Limits, by name: names are matched as written, so two declarations of one name would make a
 * parent ambiguous (the test then fails and says so); a class is "generic" when it declares type
 * parameters of its own; an anonymous class expression and a structural match that names the
 * contract nowhere are not seen.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import ts from "typescript";
import { describe, expect, it } from "vitest";

const LANE = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

interface Site {
    file: string;
    needle: string;
}

interface Task {
    id: string;
    surface: string;
    from: Site & { symbol: string };
    expect: { exact_count?: number; extends_count?: number; implements_count?: number; implementations?: Site[] };
}

interface Declared {
    kind: "class" | "interface" | "alias";
    name: string;
    at: string;
    concrete: boolean;
    generic: boolean;
    extends: string[];
    implements: string[];
}

function sourceFiles(dir: string, out: string[] = []): string[] {
    for (const entry of readdirSync(dir)) {
        if (entry === "node_modules") {
            continue;
        }
        const path = join(dir, entry);
        if (statSync(path).isDirectory()) {
            sourceFiles(path, out);
        } else if (/\.tsx?$/.test(entry)) {
            out.push(path);
        }
    }

    return out;
}

const files = sourceFiles(join(LANE, "packages")).map((path) => {
    const text = readFileSync(path, "utf8");

    return {
        rel: relative(LANE, path).split("\\").join("/"),
        lines: text.split(/\r?\n/),
        source: ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, path.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS),
    };
});

const declared: Declared[] = [];
/** `file:line` of each constant typed as, or checked with `satisfies` against, a named type. */
const structural = new Map<string, string[]>();

for (const file of files) {
    const at = (node: ts.Node): string => `${file.rel}:${file.source.getLineAndCharacterOfPosition(node.getStart(file.source)).line + 1}`;
    const lastName = (node: ts.Node): string => node.getText(file.source).split(".").at(-1)!;
    const clause = (node: ts.ClassLikeDeclaration | ts.InterfaceDeclaration, token: ts.SyntaxKind): string[] =>
        (node.heritageClauses ?? []).filter((heritage) => heritage.token === token).flatMap((heritage) => heritage.types.map((type) => lastName(type.expression)));
    const visit = (node: ts.Node): void => {
        if (ts.isClassDeclaration(node) && node.name !== undefined) {
            declared.push({
                kind: "class",
                name: node.name.text,
                at: at(node.name),
                concrete: !(node.modifiers ?? []).some((modifier) => modifier.kind === ts.SyntaxKind.AbstractKeyword),
                generic: (node.typeParameters ?? []).length > 0,
                extends: clause(node, ts.SyntaxKind.ExtendsKeyword),
                implements: clause(node, ts.SyntaxKind.ImplementsKeyword),
            });
        } else if (ts.isInterfaceDeclaration(node)) {
            declared.push({ kind: "interface", name: node.name.text, at: at(node.name), concrete: false, generic: false, extends: clause(node, ts.SyntaxKind.ExtendsKeyword), implements: [] });
        } else if (ts.isTypeAliasDeclaration(node)) {
            declared.push({ kind: "alias", name: node.name.text, at: at(node.name), concrete: false, generic: false, extends: [], implements: [] });
        } else if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
            const annotated = node.type !== undefined && ts.isTypeReferenceNode(node.type) ? lastName(node.type.typeName) : undefined;
            const checked = node.initializer !== undefined && ts.isSatisfiesExpression(node.initializer) && ts.isTypeReferenceNode(node.initializer.type)
                ? lastName(node.initializer.type.typeName)
                : undefined;
            for (const contract of new Set([annotated, checked])) {
                if (contract !== undefined) {
                    structural.set(contract, [...(structural.get(contract) ?? []), at(node.name)]);
                }
            }
        }
        ts.forEachChild(node, visit);
    };
    visit(file.source);
}

/** The one declaration of a name; a name declared twice (a merge aside) cannot be followed. */
function named(name: string): Declared | undefined {
    const found = declared.filter((candidate) => candidate.name === name);
    const kinds = new Set(found.map((candidate) => candidate.kind));
    if (found.length > 1 && kinds.size === 1) {
        throw new Error(`${name} is declared ${found.length} times as a ${found[0]!.kind}: ${found.map((candidate) => candidate.at).join(", ")}`);
    }

    return found.find((candidate) => candidate.kind === "class") ?? found[0];
}

/** Whether an interface (or alias) name is `contract` or extends it at any depth. */
function interfaceReaches(name: string, contract: string, seen = new Set<string>()): boolean {
    if (name === contract) {
        return true;
    }
    if (seen.has(name)) {
        return false;
    }
    seen.add(name);
    const found = declared.find((candidate) => candidate.name === name && candidate.kind === "interface");

    return (found?.extends ?? []).some((parent) => interfaceReaches(parent, contract, seen));
}

/** Whether a class satisfies `contract` itself or through a class it extends. */
function classSatisfies(item: Declared, contract: string, seen = new Set<string>()): boolean {
    if (seen.has(item.at)) {
        return false;
    }
    seen.add(item.at);
    if (item.implements.some((name) => interfaceReaches(name, contract))) {
        return true;
    }
    const parent = item.extends[0] === undefined ? undefined : named(item.extends[0]);

    return parent !== undefined && parent.kind === "class" && classSatisfies(parent, contract, seen);
}

/** Whether a class extends `ancestor` at any depth. */
function classExtends(item: Declared, ancestor: Declared, seen = new Set<string>()): boolean {
    if (seen.has(item.at)) {
        return false;
    }
    seen.add(item.at);
    const parent = item.extends[0] === undefined ? undefined : named(item.extends[0]);

    return parent !== undefined && parent.kind === "class" && (parent.at === ancestor.at || classExtends(parent, ancestor, seen));
}

function oneLine(site: Site): string {
    const found = files.find((candidate) => candidate.rel === site.file);
    const lines = (found?.lines ?? []).flatMap((line, index) => (line.includes(site.needle) ? [index + 1] : []));
    expect(lines, `${site.file}: ${site.needle}`).toHaveLength(1);

    return `${site.file}:${lines[0]}`;
}

const manifest = JSON.parse(readFileSync(join(LANE, "bench", "tasks.json"), "utf8")) as { tasks: Task[] };
const tasks = manifest.tasks.filter((task) => ["implementation", "cardinality", "multi-parent"].includes(task.surface));

describe("implementation, cardinality and multi-parent counts follow the tree", () => {
    it("finds the lane's list tasks", () => {
        expect(tasks.map((task) => task.id)).toEqual(expect.arrayContaining(["impl-type-alias-contract", "card-rule-contract", "parents-class-one-plus-two"]));
    });

    for (const task of tasks) {
        it(task.id, () => {
            const from = oneLine(task.from);
            const anchor = declared.find((candidate) => candidate.at === from && candidate.name === task.from.symbol);
            expect(anchor, `${from} declares no class, interface or type alias named ${task.from.symbol}`).toBeDefined();
            const keyed = (task.expect.implementations ?? []).map(oneLine).sort();

            let counted: string[];
            if (task.surface === "multi-parent") {
                const parents = [...anchor!.extends, ...anchor!.implements].map((name) => named(name));
                expect(parents.every((parent) => parent !== undefined), "a parent is declared nowhere under packages/").toBe(true);
                counted = parents.map((parent) => parent!.at);
                if (task.expect.extends_count !== undefined && task.expect.implements_count !== undefined) {
                    // An interface writes all its parents after `extends`; a class one, then `implements`.
                    expect([anchor!.extends.length, anchor!.implements.length]).toEqual([task.expect.extends_count, task.expect.implements_count]);
                }
            } else {
                const classes = declared.filter((candidate) => candidate.kind === "class" && candidate.concrete && !candidate.generic);
                counted = anchor!.kind === "class"
                    ? classes.filter((candidate) => classExtends(candidate, anchor!)).map((candidate) => candidate.at)
                    : classes.filter((candidate) => classSatisfies(candidate, anchor!.name)).map((candidate) => candidate.at);
                if (task.id === "card-rule-contract") {
                    counted.push(...(structural.get(anchor!.name) ?? []));
                }
            }

            expect([...counted].sort()).toEqual(keyed);
            expect(counted).toHaveLength(task.expect.exact_count ?? -1);
        });
    }
});
