#!/usr/bin/env node
// The tables of the measurement files, as markdown for a job summary.
//
//   node bench/adapters/measure/report.mjs <file.measure.json> ...
//
// One table each for speed, freshness and scale; a table without files is left out.

import { readFileSync } from "node:fs";
import process from "node:process";

import { KINDS } from "./freshness.mjs";

const PROTOCOLS = ["raw", "file", "anchored"];
const LANES = ["go", "rust", "python", "php", "typescript", "javascript"];

const seconds = (value) => `${value.toFixed(value < 10 ? 2 : 0)} s`;
const milliseconds = (value) => (value === null ? "n/a" : value.toFixed(value < 10 ? 1 : 0));
const megabytes = (memory) => (memory ? `${Math.round(memory.peak_bytes / 2 ** 20)} MiB (${memory.processes})` : "n/a");
const toolLabel = ({ tool }) => `${tool.name} ${tool.version}`;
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
    return `${milliseconds(entry.p50_ms)} / ${milliseconds(entry.p95_ms)} (${entry.questions}${entry.errors > 0 ? `, ${entry.errors} errors` : ""})`;
}

function freshness(entry) {
    const time = (ms) => seconds(ms / 1000);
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

export function render(files) {
    const byToolThenLane = (left, right) => (toolLabel(left) < toolLabel(right) ? -1 : toolLabel(left) > toolLabel(right) ? 1 : LANES.indexOf(left.lane) - LANES.indexOf(right.lane));
    const lanes = files.filter(({ type }) => type === "lane").sort(byToolThenLane);
    const scale = files.filter(({ type }) => type === "scale").sort((left, right) => right.repository.files - left.repository.files || byToolThenLane(left, right));
    const out = ["## Speed, freshness and scale", ""];
    if (files.length === 0) {
        return `${out.join("\n")}\nNo measurement file.\n`;
    }

    const types = [...new Set(files.map(({ runner }) => runner.type))].sort();
    const machines = [...new Set(files.map(({ runner }) => `${runner.cpus} x ${runner.cpu}, ${Math.round(runner.memory_bytes / 2 ** 30)} GiB`))].sort();
    out.push(`Runner: ${types.join("; ")}. Machines: ${machines.join("; ")}.${files.some(({ runner }) => runner.shared) ? " **Shared runners: every figure is indicative.**" : ""} Never part of a verdict or of an accuracy figure. How each figure is taken: \`bench/adapters/MEASUREMENT.md\`.`, "");

    if (lanes.length > 0) {
        out.push("### Speed", "", "Index: median (range) of three runs from nothing. Memory: peak of the process tree, with the most processes alive at once. Latency: p50 / p95 in ms per question (questions). Compare it within one protocol only.", "");
        out.push(table(
            ["Tool", "Lane", "Index", "Index memory", "Server memory", ...PROTOCOLS.map((protocol) => `Latency, ${protocol}`)],
            lanes.map((file) => [toolLabel(file), file.lane, indexTime(file.index), megabytes(highest(file.index)), megabytes(file.server_memory), ...PROTOCOLS.map((protocol) => latency(file.latency[protocol]))]),
        ), "");
        out.push("### Freshness", "", "After an edit and the index command run again beside the running server: does the answer follow, and how long after the edit? \"Not measurable\": the tool did not give the right answer before the edit either.", "");
        out.push(table(
            ["Tool", "Lane", ...KINDS.map((kind) => kind.replace("_", " "))],
            lanes.map((file) => [toolLabel(file), file.lane, ...KINDS.map((kind) => freshness(file.freshness.find((entry) => entry.kind === kind)))]),
        ), "");
    }
    if (scale.length > 0) {
        out.push("### Scale", "", "One index run on a checkout of the pinned commit. Files: tracked by git.", "");
        out.push(table(
            ["Repository", "Commit", "Files", "Tool", "Index", "Index memory"],
            scale.map((file) => [file.repository.name, `\`${file.repository.commit}\``, file.repository.files, toolLabel(file), `${file.index[0].error ? "failed after " : ""}${seconds(file.index[0].seconds)}`, megabytes(file.index[0].memory)]),
        ), "");
    }
    return `${out.join("\n")}\n`;
}

if (process.argv[1]?.endsWith("report.mjs")) {
    process.stdout.write(render(process.argv.slice(2).map((path) => JSON.parse(readFileSync(path, "utf8")))));
}
