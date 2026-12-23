// Reading a `score.mjs --format json` report: what compare.mjs and failing.mjs share.

import { readFileSync } from "node:fs";

import { VERDICTS } from "./score.mjs";

export const CLASS_ORDER = { exact: 0, recall: 1, behaviour: 2 };
export const CLASS_LABEL = { exact: "exact", recall: "recall-only", behaviour: "behaviour" };

export function readJson(path) {
    let raw;
    try {
        raw = readFileSync(path, "utf8");
    } catch {
        return { problem: `cannot read ${path}` };
    }
    try {
        return { value: JSON.parse(raw) };
    } catch (error) {
        return { problem: `${path} is not valid JSON: ${error.message}` };
    }
}

/** The first reason a value is not a `score.mjs --format json` report, or null. */
export function reportProblem(report) {
    if (report === null || typeof report !== "object" || Array.isArray(report)) {
        return "not a JSON object";
    }
    if (report.version !== 1) {
        return "version is not 1";
    }
    if (report.tool === null || typeof report.tool !== "object" || typeof report.tool.name !== "string" || report.tool.name === "") {
        return "no tool name";
    }
    if (typeof report.lane !== "string" || report.lane === "") {
        return "no lane";
    }
    if (typeof report.scope !== "string" || report.scope === "") {
        return "no scope";
    }
    if (!Array.isArray(report.results)) {
        return "no results array";
    }
    const seen = new Set();
    for (const [index, result] of report.results.entries()) {
        if (result === null || typeof result !== "object" || typeof result.id !== "string" || result.id === "") {
            return `results[${index}] has no id`;
        }
        if (!VERDICTS.includes(result.verdict)) {
            return `${result.id} has no known verdict`;
        }
        if (result.class !== undefined && result.class !== null && !(typeof result.class === "string" && Object.hasOwn(CLASS_ORDER, result.class))) {
            return `${result.id} has an unknown class`;
        }
        // summarize() keys a plain object by surface, so `__proto__` or `constructor` would write
        // onto Object.prototype (issue #221).
        if (typeof result.surface !== "string" || result.surface === "" || result.surface in Object.prototype) {
            return `${result.id} has no valid surface`;
        }
        if (seen.has(result.id)) {
            return `task id ${result.id} appears twice`;
        }
        seen.add(result.id);
    }
    return null;
}

/** "skybox 0.9.0", or the name alone when the report states no version. */
export function toolLabel(tool) {
    return `${tool.name}${typeof tool.version === "string" && tool.version !== "" ? ` ${tool.version}` : ""}`;
}

/** The report line a task counts on: its rule class and protocol. */
export function lineLabel(entry) {
    return `${CLASS_LABEL[entry.class] ?? entry.class}${entry.protocol ? `, ${entry.protocol}` : ""}`;
}

export function byCodeUnit(left, right) {
    return left < right ? -1 : left > right ? 1 : 0;
}
