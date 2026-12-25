// The committed form of a run's results, bench/results/<version>.json, and the form the scripts work on.
//
// Worked on: sets[set].tasks[id] = { surface, digest, rule, class, <run>: { protocol, verdict, outcome }, ... }.
// Committed: one short row per task, under its set and its rule: the digest of its key (make.mjs), then one
// word per run in the order of `runs`. The word is the outcome of an answer that was judged and the verdict of one that was not, so
// each says the other: `right` is PASS, the other outcomes are FAIL, UNSUPPORTED is not_asked. "" is a run
// that has no part in the task. The class of a rule and the protocol each run asks it by are in `rules`.
// A task no rule scores stands under its surface.

import { UNJUDGED } from "../score/lib/score.mjs";

/** The committed form, or { problem } when it cannot hold these results. */
export function encode({ sets, ...doc }, runs) {
    const rules = {};
    const out = {};
    for (const [name, set] of Object.entries(sets)) {
        const tasks = {};
        for (const [id, task] of Object.entries(set.tasks)) {
            if (task.rule !== undefined) {
                const rule = (rules[task.rule] ??= { surface: task.surface, class: task.class, protocols: {} });
                for (const run of runs.filter((key) => task[key] !== undefined)) {
                    rule.protocols[run] ??= task[run].protocol;
                    if (rule.protocols[run] !== task[run].protocol || rule.surface !== task.surface || rule.class !== task.class) {
                        return { problem: `${name} ${id}: ${task.rule} is not asked or scored one way by ${run}` };
                    }
                }
            }
            (tasks[task.rule ?? task.surface] ??= {})[id] = [task.digest, ...runs.map((run) => {
                const cell = task[run];
                return cell === undefined ? "" : UNJUDGED[cell.verdict] === undefined ? cell.outcome : cell.verdict;
            })];
        }
        out[name] = { ...set, tasks };
    }
    return { committed: { ...doc, runs, rules, sets: out } };
}

/** The form the scripts work on, from the committed one. */
export function decode({ runs, rules, sets, ...doc }) {
    const out = {};
    for (const [name, set] of Object.entries(sets)) {
        const tasks = {};
        for (const [key, rows] of Object.entries(set.tasks)) {
            const rule = rules[key];
            for (const [id, [digest, ...words]] of Object.entries(rows)) {
                tasks[id] = rule === undefined ? { surface: key, digest } : { surface: rule.surface, digest, rule: key, class: rule.class };
                for (const [index, word] of words.entries()) {
                    if (word !== "") {
                        tasks[id][runs[index]] = {
                            protocol: rule?.protocols[runs[index]],
                            verdict: UNJUDGED[word] === undefined ? (word === "right" ? "PASS" : "FAIL") : word,
                            outcome: UNJUDGED[word] ?? word,
                        };
                    }
                }
            }
        }
        out[name] = { ...set, tasks };
    }
    return { ...doc, sets: out };
}

/** JSON with one line per task: `levels` levels of objects are opened, what lies deeper stays on its line. */
export function serialize(value, levels = 5, indent = "") {
    if (levels === 0 || value === null || typeof value !== "object" || Object.keys(value).length === 0) {
        return JSON.stringify(value);
    }
    const inner = `${indent} `;
    const rows = Array.isArray(value)
        ? value.map((item) => `${inner}${JSON.stringify(item)}`)
        : Object.entries(value).map(([key, item]) => `${inner}${JSON.stringify(key)}: ${serialize(item, levels - 1, inner)}`);
    const [open, close] = Array.isArray(value) ? "[]" : "{}";
    return `${open}\n${rows.join(",\n")}\n${indent}${close}`;
}
