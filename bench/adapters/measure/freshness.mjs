// Does an answer follow an edit? The protocol is in ../MEASUREMENT.md, Freshness.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { performance } from "node:perf_hooks";
import { setTimeout as sleep } from "node:timers/promises";

export const KINDS = ["moved", "renamed", "deleted", "caller_added", "file_added"];

const SETTLE_MS = 2000;
const POLL_MS = 250;
const STALE_AFTER_MS = 10000;

/** The edits of one lane. */
export const readEdits = (path) => JSON.parse(readFileSync(path, "utf8")).edits;

const block = (lines) => `${lines.join("\n")}\n`;

/** Make one edit's changes under `root`. Throws unless each replaced text occurs exactly once. */
export function applyEdit(edit, root) {
    for (const change of edit.changes) {
        const path = join(root, change.file);
        if (change.create) {
            mkdirSync(dirname(path), { recursive: true });
            writeFileSync(path, block(change.create), { flag: "wx" });
            continue;
        }
        const text = readFileSync(path, "utf8");
        const parts = text.split(block(change.replace));
        if (parts.length !== 2) {
            throw new Error(`${edit.id}: the text to replace occurs ${parts.length - 1} times in ${change.file}`);
        }
        writeFileSync(path, parts.join(change.with.length === 0 ? "" : block(change.with)));
    }
}

/**
 * A definition key, `[{ file, needle }]`, as sorted "file:line" places of the tree at `root`. The scorer's
 * resolver is not used: it keeps a file's lines, and these files change.
 */
export function placesOf(sites, root) {
    return sites.map(({ file, needle }) => {
        const lines = readFileSync(join(root, file), "utf8").split("\n");
        const hits = lines.flatMap((line, index) => (line.includes(needle) ? [index + 1] : []));
        if (hits.length !== 1) {
            throw new Error(`the key's needle ${JSON.stringify(needle)} is on ${hits.length} lines of ${file}`);
        }
        return `${file}:${hits[0]}`;
    }).sort();
}

/**
 * Ask one question: `{ answer, holds }`. `state` is "before" or "after". Throws when the tool
 * reported an error, which is not an answer.
 */
async function askOne(question, state, root, ask) {
    if (question.callers !== undefined) {
        const answer = [...new Set(await ask.callers(question.callers))].sort();
        const absent = state === "before" ? question.after.filter((name) => !question.before.includes(name)) : [];
        return { answer, holds: question[state].every((name) => answer.includes(name)) && !absent.some((name) => answer.includes(name)) };
    }
    const reply = await ask.definition(question.definition);
    if (!Array.isArray(reply?.locations)) {
        throw new Error(reply?.detail ?? "no answer");
    }
    const answer = [...new Set(reply.locations.map(({ file, line }) => `${file}:${line}`))].sort();
    return { answer, holds: JSON.stringify(answer) === JSON.stringify(placesOf(question[state], root)) };
}

async function askAll(edit, state, root, ask) {
    const answers = [];
    for (const question of edit.questions) {
        answers.push(await askOne(question, state, root, ask));
    }
    return { answers: answers.map(({ answer }) => answer), hold: answers.every(({ holds }) => holds) };
}

/**
 * Make one edit in the indexed copy at `root` and see whether the answers follow. `ask` holds
 * `definition(name)`, `callers(name)` and `update()`, the tool's update path: `{ seconds, nodes, reply }` or
 * `{ error }`. Returns the file's `freshness` entry.
 */
export async function measureEdit(edit, root, ask, { settleMs = SETTLE_MS, pollMs = POLL_MS, staleAfterMs = STALE_AFTER_MS } = {}) {
    const entry = { id: edit.id, kind: edit.kind };
    try {
        const before = await askAll(edit, "before", root, ask);
        if (!before.hold) {
            return { ...entry, result: "not_measurable", answers: before.answers };
        }
        await sleep(settleMs);
        applyEdit(edit, root);
        const edited = performance.now();
        const { error, seconds, nodes, reply } = await ask.update();
        if (error) {
            throw new Error(error);
        }
        const updated = performance.now();
        const update = { update_ms: seconds * 1000, nodes, reply };
        for (;;) {
            const after = await askAll(edit, "after", root, ask);
            const now = performance.now();
            if (after.hold) {
                return { ...entry, result: "reflected", reflected_ms: now - edited, ...update };
            }
            if (now - updated > staleAfterMs) {
                return { ...entry, result: "stale", answers: after.answers, ...update };
            }
            await sleep(pollMs);
        }
    } catch (error) {
        return { ...entry, result: "error", detail: error.message };
    }
}
