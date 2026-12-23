#!/usr/bin/env node
// Compare two score reports of the same tool on the same lane: before and after, per line.
//
//   node bench/score/compare.mjs --before before.report.json --after after.report.json
//   node bench/score/compare.mjs --before before.report.json --after after.report.json --format json
//
// Both inputs are `node bench/score/score.mjs --format json` reports. Node built-ins only, run from
// anywhere. The comparison knows nothing about any tool: it reads the reports' own fields. Exit 0
// when the comparison was made, whatever it shows (a loss is a result); exit 2 when the inputs
// cannot be compared (one line on stderr names why). The rules are in bench/score/README.md.

import { resolve } from "node:path";
import process from "node:process";

import { CLASS_ORDER, byCodeUnit, lineLabel, readJson, reportProblem, toolLabel } from "./lib/report.mjs";
import { summarize } from "./lib/score.mjs";

// exitCode, not process.exit: a large stdout through a pipe is written in full first (issue #221).
process.exitCode = main(process.argv.slice(2));

function main(args) {
    const options = parseArgs(args);
    if (options.problem) {
        return fail(options.problem);
    }

    const reports = [];
    for (const path of [options.before, options.after]) {
        const read = readJson(resolve(path));
        if (read.problem) {
            return fail(read.problem);
        }
        const problem = reportProblem(read.value);
        if (problem) {
            return fail(`${path} is not a score report: ${problem}`);
        }
        reports.push(read.value);
    }

    const compared = compareReports(reports[0], reports[1]);
    if (compared.problem) {
        return fail(compared.problem);
    }

    process.stdout.write(options.format === "json" ? `${JSON.stringify(compared, null, 2)}\n` : renderText(compared));
    return 0;
}

function parseArgs(args) {
    const options = { format: "text" };
    for (let index = 0; index < args.length; index += 1) {
        const flag = args[index];
        const value = args[index + 1];
        if (flag === "--before" || flag === "--after" || flag === "--format") {
            if (value === undefined) {
                return { problem: `${flag} needs a value` };
            }
            options[flag.slice(2)] = value;
            index += 1;
        } else {
            return { problem: `unknown argument ${flag}` };
        }
    }

    if (!options.before || !options.after) {
        return { problem: "usage: compare.mjs --before <report.json> --after <report.json> [--format text|json]" };
    }
    if (options.format !== "text" && options.format !== "json") {
        return { problem: "--format must be text or json" };
    }
    return options;
}

/**
 * Compare two valid reports. Returns { problem } when they must not be compared (lanes, tool names
 * or scopes differ), otherwise the comparison. Deterministic: ids are sorted, nothing reads a clock.
 */
function compareReports(before, after) {
    if (before.lane !== after.lane) {
        return { problem: `lanes differ: before is ${before.lane}, after is ${after.lane}` };
    }
    if (before.tool.name !== after.tool.name) {
        return { problem: `tool names differ: before is ${before.tool.name}, after is ${after.tool.name}` };
    }
    if (before.scope !== after.scope) {
        return { problem: `scopes differ: before is ${before.scope}, after is ${after.scope}` };
    }

    const beforeById = new Map(before.results.map((result) => [result.id, result]));
    const afterById = new Map(after.results.map((result) => [result.id, result]));
    const ids = [...new Set([...beforeById.keys(), ...afterById.keys()])].sort(byCodeUnit);

    const gained = [];
    const lost = [];
    const changed = [];
    const notCompared = [];
    const notComparedKeys = [];

    for (const id of ids) {
        const was = beforeById.get(id);
        const now = afterById.get(id);
        if (!was || !now) {
            notComparedKeys.push(...[was ?? now].filter((result) => Object.hasOwn(CLASS_ORDER, result.class)).map(lineKey));
            notCompared.push({ id, reason: `only in the ${was ? "before" : "after"} report` });
            continue;
        }
        const differs = ["rule", "class", "protocol"].filter((field) => (was[field] ?? null) !== (now[field] ?? null));
        if (differs.length > 0) {
            const parts = differs.map((field) => `${field} ${was[field] ?? "none"} -> ${now[field] ?? "none"}`);
            notComparedKeys.push(...new Set([was, now].filter((result) => Object.hasOwn(CLASS_ORDER, result.class)).map(lineKey)));
            notCompared.push({ id, reason: parts.join("; ") });
            continue;
        }
        if (was.verdict === now.verdict) {
            continue;
        }
        const entry = { id, class: now.class ?? null, protocol: now.protocol ?? null, before: was.verdict, after: now.verdict };
        if (now.verdict === "PASS") {
            gained.push(entry);
        } else if (was.verdict === "PASS") {
            lost.push(entry);
        } else {
            changed.push(entry);
        }
    }

    return {
        version: 1,
        lane: after.lane,
        scope: after.scope,
        before: { tool: before.tool },
        after: { tool: after.tool },
        lines: lineTable(before.results, after.results, { gained, lost, notComparedKeys }),
        gained,
        lost,
        changed,
        notCompared,
    };
}

/**
 * One line per rule class and protocol, taken from `summarize` (lib/score.mjs) for each side, in the
 * order `summarize` gives them; never added together. A line carries how many of its tasks are in
 * neither gained nor lost because they were not compared.
 */
function lineTable(beforeResults, afterResults, { gained, lost, notComparedKeys }) {
    const columnsOf = (results) => new Map(summarize(results).columns.map((column) => [lineKey(column), column]));
    const beforeColumns = columnsOf(beforeResults);
    const afterColumns = columnsOf(afterResults);
    const tally = (entries) => {
        const counts = new Map();
        for (const entry of entries) {
            const key = typeof entry === "string" ? entry : lineKey(entry);
            counts.set(key, (counts.get(key) ?? 0) + 1);
        }
        return counts;
    };
    const gainedBy = tally(gained);
    const lostBy = tally(lost);
    const notComparedBy = tally(notComparedKeys);
    const side = (column) => ({ pass: column?.pass ?? 0, scorable: column?.scorable ?? 0 });

    // summarize over both sides together gives the one order for the union of the lines.
    return summarize([...beforeResults, ...afterResults])
        .columns.map((column) => {
            const key = lineKey(column);
            return {
                class: column.class,
                protocol: column.protocol,
                before: side(beforeColumns.get(key)),
                after: side(afterColumns.get(key)),
                gained: gainedBy.get(key) ?? 0,
                lost: lostBy.get(key) ?? 0,
                notCompared: notComparedBy.get(key) ?? 0,
            };
        })
        .filter((entry) => entry.before.scorable > 0 || entry.after.scorable > 0);
}

function lineKey(item) {
    return `${item.class}\u0000${item.protocol ?? ""}`;
}

function renderText(compared) {
    const out = [];
    out.push(`compare: ${toolLabel(compared.before.tool)} -> ${toolLabel(compared.after.tool)}   lane: ${compared.lane}   scope: ${compared.scope}`);
    out.push("");

    for (const entry of compared.lines) {
        const label = lineLabel(entry).padEnd(22);
        out.push(`${label}  passed ${entry.before.pass} of ${entry.before.scorable} -> ${entry.after.pass} of ${entry.after.scorable}   (gained ${entry.gained}, lost ${entry.lost}, not compared ${entry.notCompared})`);
    }

    const section = (title, entries, describe) => {
        out.push("");
        out.push(`${title} (${entries.length})`);
        for (const entry of entries) {
            out.push(`  ${describe(entry)}`);
        }
    };
    section("GAINED", compared.gained, (entry) => `${entry.id}: ${entry.before} -> ${entry.after} [${lineLabel(entry)}]`);
    section("LOST", compared.lost, (entry) => `${entry.id}: ${entry.before} -> ${entry.after} [${lineLabel(entry)}]`);
    section("CHANGED", compared.changed, (entry) => `${entry.id}: ${entry.before} -> ${entry.after} [${lineLabel(entry)}]`);
    section("NOT COMPARED", compared.notCompared, (entry) => `${entry.id}: ${entry.reason}`);

    return `${out.join("\n")}\n`;
}

function fail(message) {
    process.stderr.write(`compare: ${message}\n`);
    return 2;
}
