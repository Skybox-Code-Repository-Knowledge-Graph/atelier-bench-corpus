import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import { test } from "node:test";

import { removeWork } from "../work.mjs";

// Writes into a directory for as long as it is told to, and never makes the directory itself again.
const WRITER = `
const { mkdirSync, writeFileSync } = require("node:fs");
const [directory, ms] = process.argv.slice(1);
const end = Date.now() + Number(ms);
for (let count = 0; Date.now() < end; count += 1) {
    try { mkdirSync(directory + "/state"); } catch {}
    try { writeFileSync(directory + "/state/" + (count % 50), "x"); } catch {}
    if (count === 0) { console.log("writing"); }
}`;

async function writing(ms) {
    const directory = mkdtempSync(join(tmpdir(), "atelier-work-"));
    const child = spawn(process.execPath, ["-e", WRITER, directory, String(ms)], { stdio: ["ignore", "pipe", "inherit"] });
    const ended = once(child, "exit");
    await once(child.stdout, "data");
    return { directory, ended };
}

test("a directory that a daemon still writes to is removed once the daemon stops", async () => {
    const { directory, ended } = await writing(1000);
    assert.equal(await removeWork(directory, { pauseMs: 50 }), true);
    await ended;
    assert.equal(existsSync(directory), false);
});

test("nothing to remove is no problem", async () => {
    assert.equal(await removeWork(join(tmpdir(), "atelier-work-never-made")), true);
});
