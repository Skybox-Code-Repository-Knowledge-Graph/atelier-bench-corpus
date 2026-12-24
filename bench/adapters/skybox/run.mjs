#!/usr/bin/env node
// Score skybox on one lane: index a copy of the lane, ask every question, write an answer file.
//
//   node bench/adapters/skybox/run.mjs --lane go --skybox <path to skybox> --version 0.9.0 --out go.skybox.json
//   node bench/adapters/skybox/run.mjs --root <lane-shaped dir> --skybox <path to skybox> --version 0.9.0 --out answers.json
//
// The binary is passed explicitly and must report the pinned version. The lane is copied to a
// temporary directory and indexed there with its own SKYBOX_HOME, so neither the checkout nor the
// caller's skybox registry is touched. Scope is "lane": the tool sees only this lane.
//
// `--protocol place` asks the `definition` tool by the place of a use instead, for the surfaces that are a
// definition lookup and nothing else: a run of its own, with an answer file of its own (place.mjs).
//
// Exit 0 when an answer file was written, whatever skybox answered. Exit 2 when it could not be:
// wrong binary, indexing failed, or the server could not be started. Exit 3, before anything is
// indexed, when `--protocol place` is asked of a skybox whose tools/list has no `definition`.

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import process from "node:process";

import { McpStdioClient } from "../lib/mcp.mjs";
import { questionOf } from "../lib/question.mjs";
import { copyTarget, resolveTarget, uncopiedWarning } from "../lib/target.mjs";
import { askSkybox } from "./ask.mjs";
import { PLACE_PROTOCOL, PLACE_TOOL, askPlace } from "./place.mjs";
import { PROTOCOL, SERVE_ARGS, STATE_DIRS, environment, indexCommand, indexProblem, openSession, toolNames, versionOf } from "./tool.mjs";

const USAGE = "usage: run.mjs (--lane <lane> | --root <dir>) --skybox <binary> --version <x.y.z> --out <file> [--protocol place] [--keep-work <dir>]";

process.exit(await main(process.argv.slice(2)));

async function main(args) {
    const options = {};
    for (let index = 0; index < args.length; index += 2) {
        const flag = args[index];
        if (!["--lane", "--root", "--skybox", "--version", "--out", "--protocol", "--keep-work"].includes(flag) || args[index + 1] === undefined) {
            return fail(USAGE);
        }
        options[flag.slice(2)] = args[index + 1];
    }
    const byPlace = options.protocol === "place";
    if (!options.skybox || !options.version || !options.out || (options.protocol !== undefined && !byPlace)) {
        return fail(USAGE);
    }
    const target = resolveTarget(options);
    if (target.problem) {
        return fail(`${target.problem}\n${USAGE}`);
    }
    const { laneRoot, tasks } = target;

    const binary = resolve(options.skybox);
    const version = versionOf(binary);
    if (version !== options.version) {
        return fail(`${binary} reports version ${version ?? "(none)"}, pinned ${options.version}`);
    }

    const work = options["keep-work"] ? resolve(options["keep-work"]) : mkdtempSync(join(tmpdir(), "atelier-skybox-"));
    const copy = join(work, target.copyName);
    const home = join(work, "home");
    const { repoName } = target;
    const env = environment(home);

    try {
        const { problem } = copyTarget(laneRoot, copy, STATE_DIRS, [home]);
        if (problem) {
            return fail(problem);
        }
        const warning = uncopiedWarning(target, copy);
        if (warning) {
            process.stderr.write(`skybox adapter: ${warning}\n`);
        }

        if (byPlace) {
            let names;
            try {
                // A home of its own: listing the tools must leave nothing behind for the index.
                const lister = await McpStdioClient.start(binary, SERVE_ARGS, { env: environment(join(home, "tools-list")) });
                names = await toolNames(lister).finally(() => lister.close());
            } catch (error) {
                return fail(`skybox tools/list: ${error.message}`);
            }
            if (!names.includes(PLACE_TOOL)) {
                process.stderr.write(`skybox adapter: skybox ${version} is not asked by place: its tools/list has no ${PLACE_TOOL}\n`);
                return 3;
            }
        }

        const started = Date.now();
        const indexing = indexProblem(spawnSync(binary, indexCommand(copy, repoName).args, { env, encoding: "utf8", maxBuffer: 1 << 26 }));
        if (indexing) {
            return fail(indexing);
        }
        const indexSeconds = Math.round((Date.now() - started) / 1000);

        let client;
        try {
            client = await McpStdioClient.start(binary, SERVE_ARGS, { env });
        } catch (error) {
            return fail(`skybox mcp serve: ${error.message}`);
        }

        const answers = {};
        let calls = 0;
        try {
            const session = await openSession(client, repoName);
            const call = async (tool, args) => {
                calls += 1;
                return session(tool, args);
            };

            for (const task of tasks) {
                const question = questionOf(task, laneRoot);
                if (question === null) {
                    continue;
                }
                const answer = await (byPlace ? askPlace : askSkybox)(question, call);
                if (answer !== undefined) {
                    answers[task.id] = answer;
                }
            }
        } finally {
            client.close();
        }

        // Nothing time-dependent goes into the answer file: two runs over the same lane and the
        // same skybox must write the same bytes.
        const document = {
            version: 1,
            tool: { name: "skybox", version },
            lane: target.lane,
            scope: "lane",
            protocol: byPlace ? PLACE_PROTOCOL : PROTOCOL,
            run: { tool_calls: calls },
            answers,
        };
        writeFileSync(resolve(options.out), `${JSON.stringify(document, null, 2)}\n`);
        process.stderr.write(`skybox ${version}, lane ${target.lane}: ${Object.keys(answers).length} answers, ${calls} tool calls, index ${indexSeconds}s\n`);
        return 0;
    } finally {
        if (!options["keep-work"]) {
            rmSync(work, { recursive: true, force: true });
        }
    }
}

function fail(message) {
    process.stderr.write(`skybox adapter: ${message}\n`);
    return 2;
}
