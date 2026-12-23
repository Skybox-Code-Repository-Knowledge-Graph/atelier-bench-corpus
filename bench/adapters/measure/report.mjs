#!/usr/bin/env node
// The tables of the measurement files, as markdown for a job summary.
//
//   node bench/adapters/measure/report.mjs [--complete] <file.measure.json> ...
//
// One table each for speed, freshness and scale; a table without files is left out. With --complete, as
// in CI, every lane and repository of every tool has a row, and one without a file that can be read says so.

import { readFileSync } from "node:fs";
import process from "node:process";

import { KINDS } from "./freshness.mjs";
import { TOOLS } from "./tools.mjs";

const PROTOCOLS = ["raw", "file", "anchored"];
const LANES = ["go", "rust", "python", "php", "typescript", "javascript"];
const REPOSITORIES = JSON.parse(readFileSync(new URL("./repositories.json", import.meta.url), "utf8"));

const seconds = (value) => `${value.toFixed(value < 10 ? 2 : 0)} s`;
const milliseconds = (value) => (value === null ? "n/a" : value.toFixed(value < 10 ? 1 : 0));
const megabytes = (memory) => (memory ? `${Math.round(memory.peak_bytes / 2 ** 20)} MiB (${memory.processes})` : "n/a");
const gibibytes = ({ memory_bytes: bytes }) => `${Math.round(bytes / 2 ** 30)} GiB`;
const toolLabel = ({ tool }) => (tool.version ? `${tool.name} ${tool.version}` : tool.name);
const table = (head, rows) => [head, head.map(() => "---"), ...rows].map((cells) => `| ${cells.join(" | ")} |`).join("\n");

/** Median and range of the index runs; the middle of an odd number of them. */
function indexTime(runs) {
    const sorted = runs.map((run) => run.seconds).sort((left, right) => left - right);
    return `${seconds(sorted[(sorted.length - 1) / 2])} (${seconds(sorted[0])} to ${seconds(sorted.at(-1))})`;
}

/** The run with the highest peak. */
const highest = (runs) => runs.map((run) => run.memory).reduce((left, right) => ((right?.peak_bytes ?? 0) > (left?.peak_bytes ?? 0) ? right : left));

function latency(entry) {
    if (!entry) {
        return "not asked";
    }
    const high = entry.p95_ms === null ? `max ${milliseconds(entry.max_ms)}` : milliseconds(entry.p95_ms);
    return `${milliseconds(entry.p50_ms)} / ${high} (${entry.questions}${entry.errors > 0 ? `, ${entry.errors} errors` : ""})`;
}

function freshness(entry) {
    const time = (ms) => `${(ms / 1000).toFixed(1)} s`;
    switch (entry?.result) {
        case "reflected":
            return `yes, ${time(entry.reflected_ms)}`;
        case "stale":
            return `no (update took ${time(entry.update_ms)})`;
        case "not_measurable":
            return "not measurable";
        case "error":
            return "error";
        default:
            return "n/a";
    }
}

/** Index memory of a scale run, marked when it comes close to all the machine has. */
function scaleMemory(run, runner) {
    const near = run.memory && run.memory.peak_bytes > 0.8 * runner.memory_bytes;
    return `${megabytes(run.memory)}${near ? `, near the machine's ${gibibytes(runner)}` : ""}`;
}

/** What the tool itself reports it indexed. */
const reported = (value) => value ?? "not reported";

/** The file nodes, and beside them skybox's own line on what it indexed, quoted since skybox does not define it. */
function fileCount({ files, reply }) {
    const line = typeof reply === "string" ? /^Indexed: \d+ changed/m.exec(reply) : null;
    return `${reported(files)}${line ? `, "${line[0]}"` : ""}`;
}

/** Stands for a file that a complete run would have; `have` says whether it is there. */
function absent(files) {
    const tools = Object.keys(TOOLS);
    const have = (name, where) => files.some((file) => file.tool.name === name && where(file));
    return [
        ...tools.flatMap((name) => LANES.filter((lane) => !have(name, (file) => file.lane === lane)).map((lane) => ({ missing: true, type: "lane", tool: { name }, lane }))),
        ...tools.flatMap((name) => REPOSITORIES.filter((repository) => !have(name, (file) => file.repository?.name === repository.name)).map(({ name: repository, commit }) => ({ missing: true, type: "scale", tool: { name }, repository: { name: repository, commit } }))),
    ];
}

/** The tables of `files`. With `complete`, a lane or repository that has no file gets a row that says so. */
export function render(files, { complete = false } = {}) {
    const all = [...files, ...(complete ? absent(files) : [])];
    const byTool = (left, right) => (left.tool.name < right.tool.name ? -1 : left.tool.name > right.tool.name ? 1 : 0);
    const lanes = all.filter(({ type }) => type === "lane").sort((left, right) => byTool(left, right) || LANES.indexOf(left.lane) - LANES.indexOf(right.lane));
    const order = (file) => REPOSITORIES.findIndex(({ name }) => name === file.repository.name);
    const scale = all.filter(({ type }) => type === "scale").sort((left, right) => order(left) - order(right) || byTool(left, right));
    const out = ["## Speed, freshness and scale", ""];
    if (all.length === 0) {
        return `${out.join("\n")}\nNo measurement file.\n`;
    }
    const row = (file, lead, width, cells) => [...lead, ...(file.missing ? ["no measurement file", ...Array(width - 1).fill("")] : cells(file))];

    if (files.length > 0) {
        const types = [...new Set(files.map(({ runner }) => runner.type))].sort();
        const machines = [...new Set(files.map(({ runner }) => `${runner.cpus} x ${runner.cpu}, ${gibibytes(runner)}`))].sort();
        out.push(`Runner: ${types.join("; ")}. Machines: ${machines.join("; ")}.${files.some(({ runner }) => runner.shared) ? " **Shared runners: every figure is indicative.**" : ""} Never part of a verdict or of an accuracy figure. How each figure is taken, and the exact commands: \`bench/adapters/MEASUREMENT.md\`.`, "");
    }
    const speedCells = (file) => [indexTime(file.index), megabytes(highest(file.index)), megabytes(file.server_memory), ...PROTOCOLS.map((protocol) => latency(file.latency[protocol]))];
    const freshnessCells = (file) => KINDS.map((kind) => freshness(file.freshness.find((entry) => entry.kind === kind)));
    const scaleCells = ({ index: [run], runner }) => [`${run.error ? "failed after " : ""}${seconds(run.seconds)}`, scaleMemory(run, runner), runner.cpu, fileCount(run), reported(run.nodes), run.left_out ? `${run.left_out.files} files, ${run.left_out.directories} directories` : "not reported"];
    if (lanes.length > 0) {
        out.push("### Speed", "", "Index: median (range) of three runs from nothing. Memory: peak of the process tree, with the most processes alive at once. Latency: p50 / p95 in ms per question (questions); with fewer than 20 questions the maximum stands in place of p95. Compare it within one protocol only.", "");
        out.push(table(
            ["Tool", "Lane", "Index", "Index memory", "Server memory", ...PROTOCOLS.map((protocol) => `Latency, ${protocol}`)],
            lanes.map((file) => row(file, [toolLabel(file), file.lane], 3 + PROTOCOLS.length, speedCells)),
        ), "");
        out.push("### Freshness", "", "After an edit and the index command run again beside the running server: does the answer follow, and how long after the edit? \"Not measurable\": the tool did not give the right answer before the edit either. The times of codebase-memory-mcp come in steps of about 0.25 s.", "");
        out.push(table(
            ["Tool", "Lane", ...KINDS.map((kind) => kind.replace("_", " "))],
            lanes.map((file) => row(file, [toolLabel(file), file.lane], KINDS.length, freshnessCells)),
        ), "");
    }
    if (scale.length > 0) {
        out.push("### Scale", "", "One index run on a checkout of the pinned commit. The two tools do not do the same work: skybox runs without its embeddings (`--no-embed`), codebase-memory-mcp in its default mode, `full`. Tracked: files tracked by git. Files, nodes and left out: as the tool's own reply counts them, and each counts in its own way. For skybox, Files is the file nodes of its graph and then, quoted, a second count from its reply that skybox does not define.", "");
        out.push(table(
            ["Repository", "Commit", "Tracked", "Tool", "Index", "Index memory", "CPU", "Files", "Nodes", "Left out"],
            scale.map((file) => row(file, [file.repository.name, `\`${file.repository.commit}\``, file.repository.files ?? "", toolLabel(file)], 6, scaleCells)),
        ), "");
    }
    return `${out.join("\n")}\n`;
}

/** The measurement in `path`; none when it cannot be read, so that one bad file does not cost the others. */
function read(path) {
    try {
        return [JSON.parse(readFileSync(path, "utf8"))];
    } catch (error) {
        process.stderr.write(`report: ${path} cannot be read: ${error.message}\n`);
        return [];
    }
}

if (process.argv[1]?.endsWith("report.mjs")) {
    const args = process.argv.slice(2);
    const files = args.filter((arg) => arg !== "--complete").flatMap(read);
    process.stdout.write(render(files, { complete: args.includes("--complete") }));
}
