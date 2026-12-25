#!/usr/bin/env node
// Make the results of one score-tools run: bench/results/<version>.json with every verdict, small and
// committed, the page bench/results/README.md, and <version>.md with every set in full.
//
//   node bench/results/make.mjs --artifacts <dir> --version 0.12.1 --run 51649269797 --commit <sha>
//   node bench/results/make.mjs --page bench/results/0.12.1.json        # both pages again, from the JSON alone
//
// <dir> holds one directory per artifact, as "gh run download" and actions/download-artifact lay them
// out. Of each only <artifact>/<artifact>.report.json is read, and for skybox by place its answer file
// <artifact>.json: the skybox jobs keep the report of a baseline version in the same directory, and reading
// every report there would mix two versions. As a second guard every skybox report must be of --version.
// The keys are read with git, as they are at --commit, from the checkout this file is in or from --corpus
// <dir>. A commit that is not there has to be fetched first. --out <dir> writes somewhere else than here.
//
// When a version is added, the <version>.json and <version>.md of every earlier one stay as they are, and
// README.md becomes the page of the new one. So make an earlier version again with --out, or before the latest.
//
// The reports of a run before issue #291 state no outcome. Score that run's answers again first, with
// bench/score/score.mjs --format json, each into the place of its report: 0.12.0 and 0.12.1 were made so.
//
// Exit 2, with one line on stderr, when the input cannot be used. A report that is not there or cannot be
// read is no error: it is named with the reason in the JSON and on the page. Node built-ins only, run from
// anywhere.

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import process from "node:process";

import { readRepos } from "../real/fetch.mjs";
import { isHeldOut } from "../real/held-out.mjs";
import { LANES } from "../score/lib/plan.mjs";
import { byCodeUnit, readJson, reportProblem } from "../score/lib/report.mjs";
import { OUTCOMES } from "../score/lib/score.mjs";
import { decode, encode, serialize } from "./data.mjs";
import { renderFull, renderPage } from "./page.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const VERSION = /^\d+\.\d+\.\d+$/;

// The jobs of score-tools.yml: what a run is called here, the tool its reports must name (null: the
// stock server differs per language), and its artifact for a lane and for a repository of bench/real.
const RUNS = {
    "skybox-by-name": { tool: "skybox", lane: "skybox-", real: "real-skybox-" },
    "skybox-by-place": { tool: "skybox", lane: "skybox-place-", real: "real-skybox-place-" },
    "codebase-memory-mcp": { tool: "codebase-memory-mcp", lane: "cbm-", real: "real-codebase-memory-mcp-" },
    "name-only": { tool: "name-only", lane: "name-only-", real: "real-name-only-" },
    "language-server": { tool: null, lane: "lsp-stock-", real: "real-lsp-stock-" },
};
const artifactOf = (key, kind, set) => `${RUNS[key][kind]}${set}`;

// The adapter of the place protocol begins the note of an answer with the status of the reply. This is
// the one in which skybox says that it could not decide and lists candidates (bench/adapters/README.md).
const CANDIDATES = /^candidates\b/;

/** The sets a run scores: the lanes, then the repositories of bench/real. */
function plannedSets(version) {
    return [
        ...LANES.map((lane) => ({ name: lane, kind: "lane", language: lane, held_out: false })),
        ...readRepos().map((repo) => ({
            name: repo.name,
            kind: "real",
            language: repo.language,
            held_out: isHeldOut(repo.held_out_for_skybox, version),
        })),
    ];
}

/**
 * The report of one artifact, or the reason why there is none to use. That of skybox by place comes with
 * the answers: the scorer counts a list of candidates as an empty answer, and only they tell the two apart.
 */
function readReport(artifacts, artifact, key) {
    const file = (name) => join(artifacts, artifact, name);
    if (!existsSync(file(`${artifact}.report.json`))) {
        return { reason: "no report" };
    }
    const { value: report, problem } = readJson(file(`${artifact}.report.json`));
    // readJson names the path on this machine, which says nothing to a reader of the page.
    const reason = problem ? "not valid JSON" : reportProblem(report);
    if (reason || key !== "skybox-by-place") {
        return { report, reason };
    }
    const answers = readJson(file(`${artifact}.json`)).value?.answers;
    return answers ? { report, answers } : { reason: "its answer file cannot be read" };
}

/** Per task id of a set, a short digest of what is asked and what is expected. Returns { digests } or { problem }. */
function readKeys(corpus, commit, { name, kind }) {
    const path = `${kind === "lane" ? "" : "bench/real/"}${name}/bench/tasks.json`;
    const { status, stdout } = spawnSync("git", ["-C", corpus, "show", `${commit}:${path}`], { encoding: "utf8", maxBuffer: 2 ** 28 });
    if (status !== 0) {
        return { problem: `${name}: cannot read ${path} at ${commit}; is that commit fetched?` };
    }
    const digest = ({ surface, from, expect }) => createHash("sha256").update(JSON.stringify([surface, from, expect])).digest("hex").slice(0, 8);
    return { digests: new Map(JSON.parse(stdout).tasks.map((task) => [task.id, digest(task)])) };
}

/** Read the reports of one run into the form data.mjs describes. Returns { doc } or { problem }. */
export function collect({ artifacts, version, run, commit, corpus = resolve(HERE, "../..") }) {
    const sets = {};
    const missing = {};
    for (const { name, ...set } of plannedSets(version)) {
        const tools = {};
        const tasks = {};
        let first = null;
        for (const [key, { tool }] of Object.entries(RUNS)) {
            const artifact = artifactOf(key, set.kind, name);
            const { report, answers, reason } = readReport(artifacts, artifact, key);
            if (reason) {
                missing[artifact] = reason;
                continue;
            }
            const problem = mismatch(report, { tool, version, name });
            if (problem) {
                return { problem: `${artifact}: ${problem}` };
            }
            const ids = report.results.map(({ id }) => id).sort(byCodeUnit).join("\n");
            if (first !== null && first.ids !== ids) {
                return { problem: `${artifact}: its tasks are not those of ${first.artifact}` };
            }
            first ??= { artifact, ids };

            tools[key] = report.tool;
            for (const result of report.results) {
                const task = (tasks[result.id] ??= { surface: result.surface });
                if (result.class) {
                    task.rule = result.rule;
                    task.class = result.class;
                }
                // The report of a place run lists the surfaces that protocol does not ask as UNANSWERED.
                // They are asked in the run by name, and are no part of this one.
                if (key !== "skybox-by-place" || result.protocol === "place") {
                    const listed = result.outcome === "nothing" && CANDIDATES.test(answers?.[result.id]?.note ?? "");
                    task[key] = { protocol: result.protocol, verdict: result.verdict, outcome: listed ? "candidates" : result.outcome };
                }
            }
        }
        if (first !== null) {
            const { digests, problem } = readKeys(corpus, commit, { name, ...set });
            const unknown = problem ? undefined : Object.keys(tasks).find((id) => !digests.has(id));
            if (problem || unknown !== undefined) {
                return { problem: problem ?? `${name}: ${unknown} has no key at ${commit}` };
            }
            for (const [id, task] of Object.entries(tasks)) {
                task.digest = digests.get(id);
            }
            sets[name] = { ...set, tools, tasks };
        }
    }
    if (Object.keys(sets).length === 0) {
        return { problem: `no score report in ${artifacts}` };
    }
    return { doc: { version: 1, skybox: version, run, commit, missing, sets } };
}

function mismatch(report, { tool, version, name }) {
    if (tool !== null && report.tool.name !== tool) {
        return `the report is of ${report.tool.name}, not of ${tool}`;
    }
    if (tool === "skybox" && report.tool.version !== version) {
        return `the report is of skybox ${report.tool.version}, not of ${version}`;
    }
    if (report.lane !== name) {
        return `the report is for ${report.lane}, not for ${name}`;
    }
    const without = report.results.find(({ outcome }) => !OUTCOMES.includes(outcome));
    return without === undefined ? null : `${without.id} has no known outcome; score the answers again with this checkout`;
}

/**
 * What a skybox version changed against the one before it: every task whose outcome differs, per set and
 * way of asking. An outcome says the verdict, but for the two verdicts of a task that was not asked.
 * Two kinds of task are not compared and are counted apart: `no_report`, where one of the two runs has no
 * report of the set, and `changed`, where it is not the same question: its key, rule, class or protocol
 * differs, or one side does not have the task.
 */
export function changesSince(before, after) {
    const changes = [];
    let compared = 0;
    const notCompared = { no_report: 0, changed: 0 };
    for (const key of ["skybox-by-name", "skybox-by-place"]) {
        for (const set of new Set([...Object.keys(before.sets), ...Object.keys(after.sets)])) {
            const [was, now] = [before, after].map((doc) => doc.sets[set]?.tasks ?? {});
            const artifact = artifactOf(key, (after.sets[set] ?? before.sets[set]).kind, set);
            const noReport = [before, after].some((doc) => Object.hasOwn(doc.missing, artifact));
            for (const id of new Set([...Object.keys(was), ...Object.keys(now)])) {
                const [left, right] = [was[id]?.[key], now[id]?.[key]];
                if (left === undefined && right === undefined) {
                    continue;
                }
                if (noReport) {
                    notCompared.no_report += 1;
                    continue;
                }
                if (left === undefined || right === undefined || ["digest", "rule", "class"].some((field) => was[id][field] !== now[id][field]) || (was[id].rule !== undefined && left.protocol !== right.protocol)) {
                    notCompared.changed += 1;
                    continue;
                }
                compared += 1;
                if (left.outcome !== right.outcome) {
                    changes.push({ run: key, set, id, before: left.outcome, after: right.outcome });
                }
            }
        }
    }
    return { skybox: before.skybox, run: before.run, commit: before.commit, compared, not_compared: notCompared, changes };
}

/** The committed results of the highest version below this one, or null. */
function resultsBefore(version) {
    const number = (text) => text.split(".").map(Number);
    const compare = (left, right) => number(left).map((part, index) => part - number(right)[index]).find((step) => step !== 0) ?? 0;
    const earlier = readdirSync(HERE)
        .filter((name) => name.endsWith(".json") && VERSION.test(name.slice(0, -5)))
        .map((name) => name.slice(0, -5))
        .filter((name) => compare(name, version) < 0)
        .sort(compare);
    return earlier.length === 0 ? null : decode(JSON.parse(readFileSync(join(HERE, `${earlier.at(-1)}.json`), "utf8")));
}

function writePages(out, doc) {
    writeFileSync(join(out, "README.md"), renderPage(doc));
    writeFileSync(join(out, `${doc.skybox}.md`), renderFull(doc));
}

function main(args) {
    const options = { out: HERE };
    for (let index = 0; index < args.length; index += 2) {
        const flag = args[index]?.slice(2);
        if (!args[index].startsWith("--") || !["artifacts", "version", "run", "commit", "corpus", "out", "page"].includes(flag) || args[index + 1] === undefined) {
            return fail(`unknown argument, or one without a value: ${args[index]}`);
        }
        options[flag] = args[index + 1];
    }
    const out = resolve(options.out);

    if (options.page) {
        const read = readJson(resolve(options.page));
        if (read.problem) {
            return fail(read.problem);
        }
        mkdirSync(out, { recursive: true });
        writePages(out, decode(read.value));
        return 0;
    }

    if (!options.artifacts || !VERSION.test(options.version ?? "") || !/^\d+$/.test(options.run ?? "") || !/^[0-9a-f]{40}$/.test(options.commit ?? "")) {
        return fail("usage: make.mjs --artifacts <dir> --version <x.y.z> --run <run id> --commit <full sha> [--corpus <dir>] [--out <dir>] | --page <version.json> [--out <dir>]");
    }
    const { doc, problem } = collect({ ...options, artifacts: resolve(options.artifacts), ...(options.corpus && { corpus: resolve(options.corpus) }) });
    if (problem) {
        return fail(problem);
    }
    const before = resultsBefore(doc.skybox);
    doc.since = before === null ? null : changesSince(before, doc);
    const encoded = encode(doc, Object.keys(RUNS));
    if (encoded.problem) {
        return fail(encoded.problem);
    }
    mkdirSync(out, { recursive: true });
    writeFileSync(join(out, `${doc.skybox}.json`), `${serialize(encoded.committed)}\n`);
    writePages(out, doc);
    return 0;
}

function fail(message) {
    process.stderr.write(`results: ${message}\n`);
    return 2;
}

// Run only as a script: the tests import the functions above.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
    process.exitCode = main(process.argv.slice(2));
}
