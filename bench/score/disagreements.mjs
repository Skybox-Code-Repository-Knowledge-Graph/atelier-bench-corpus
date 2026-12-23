#!/usr/bin/env node
// Every FAIL of one answer file, as a markdown table: which places of the key the tool did not
// return, and which places it returned that the key does not have.
//
//   node bench/score/disagreements.mjs --lane go --answers answers.json
//   node bench/score/disagreements.mjs --root <lane-shaped dir> --answers answers.json
//
// The places are the scorer's own: the plan of the task, resolved as lib/score.mjs resolves it, with
// repeated, optional and known sites. A cell shows at most three and counts the rest. Install the lane's
// dependencies first: a task whose key names a place in them is UNRESOLVED without them, and is only
// counted. Exit 2 when an input cannot be read.

import { readFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import process from "node:process";

import { planTask } from "./lib/plan.mjs";
import { resolveNeedle } from "./lib/resolve.mjs";
import { resolveSites, scoreLane } from "./lib/score.mjs";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SHOWN = 3;

process.exitCode = main(process.argv.slice(2));

function main(args) {
    const [where, value, flag, path] = args;
    if (args.length !== 4 || !["--lane", "--root"].includes(where) || flag !== "--answers") {
        process.stderr.write("usage: disagreements.mjs (--lane <name> | --root <dir>) --answers <file>\n");
        return 2;
    }
    const root = where === "--root" ? resolve(value) : join(REPO_ROOT, value);
    let tasks;
    let answersDoc;
    try {
        ({ tasks } = JSON.parse(readFileSync(join(root, "bench", "tasks.json"), "utf8")));
        answersDoc = JSON.parse(readFileSync(resolve(path), "utf8"));
    } catch (error) {
        process.stderr.write(`disagreements: ${error.message}\n`);
        return 2;
    }
    const lane = where === "--root" ? basename(root) : value;
    const { results } = scoreLane({ root, lane, tasks, answersDoc });
    const byId = new Map(tasks.map((task) => [task.id, task]));
    const failed = results.filter(({ verdict }) => verdict === "FAIL")
        .map(({ id }) => ({ id, ...compare(planTask(byId.get(id), lane), answersDoc.answers[id], root) }));
    const empty = failed.filter(({ nothing }) => nothing);
    const rows = failed.filter(({ nothing }) => !nothing);

    const unresolved = results.filter(({ verdict }) => verdict === "UNRESOLVED").length;

    const out = [`${failed.length} fail: ${rows.length} with an answer the key does not have or that is incomplete, ${empty.length} with nothing returned.`, ""];
    if (unresolved > 0) {
        out.push(`${unresolved} unresolved, left out here: a place of the key is not in the tree. Are the lane's dependencies installed?`, "");
    }
    if (rows.length > 0) {
        out.push("| Task | Key, not returned | Tool, not in the key |", "| --- | --- | --- |");
        out.push(...rows.map(({ id, missing, extra }) => `| ${id} | ${cell(missing) || "all returned"} | ${cell(extra) || "nothing else"} |`), "");
    }
    if (empty.length > 0) {
        out.push(`Nothing returned: ${empty.map(({ id }) => `\`${id}\``).join(", ")}`, "");
    }
    process.stdout.write(out.join("\n"));
    return 0;
}

/** One failed answer against its key: `{ nothing }`, or the `missing` and `extra` entries. */
function compare(plan, answer, root) {
    const returned = answer.locations ?? [];
    const unlocated = answer.unlocated ?? 0;
    if (plan.check === "names") {
        return { nothing: !answer.names?.length, missing: plan.symbols.filter((name) => !answer.names?.includes(name)), extra: (answer.names ?? []).filter((name) => !plan.symbols.includes(name)) };
    }
    if (plan.check === "contains") {
        return { nothing: !answer.text, missing: [`text with ${JSON.stringify(plan.contains)}`], extra: ["text without it"] };
    }
    if (plan.check === "parse") {
        return { nothing: !answer.parse_errors?.length, missing: [plan.file], extra: (answer.parse_errors ?? []).map(({ file }) => file) };
    }

    const resolved = (pairs) => pairs.map((pair) => ({ file: pair.file, line: resolveNeedle(root, pair).line }));
    const { required, neutral } = plan.check === "sites"
        ? resolveSites(root, plan)
        : { required: resolved(plan.check === "target" ? [plan.target] : plan.entries), neutral: resolved(plan.allow) };
    // A caller's range covers the call site inside it; everything else is matched by its line.
    const covers = (location, site) => location.file === site.file
        && (plan.check === "callers" ? location.line <= site.line && site.line <= (location.end_line ?? location.line) : location.line === site.line);
    const place = ({ file, line }) => `${file}:${line}`;
    const unique = (list) => [...new Set(list)];

    const extra = unique(returned.filter((location) => ![...required, ...neutral].some((site) => covers(location, site))).map(place));
    const reversed = (answer.reverse_locations ?? []).filter((location) => required.some((site) => covers(location, site)));
    return {
        nothing: returned.length === 0 && unlocated === 0,
        missing: unique(required.filter((site) => !returned.some((location) => covers(location, site))).map(place)),
        // The opposite direction first: it is what the scorer holds against the answer, and a cell is cut.
        extra: [...reversed.map((location) => `${place(location)} in the opposite direction`), ...extra, ...(unlocated > 0 ? [`${unlocated} outside the lane`] : [])],
    };
}

function cell(entries) {
    const more = entries.length > SHOWN ? ` +${entries.length - SHOWN}` : "";
    return entries.slice(0, SHOWN).map((entry) => `\`${entry}\``).join(", ") + more;
}
