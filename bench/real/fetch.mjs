#!/usr/bin/env node
// Fetch one pinned repository and lay its task file over it, which gives a lane-shaped root.
//
//   node bench/real/fetch.mjs --name express --out <dir>
//
// The commit is fetched by its SHA, shallow, so <dir> holds exactly the tree the keys were written
// against. Exit 0 when it does, 2 with one line on stderr when it could not be made.

import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import process from "node:process";

const REAL = dirname(fileURLToPath(import.meta.url));

/** The pinned repositories, in the order of repos.json. */
export function readRepos(real = REAL) {
    return JSON.parse(readFileSync(join(real, "repos.json"), "utf8"));
}

/** Where a repository's task file is kept. */
export function tasksPath(name, real = REAL) {
    return join(real, name, "bench", "tasks.json");
}

/**
 * Fetch `repo` at its commit into `out` and copy `tasks` to bench/tasks.json there. Throws, with
 * the reason, when `out` is not empty, when the commit cannot be fetched, or when the repository
 * has a bench/tasks.json of its own, which the copy would replace.
 */
export function fetchRepository({ repo, tasks, out }) {
    if (!existsSync(tasks)) {
        throw new Error(`${repo.name} has no task file yet: ${tasks}`);
    }
    if (existsSync(out) && readdirSync(out).length > 0) {
        throw new Error(`--out ${out} is not empty`);
    }
    mkdirSync(out, { recursive: true });
    try {
        checkout(repo, out);
    } catch (error) {
        // `out` was empty: empty it again, so the same command can be run once more.
        for (const entry of readdirSync(out)) {
            rmSync(join(out, entry), { recursive: true, force: true });
        }
        throw error;
    }
    mkdirSync(join(out, "bench"), { recursive: true });
    copyFileSync(tasks, join(out, "bench", "tasks.json"));
}

function checkout(repo, out) {
    git(out, "init", "--quiet");
    git(out, "fetch", "--quiet", "--depth", "1", "--no-tags", repo.url, repo.commit);
    if (git(out, "ls-tree", "-r", "--name-only", "FETCH_HEAD", "--", "bench/tasks.json") !== "") {
        throw new Error(`${repo.name} already holds a bench/tasks.json at ${repo.commit}`);
    }
    git(out, "checkout", "--quiet", "--detach", "FETCH_HEAD");
    const head = git(out, "rev-parse", "HEAD");
    if (head !== repo.commit) {
        throw new Error(`${repo.name}: fetched ${head}, not ${repo.commit}`);
    }
}

/** Run git in `cwd` and return its trimmed output. Line endings are left as they are committed. */
function git(cwd, ...args) {
    const run = spawnSync("git", ["-c", "core.autocrlf=false", ...args], {
        cwd,
        encoding: "utf8",
        maxBuffer: 1 << 28,
        env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
    });
    if (run.status !== 0) {
        throw new Error(`git ${args[0]} failed: ${(run.error?.message ?? run.stderr).trim()}`);
    }
    return run.stdout.trim();
}

function main(args) {
    const options = {};
    for (let index = 0; index < args.length; index += 2) {
        if (!["--name", "--out"].includes(args[index]) || !args[index + 1]) {
            return fail("usage: fetch.mjs --name <name> --out <dir>");
        }
        options[args[index].slice(2)] = args[index + 1];
    }
    if (!options.name || !options.out) {
        return fail("usage: fetch.mjs --name <name> --out <dir>");
    }
    const repos = readRepos();
    const repo = repos.find(({ name }) => name === options.name);
    if (repo === undefined) {
        return fail(`unknown repository ${options.name}; the names are ${repos.map(({ name }) => name).join(", ")}`);
    }
    try {
        fetchRepository({ repo, tasks: tasksPath(repo.name), out: resolve(options.out) });
    } catch (error) {
        return fail(error.message);
    }
    process.stderr.write(`${repo.name} at ${repo.commit} in ${options.out}\n`);
    return 0;
}

function fail(message) {
    process.stderr.write(`fetch: ${message}\n`);
    return 2;
}

// Run only as a script: check.mjs and the tests import the functions above.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
    process.exitCode = main(process.argv.slice(2));
}
