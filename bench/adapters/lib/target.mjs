// What an adapter is pointed at, and the copy the tool is given.
//
// A target is one of the six lanes (`--lane go`) or any lane-shaped directory (`--root <dir>`): one
// that holds bench/tasks.json and the source its tasks are keyed against. Either way the tool never
// sees the directory itself, only a copy of it in a temporary location.

import { cpSync, existsSync, lstatSync, readFileSync, readlinkSync, realpathSync, rmSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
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
 *
 * `out`, the answer file's path, is refused inside that directory: the target is only read.
 */
export function resolveTarget({ lane, root, out }) {
    if (root === "") {
        // An unset shell variable. resolve("") would be the current directory.
        return { problem: "--root is empty" };
    }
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

    if (out !== undefined) {
        try {
            const written = realPath(out);
            if (isWithin(written, realPath(laneRoot))) {
                return { problem: `--out ${written} is inside ${laneRoot}, which is only read; choose another --out` };
            }
        } catch (error) {
            return { problem: `cannot write --out ${out}: ${error.message}` };
        }
    }

    const name = lane ?? (typeof manifest.lane === "string" ? manifest.lane : basename(laneRoot));
    // A root names its own lane, so the name is made safe for a directory and a tool's index.
    const slug = name.replace(/[^A-Za-z0-9._-]+/g, "-");
    return { laneRoot, lane: name, copyName: `lane-${slug}`, repoName: `atelier-${slug}`, tasks: manifest.tasks };
}

/**
 * Replace `copy` with a copy of the target, without SKIP_IN_COPY and the tool's own `stateDirs`.
 * `written` holds the other paths the adapter or its tool will write. Returns `{ problem }`, with
 * nothing written or removed, when the target is, contains or lies inside the copy or one of them:
 * replacing the copy would delete the target, and the tool would write into it. The same when one of
 * the paths cannot be used at all (a file where a directory is needed, a loop of links).
 *
 * `dependencies` names the SKIP_IN_COPY directories this adapter's tool is given all the same, whole.
 */
export function copyTarget(laneRoot, copy, stateDirs = [], written = [], dependencies = []) {
    const skip = new Set([...SKIP_IN_COPY, ...stateDirs].filter((name) => !dependencies.includes(name)));
    // The real path, because cpSync copies a linked directory as a link. The target itself is never
    // skipped, whatever it is called.
    const source = realPath(laneRoot);
    let paths;
    try {
        paths = [copy, ...written].map(realPath);
    } catch (error) {
        return { problem: `cannot write the copy: ${error.message}; choose another --keep-work` };
    }
    for (const path of paths) {
        if (isWithin(source, path) || isWithin(path, source)) {
            return { problem: `${path}, which this run writes, overlaps ${source}, the directory to copy; choose another --keep-work` };
        }
    }
    // Written at its real path: through a link to a directory that does not exist yet, mkdir fails.
    const [destination] = paths;
    rmSync(destination, { recursive: true, force: true });
    // Links are copied as written: resolved, a relative one would point back into the target.
    cpSync(source, destination, { recursive: true, verbatimSymlinks: true, filter: (path) => path === source || !skip.has(basename(path)) || inDependency(path) });
    return {};

    /** Inside an installed dependency a directory called `vendor` or `target` is the package's own. */
    function inDependency(path) {
        return relative(source, dirname(path)).split(sep).some((name) => dependencies.includes(name));
    }
}

/**
 * The path with every link resolved, in the file system's own spelling (`native`: two spellings of
 * one directory, where case does not count, must compare equal). What does not exist yet is taken
 * as named, under the real path of its nearest existing parent; a link to something that does not
 * exist yet is followed, since writing through it lands there. Throws on a loop of links and on a
 * file used as a directory.
 */
function realPath(path) {
    const absolute = resolve(path);
    try {
        return realpathSync.native(absolute);
    } catch (error) {
        if (error.code !== "ENOENT") {
            throw error;
        }
        if (lstatSync(absolute, { throwIfNoEntry: false })?.isSymbolicLink()) {
            return realPath(resolve(dirname(absolute), readlinkSync(absolute)));
        }
        return join(realPath(dirname(absolute)), basename(absolute));
    }
}

/** Is `path` the directory `parent`, or inside it? Both are real paths. */
function isWithin(path, parent) {
    const rest = relative(parent, path);
    return rest !== ".." && !rest.startsWith(`..${sep}`) && !isAbsolute(rest);
}

/**
 * The files questions are asked from that the target has and its copy does not (SKIP_IN_COPY took
 * them), as one line of warning; null when there are none. The questions are still asked, but the
 * tool never saw the file, so a miss there is not the tool's.
 */
export function uncopiedWarning({ laneRoot, tasks }, copy) {
    const files = new Set(tasks.map((task) => task?.from?.file).filter((file) => typeof file === "string"));
    const missing = [...files].filter((file) => existsSync(join(laneRoot, file)) && !existsSync(join(copy, file))).sort();
    return missing.length === 0 ? null : `warning: ${missing.length} file(s) that questions are asked from are not in the tool's copy: ${missing.join(", ")}`;
}
