// Peak resident memory of a tool: every process it is made of, summed, sampled from Linux's /proc
// (MEASUREMENT.md, Memory). On a system without /proc there is no figure.

import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const MARKER = "ATELIER_MEASURE";
const SAMPLE_MS = 50;

/** A variable for the tool's environment, by which its processes are found again. */
export const newMarker = () => ({ [MARKER]: randomUUID() });

/** A file of one process, or "" when the process has ended or belongs to someone else. */
function read(proc, pid, name) {
    try {
        return readFileSync(join(proc, pid, name), "utf8");
    } catch {
        return "";
    }
}

/** `{ ppid, started }` of one process; null when it has ended. */
function statOf(proc, pid) {
    // The second field is the command in brackets and can hold spaces and brackets itself.
    const text = read(proc, pid, "stat");
    const fields = text.slice(text.lastIndexOf(")") + 2).split(" ");
    return fields.length < 20 ? null : { ppid: fields[1], started: fields[19] };
}

const kilobytes = (status, field) => Number(new RegExp(`^${field}:\\s+(\\d+) kB$`, "m").exec(status)?.[1] ?? 0);

/**
 * Watches the processes that carry `marker` in their environment, and the descendants of those. The
 * measuring process gives the marker to what it starts and does not carry it itself.
 */
export class MemoryWatch {
    constructor(marker, { proc = "/proc" } = {}) {
        this.needle = `${MARKER}=${marker[MARKER]}`;
        this.proc = proc;
        this.marked = new Map();
        this.earlier = new Set();
        this.peak = 0;
        this.processes = 0;
    }

    start() {
        if (existsSync(this.proc)) {
            // A process that is already running has a high-water mark from before this watch.
            this.earlier = new Set([...this.#alive().values()].map(({ key }) => key));
            this.timer = setInterval(() => this.sample(), SAMPLE_MS);
        }
        return this;
    }

    /** Every process that is alive now, by pid: `{ ppid, key }`. `key` tells a reused pid apart. */
    #alive() {
        const alive = new Map();
        for (const pid of readdirSync(this.proc)) {
            const stat = /^\d+$/.test(pid) ? statOf(this.proc, pid) : null;
            if (stat !== null) {
                alive.set(pid, { ppid: stat.ppid, key: `${pid}:${stat.started}` });
            }
        }
        return alive;
    }

    /** The tool's processes that are alive now, as `{ pid, key }`. */
    #members() {
        const alive = this.#alive();
        const isMarked = (key, pid) => {
            if (this.marked.has(key)) {
                return this.marked.get(key);
            }
            const marked = read(this.proc, pid, "environ").split("\0").includes(this.needle);
            // "No" is final only for a process from before the watch: between fork and exec a new one
            // still shows the environment of its parent.
            if (marked || this.earlier.has(key)) {
                this.marked.set(key, marked);
            }
            return marked;
        };
        const inTree = (pid) => {
            const entry = alive.get(pid);
            return entry !== undefined && (isMarked(entry.key, pid) || inTree(entry.ppid));
        };
        return [...alive].filter(([pid]) => inTree(pid)).map(([pid, { key }]) => ({ pid, key }));
    }

    sample() {
        const members = this.#members();
        let sum = 0;
        for (const { pid, key } of members) {
            const status = read(this.proc, pid, "status");
            sum += kilobytes(status, "VmRSS");
            if (!this.earlier.has(key)) {
                this.peak = Math.max(this.peak, kilobytes(status, "VmHWM") * 1024);
            }
        }
        this.peak = Math.max(this.peak, sum * 1024);
        this.processes = Math.max(this.processes, members.length);
    }

    /** `{ peak_bytes, processes }`, or null when nothing could be sampled. */
    stop() {
        clearInterval(this.timer);
        return this.processes === 0 ? null : { peak_bytes: this.peak, processes: this.processes };
    }
}
