#!/usr/bin/env node
// Measure one tool on one lane (speed and freshness) or on one large repository (scale), and write a
// measurement file. The format and the protocol are in ../MEASUREMENT.md.
//
//   node bench/adapters/measure/run.mjs --tool skybox --binary <path> --version 0.9.0 --lane go --out skybox-go.measure.json
//   node bench/adapters/measure/run.mjs --tool skybox --binary <path> --version 0.9.0 --repository django/django --checkout <dir> --out scale-skybox-django.measure.json
//
// Nothing here is scored, and the scored run (../<tool>/run.mjs) does not depend on it.
//
// Exit 0 when a measurement file was written. Exit 2 when it could not be: a wrong binary, or a lane
// the tool could not index.

import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { cpus, tmpdir, totalmem } from "node:os";
import { dirname, join, resolve } from "node:path";
import { performance } from "node:perf_hooks";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { McpStdioClient } from "../lib/mcp.mjs";
import { questionOf } from "../lib/question.mjs";
import { copyTarget, resolveTarget } from "../lib/target.mjs";
import { measureEdit, readEdits } from "./freshness.mjs";
import { latencyByProtocol } from "./latency.mjs";
import { MemoryWatch, newMarker } from "./memory.mjs";
import { TOOLS } from "./tools.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const FLAGS = ["--tool", "--binary", "--version", "--lane", "--repository", "--checkout", "--out"];
const USAGE = "usage: run.mjs --tool <tool> --binary <path> --version <x.y.z> (--lane <lane> | --repository <owner/name> --checkout <dir>) --out <file>";
const LANE_INDEX_RUNS = 3;
const INDEX_LIMIT_MS = 40 * 60 * 1000;

async function main(args) {
    const options = {};
    for (let index = 0; index < args.length; index += 2) {
        if (!FLAGS.includes(args[index]) || args[index + 1] === undefined) {
            return fail(USAGE);
        }
        options[args[index].slice(2)] = args[index + 1];
    }
    const { lane, repository, checkout, out } = options;
    const driver = Object.hasOwn(TOOLS, options.tool ?? "") ? TOOLS[options.tool] : null;
    if (!driver || !options.binary || !options.version || !out || (lane === undefined) === (repository === undefined) || (repository === undefined) !== (checkout === undefined)) {
        return fail(USAGE);
    }
    const binary = resolve(options.binary);
    const version = driver.versionOf(binary);
    if (version !== options.version) {
        return fail(`${binary} reports version ${version ?? "(none)"}, pinned ${options.version}`);
    }

    const tool = new Tool(driver, binary);
    const document = {
        version: 1,
        type: lane === undefined ? "scale" : "lane",
        tool: { name: options.tool, version },
        commit: process.env.GITHUB_SHA ?? null,
        runner: runner(),
    };
    try {
        Object.assign(document, lane === undefined ? await measureScale(tool, repository, resolve(checkout)) : await measureLane(tool, lane));
    } catch (error) {
        return fail(error.message);
    }
    writeFileSync(resolve(out), `${JSON.stringify(document, null, 2)}\n`);
    process.stderr.write(`measured ${options.tool} ${version} on ${lane ?? repository}\n`);
    return 0;
}

/** The machine, without its name. */
function runner() {
    const { RUNNER_ENVIRONMENT, ImageOS, ImageVersion } = process.env;
    return {
        type: RUNNER_ENVIRONMENT === undefined ? `local, ${process.platform}` : `${RUNNER_ENVIRONMENT}, ${ImageOS} ${ImageVersion}`,
        cpu: cpus()[0]?.model ?? "unknown",
        cpus: cpus().length,
        memory_bytes: totalmem(),
        shared: RUNNER_ENVIRONMENT === "github-hosted",
    };
}

/** One tool, started on copies and with state of its own; everything it writes is under `work`. */
class Tool {
    constructor(driver, binary) {
        this.driver = driver;
        this.binary = binary;
    }

    /** Run `use(place)` with an empty work directory, removed afterwards. */
    async inWork(use) {
        const work = mkdtempSync(join(realpathSync(tmpdir()), "atelier-measure-"));
        const home = join(work, "home");
        mkdirSync(home);
        const marker = newMarker();
        try {
            return await use({ work, home, marker, env: { ...this.driver.environment(home), ...marker } });
        } finally {
            // A daemon that is still shutting down can write while its directory is removed.
            rmSync(work, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
        }
    }

    /** Run the index command to its end: `{ seconds, memory }`, and `error` when it failed. */
    index({ env, marker }, directory, project) {
        const { args, input } = this.driver.indexCommand(directory, project);
        return new Promise((done) => {
            const watch = new MemoryWatch(marker).start();
            const started = performance.now();
            const child = spawn(this.binary, args, { env, timeout: INDEX_LIMIT_MS });
            const output = { stdout: "", stderr: "" };
            for (const stream of ["stdout", "stderr"]) {
                child[stream].setEncoding("utf8").on("data", (chunk) => {
                    output[stream] += chunk;
                });
            }
            const end = (problem) => done({ seconds: (performance.now() - started) / 1000, memory: watch.stop(), ...(problem ? { error: problem } : {}) });
            child.on("error", (error) => end(error.message));
            child.on("close", (status, signal) => end(this.driver.indexProblem({ status: status ?? signal, ...output }, project)));
            child.stdin.on("error", () => {});
            child.stdin.end(input);
        });
    }

    /** Run `use(call)` with a server on the indexed `directory`. */
    async serving({ env }, directory, project, use) {
        const client = await McpStdioClient.start(this.binary, this.driver.SERVE_ARGS, { env, cwd: directory });
        try {
            return await use(await this.driver.session(client, project));
        } finally {
            await client.end();
        }
    }
}

async function measureLane(tool, lane) {
    const target = resolveTarget({ lane });
    if (target.problem) {
        throw new Error(target.problem);
    }
    const { repoName: project } = target;
    /** A fresh copy of the lane, indexed; throws when the tool cannot index it. */
    const indexed = async (place) => {
        const copy = join(place.work, target.copyName);
        copyTarget(target.laneRoot, copy, tool.driver.STATE_DIRS, [place.home]);
        const index = await tool.index(place, copy, project);
        if (index.error) {
            throw new Error(index.error);
        }
        return { copy, index };
    };

    const index = [];
    while (index.length < LANE_INDEX_RUNS - 1) {
        index.push((await tool.inWork(indexed)).index);
    }

    const questions = [];
    const serverMemory = await tool.inWork(async (place) => {
        const { copy, index: last } = await indexed(place);
        index.push(last);
        const watch = new MemoryWatch(place.marker).start();
        await tool.serving(place, copy, project, async (session) => {
            for (const task of target.tasks) {
                const question = questionOf(task, target.laneRoot);
                if (question === null) {
                    continue;
                }
                let calls = 0;
                const started = performance.now();
                const answer = await tool.driver.ask(question, (name, args) => {
                    calls += 1;
                    return session(name, args);
                });
                const ms = performance.now() - started;
                if (calls > 0) {
                    questions.push({ id: task.id, protocol: tool.driver.PROTOCOL[`${task.surface}:${question.kind}`] ?? tool.driver.PROTOCOL[task.surface], calls, ms, ...(answer?.status === "error" ? { error: true } : {}) });
                }
            }
        });
        return watch.stop();
    });

    const freshness = [];
    for (const edit of readEdits(join(HERE, "edits", `${lane}.json`))) {
        freshness.push(await tool.inWork(async (place) => {
            const { copy } = await indexed(place);
            return tool.serving(place, copy, project, (session) => measureEdit(edit, copy, {
                definition: (name) => tool.driver.ask({ id: edit.id, surface: "definition", kind: null, direction: null, from: { symbol: name, text: name } }, session),
                callers: (name) => tool.driver.callers(name, session),
                update: () => tool.index(place, copy, project),
            }));
        }));
    }
    return { lane, index, questions, latency: latencyByProtocol(questions), server_memory: serverMemory, freshness };
}

async function measureScale(tool, repository, checkout) {
    const pinned = JSON.parse(readFileSync(join(HERE, "repositories.json"), "utf8")).find(({ name }) => name === repository);
    const git = (...args) => execFileSync("git", ["-C", checkout, ...args], { encoding: "utf8", maxBuffer: 1 << 28 });
    const commit = git("rev-parse", "HEAD").trim();
    if (commit !== pinned?.commit) {
        throw new Error(`${checkout} is at ${commit}, ${repository} is pinned at ${pinned?.commit ?? "(nothing)"}`);
    }
    const files = git("ls-files", "-z").split("\0").length - 1;
    // The tool may write its state into the directory, so the checkout is one nobody else uses.
    const index = [await tool.inWork((place) => tool.index(place, checkout, repository.replace("/", "-")))];
    return { repository: { name: repository, commit, files }, index };
}

function fail(message) {
    process.stderr.write(`measure: ${message}\n`);
    return 2;
}

// Last, since a class cannot be used above its declaration.
process.exit(await main(process.argv.slice(2)));
