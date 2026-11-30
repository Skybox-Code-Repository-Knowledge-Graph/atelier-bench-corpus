/**
 * Recounts every `resolution` task of bench/tasks.json that states an exact_count and no kind
 * (issue #223, checklist C and F): the call it asks from can dispatch to more than one declaration
 * at run time, exact_count counts them and known_sites lists them all.
 *
 * The rule, as the notes word it, applied to the tree: the asked member (from.symbol) is called on a
 * value typed as a contract; the declarations that can run are the methods of that name written in
 * a class that names the contract in its `implements` clause. The contract is read off the candidate:
 * the first type its class implements. So a new class implementing the contract, or a class that
 * stops implementing it, moves the count and fails here until the key is recounted.
 *
 * Limits, by name: only a class that writes the contract in its own `implements` clause is seen. A
 * subclass that overrides the method without repeating the clause, and an object literal passed
 * where the contract is expected, are not; the lane has neither for the one task counted today,
 * and a reviewer reading a new one has to recount by hand.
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
    expect: { kind?: string; exact_count?: number; candidate?: Site; known_sites?: Site[] };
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
        source: ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true),
    };
});

/** `file:line` of the one line of `site.file` that holds `site.needle`. */
function oneLine(site: Site): string {
    const found = files.find((candidate) => candidate.rel === site.file);
    const lines = (found?.lines ?? []).flatMap((line, index) => (line.includes(site.needle) ? [index + 1] : []));
    expect(lines, `${site.file}: ${site.needle}`).toHaveLength(1);

    return `${site.file}:${lines[0]}`;
}

/** Every method named `member`, with the contracts its class names in `implements`. */
function methodsNamed(member: string): { at: string; contracts: string[] }[] {
    const found: { at: string; contracts: string[] }[] = [];
    for (const file of files) {
        const visit = (node: ts.Node): void => {
            if (ts.isClassLike(node)) {
                const contracts = (node.heritageClauses ?? [])
                    .filter((clause) => clause.token === ts.SyntaxKind.ImplementsKeyword)
                    .flatMap((clause) => clause.types.map((type) => type.expression.getText(file.source)));
                for (const element of node.members) {
                    if (ts.isMethodDeclaration(element) && element.name.getText(file.source) === member && element.body !== undefined) {
                        const line = file.source.getLineAndCharacterOfPosition(element.name.getStart(file.source)).line + 1;
                        found.push({ at: `${file.rel}:${line}`, contracts });
                    }
                }
            }
            ts.forEachChild(node, visit);
        };
        visit(file.source);
    }

    return found;
}

const manifest = JSON.parse(readFileSync(join(LANE, "bench", "tasks.json"), "utf8")) as { tasks: Task[] };
const tasks = manifest.tasks.filter((task) => task.surface === "resolution" && task.expect.kind === undefined && task.expect.exact_count !== undefined);

describe("dispatch counts follow the tree", () => {
    it("finds the lane's counted resolution tasks", () => {
        expect(tasks.map((task) => task.id)).toContain("resolution-calculate-through-binding");
    });

    for (const task of tasks) {
        it(task.id, () => {
            const keyed = (task.expect.known_sites ?? []).map(oneLine).sort();
            const candidate = oneLine(task.expect.candidate!);
            const methods = methodsNamed(task.from.symbol);
            const contract = methods.find((method) => method.at === candidate)?.contracts[0];
            expect(contract, `${candidate} is not a method of a class with an implements clause`).toBeDefined();

            const counted = methods.filter((method) => method.contracts.includes(contract!)).map((method) => method.at).sort();
            expect(counted).toEqual(keyed);
            expect(counted).toHaveLength(task.expect.exact_count!);
            expect(keyed).toContain(candidate);
        });
    }
});
