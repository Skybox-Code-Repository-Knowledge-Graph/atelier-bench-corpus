#!/usr/bin/env node
// Score a language server on one lane: copy the lane, start the server on the copy, ask every
// question, write an answer file. The server is whatever the configuration file describes.
//
//   node bench/adapters/lsp/run.mjs --lane go --server bench/adapters/lsp/servers/gopls.json --out go.gopls.json
//   node bench/adapters/lsp/run.mjs --root <lane-shaped dir> --server <config.json> --out answers.json
//
// Protocol, warm-up and configuration: bench/adapters/README.md, "The position protocol".
//
// Exit 0 when an answer file was written, whatever the server did: a server that crashes, hangs or
// never gets ready is recorded as an error per question. Exit 2 when the run could not be made: bad
// arguments or configuration, a variable the configuration names that is not set, a server that is not
// the pinned version or does not state it within 30 seconds, or a component whose version cannot be read.

import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import process from "node:process";

import { questionOf } from "../lib/question.mjs";
import { copyTarget, resolveTarget, uncopiedWarning } from "../lib/target.mjs";
import { laneCopy, PROTOCOL } from "./ask.mjs";
import { componentVersions, fillIn, readConfig, statesVersion } from "./config.mjs";
import { askAll } from "./session.mjs";

const VERSION_MS = 30_000;
const USAGE = "usage: run.mjs (--lane <lane> | --root <dir>) --server <config.json> --out <file> [--keep-work <dir>]";

process.exit(await main(process.argv.slice(2)));

async function main(args) {
    const options = {};
    for (let index = 0; index < args.length; index += 2) {
        const flag = args[index];
        if (!["--lane", "--root", "--server", "--out", "--keep-work"].includes(flag) || args[index + 1] === undefined) {
            return fail(USAGE);
        }
        options[flag.slice(2)] = args[index + 1];
    }
    if (!options.server || !options.out) {
        return fail(USAGE);
    }
    const read = readConfig(options.server);
    if (read.problem) {
        return fail(read.problem);
    }
    const target = resolveTarget(options);
    if (target.problem) {
        return fail(`${target.problem}\n${USAGE}`);
    }

    const work = options["keep-work"] ? resolve(options["keep-work"]) : mkdtempSync(join(tmpdir(), "atelier-lsp-"));
    const state = join(work, "state");
    const dependencies = read.config.dependencies ?? [];
    try {
        const { problem } = copyTarget(target.laneRoot, join(work, target.copyName), [], [state], dependencies);
        if (problem) {
            return fail(problem);
        }
        // The real path: a server may answer with it, and it must be recognised as the lane.
        const root = realpathSync(join(work, target.copyName));
        let config;
        try {
            config = fillIn(read.config, { root, state, env: process.env });
        } catch (error) {
            return fail(`${options.server}: ${error.message}`);
        }
        warn(uncopiedWarning(target, root));
        const missing = dependencies.filter((name) => !existsSync(join(root, name)));
        warn(missing.length === 0 ? null : `warning: ${missing.join(", ")} not installed in ${target.laneRoot}; the server runs without the lane's dependencies`);

        // Caches and user configuration of the server stay inside the work directory.
        rmSync(state, { recursive: true, force: true });
        mkdirSync(state, { recursive: true });
        const env = { ...process.env, NO_COLOR: "1", ...Object.fromEntries(["CACHE", "CONFIG", "DATA", "STATE"].map((kind) => [`XDG_${kind}_HOME`, join(state, kind.toLowerCase())])) };

        for (const { version, version_command: [command, ...versionArgs] } of [config, ...(config.beside ? [config.beside] : [])]) {
            const reported = spawnSync(command, versionArgs, { cwd: root, env, encoding: "utf8", timeout: VERSION_MS, killSignal: "SIGKILL" });
            const output = `${reported.stdout ?? ""}${reported.stderr ?? ""}`;
            if (reported.error || !statesVersion(output, version)) {
                return fail(`${[command, ...versionArgs].join(" ")} does not report ${version}: ${reported.error?.message ?? output.trim().slice(0, 300)}`);
            }
        }

        const { versions, problem: unknown } = componentVersions(config.components);
        if (unknown) {
            return fail(unknown);
        }

        const questions = target.tasks.map((task) => questionOf(task, target.laneRoot)).filter((question) => question !== null);
        const started = Date.now();
        const { answers, differing, problem: failure } = await askAll(config, laneCopy(root), questions, { env });
        warn(failure);
        warn(differing === undefined ? null : `${differing} of ${Object.keys(answers).length} answers differ between the two passes; the second is recorded`);

        // Nothing time-dependent goes into the answer file: two runs over the same lane and the
        // same server must write the same bytes.
        const document = {
            version: 1,
            tool: { name: config.name, version: config.version, ...(config.components ? { components: versions } : {}) },
            lane: target.lane,
            scope: "lane",
            protocol: PROTOCOL,
            run: { dependencies: dependencies.filter((name) => !missing.includes(name)) },
            answers,
        };
        writeFileSync(resolve(options.out), `${JSON.stringify(document, null, 2)}\n`);
        const count = (status) => Object.values(answers).filter((answer) => (answer.status ?? "answered") === status).length;
        process.stderr.write(`${config.name} ${config.version}, lane ${target.lane}: ${count("answered")} answered, ${count("unsupported")} unsupported, ${count("error")} errors, ${Math.round((Date.now() - started) / 1000)}s\n`);
        return 0;
    } finally {
        if (!options["keep-work"]) {
            rmSync(work, { recursive: true, force: true });
        }
    }
}

function warn(message) {
    if (message) {
        process.stderr.write(`lsp adapter: ${message}\n`);
    }
}

function fail(message) {
    process.stderr.write(`lsp adapter: ${message}\n`);
    return 2;
}
