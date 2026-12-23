// What the two index commands print, reduced to what it takes to read them.

import assert from "node:assert/strict";
import { test } from "node:test";

import { TOOLS } from "../tools.mjs";

test("skybox reports files and nodes, and nothing it left out", () => {
    const stdout = "Nodes: 2093 total\n  File:     234\n  Folder:   443\n\nEdges: 6658 total\n  Contains:    456\n\nIndexed: 202 changed, 0 unchanged (skipped), 0 re-embedded\n";
    assert.deepEqual(TOOLS.skybox.reported({ stdout }), { files: 234, nodes: 2093, left_out: null, reply: stdout });
    assert.deepEqual(TOOLS.skybox.reported({ stdout: "" }), { files: null, nodes: null, left_out: null, reply: "" });
});

test("codebase-memory-mcp reports nodes and the files it left out, and no file count", () => {
    const reply = { status: "indexed", nodes: 1638, edges: 6794, not_indexed_files_count: 9, excluded: { dirs: ["dist"], count: 1 } };
    const stdout = JSON.stringify({ content: [{ type: "text", text: JSON.stringify(reply) }], isError: false });
    assert.deepEqual(TOOLS["codebase-memory-mcp"].reported({ status: 0, stdout, stderr: "" }), { files: null, nodes: 1638, left_out: { files: 9, directories: 1 }, reply });
    const leftOut = (more) => TOOLS["codebase-memory-mcp"].reported({ status: 0, stdout: JSON.stringify({ content: [{ type: "text", text: JSON.stringify({ nodes: 5, ...more }) }], isError: false }), stderr: "" }).left_out;
    // The reply counts the files also when there are none, and has `excluded` only when there is a directory in it.
    assert.deepEqual(leftOut({ not_indexed_files_count: 0 }), { files: 0, directories: 0 });
    assert.equal(leftOut({}), null, "a count that is gone is not a count of 0");
});
