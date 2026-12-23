#!/usr/bin/env node
// List what one tool does not pass on one lane today: id, verdict and reason, from a score report.
//
//   node bench/score/failing.mjs --report go.report.json
//   node bench/score/failing.mjs --report go.report.json --format markdown >> "$GITHUB_STEP_SUMMARY"
//
// The input is a `node bench/score/score.mjs --format json` report. Node built-ins only, run from
// anywhere. It knows nothing about any tool. Exit 0 when the list was made, whatever its length;
// exit 2 when the input is not a report (one line on stderr names why). The rules are in
// bench/score/README.md.

import { resolve } from "node:path";
import process from "node:process";

import { byCodeUnit, lineLabel, readJson, reportProblem, toolLabel } from "./lib/report.mjs";

// Every verdict that counts against the tool in "passed of scorable", in the order they are listed.
// UNSCORABLE and UNRESOLVED say something about the key or the checkout, not about the tool.
const LISTED = ["FAIL", "ERROR", "UNSUPPORTED", "UNANSWERED"];

// A job summary holds 1 MiB per step, and what goes over it is dropped whole. The text format is
// never cut: it is the copy the artifact keeps.
const MARKDOWN_ROWS = 300;
const MARKDOWN_REASON = 240;

// exitCode, not process.exit: a large stdout through a pipe is written in full first (issue #221).
process.exitCode = main(process.argv.slice(2));

function main(args) {
    const options = parseArgs(args);
    if (options.problem) {
        return fail(options.problem);
    }
    const read = readJson(resolve(options.report));
    if (read.problem) {
        return fail(read.problem);
    }
    const problem = reportProblem(read.value);
    if (problem) {
        return fail(`${options.report} is not a score report: ${problem}`);
    }

    process.stdout.write(options.format === "markdown" ? renderMarkdown(read.value) : renderText(read.value));
    return 0;
}

function parseArgs(args) {
    const options = { format: "text" };
    for (let index = 0; index < args.length; index += 2) {
        const flag = args[index];
        if (flag !== "--report" && flag !== "--format") {
            return { problem: `unknown argument ${flag}` };
        }
        if (args[index + 1] === undefined) {
            return { problem: `${flag} needs a value` };
        }
        options[flag.slice(2)] = args[index + 1];
    }
    if (!options.report) {
        return { problem: "usage: failing.mjs --report <report.json> [--format text|markdown]" };
    }
    if (options.format !== "text" && options.format !== "markdown") {
        return { problem: "--format must be text or markdown" };
    }
    return options;
}

/** The listed tasks by verdict, each group sorted by id: two runs over one report give the same bytes. */
function groupsOf(report) {
    return LISTED.map((verdict) => ({
        verdict,
        entries: report.results.filter((result) => result.verdict === verdict).sort((left, right) => byCodeUnit(left.id, right.id)),
    }));
}

function row(entry, maxReason = Infinity) {
    const reason = String(entry.detail ?? "").replace(/\s+/g, " ").trim();
    const shown = reason.length > maxReason ? `${reason.slice(0, maxReason)}...` : reason;
    return `  ${`${entry.id} [${lineLabel(entry)}]`.replace(/\s+/g, " ")}${shown === "" ? "" : `: ${shown}`}`;
}

function renderText(report) {
    const out = [`failing: ${toolLabel(report.tool)}   lane: ${report.lane}   scope: ${report.scope}`];
    for (const { verdict, entries } of groupsOf(report)) {
        out.push("", `${verdict} (${entries.length})`, ...entries.map((entry) => row(entry)));
    }
    return `${out.join("\n")}\n`;
}

/** The same list for a job summary: folded, and cut to a size the summary holds. */
function renderMarkdown(report) {
    const groups = groupsOf(report);
    const counts = groups.map(({ verdict, entries }) => `${verdict} ${entries.length}`).join(", ");
    const out = [];
    let left = MARKDOWN_ROWS;
    for (const { verdict, entries } of groups) {
        if (entries.length === 0) {
            continue;
        }
        const shown = entries.slice(0, left);
        left -= shown.length;
        out.push(`${verdict} (${entries.length})`, ...shown.map((entry) => row(entry, MARKDOWN_REASON)));
        if (shown.length < entries.length) {
            out.push(`  ... ${entries.length - shown.length} more, in the artifact`);
        }
    }
    // A row starts with two spaces and holds no line break, so no reason can close the fence.
    const body = out.length === 0 ? "Nothing to list." : `\`\`\`\n${out.join("\n")}\n\`\`\``;
    return `<details><summary>Not passed today: ${counts}</summary>\n\n${body}\n\n</details>\n`;
}

function fail(message) {
    process.stderr.write(`failing: ${message}\n`);
    return 2;
}
