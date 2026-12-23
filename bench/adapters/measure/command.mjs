// Run one command to its end, or to its time limit together with everything it started.

import { spawn } from "node:child_process";
import process from "node:process";

/**
 * `{ status, stdout, stderr }`, as spawnSync gives them, once the command has ended and closed its
 * output. After `limitMs` its whole process group is killed: a launcher that is killed alone leaves the
 * tool running, and the tool keeps the output open.
 */
export function runToEnd(binary, args, { env, input = "", limitMs }) {
    return new Promise((done) => {
        const child = spawn(binary, args, { env, detached: true });
        const output = { stdout: "", stderr: "" };
        for (const stream of ["stdout", "stderr"]) {
            child[stream].setEncoding("utf8").on("data", (chunk) => {
                output[stream] += chunk;
            });
        }
        let timedOut = false;
        const timer = setTimeout(() => {
            timedOut = true;
            try {
                process.kill(-child.pid, "SIGKILL");
            } catch {
                // The group ended between the limit and the kill.
            }
        }, limitMs);
        const end = (result) => {
            clearTimeout(timer);
            done({ ...output, ...result, timedOut });
        };
        child.on("error", (error) => end({ status: null, stderr: error.message }));
        child.on("close", (status, signal) => end({ status: status ?? signal }));
        child.stdin.on("error", () => {});
        child.stdin.end(input);
    });
}
