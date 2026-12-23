// Ending a server, against stand-ins that answer the handshake and then do as they are told.

import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import process from "node:process";
import { test } from "node:test";

import { McpStdioClient } from "../mcp.mjs";

const SERVER = `
require("node:readline").createInterface({ input: process.stdin }).on("line", (line) => {
    const { id } = JSON.parse(line);
    if (id) { console.log(JSON.stringify({ jsonrpc: "2.0", id, result: {} })); }
});`;
const start = (more = "") => McpStdioClient.start(process.execPath, ["-e", SERVER + more], { group: true });
const gone = (client) => assert.throws(() => process.kill(-client.child.pid, 0), { code: "ESRCH" }, "its group has ended");

test("a server that ends when it is closed is only waited for", async () => {
    const client = await start();
    const started = performance.now();
    await client.end({ limitMs: 5000 });
    assert.ok(performance.now() - started < 4000);
    gone(client);
});

// macOS answers EPERM, not success, for a group that holds nothing but an ended, unreaped process.
test("so is one that has ended and not yet been reaped", async () => {
    const client = await start();
    client.child.kill("SIGKILL");
    // Blocks the event loop, so node cannot reap the server before `end` asks about its group.
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200);
    await client.end({ limitMs: 5000 });
    gone(client);
});

test("a server that ignores SIGTERM and the end of its input is killed at the limit", async () => {
    const client = await start(`process.on("SIGTERM", () => {}); setInterval(() => {}, 1000);`);
    const started = performance.now();
    await client.end({ limitMs: 300 });
    assert.ok(performance.now() - started < 4000);
    gone(client);
});

test("so is a server whose launcher ended and left it running", async () => {
    const client = await start(`require("node:child_process").spawn("sh", ["-c", "trap '' TERM; sleep 20"], { stdio: "ignore" });`);
    await client.end({ limitMs: 300 });
    gone(client);
});
