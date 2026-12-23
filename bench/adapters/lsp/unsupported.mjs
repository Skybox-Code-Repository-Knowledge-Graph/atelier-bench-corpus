#!/usr/bin/env node
// Why the UNSUPPORTED tasks of a score report are unsupported, in one sentence with counts.
//
//   node bench/adapters/lsp/unsupported.mjs <answers.json> <report.json>
//
// The report is `score.mjs --format json` of the same answers. Only one of the reasons is about the
// server; the others are questions LSP cannot be asked, whatever the server.

import { readFileSync } from "node:fs";
import process from "node:process";

/** What ask.mjs writes as an answer's `note`, by reason. */
const REASONS = [
    ["where the server does not advertise the request or answers \"method not found\"", /is not advertised$|^method not found/],
    ["where the question names no symbol, so there is no position to ask at", /names no symbol/],
    ["where LSP has no request for the question", /^LSP has no request/],
];

if (process.argv.length !== 4) {
    process.stderr.write("usage: unsupported.mjs <answers.json> <report.json>\n");
    process.exit(2);
}
const [{ answers }, { results }] = process.argv.slice(2).map((path) => JSON.parse(readFileSync(path, "utf8")));
const notes = results.filter(({ verdict }) => verdict === "UNSUPPORTED").map(({ id }) => answers[id].note);
const others = notes.filter((note) => !REASONS.some(([, pattern]) => pattern.test(note)));
const counts = REASONS.map(([reason, pattern]) => `${notes.filter((note) => pattern.test(note)).length} ${reason}`);
process.stdout.write(`Unsupported: ${notes.length} tasks, ${[...counts, ...(others.length > 0 ? [`${others.length} for another reason (${others[0]})`] : [])].join("; ")}.\n`);
