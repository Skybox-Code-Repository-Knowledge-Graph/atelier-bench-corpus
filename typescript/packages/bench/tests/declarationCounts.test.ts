/**
 * Recounts the keyed counts of bench/tasks.json that the reference, implementation, dispatch and
 * document-symbol tests do not reach (issue #223, B4), each under the rule the lane notes state:
 *
 *   - definition tasks that count overload signatures (exact_count): every function or method of
 *     the asked name that is declared without a body, in any .ts or .tsx file under packages/. The
 *     implementation signature carries a body and is the candidate, never a counted site.
 *   - declaration merges (kind declaration_merge: the resolution and direction tasks): the
 *     declarations of the merged name in the file the first known site sits in. The name is read
 *     off that site, so no name is written here. A class, interface, enum or namespace of that name
 *     at the top level of the file is one declaration of the merge.
 *   - the glob import (kind glob): the names the module behind `export * from` exports at the top
 *     level, read from the task's own from line.
 *   - the call-hierarchy floors (min_incoming): the callers of the asked name, a caller being the
 *     innermost function (a method, a function, an arrow function) that holds a call of it. The
 *     note of a task that words its floor as "at least" is checked as a floor, with every listed
 *     site one of the callers; a note that states the callers without it is checked for equality,
 *     so one more caller makes the key stale instead of passing.
 *
 * The asked names are read from the tasks and never written here: this directory is part of what
 * the reference counts walk, and a name written here would be a site. Limits, by name: a name is
 * matched as written, not by the symbol it binds to, so a second declaration of the same name would
 * count (the test then fails and says so).
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, posix, relative } from "node:path";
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
    note?: string;
    from: Site & { symbol: string };
    expect: {
        kind?: string;
        exact_count?: number;
        min_incoming?: number;
        known_sites?: Site[];
        incoming_includes?: Site[];
        must_include?: string[];
        candidate?: Site;
    };
}

interface Loaded {
    rel: string;
    lines: string[];
    source: ts.SourceFile;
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

const files: Loaded[] = sourceFiles(join(LANE, "packages")).map((path) => {
    const text = readFileSync(path, "utf8");

    return {
        rel: relative(LANE, path).split("\\").join("/"),
        lines: text.split(/\r?\n/),
        source: ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, path.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS),
    };
});

const loaded = (rel: string): Loaded => {
    const found = files.find((candidate) => candidate.rel === rel);
    expect(found, `${rel} is not a source file of the lane`).toBeDefined();

    return found!;
};

const lineOf = (file: Loaded, node: ts.Node): number => file.source.getLineAndCharacterOfPosition(node.getStart(file.source)).line + 1;

/** `file:line` of the one line of `site.file` that holds `site.needle`. */
function oneLine(site: Site): string {
    const hits = loaded(site.file).lines.flatMap((line, index) => (line.includes(site.needle) ? [index + 1] : []));
    expect(hits, `${site.file}: ${site.needle}`).toHaveLength(1);

    return `${site.file}:${hits[0]}`;
}

function visitAll(file: Loaded, visit: (node: ts.Node) => void): void {
    const walk = (node: ts.Node): void => {
        visit(node);
        ts.forEachChild(node, walk);
    };
    walk(file.source);
}

const manifest = JSON.parse(readFileSync(join(LANE, "bench", "tasks.json"), "utf8")) as { tasks: Task[] };
const tasksWhere = (keep: (task: Task) => boolean): Task[] => manifest.tasks.filter(keep);

describe("overload counts follow the tree", () => {
    const tasks = tasksWhere((task) => task.surface === "definition" && task.expect.exact_count !== undefined && /overload signatures/.test(task.note ?? ""));

    it("finds the lane's counted overload tasks", () => {
        expect(tasks.length).toBeGreaterThanOrEqual(2);
    });

    for (const task of tasks) {
        it(task.id, () => {
            const counted: string[] = [];
            for (const file of files) {
                visitAll(file, (node) => {
                    if (!ts.isFunctionDeclaration(node) && !ts.isMethodDeclaration(node)) {
                        return;
                    }
                    if (node.name !== undefined && node.name.getText(file.source) === task.from.symbol && node.body === undefined) {
                        counted.push(`${file.rel}:${lineOf(file, node)}`);
                    }
                });
            }

            expect(counted.sort()).toEqual((task.expect.known_sites ?? []).map(oneLine).sort());
            expect(counted).toHaveLength(task.expect.exact_count!);
        });
    }
});

describe("declaration merges follow the tree", () => {
    const tasks = tasksWhere((task) => task.expect.kind === "declaration_merge");

    it("finds the lane's merge tasks", () => {
        expect(tasks.length).toBeGreaterThanOrEqual(5);
    });

    const merging = (node: ts.Statement): node is ts.EnumDeclaration | ts.ModuleDeclaration | ts.ClassDeclaration | ts.InterfaceDeclaration =>
        ts.isEnumDeclaration(node) || ts.isModuleDeclaration(node) || ts.isClassDeclaration(node) || ts.isInterfaceDeclaration(node);

    for (const task of tasks) {
        it(task.id, () => {
            const first = oneLine(task.expect.known_sites![0]!);
            const rel = first.slice(0, first.lastIndexOf(":"));
            const atLine = Number(first.slice(first.lastIndexOf(":") + 1));
            const file = loaded(rel);
            const named = file.source.statements.filter(merging).find((node) => node.name !== undefined && lineOf(file, node.name) === atLine);
            expect(named, `${first} is not the name line of a merging declaration`).toBeDefined();
            const merged = named!.name!.getText(file.source);

            const counted = file.source.statements
                .filter(merging)
                .filter((node) => node.name !== undefined && node.name.getText(file.source) === merged)
                .map((node) => `${file.rel}:${lineOf(file, node.name!)}`)
                .sort();

            expect(counted).toEqual(task.expect.known_sites!.map(oneLine).sort());
            expect(counted).toHaveLength(task.expect.exact_count!);
        });
    }
});

describe("glob import counts follow the exporting module", () => {
    const tasks = tasksWhere((task) => task.expect.kind === "glob" && task.surface === "import-precision");

    it("finds the lane's glob task", () => {
        expect(tasks.length).toBeGreaterThanOrEqual(1);
    });

    for (const task of tasks) {
        it(task.id, () => {
            const specifier = /export \* from "([^"]+)"/.exec(task.from.needle);
            expect(specifier, `${task.id}: the from needle is not an export-star line`).not.toBeNull();
            const target = loaded(posix.join(dirname(task.from.file), `${specifier![1]}.ts`));

            const names: string[] = [];
            const declaredAt: string[] = [];
            for (const statement of target.source.statements) {
                const exported = (ts.canHaveModifiers(statement) ? (ts.getModifiers(statement) ?? []) : []).some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword);
                if (!exported) {
                    expect(ts.isExportDeclaration(statement) || ts.isExportAssignment(statement), `${target.rel}: an export form this recount does not read`).toBe(false);
                    continue;
                }
                if (ts.isVariableStatement(statement)) {
                    for (const declaration of statement.declarationList.declarations) {
                        names.push(declaration.name.getText(target.source));
                        declaredAt.push(`${target.rel}:${lineOf(target, statement)}`);
                    }
                } else if ("name" in statement && statement.name !== undefined) {
                    names.push((statement.name as ts.Identifier).getText(target.source));
                    declaredAt.push(`${target.rel}:${lineOf(target, statement)}`);
                } else {
                    throw new Error(`${target.rel}: an exported statement this recount does not read`);
                }
            }

            expect(names).toHaveLength(task.expect.exact_count!);
            for (const name of task.expect.must_include ?? []) {
                expect(names).toContain(name);
            }
            for (const site of task.expect.known_sites ?? []) {
                expect(declaredAt).toContain(oneLine(site));
            }
        });
    }
});

describe("call-hierarchy floors follow the callers in the tree", () => {
    const tasks = tasksWhere((task) => task.surface === "call_hierarchy" && task.expect.min_incoming !== undefined);

    it("finds the lane's floors", () => {
        expect(tasks.length).toBeGreaterThanOrEqual(2);
    });

    for (const task of tasks) {
        it(task.id, () => {
            const callers = new Set<string>();
            const callLines = new Set<string>();
            for (const file of files) {
                visitAll(file, (node) => {
                    if (!ts.isCallExpression(node)) {
                        return;
                    }
                    const callee = node.expression;
                    const called = ts.isPropertyAccessExpression(callee) ? callee.name.text : ts.isIdentifier(callee) ? callee.text : undefined;
                    if (called !== task.from.symbol) {
                        return;
                    }
                    let holder: ts.Node | undefined = node.parent;
                    while (holder !== undefined && !ts.isFunctionLike(holder)) {
                        holder = holder.parent;
                    }
                    callers.add(`${file.rel}:${holder === undefined ? 0 : holder.getStart(file.source)}`);
                    callLines.add(`${file.rel}:${lineOf(file, node)}`);
                });
            }

            const listed = task.expect.incoming_includes!.map(oneLine);
            expect(task.expect.min_incoming).toBeLessThanOrEqual(listed.length);
            expect(callers.size).toBeGreaterThanOrEqual(task.expect.min_incoming!);
            for (const site of listed) {
                expect(callLines, `${site} holds no call of the asked name`).toContain(site);
            }
            if (!/at least/.test(task.note ?? "")) {
                expect(callers.size, "the note states the callers, not a floor").toBe(task.expect.min_incoming);
            }
        });
    }
});
