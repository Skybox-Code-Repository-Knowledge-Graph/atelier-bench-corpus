#!/usr/bin/env node
// Make the second reader's copy of a set (GRADING.md, box 2.1): the questions without id, note or expect,
// numbered in a random order, and the notes without the passages that answer one.
//
//   node bench/real/reader-copy.mjs --name koel --out <dir> --map <dir> [--ids <file> | --since <commit>] [--strike <file>]
//
// <out>/<name>.questions.json is for the reader. <map>/<name>.map.json says which id each number is; it is
// written to another directory, which the reader is not given. --ids names the tasks to ask, one id per
// line; --since takes the tasks added or changed after a commit. --strike names passages to take out of
// the notes, one per line, each of which must stand in them. Exit 0 when both files are written, 2 with
// one line on stderr when they could not be.

import { spawnSync } from "node:child_process";
import { randomInt } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import process from "node:process";
import { isDeepStrictEqual } from "node:util";

import { readRepos, tasksPath } from "./fetch.mjs";

const REAL = dirname(fileURLToPath(import.meta.url));

const USAGE = "usage: reader-copy.mjs --name <name> --out <dir> --map <dir> [--ids <file> | --since <commit>] [--strike <file>]";

/** The notes without the passages, which may overlap. Throws when one is not in them. */
function strike(notes, passages) {
    const struck = new Array(notes.length).fill(false);
    for (const passage of passages) {
        let at = notes.indexOf(passage);
        if (at === -1) {
            throw new Error(`the notes do not hold the passage ${JSON.stringify(passage)}`);
        }
        for (; at !== -1; at = notes.indexOf(passage, at + 1)) {
            struck.fill(true, at, at + passage.length);
        }
    }
    return notes.split("").filter((_, at) => !struck[at]).join("").replace(/ {2,}/g, " ").trim();
}

/** The tasks of a set as they were at a commit; none when the set had no task file then. */
function tasksAt(commit, name, real) {
    const git = (...args) => spawnSync("git", args, { cwd: real, encoding: "utf8", maxBuffer: 1 << 28 });
    if (git("rev-parse", "--verify", "--quiet", `${commit}^{commit}`).status !== 0) {
        throw new Error(`${commit} is no commit of this repository`);
    }
    const path = `./${name}/bench/tasks.json`;
    if (git("ls-tree", "--name-only", commit, "--", path).stdout === "") {
        return [];
    }
    return JSON.parse(git("show", `${commit}:${path}`).stdout).tasks;
}

/**
 * The copy of a set's tasks for a reader, and the id behind each of its numbers. `ids` or `since`
 * narrows the tasks, `passages` are struck from the notes. Throws when nothing can be made of them.
 */
export function readerCopy({ name, ids, since, passages = [], real = REAL }) {
    const { notes, tasks } = JSON.parse(readFileSync(tasksPath(name, real), "utf8"));
    let chosen = [...tasks];
    if (ids !== undefined) {
        const unknown = ids.filter((id) => !tasks.some((task) => task.id === id));
        if (unknown.length > 0) {
            throw new Error(`${name} has no task ${unknown.join(", ")}`);
        }
        chosen = tasks.filter(({ id }) => ids.includes(id));
    }
    if (since !== undefined) {
        const before = new Map(tasksAt(since, name, real).map((task) => [task.id, task]));
        chosen = tasks.filter((task) => !isDeepStrictEqual(task, before.get(task.id)));
    }
    if (chosen.length === 0) {
        throw new Error(`${name} has no task to ask`);
    }

    // Shuffled, so a number says nothing about an id or a place in the key.
    for (let last = chosen.length - 1; last > 0; last -= 1) {
        const other = randomInt(last + 1);
        [chosen[last], chosen[other]] = [chosen[other], chosen[last]];
    }
    const questions = chosen.map(({ surface, from, expect }, index) => ({
        number: index + 1,
        surface,
        ...(expect.kind === undefined ? {} : { kind: expect.kind }),
        from,
    }));
    const numbers = Object.fromEntries(chosen.map(({ id }, index) => [index + 1, id]));
    return { copy: { notes: strike(notes, passages), questions }, numbers };
}

/** The lines of a file that say something. */
const linesOf = (path) => readFileSync(path, "utf8").split("\n").map((line) => line.trim()).filter(Boolean);

/**
 * Is the directory `path` the directory `dir` or under it? Both must exist. They are told apart by
 * device and inode, which another spelling, another case or a link does not change.
 */
function isInside(path, dir) {
    const { dev, ino } = statSync(dir);
    for (let at = realpathSync(path); ; at = dirname(at)) {
        const here = statSync(at);
        if (here.dev === dev && here.ino === ino) {
            return true;
        }
        if (at === dirname(at)) {
            return false;
        }
    }
}

function main(args) {
    const options = {};
    for (let index = 0; index < args.length; index += 2) {
        if (!["--name", "--out", "--map", "--ids", "--since", "--strike"].includes(args[index]) || !args[index + 1]) {
            return fail(USAGE);
        }
        const option = args[index].slice(2);
        if (Object.hasOwn(options, option)) {
            return fail(`${args[index]} is given twice`);
        }
        options[option] = args[index + 1];
    }
    const { name, out, map, ids, since, strike: passages } = options;
    if (!name || !out || !map || (ids !== undefined && since !== undefined)) {
        return fail(USAGE);
    }
    const names = readRepos().map((repo) => repo.name);
    if (!names.includes(name)) {
        return fail(`unknown repository ${name}; the names are ${names.join(", ")}`);
    }
    const questions = join(out, `${name}.questions.json`);
    const numbering = join(map, `${name}.map.json`);
    // A map that is written again no longer fits the copy a reader was given.
    const there = [questions, numbering].find((path) => existsSync(path));
    if (there !== undefined) {
        return fail(`${there} is there already`);
    }
    try {
        const { copy, numbers } = readerCopy({
            name,
            since,
            ids: ids === undefined ? undefined : linesOf(ids),
            passages: passages === undefined ? [] : linesOf(passages),
        });
        // Both directories first: only a directory that exists can be compared, and a copy without its map is no use.
        mkdirSync(out, { recursive: true });
        mkdirSync(map, { recursive: true });
        if (isInside(map, out)) {
            return fail("--map must be a directory that is not --out and not under it, since the reader is given --out");
        }
        for (const [path, content] of [[questions, copy], [numbering, numbers]]) {
            writeFileSync(path, `${JSON.stringify(content, null, 2)}\n`, { flag: "wx" });
        }
        process.stderr.write(`${copy.questions.length} questions in ${questions}, their ids in ${numbering}\n`);
    } catch (error) {
        return fail(error.message);
    }
    return 0;
}

function fail(message) {
    process.stderr.write(`reader-copy: ${message}\n`);
    return 2;
}

// Run only as a script: the tests import the function above.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
    process.exitCode = main(process.argv.slice(2));
}
