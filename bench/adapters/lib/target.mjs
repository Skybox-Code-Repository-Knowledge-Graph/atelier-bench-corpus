// What an adapter is pointed at, and the copy the tool is given.
//
// A target is one of the six lanes (`--lane go`) or any lane-shaped directory (`--root <dir>`): one
// that holds bench/tasks.json and the source its tasks are keyed against. Either way the tool never
// sees the directory itself, only a copy of it in a temporary location.

import { cpSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { LANES } from "../../score/lib/plan.mjs";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

/** Directories no tool is given: installed dependencies, build output and git's own data. */
const SKIP_IN_COPY = [".git", "node_modules", "target", "vendor", ".venv"];

/**
 * Resolve `--lane` or `--root`, exactly one of them. Returns `{ problem }`, or:
 *
 *   laneRoot  the directory the questions are read from
 *   lane      the answer file's `lane`: what the scorer checks it against, so for a root it is the
 *             `lane` its tasks.json states, or the directory's name when it states none
 *   copyName  the name of the copy's directory
 *   repoName  the name the tool indexes the copy under
 *   tasks     the tasks of bench/tasks.json
 */
export function resolveTarget({ lane, root }) {
    if ((lane === undefined) === (root === undefined)) {
        return { problem: "exactly one of --lane and --root is required" };
    }
    if (lane !== undefined && !LANES.includes(lane)) {
        return { problem: `unknown lane ${lane}; lanes are ${LANES.join(", ")}` };
    }

    const laneRoot = lane !== undefined ? join(REPO_ROOT, lane) : resolve(root);
    const path = join(laneRoot, "bench", "tasks.json");
    let manifest;
    try {
        manifest = JSON.parse(readFileSync(path, "utf8"));
    } catch (error) {
        return { problem: `cannot read ${path}: ${error.message}` };
    }
    if (!Array.isArray(manifest?.tasks)) {
        return { problem: `${path} has no tasks array` };
    }

    const name = lane ?? (typeof manifest.lane === "string" ? manifest.lane : basename(laneRoot));
    // A root names its own lane, so the name is made safe for a directory and a tool's index.
    const slug = name.replace(/[^A-Za-z0-9._-]+/g, "-");
    return { laneRoot, lane: name, copyName: `lane-${slug}`, repoName: `atelier-${slug}`, tasks: manifest.tasks };
}

/** Replace `copy` with a copy of the target, without SKIP_IN_COPY and the tool's own `stateDirs`. */
export function copyTarget(laneRoot, copy, stateDirs = []) {
    const skip = new Set([...SKIP_IN_COPY, ...stateDirs]);
    // The real path, because cpSync copies a linked directory as a link. The target itself is never
    // skipped, whatever it is called.
    const source = realpathSync(laneRoot);
    rmSync(copy, { recursive: true, force: true });
    cpSync(source, copy, { recursive: true, filter: (path) => path === source || !skip.has(basename(path)) });
}
