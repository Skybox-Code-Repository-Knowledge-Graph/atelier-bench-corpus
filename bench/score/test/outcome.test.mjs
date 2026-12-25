// The outcome beside a verdict (README.md, "Outcomes"), on every task of every lane that a rule scores.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { LANES, planTask } from "../lib/plan.mjs";
import { OUTCOMES, scoreLane } from "../lib/score.mjs";
import { buildOracle } from "../oracle.mjs";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const EXTRA = { file: "no/such/file.txt", line: 1 };
const LOCATED = new Set(["target", "sites", "callers", "callees", "twoSided"]);

/** Per lane: every task the oracle answers, with its plan's check, its answer, and a function that scores another answer to it. */
const LANE_TASKS = LANES.map((lane) => {
    const root = join(REPO_ROOT, lane);
    const { tasks } = JSON.parse(readFileSync(join(root, "bench", "tasks.json"), "utf8"));
    const oracle = buildOracle(root, tasks, lane).answers;
    const score = (task, answer) => scoreLane({ root, lane, tasks: [task], answersDoc: { answers: answer === undefined ? {} : { [task.id]: answer } } }).results[0];
    return { lane, tasks, cases: tasks.filter(({ id }) => oracle[id]).map((task) => ({ name: `${lane} ${task.id}`, check: planTask(task, lane).check, answer: oracle[task.id], score: (answer) => score(task, answer) })), score };
});
const CASES = LANE_TASKS.flatMap(({ cases }) => cases);

function expect(cases, answerOf, verdict, outcome) {
    assert.ok(cases.length > 0, "no task to try this on");
    for (const { name, answer, score } of cases) {
        const result = score(answerOf(answer));
        assert.deepEqual([result.verdict, result.outcome], [verdict, outcome], `${name}: ${result.detail ?? ""}`);
    }
}

test("the key's own answer is right", () => {
    expect(CASES, (answer) => answer, "PASS", "right");
});

test("an answer that was not judged says why", () => {
    expect(CASES, () => undefined, "UNANSWERED", "not_asked");
    expect(CASES, () => ({ status: "unsupported" }), "UNSUPPORTED", "not_asked");
    expect(CASES, () => ({ status: "error", detail: "timed out" }), "ERROR", "error");
    const unscored = LANE_TASKS.flatMap(({ tasks, score }) => tasks.map((task) => score(task, { locations: [] }))).filter(({ verdict }) => verdict === "UNSCORABLE");
    assert.ok(unscored.length > 0);
    assert.ok(unscored.every(({ outcome }) => outcome === "not_scored"));
});

test("an empty answer is nothing, on every kind of question", () => {
    expect(CASES.filter(({ answer }) => answer.locations?.length !== 0), () => ({}), "FAIL", "nothing");
});

test("one place, or a whole list, with more than the key allows is among_others; the rest alone is elsewhere", () => {
    const exact = CASES.filter(({ check, answer }) => (check === "target" || check === "sites") && answer.locations.length > 0);
    expect(exact, ({ locations }) => ({ locations: [...locations, EXTRA] }), "FAIL", "among_others");
    expect(exact, ({ locations }) => ({ locations, unlocated: 1 }), "FAIL", "among_others");
    const located = CASES.filter(({ check, answer }) => LOCATED.has(check) && answer.locations.length > 0);
    expect(located, () => ({ locations: [EXTRA], reverse_locations: [] }), "FAIL", "elsewhere");
    // Returned without a file and line: not an empty answer.
    expect(located, () => ({ locations: [], unlocated: 1, reverse_locations: [] }), "FAIL", "elsewhere");
});

test("a part of a list is some, with or without more", () => {
    const lists = CASES.filter(({ check, answer }) => LOCATED.has(check) && answer.locations.length > 1);
    expect(lists.filter(({ check }) => check === "sites" || check === "callees"), ({ locations }) => ({ locations: locations.slice(1) }), "FAIL", "some");
    expect(lists.filter(({ check }) => check === "sites"), ({ locations }) => ({ locations: [...locations.slice(1), EXTRA] }), "FAIL", "some");
    const names = CASES.filter(({ check }) => check === "names");
    expect(names, ({ names: all }) => ({ names: all.slice(1) }), "FAIL", "some");
    expect(names, ({ names: all }) => ({ names: [...all, "noSuchName"] }), "FAIL", "among_others");
    expect(names, () => ({ names: ["noSuchName"] }), "FAIL", "elsewhere");
});

test("the candidate in both directions is among_others", () => {
    expect(CASES.filter(({ check }) => check === "twoSided"), ({ locations }) => ({ locations, reverse_locations: locations }), "FAIL", "among_others");
});

test("text without the string, and a failure of another file, are elsewhere", () => {
    expect(CASES.filter(({ check }) => check === "contains"), () => ({ text: "~" }), "FAIL", "elsewhere");
    expect(CASES.filter(({ check }) => check === "parse"), () => ({ parse_errors: [{ file: EXTRA.file, message: "syntax error" }] }), "FAIL", "elsewhere");
});

test("the README defines every outcome", () => {
    const readme = readFileSync(join(REPO_ROOT, "bench", "score", "README.md"), "utf8");
    const section = readme.slice(readme.indexOf("\n## Outcomes\n"), readme.indexOf("\n## Rules in this version\n"));
    assert.deepEqual([...section.matchAll(/^\| `(\w+)` \|/gm)].map(([, name]) => name), OUTCOMES);
});
