// How codebase-memory-mcp (cbm) is run: shared by the scored run (run.mjs) and the measurement
// (../measure/), so that what is measured is what is scored.

import { join } from "node:path";
import { spawnSync } from "node:child_process";
import process from "node:process";

import { parseEnvelope } from "./ask.mjs";

/** The protocol of each surface, and of a `surface:kind` that differs: the answer file's `protocol`. */
export const PROTOCOL = { definition: "raw", resolution: "raw", "import-precision": "raw", document_symbol: "file", "parse-negative": "file", diagnostics: "file" };

export const STATE_DIRS = [".codebase-memory"];

/** Without arguments cbm serves MCP over stdio. */
export const SERVE_ARGS = [];

/** The version the binary reports, or undefined. */
export function versionOf(binary) {
    const reported = spawnSync(binary, ["--version"], { encoding: "utf8" });
    return (reported.stdout ?? "").match(/^codebase-memory-mcp (\S+)/m)?.[1];
}

/** The environment that keeps cbm's state in `home`, a directory that must exist. */
export const environment = (home) => ({ ...process.env, HOME: home, XDG_CACHE_HOME: join(home, ".cache"), XDG_CONFIG_HOME: join(home, ".config"), NO_COLOR: "1" });

/** The index command for `directory` under the name `project`, as `{ args, input }`. */
export const indexCommand = (directory, project) => ({ args: ["cli", "--json", "index_repository"], input: JSON.stringify({ repo_path: directory, name: project }) });

/**
 * The report a finished index command printed. Throws, saying what is wrong, when cbm did not index
 * `project`.
 */
export function indexReport({ status, stdout, stderr }, project) {
    const { text, isError } = parseEnvelope(stdout, "index_repository", status, stderr);
    let report;
    try {
        report = JSON.parse(text);
    } catch {
        throw new Error(`index_repository reply is not JSON: ${text.slice(0, 300)}`);
    }
    if (isError || report.status !== "indexed" || report.project !== project) {
        throw new Error(`index_repository: ${text.slice(0, 300)}`);
    }
    return report;
}

/** What is wrong with a finished index command, or null. */
export function indexProblem(result, project) {
    try {
        indexReport(result, project);
        return null;
    } catch (error) {
        return error.message;
    }
}
