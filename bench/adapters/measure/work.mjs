// Remove a work directory that a tool may still be writing to.

import { rmSync } from "node:fs";
import { performance } from "node:perf_hooks";
import process from "node:process";
import { setTimeout as sleep } from "node:timers/promises";

/**
 * Remove `directory` and return true, or false when something kept writing to it for `limitMs`. A daemon
 * that outlives its client writes while it shuts down, and rmSync's own retries try only the last
 * rmdir again, without the files that have appeared since.
 */
export async function removeWork(directory, { limitMs = 30000, pauseMs = 250 } = {}) {
    for (const started = performance.now(); ; await sleep(pauseMs)) {
        try {
            rmSync(directory, { recursive: true, force: true });
            return true;
        } catch (error) {
            if (performance.now() - started > limitMs) {
                process.stderr.write(`measure: ${directory} is left behind: ${error.message}\n`);
                return false;
            }
        }
    }
}
