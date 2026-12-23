// The process tree and its memory: on a made-up /proc on any system, and on Linux with a stand-in that
// allocates (allocate.mjs).

import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";

import { MemoryWatch, newMarker } from "../memory.mjs";

const MIB = 2 ** 20;

function madeUpProc(t) {
    const proc = mkdtempSync(join(tmpdir(), "atelier-proc-"));
    t.after(() => rmSync(proc, { recursive: true, force: true }));
    return {
        proc,
        put(pid, { ppid = 1, started = pid, environ = {}, rss, peak = rss }) {
            const dir = join(proc, String(pid));
            mkdirSync(dir, { recursive: true });
            writeFileSync(join(dir, "stat"), `${pid} (a (b) c) S ${ppid} ${"0 ".repeat(17)}${started} 0 0\n`);
            writeFileSync(join(dir, "environ"), Object.entries(environ).map(([name, value]) => `${name}=${value}\0`).join(""));
            writeFileSync(join(dir, "status"), `Name:\tx\nVmHWM:\t  ${peak} kB\nVmRSS:\t  ${rss} kB\n`);
        },
        end: (pid) => rmSync(join(proc, String(pid)), { recursive: true }),
    };
}

test("the tree is what carries the marker and what descends from that", (t) => {
    const marker = newMarker();
    const { proc, put } = madeUpProc(t);
    put(10, { rss: 1000 });
    const watch = new MemoryWatch(marker, { proc }).start();
    clearInterval(watch.timer);
    put(20, { ppid: 10, environ: marker, rss: 100 });
    put(21, { ppid: 20, rss: 20 });
    put(22, { ppid: 21, rss: 3 });
    put(30, { ppid: 1, environ: { PATH: "/bin", ...marker }, rss: 400 });
    put(40, { ppid: 1, environ: newMarker(), rss: 5000 });
    watch.sample();
    assert.deepEqual(watch.stop(), { peak_bytes: 523 * 1024, processes: 4 });
});

test("a process is recognised once it has its own environment", (t) => {
    const marker = newMarker();
    const { proc, put } = madeUpProc(t);
    const watch = new MemoryWatch(marker, { proc }).start();
    clearInterval(watch.timer);
    put(20, { rss: 7 });
    watch.sample();
    assert.equal(watch.stop(), null);
    put(20, { environ: marker, rss: 9 });
    watch.sample();
    assert.deepEqual(watch.stop(), { peak_bytes: 9 * 1024, processes: 1 });
});

test("a new process's own high-water mark counts, an earlier process's does not", (t) => {
    const marker = newMarker();
    const { proc, put, end } = madeUpProc(t);
    put(20, { environ: marker, rss: 10, peak: 9000 });
    const watch = new MemoryWatch(marker, { proc }).start();
    clearInterval(watch.timer);
    watch.sample();
    assert.equal(watch.stop().peak_bytes, 10 * 1024);
    end(20);
    put(20, { started: 99, environ: marker, rss: 10, peak: 300 });
    watch.sample();
    assert.equal(watch.stop().peak_bytes, 300 * 1024, "the same pid, another process");
});

test("no /proc, no figure", () => {
    const watch = new MemoryWatch(newMarker(), { proc: "/no/such/proc" }).start();
    assert.equal(watch.stop(), null);
});

test("a tool, its child and its detached daemon are summed", { skip: existsSync("/proc") ? false : "Linux only" }, async () => {
    const marker = newMarker();
    const watch = new MemoryWatch(marker).start();
    const tool = spawn(process.execPath, [join(import.meta.dirname, "allocate.mjs"), "tool", "150"], { env: { ...process.env, ...marker }, stdio: ["ignore", "pipe", "inherit"] });
    let output = "";
    tool.stdout.setEncoding("utf8").on("data", (chunk) => {
        output += chunk;
    });
    // The daemon holds the pipe, so it closes when all three have ended.
    await once(tool, "close");
    const memory = watch.stop();
    assert.deepEqual([...output.matchAll(/^(\w+) \d+$/gm)].map((match) => match[1]).sort(), ["child", "daemon", "tool"]);
    // Three times 150 MiB held at once, and node itself, at most 100 MiB in each of up to four processes.
    assert.ok(memory.peak_bytes >= 450 * MIB, `${memory.peak_bytes / MIB} MiB`);
    assert.ok(memory.peak_bytes <= 850 * MIB, `${memory.peak_bytes / MIB} MiB`);
    assert.ok(memory.processes >= 3, `${memory.processes} processes`);
});
