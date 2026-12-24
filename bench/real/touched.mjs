#!/usr/bin/env node
// The sets that a change touches: those the key check of .github/workflows/real.yml runs on.
//
//   node bench/real/touched.mjs --base <commit>
//
// Prints one line of JSON, [{"name":...,"commit":...}], for what HEAD changes against <commit>.
// Exit 0, or 2 when the arguments cannot be used or git cannot answer.

import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import process from "node:process";

import { readRepos } from "./fetch.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

/** What decides the verdict on every key: the check, what it imports, the lists it reads and the job that runs it. */
const EVERY_SET = /^(bench\/real\/((check|fetch|touched)\.mjs|constructs\.json)|bench\/score\/(oracle\.mjs|lib\/.+)|\.github\/workflows\/real\.yml)$/;

/**
 * The entries of `after` that a change touches: all of them when it changes a file of EVERY_SET, else
 * those with a changed file of their own and those whose entry in repos.json is new or another.
 */
export function touchedSets(changed, before, after) {
    if (changed.some((file) => EVERY_SET.test(file))) {
        return after;
    }
    const old = new Map(before.map((repo) => [repo.name, JSON.stringify(repo)]));
    return after.filter((repo) => changed.some((file) => file.startsWith(`bench/real/${repo.name}/`)) || old.get(repo.name) !== JSON.stringify(repo));
}

function git(...args) {
    const run = spawnSync("git", args, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 });
    if (run.status !== 0) {
        throw new Error(`git ${args[0]} failed: ${(run.error?.message ?? run.stderr).trim()}`);
    }
    return run.stdout;
}

function main([flag, base, ...others]) {
    if (flag !== "--base" || !base || others.length > 0) {
        process.stderr.write("usage: touched.mjs --base <commit>\n");
        return 2;
    }
    try {
        const changed = git("diff", "--name-only", "-z", "--no-renames", base, "HEAD").split("\0");
        const before = JSON.parse(git("show", `${base}:bench/real/repos.json`));
        const sets = touchedSets(changed, before, readRepos()).map(({ name, commit }) => ({ name, commit }));
        process.stdout.write(`${JSON.stringify(sets)}\n`);
        return 0;
    } catch (error) {
        process.stderr.write(`touched: ${error.message}\n`);
        return 2;
    }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
    process.exitCode = main(process.argv.slice(2));
}
