// How the measuring run starts and ends a server, against a stand-in that answers the handshake.

import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import process from "node:process";
import { test } from "node:test";

import { Tool } from "../run.mjs";

const SERVER = `
require("node:readline").createInterface({ input: process.stdin }).on("line", (line) => {
    const { id } = JSON.parse(line);
    if (id) { console.log(JSON.stringify({ jsonrpc: "2.0", id, result: {} })); }
});`;

test("a server has a process group of its own, which is gone afterwards", async () => {
    const tool = new Tool({ SERVE_ARGS: ["-e", SERVER], session: async (client) => client }, process.execPath);
    const group = await tool.serving({ env: process.env }, tmpdir(), "project", async (client) => {
        assert.ok(process.kill(-client.child.pid, 0));
        return client.child.pid;
    });
    assert.throws(() => process.kill(-group, 0), { code: "ESRCH" });
});
