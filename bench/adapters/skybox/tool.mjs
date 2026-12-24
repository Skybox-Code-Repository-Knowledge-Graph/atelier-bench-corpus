// How skybox is run: shared by the scored run (run.mjs) and the measurement (../measure/), so that what
// is measured is what is scored.

import { spawnSync } from "node:child_process";
import process from "node:process";

/** The protocol of each surface, and of a `surface:kind` that differs: the answer file's `protocol`. */
export const PROTOCOL = { definition: "raw", resolution: "raw", "import-precision": "raw", hover: "anchored", call_hierarchy: "anchored", references: "anchored", implementation: "anchored", cardinality: "anchored", "multi-parent": "anchored", document_symbol: "file", direction: "anchored", "direction:declaration_merge": "raw", "parse-negative": "file", diagnostics: "file" };

export const STATE_DIRS = [".skybox"];

export const SERVE_ARGS = ["mcp", "serve", "--transport", "stdio"];

/** The version the binary reports, or undefined. */
export function versionOf(binary) {
    const reported = spawnSync(binary, ["--version"], { encoding: "utf8" });
    return (reported.stdout ?? "").match(/^skybox (\S+)/m)?.[1];
}

/** The environment that keeps skybox's state in `home`. */
export const environment = (home) => ({ ...process.env, SKYBOX_HOME: home, NO_COLOR: "1" });

/** The index command for `directory` under the name `project`, as `{ args, input }`. */
export const indexCommand = (directory, project) => ({ args: ["index", directory, "--no-embed", "--name", project], input: "" });

/** What is wrong with a finished index command, or null. */
export function indexProblem({ status, stdout, stderr }) {
    return status === 0 ? null : `skybox index exited ${status}: ${(stderr || stdout || "").slice(-600)}`;
}

/** The names of the tools a server lists, from every page of the list. */
export async function toolNames(client) {
    const names = [];
    let cursor;
    do {
        const page = await client.request("tools/list", cursor === undefined ? {} : { cursor });
        names.push(...page.tools.map(({ name }) => name));
        cursor = page.nextCursor;
    } while (cursor);
    return names;
}

/** `call(tool, args)` for one indexed project, on a server that has just been started. */
export async function openSession(client, project) {
    const guide = (await client.callTool("skybox_guide", {})).text;
    const guideAck = guide.match(/gack_[0-9a-f]+/)?.[0];
    return (tool, args) => client.callTool(tool, { ...args, repo: project, ...(guideAck ? { guide_ack: guideAck } : {}) });
}
