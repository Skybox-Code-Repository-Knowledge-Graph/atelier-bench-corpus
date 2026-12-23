// Run one command to its end, or to its time limit together with everything it started.

import { spawn } from "node:child_process";
import { performance } from "node:perf_hooks";
import process from "node:process";

/** How long output that something still holds open after the command's exit is waited for. */
const DRAIN_MS = 1000;

/**
 * `{ status, stdout, stderr, seconds, timedOut }`. `seconds` ends at the command's exit, whether or not a
 * daemon it left behind keeps the output open. At `limitMs` its process group is killed and the result
 * is returned, whoever holds the output: a launcher that is killed alone leaves the tool running.
 */
export function runToEnd(binary, args, { env, input = "", limitMs }) {
    return new Promise((done) => {
        const started = performance.now();
        const child = spawn(binary, args, { env, detached: true });
        const streams = [child.stdout, child.stderr];
        const output = { stdout: "", stderr: "" };
        for (const stream of ["stdout", "stderr"]) {
            child[stream].setEncoding("utf8").on("data", (chunk) => {
                output[stream] += chunk;
            });
        }
        let ended = null;
        let drain;
        const end = (result) => {
            clearTimeout(limit);
            clearTimeout(drain);
            // Not closed: a daemon that writes to a closed pipe could be ended by it.
            streams.forEach((stream) => stream.unref?.());
            done({ timedOut: false, seconds: (performance.now() - started) / 1000, ...output, ...result });
        };
        const limit = setTimeout(() => {
            try {
                process.kill(-child.pid, "SIGKILL");
            } catch {
                // The group ended between the limit and the kill.
            }
            child.unref();
            end({ status: null, timedOut: true });
        }, limitMs);
        child.on("error", (error) => end({ status: null, stderr: error.message }));
        child.on("exit", (status, signal) => {
            ended = { status: status ?? signal, seconds: (performance.now() - started) / 1000 };
            clearTimeout(limit);
            drain = setTimeout(() => end(ended), DRAIN_MS);
        });
        child.on("close", () => {
            if (ended) {
                end(ended);
            }
        });
        child.stdin.on("error", () => {});
        child.stdin.end(input);
    });
}
