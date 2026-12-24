#!/usr/bin/env node
// Check the task files of the pinned repositories, each against its own tree at the pinned commit.
//
//   node bench/real/check.mjs                              every repository of repos.json, fetched
//   node bench/real/check.mjs --trees <dir>                the same, with the trees kept in <dir>, one per commit
//   node bench/real/check.mjs --name express               one of them, fetched
//   node bench/real/check.mjs --name express --root <dir>  one of them, already fetched by fetch.mjs
//
// The key is always bench/real/<name>/bench/tasks.json. A root gives the tree and nothing else: the
// copy of the key that fetch.mjs laid in it may be older. A root that is not a git checkout at the
// pinned commit is refused, one without a .git too, since its commit cannot be known, and so is one
// with a tracked file that was changed.
//
// Beside the key it checks bench/real/<name>/bench/coverage.json, which says what the set asks of its
// language, and what the sets of a language ask together (GRADING.md). A set without that file passes,
// with a note. Without --name it also checks that the directories here and repos.json name the same sets.
//
// Exit 0 when every check passed, 1 when one did not, 2 when the arguments cannot be used.

import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import process from "node:process";

import { buildOracle } from "../score/oracle.mjs";
import { planTask } from "../score/lib/plan.mjs";
import { fileLines, isFileNeedle, linesContaining, resolveNeedle } from "../score/lib/resolve.mjs";
import { classifyExclusion, resolveSites, scoreTask } from "../score/lib/score.mjs";
import { checkSymbol } from "../score/lib/symbol.mjs";
import { fetchRepository, readRepos, tasksPath } from "./fetch.mjs";

const REAL = dirname(fileURLToPath(import.meta.url));

/** The surfaces issue #242 names: every repository asks about each of them. */
export const SURFACES = ["definition", "references", "implementation", "call_hierarchy", "hover"];

/** Tools and language servers. None of them may be named in a key (README, box B.6). */
const TOOLS = /skybox|codebase[-_ ]memory|name-only|gopls|pyright|pylance|\bjedi\b|rust-analyzer|phpactor|intelephense|typescript-language-server|tsserver|\bvolar\b|\bjdt\b|jdtls|ctags|sourcegraph|language server/i;

/** Directories an adapter leaves out of the copy it gives a tool (SKIP_IN_COPY in adapters/lib/target.mjs). */
const NOT_COPIED = new Set([".git", "node_modules", "target", "vendor", ".venv"]);

/** The surfaces whose answer is another line than the question's: a key on that line passes a tool that echoes it. */
const ANSWERED_ELSEWHERE = new Set(["definition", "resolution", "references", "call_hierarchy"]);

/** The shortest hover text a key may state: several words, so that no other text holds it by chance. */
const HOVER_MIN = 20;

/** Source files of the pinned repositories. The text of a hover and of an exclusion must stand in one: a tool returns no other. */
const SOURCES = ["js", "mjs", "cjs", "ts", "tsx", "go", "py", "php", "rs", "vue", "java"].map((extension) => `*.${extension}`);

/** Every problem of a task file against a checkout of its repository; an empty list when it is sound. */
export function checkRoot(root, { name, commit }, tasksFile = tasksPath(name)) {
    const head = existsSync(join(root, ".git")) ? git(root, "rev-parse", "HEAD").trim() : null;
    if (head !== commit) {
        return [head === null ? `${root} has no .git, so its commit is not known` : `${root} is at ${head}, not at the pinned ${commit}`];
    }
    const changed = git(root, "status", "--porcelain", "--untracked-files=no").trim();
    if (changed !== "") {
        return [`${root} differs from the pinned commit: ${changed.split("\n").map((line) => line.trim()).join(", ")}`];
    }
    const text = readFileSync(tasksFile, "utf8");
    const manifest = JSON.parse(text);
    const problems = [];

    if (manifest.version !== 1 || manifest.corpus !== "atelier-bench-corpus" || manifest.lane !== name) {
        problems.push(`the header must state version 1, corpus atelier-bench-corpus and lane ${name}`);
    }
    if (typeof manifest.notes !== "string" || manifest.notes === "") {
        problems.push("the notes, which state the counting rules, are missing");
    }
    const tool = TOOLS.exec(text);
    if (tool !== null) {
        problems.push(`the key names a tool: ${tool[0]}`);
    }
    for (const surface of SURFACES) {
        if (!manifest.tasks.some((task) => task.surface === surface)) {
            problems.push(`no task asks about ${surface}`);
        }
    }

    const ids = new Set();
    const context = { root, lane: name, scope: "lane" };
    for (const task of manifest.tasks) {
        const found = [];
        if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(task.id)) {
            found.push("the id is not lower-case kebab-case");
        }
        if (ids.has(task.id)) {
            found.push("the id is used twice");
        }
        ids.add(task.id);
        found.push(...checkNeedles(root, task));
        // Without its needles a task has no answer to check.
        if (found.length === 0) {
            found.push(...checkFrom(root, task), ...checkVerdicts(task, buildOracle(root, [task], name).answers[task.id], context));
        }
        problems.push(...found.map((problem) => `${task.id}: ${problem}`));
    }
    return problems;
}

/** Each {file, needle} of a task keys one line, or as many as a repeated site states. */
function checkNeedles(root, task) {
    const problems = [];
    for (const pair of needlesOf(task)) {
        if (pair.file.split("/").some((part) => NOT_COPIED.has(part))) {
            problems.push(`${pair.file} is under a directory that no tool is given`);
        } else if (Object.hasOwn(pair, "lines")) {
            const lines = linesContaining(root, pair.file, pair.needle)?.length ?? 0;
            if (lines !== pair.lines) {
                problems.push(`${pair.file}: ${JSON.stringify(pair.needle)} is on ${lines} lines, the key says ${pair.lines}`);
            }
        } else {
            const resolved = resolveNeedle(root, pair);
            if (!resolved.ok) {
                problems.push(`${pair.file}: ${JSON.stringify(pair.needle)} ${resolved.reason}`);
            }
        }
    }
    return problems;
}

function needlesOf(value) {
    if (value === null || typeof value !== "object") {
        return [];
    }
    return [...(isFileNeedle(value) ? [value] : []), ...Object.values(value).flatMap(needlesOf)];
}

/** The question names its symbol, and the symbol is on the line it is asked from. */
function checkFrom(root, task) {
    const { line } = resolveNeedle(root, task.from);
    const { state, problems } = checkSymbol(task, fileLines(root, task.from.file)[line - 1]);
    return state === "missing" ? ["from.symbol is missing"] : problems;
}

/** The task has a rule, the oracle passes it, and every wrong answer fails it. */
function checkVerdicts(task, answer, context) {
    const plan = planTask(task, context.lane);
    if (!plan.scorable) {
        return [`not scorable: ${plan.reason}`];
    }
    const verdict = (candidate) => scoreTask(task, candidate, context);
    const right = verdict(answer);
    if (right.verdict !== "PASS") {
        return [`the oracle is ${right.verdict}: ${right.detail ?? ""}`];
    }

    const problems = [];
    const from = resolveNeedle(context.root, task.from).line;
    if (ANSWERED_ELSEWHERE.has(task.surface) && answer.locations.some(({ file, line }) => file === task.from.file && line === from)) {
        problems.push("an answer is the line the question is asked from");
    }
    if (plan.check === "contains") {
        if (plan.contains.trim().length < HOVER_MIN) {
            problems.push(`the hover text is shorter than ${HOVER_MIN} characters`);
        } else if (fileLines(context.root, task.from.file)[from - 1].includes(plan.contains)) {
            // The symbol stands on that line, so a text inside the bare symbol is refused here too.
            problems.push("the hover text is on the line the question is asked from");
        } else if (!isInSources(context.root, plan.contains)) {
            problems.push("the hover text is in no source file");
        }
    }
    for (const [what, wrong] of wrongAnswers(plan, answer, context.root)) {
        const got = verdict(wrong).verdict;
        if (got !== "FAIL") {
            problems.push(`${what} is ${got}, not FAIL`);
        }
    }
    if (plan.check === "sites") {
        const { required, neutral } = resolveSites(context.root, plan);
        const listed = new Set(required.map(({ file, line }) => `${file}:${line}`));
        const both = neutral.find(({ file, line }) => listed.has(`${file}:${line}`));
        if (both !== undefined) {
            problems.push(`${both.file}:${both.line} is both required and neutral`);
        }
    }
    for (const entry of task.expect.must_not_include ?? []) {
        if (!isInTree(context.root, entry)) {
            problems.push(`must_not_include ${JSON.stringify(entry)} is in no source file and no path`);
        }
    }
    return problems;
}

/** Answers that must fail: nothing, a part of the answer, the answer moved, and the answer with a wrong line beside it. */
function wrongAnswers(plan, answer, root) {
    if (plan.check === "contains") {
        return [["no text", { text: "" }], ["cut text", { text: plan.contains.slice(0, -1) }]];
    }
    if (plan.check === "names") {
        const { names } = answer;
        return [["no name", { names: [] }], ["one name missing", { names: names.slice(1) }], ["one name too many", { names: [...names, names[0]] }]];
    }
    if (plan.check === "parse") {
        return [["no parse error", { parse_errors: [] }]];
    }
    const [first, ...rest] = answer.locations;
    const taken = new Set(answer.locations.map(({ file, line }) => `${file}:${line}`));
    if (plan.check === "sites") {
        resolveSites(root, plan).neutral.forEach(({ file, line }) => taken.add(`${file}:${line}`));
    }
    let free = first.line + 1;
    while (taken.has(`${first.file}:${free}`)) {
        free += 1;
    }
    const wrong = [
        ["no location", { locations: [] }],
        ["one entry missing", { locations: rest }],
        ["one entry moved", { locations: [{ file: first.file, line: free }, ...rest] }],
    ];
    if (plan.class === "exact") {
        wrong.push(["one line too many", { locations: [...answer.locations, { file: first.file, line: free }] }]);
    }
    return wrong;
}

/** Is an exclusion something a tool could return: a path or a part of one, or text on a line of a source file? */
function isInTree(root, entry) {
    if (classifyExclusion(entry) !== "text") {
        return false;
    }
    const tracked = git(root, "ls-files", "-z").split("\0");
    return tracked.some((file) => file.includes(entry)) || isInSources(root, entry);
}

/** Does this text stand on a line of a source file? git grep reads a line break as "or", so a text with one is on no line. */
function isInSources(root, text) {
    return !/[\r\n]/.test(text) && git(root, "grep", "-l", "-F", "-e", text, "--", ...SOURCES) !== "";
}

/** Where a set says which constructs of its language it asks about. */
export function coveragePath(name, real = REAL) {
    return join(real, name, "bench", "coverage.json");
}

/** What a construct's entry holds: the tasks that ask about it, why none does, or how its absence was searched. */
const ENTRY = ["tasks", "gap", "absent"];

/** A task that sits on more constructs of the list than this sits on none of them in particular. */
const MAX_CONSTRUCTS = 3;

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

/** A JSON file, or an error that names it. */
function readJson(path) {
    try {
        return JSON.parse(readFileSync(path, "utf8"));
    } catch (error) {
        throw new Error(`${path}: ${error.message}`);
    }
}

/** The ids of a language's list in constructs.json, or undefined when it has none. */
function listOf(language, real) {
    return readJson(join(real, "constructs.json"))[language]?.constructs.map(({ id }) => id);
}

/**
 * The problems of one set's coverage file; none when it has no such file. The file gives each construct
 * one of ENTRY, and lists under `beyond` the tasks about something that is not on the language's list.
 */
export function checkCoverage({ name, language }, real = REAL) {
    if (!existsSync(coveragePath(name, real))) {
        return [];
    }
    const listed = listOf(language, real);
    if (listed === undefined) {
        return [`coverage.json: constructs.json has no list for ${language}`];
    }
    const coverage = readJson(coveragePath(name, real));
    if (!isObject(coverage) || !isObject(coverage.constructs) || !(coverage.beyond === undefined || isObject(coverage.beyond))) {
        return ["coverage.json: it must be an object with an object `constructs` and, where it has one, an object `beyond`"];
    }

    const { constructs, beyond = {}, ...others } = coverage;
    const problems = Object.keys(others).map((field) => `coverage.json: unknown field ${field}`);
    const ids = new Set(readJson(tasksPath(name, real)).tasks.map(({ id }) => id));
    const named = new Set();
    const checkTasks = (where, tasks) => {
        if (!Array.isArray(tasks) || tasks.length === 0) {
            problems.push(`coverage.json: ${where} names no task`);
            return;
        }
        for (const id of tasks) {
            named.add(id);
            if (!ids.has(id)) {
                problems.push(`coverage.json: ${where} names ${id}, which is no task of this set`);
            }
        }
    };
    for (const [construct, entry] of Object.entries(constructs)) {
        const keys = isObject(entry) ? Object.keys(entry) : [];
        if (!listed.includes(construct)) {
            problems.push(`coverage.json: ${construct} is not on the ${language} list`);
        }
        if (keys.length !== 1 || !ENTRY.includes(keys[0])) {
            problems.push(`coverage.json: ${construct} needs exactly one of ${ENTRY.join(", ")}`);
        } else if (keys[0] === "tasks") {
            checkTasks(construct, entry.tasks);
        } else if (typeof entry[keys[0]] !== "string" || entry[keys[0]].trim() === "") {
            problems.push(`coverage.json: ${construct} gives no reason`);
        }
    }
    Object.entries(beyond).forEach(([what, tasks]) => checkTasks(what, tasks));
    for (const id of ids) {
        const count = Object.values(constructs).filter((entry) => Array.isArray(entry?.tasks) && entry.tasks.includes(id)).length;
        if (count > MAX_CONSTRUCTS) {
            problems.push(`coverage.json: ${id} is named under ${count} constructs, more than ${MAX_CONSTRUCTS}`);
        } else if (!named.has(id)) {
            problems.push(`coverage.json: no construct names ${id}`);
        }
    }
    return problems;
}

/**
 * What the sets of a language ask together: how many tasks, from where, and which constructs of its list. A construct
 * that no set asks about or gives as a gap must be absent in every set that has a coverage file.
 */
export function checkLanguage(language, real = REAL) {
    const repos = readRepos(real).filter((repo) => repo.language === language);
    const keys = repos.filter(({ name }) => existsSync(tasksPath(name, real)));
    // Two repositories may have the same path, so a place is told apart by its set.
    const tasks = keys.flatMap(({ name }) => readJson(tasksPath(name, real)).tasks.map((task) => ({ ...task, from: { file: `${name}/${task.from.file}` } })));
    const notes = [`${keys.length} set(s) together: ${bySurface(tasks)}`, ...(tasks.length === 0 ? [] : [spread(tasks)])];
    const listed = listOf(language, real);
    const sets = repos
        .filter(({ name }) => existsSync(coveragePath(name, real)))
        .map(({ name }) => ({ name, constructs: readJson(coveragePath(name, real))?.constructs }));
    if (listed === undefined || sets.length === 0) {
        return { problems: [], notes };
    }

    const saying = (construct, key) => sets.filter(({ constructs }) => isObject(constructs?.[construct]) && Object.hasOwn(constructs[construct], key));
    const asked = listed.filter((construct) => saying(construct, "tasks").length > 0);
    const gaps = listed.filter((construct) => !asked.includes(construct) && saying(construct, "gap").length > 0);
    const absent = listed.filter((construct) => saying(construct, "absent").length === sets.length);
    const problems = listed
        .filter((construct) => ![asked, gaps, absent].some((group) => group.includes(construct)))
        .map((construct) => {
            const silent = sets.filter((set) => !saying(construct, "absent").includes(set)).map(({ name }) => name);
            return `${construct}: no set asks about it, and ${silent.join(", ")} does not say it is absent`;
        });
    const held = asked.length + gaps.length;
    const without = repos.map(({ name }) => name).filter((name) => !sets.some((set) => set.name === name));
    const names = (constructs) => (constructs.length === 0 ? "0" : `${constructs.length} (${constructs.join(", ")})`);
    notes.push(
        `${asked.length} of ${listed.length} constructs asked`,
        `deliberate gaps, ${share(gaps.length, held)} of the constructs a tree holds: ${names(gaps)}`,
        `${without.length === 0 ? "in no tree" : "absent, but not searched in every tree"}: ${names(absent)}`,
        ...(without.length === 0 ? [] : [`without a coverage.json: ${without.join(", ")}`]),
    );
    return { problems, notes };
}

/** The directories beside this file and the entries of repos.json name the same sets, and each entry has a language and a key. */
export function checkLayout(real = REAL) {
    const repos = readRepos(real);
    const directories = readdirSync(real, { withFileTypes: true }).filter((entry) => entry.isDirectory() && entry.name !== "test").map(({ name }) => name);
    return [
        ...directories.filter((directory) => !repos.some(({ name }) => name === directory)).map((directory) => `${directory}/ has no entry in repos.json`),
        ...repos.filter(({ name }) => !existsSync(tasksPath(name, real))).map(({ name }) => `${name} is in repos.json and has no bench/tasks.json`),
        ...repos.filter(({ language }) => typeof language !== "string").map(({ name }) => `${name} states no language in repos.json`),
    ];
}

/** "3 of 4 (75.0%)" */
function share(count, total) {
    return total === 0 ? `${count} of 0` : `${count} of ${total} (${((100 * count) / total).toFixed(1)}%)`;
}

/** How many tasks, and how many per surface. */
function bySurface(tasks) {
    const counts = new Map();
    for (const { surface } of tasks) {
        counts.set(surface, (counts.get(surface) ?? 0) + 1);
    }
    return `${tasks.length} tasks (${[...counts].map(([surface, count]) => `${surface} ${count}`).join(", ")})`;
}

/** How many of the definition and of the resolution tasks exclude a look-alike by `must_not_include`. */
export function lookAlikes(tasks) {
    const of = (surface) => {
        const asked = tasks.filter((task) => task.surface === surface);
        return `${surface} ${share(asked.filter(({ expect }) => expect.must_not_include?.length > 0).length, asked.length)}`;
    };
    return `a look-alike is excluded by ${of("definition")} and ${of("resolution")}`;
}

/** The directory and the file that most tasks are asked from, each with its share of the tasks. */
export function spread(tasks) {
    const top = (place) => {
        const counts = new Map();
        for (const { from } of tasks) {
            counts.set(place(from.file), (counts.get(place(from.file)) ?? 0) + 1);
        }
        const [most, count] = [...counts].sort(([, a], [, b]) => b - a)[0];
        return `${share(count, tasks.length)} from ${most}`;
    };
    return `most tasks in one directory: ${top(dirname)}; in one file: ${top((file) => file)}`;
}

function git(root, ...args) {
    return spawnSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 }).stdout;
}

/** Print what was found under a heading, problems first. True when there is a problem. */
function report(heading, problems, notes) {
    const lines = [heading, ...problems.map((problem) => `  ${problem}`), ...notes.map((note) => `  note: ${note}`)];
    process.stdout.write(`${lines.join("\n")}\n`);
    return problems.length > 0;
}

/** Fetch a tree that is to be kept, unless it is there. A fetch that throws leaves no directory, so the next run fetches again. */
export function keepTree(target) {
    if (existsSync(target.out)) {
        return;
    }
    try {
        fetchRepository(target);
    } catch (error) {
        rmSync(target.out, { recursive: true, force: true });
        throw error;
    }
}

/** Check one set in its tree: `--root`, one kept under `--trees`, or one fetched for this check. */
function checkSet(repo, options) {
    const work = options.root === undefined && options.trees === undefined ? mkdtempSync(join(tmpdir(), "atelier-real-")) : null;
    const root = work ?? resolve(options.root ?? join(options.trees, `${repo.name}-${repo.commit}`));
    try {
        const target = { repo, tasks: tasksPath(repo.name), out: root };
        if (work !== null) {
            fetchRepository(target);
        } else if (options.trees !== undefined) {
            keepTree(target);
        }
        const problems = [
            ...checkRoot(root, repo),
            ...repo.licence_files.filter((file) => !existsSync(join(root, file))).map((file) => `no licence file ${file}`),
            ...checkCoverage(repo),
        ];
        const { tasks } = readJson(tasksPath(repo.name));
        const notes = [spread(tasks), lookAlikes(tasks), ...(existsSync(coveragePath(repo.name)) ? [] : ["no coverage.json yet: what the set asks of its language is not stated"])];
        return report(`${repo.name}: ${problems.length === 0 ? `all scorable, ${bySurface(tasks)}` : `${problems.length} problem(s)`}`, problems, notes);
    } catch (error) {
        return report(`${repo.name}: not checked`, [error.message], []);
    } finally {
        if (work !== null) {
            rmSync(work, { recursive: true, force: true });
        }
    }
}

function main(args) {
    const options = {};
    for (let index = 0; index < args.length; index += 2) {
        if (!["--name", "--root", "--trees"].includes(args[index]) || !args[index + 1]) {
            return usage();
        }
        options[args[index].slice(2)] = args[index + 1];
    }
    const repos = readRepos().filter(({ name }) => options.name === undefined || name === options.name);
    if (repos.length === 0 || (options.root !== undefined && (options.name === undefined || options.trees !== undefined))) {
        return usage();
    }

    const failed = repos.map((repo) => checkSet(repo, options));
    for (const language of new Set(repos.map((repo) => repo.language))) {
        try {
            const { problems, notes } = checkLanguage(language);
            failed.push(report(`language ${language}`, problems, notes));
        } catch (error) {
            failed.push(report(`language ${language}: not checked`, [error.message], []));
        }
    }
    if (options.name === undefined) {
        const problems = checkLayout();
        failed.push(report(`repos.json: ${problems.length === 0 ? "every set has its directory, its key and its language" : `${problems.length} problem(s)`}`, problems, []));
    }
    return failed.includes(true) ? 1 : 0;
}

function usage() {
    process.stderr.write("usage: check.mjs [--trees <dir>] | --name <name> [--root <dir> | --trees <dir>]\n");
    return 2;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
    process.exitCode = main(process.argv.slice(2));
}
