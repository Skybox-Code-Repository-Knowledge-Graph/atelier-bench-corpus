#!/usr/bin/env node
// Answer one lane with the name-only baseline: list the declaration lines of a copy of the lane, look
// every question's symbol up by bare name, write an answer file. Nothing to install.
//
//   node bench/adapters/name-only/run.mjs --lane go --out go.name-only.json
//   node bench/adapters/name-only/run.mjs --root <lane-shaped dir> --out answers.json
//
// Scope is "lane": only this lane is read. Exit 0 when an answer file was written, 2 when it could
// not be.

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import process from "node:process";

import { questionOf } from "../lib/question.mjs";
import { copyTarget, resolveTarget, uncopiedWarning } from "../lib/target.mjs";
import { PROTOCOL, askNames } from "./ask.mjs";
import { VERSION, indexNames } from "./declarations.mjs";

const USAGE = "usage: run.mjs (--lane <lane> | --root <dir>) --out <file>";

process.exitCode = main(process.argv.slice(2));

function main(args) {
    const options = {};
    for (let index = 0; index < args.length; index += 2) {
        if (!["--lane", "--root", "--out"].includes(args[index]) || args[index + 1] === undefined) {
            return fail(USAGE);
        }
        options[args[index].slice(2)] = args[index + 1];
    }
    if (!options.out) {
        return fail(USAGE);
    }
    const target = resolveTarget(options);
    if (target.problem) {
        return fail(`${target.problem}\n${USAGE}`);
    }

    const work = mkdtempSync(join(tmpdir(), "atelier-name-only-"));
    try {
        const copy = join(work, target.copyName);
        const { problem } = copyTarget(target.laneRoot, copy);
        if (problem) {
            return fail(problem);
        }
        const warning = uncopiedWarning(target, copy);
        if (warning) {
            process.stderr.write(`name-only adapter: ${warning}\n`);
        }

        const lookup = indexNames(copy);
        const answers = {};
        for (const task of target.tasks) {
            const question = questionOf(task, target.laneRoot);
            const answer = question === null ? undefined : askNames(question, lookup);
            if (answer !== undefined) {
                answers[task.id] = answer;
            }
        }
        const document = { version: 1, tool: { name: "name-only", version: VERSION }, lane: target.lane, scope: "lane", protocol: PROTOCOL, answers };
        writeFileSync(resolve(options.out), `${JSON.stringify(document, null, 2)}\n`);
        process.stderr.write(`name-only ${VERSION}, lane ${target.lane}: ${Object.keys(answers).length} answers\n`);
        return 0;
    } finally {
        rmSync(work, { recursive: true, force: true });
    }
}

function fail(message) {
    process.stderr.write(`name-only adapter: ${message}\n`);
    return 2;
}
