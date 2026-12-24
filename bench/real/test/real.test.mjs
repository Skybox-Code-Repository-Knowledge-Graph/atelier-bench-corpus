// fetch.mjs and check.mjs on a small git repository made here. No network.

import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { checkCoverage, checkLanguage, checkLayout, checkRoot, coveragePath, keepTree, lookAlikes, spread } from "../check.mjs";
import { fetchRepository, readRepos, tasksPath } from "../fetch.mjs";
import { heldOutLabel } from "../held-out.mjs";

const REAL = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const SHOP = `export function total(items) {
    return items.reduce(add, 0);
}
// Adds the price of one item.
function add(sum, item) {
    return sum + item.price;
}
export class Cart {}
export class GiftCart extends Cart {}
export const first = total([]);
export const second = total([]);
console.log(total([{ price: 1 }]));
`;

const at = (needle) => ({ file: "src/shop.js", needle });
const from = (needle, symbol) => ({ ...at(needle), symbol });

/** A sound task file for the repository below, one task per surface. */
const manifest = () => ({
    version: 1,
    corpus: "atelier-bench-corpus",
    lane: "shop",
    notes: "A site is a line.",
    tasks: [
        { id: "def-add", surface: "definition", from: from("items.reduce(add", "add"), expect: { ...at("function add("), must_not_include: ["class GiftCart"] } },
        {
            id: "refs-total",
            surface: "references",
            from: from("export function total(", "total"),
            expect: { exact_count: 3, known_sites: [at("console.log(total")], repeated_sites: [{ ...at("= total([]);"), lines: 2 }] },
        },
        { id: "impl-cart", surface: "implementation", from: from("class Cart {}", "Cart"), expect: { exact_count: 1, implementations: [at("class GiftCart extends")] } },
        { id: "calls-total", surface: "call_hierarchy", from: from("export function total(", "total"), expect: { incoming_includes: [at("console.log(total")] } },
        { id: "hover-add", surface: "hover", from: from("function add(", "add"), expect: { contains: "Adds the price of one item." } },
    ],
});

/** A repository with two commits, the task file for it, and an empty place to fetch into. */
function setUp(t, files = {}) {
    const dir = mkdtempSync(join(tmpdir(), "atelier-real-test-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const origin = join(dir, "origin");
    const write = (path, text) => {
        mkdirSync(dirname(join(origin, path)), { recursive: true });
        writeFileSync(join(origin, path), text);
    };
    const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.test", "-c", "commit.gpgsign=false", ...args], { cwd: origin, encoding: "utf8" }).trim();

    write("src/shop.js", SHOP);
    write("HISTORY.md", "once upon a release, long ago\n");
    Object.entries(files).forEach(([path, text]) => write(path, text));
    git("init", "--quiet");
    git("config", "uploadpack.allowAnySHA1InWant", "true");
    git("add", ".");
    git("commit", "--quiet", "-m", "one");
    const commit = git("rev-parse", "HEAD");
    write("src/shop.js", "// a later commit\n");
    git("commit", "--quiet", "-a", "-m", "two");

    const tasks = join(dir, "tasks.json");
    writeFileSync(tasks, JSON.stringify(manifest()));
    return { repo: { name: "shop", url: origin, commit }, tasks, out: join(dir, "out") };
}

test("fetch lays the task file over exactly the pinned commit, not the branch's latest", (t) => {
    const target = setUp(t);
    fetchRepository(target);
    assert.equal(readFileSync(join(target.out, "src", "shop.js"), "utf8"), SHOP);
    assert.deepEqual(JSON.parse(readFileSync(join(target.out, "bench", "tasks.json"), "utf8")), manifest());
});

test("fetch refuses an --out that is not empty and leaves it alone", (t) => {
    const target = setUp(t);
    mkdirSync(target.out);
    writeFileSync(join(target.out, "mine.txt"), "mine");
    assert.throws(() => fetchRepository(target), /is not empty/);
    assert.deepEqual(readdirSync(target.out), ["mine.txt"]);
});

test("fetch refuses a repository with a bench/tasks.json of its own", (t) => {
    const target = setUp(t, { "bench/tasks.json": "{}" });
    assert.throws(() => fetchRepository(target), /already holds a bench\/tasks\.json/);
    assert.deepEqual(readdirSync(target.out), [], "nothing is left behind");
});

test("a fetch that failed can be run again with the same --out", (t) => {
    const target = setUp(t);
    assert.throws(() => fetchRepository({ ...target, repo: { ...target.repo, commit: "0".repeat(40) } }), /git fetch failed/);
    fetchRepository(target);
    assert.ok(existsSync(join(target.out, "src", "shop.js")));
});

test("the command line refuses an unknown name and a missing --out", () => {
    const run = (...args) => spawnSync(process.execPath, [join(REAL, "fetch.mjs"), ...args], { encoding: "utf8" });
    const unknown = run("--name", "nothing", "--out", "/tmp/never-made");
    assert.equal(unknown.status, 2);
    assert.match(unknown.stderr, /unknown repository nothing/);
    assert.equal(run("--name", "express").status, 2);
});

test("a sound task file has no problems", (t) => {
    const target = setUp(t);
    fetchRepository(target);
    assert.deepEqual(checkRoot(target.out, target.repo, target.tasks), []);
});

test("a root gives the tree and never the key: the task file in the repository is read, not the copy", (t) => {
    const target = setUp(t);
    fetchRepository(target);
    const changed = manifest();
    changed.tasks[1].id = "def-add";
    writeFileSync(target.tasks, JSON.stringify(changed));
    assert.deepEqual(checkRoot(target.out, target.repo, target.tasks), ["def-add: the id is used twice"]);
});

test("a root at another commit is refused, and so is one without a .git", (t) => {
    const target = setUp(t);
    fetchRepository(target);
    execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.test", "-c", "commit.gpgsign=false", "commit", "--quiet", "--allow-empty", "-m", "moved"], { cwd: target.out });
    const [moved, ...others] = checkRoot(target.out, target.repo, target.tasks);
    assert.match(moved, new RegExp(`is at [0-9a-f]{40}, not at the pinned ${target.repo.commit}$`));
    assert.deepEqual(others, []);

    rmSync(join(target.out, ".git"), { recursive: true });
    assert.deepEqual(checkRoot(target.out, target.repo, target.tasks), [`${target.out} has no .git, so its commit is not known`]);
});

test("a root with a tracked file that was changed is refused", (t) => {
    const target = setUp(t);
    fetchRepository(target);
    writeFileSync(join(target.out, "src", "shop.js"), `// one line more\n${SHOP}`);
    assert.deepEqual(checkRoot(target.out, target.repo, target.tasks), [`${target.out} differs from the pinned commit: M src/shop.js`]);
});

/** Surfaces beyond the five, whose answers are names and parse errors instead of locations. */
const symbolsOf = (names) => ({ id: "symbols-shop", surface: "document_symbol", from: at("function add("), expect: { symbols: names } });

test("a file's symbols and its parse errors can be asked about too", (t) => {
    const target = setUp(t);
    const changed = manifest();
    changed.tasks.push(symbolsOf(["total", "add", "Cart", "GiftCart", "first", "second"]));
    changed.tasks.push({ id: "diag-shop", surface: "diagnostics", from: at("function add("), expect: { behavior: "reports the parse error" } });
    writeFileSync(target.tasks, JSON.stringify(changed));
    fetchRepository(target);
    assert.deepEqual(checkRoot(target.out, target.repo, target.tasks), []);
});

/** One mistake per row: what is changed in the sound file, and the problem it must raise. */
const MISTAKES = [
    ["a needle on two lines", (m) => { m.tasks[0].expect.needle = "sum"; }, /^def-add: .*found 2 times/],
    ["a needle on no line", (m) => { m.tasks[0].from.needle = "nowhere"; }, /^def-add: .*found 0 times/],
    ["a repeated site with the wrong number of lines", (m) => { m.tasks[1].expect.repeated_sites[0].lines = 3; }, /^refs-total: .*is on 2 lines, the key says 3/],
    ["a count that is not the list's", (m) => { m.tasks[1].expect.exact_count = 4; }, /^refs-total: the oracle is UNSCORABLE/],
    ["a key no rule scores", (m) => { delete m.tasks[2].expect.exact_count; }, /^impl-cart: not scorable/],
    ["an id used twice", (m) => { m.tasks[1].id = "def-add"; }, /^def-add: the id is used twice/],
    ["an id that is not kebab-case", (m) => { m.tasks[0].id = "defAdd"; }, /^defAdd: the id is not/],
    ["no from.symbol", (m) => { delete m.tasks[4].from.symbol; }, /^hover-add: from\.symbol is missing/],
    ["a symbol that is not on the line", (m) => { m.tasks[4].from.symbol = "total"; }, /^hover-add: .*does not occur/],
    ["an exclusion that is nothing in the tree", (m) => { m.tasks[0].expect.must_not_include = ["class Basket"]; }, /^def-add: .*is in no source file and no path/],
    ["an exclusion that only a text file holds", (m) => { m.tasks[0].expect.must_not_include = ["once upon a release"]; }, /^def-add: .*is in no source file and no path/],
    ["a definition on the line it is asked from", (m) => { m.tasks[0].expect = at("items.reduce(add"); }, /^def-add: an answer is the line the question is asked from/],
    ["a call site on the line it is asked from", (m) => { m.tasks[3].expect.incoming_includes = [at("export function total(")]; }, /^calls-total: an answer is the line the question is asked from/],
    ["a hover text too short to mean anything", (m) => { m.tasks[4].expect.contains = "add"; }, /^hover-add: the hover text is shorter than 20/],
    ["a hover text that the question's own line holds", (m) => { m.tasks[4].expect.contains = "function add(sum, item)"; }, /^hover-add: the hover text is on the line/],
    ["a hover text of spaces", (m) => { m.tasks[4].expect.contains = " ".repeat(20); }, /^hover-add: the hover text is shorter than 20/],
    ["a hover text that stands nowhere", (m) => { m.tasks[4].expect.contains = "Adds the prize of one item."; }, /^hover-add: the hover text is in no source file/],
    ["a hover text that only a text file holds", (m) => { m.tasks[4].expect.contains = "once upon a release, long ago"; }, /^hover-add: the hover text is in no source file/],
    ["an exclusion that the answer itself hits", (m) => { m.tasks[0].expect.must_not_include = ["function add"]; }, /^def-add: the oracle is FAIL/],
    ["an optional site that is also a site", (m) => { m.tasks[1].expect.optional_sites = [at("console.log(total")]; }, /^refs-total: .*both required and neutral/],
    ["a surface nobody asks about", (m) => { m.tasks.pop(); }, /^no task asks about hover/],
    ["a tool named in a note", (m) => { m.tasks[0].note = "gopls agrees"; }, /^the key names a tool: gopls/],
    ["a tool for another language", (m) => { m.notes = "JDT.LS agrees"; }, /^the key names a tool: JDT/],
    ["another repository's name", (m) => { m.lane = "store"; }, /^the header must state/],
    ["no notes", (m) => { m.notes = ""; }, /^the notes/],
];

for (const [what, change, problem] of MISTAKES) {
    test(`check reports ${what}, and nothing else`, (t) => {
        const target = setUp(t);
        const changed = manifest();
        change(changed);
        writeFileSync(target.tasks, JSON.stringify(changed));
        fetchRepository(target);
        const problems = checkRoot(target.out, target.repo, target.tasks);
        assert.equal(problems.length, 1, problems.join("\n"));
        assert.match(problems[0], problem);
    });
}

for (const extension of ["vue", "java"]) {
    test(`a .${extension} file is a source file: a hover text and an exclusion may stand in it`, (t) => {
        const target = setUp(t, { [`src/Basket.${extension}`]: "/** Holds what is not paid yet. */\nclass Basket {}\n" });
        const changed = manifest();
        changed.tasks[0].expect.must_not_include = ["class Basket"];
        changed.tasks[4].expect.contains = "Holds what is not paid yet.";
        writeFileSync(target.tasks, JSON.stringify(changed));
        fetchRepository(target);
        assert.deepEqual(checkRoot(target.out, target.repo, target.tasks), []);
    });
}

test("check reports a key under a directory that no tool is given", (t) => {
    const target = setUp(t, { "vendor/lib.js": "export const lib = 1;\n" });
    const changed = manifest();
    changed.tasks[0].expect = { file: "vendor/lib.js", needle: "lib = 1" };
    writeFileSync(target.tasks, JSON.stringify(changed));
    fetchRepository(target);
    assert.deepEqual(checkRoot(target.out, target.repo, target.tasks), ["def-add: vendor/lib.js is under a directory that no tool is given"]);
});

/** bench/real in small: two sets of one language and the list of that language. `files` are the coverage files, by set. */
function setUpCoverage(t, files) {
    const real = mkdtempSync(join(tmpdir(), "atelier-real-test-"));
    t.after(() => rmSync(real, { recursive: true, force: true }));
    writeFileSync(join(real, "repos.json"), JSON.stringify([SHOP_SET, DEPOT_SET]));
    writeFileSync(join(real, "constructs.json"), JSON.stringify({ js: { constructs: ["call", "class", "proxy", "getter"].map((id) => ({ id })) } }));
    for (const [name, ids] of [["shop", ["def-add", "impl-cart"]], ["depot", ["def-crate"]]]) {
        mkdirSync(join(real, name, "bench"), { recursive: true });
        writeFileSync(tasksPath(name, real), JSON.stringify({ tasks: ids.map((id) => ({ id, surface: "definition", from: { file: "src/main.js" } })) }));
    }
    for (const [name, coverage] of Object.entries(files)) {
        writeFileSync(coveragePath(name, real), JSON.stringify(coverage));
    }
    return real;
}
const SHOP_SET = { name: "shop", language: "js" };
const DEPOT_SET = { name: "depot", language: "js" };
/** Both ask from src/main.js, which is not one file. */
const SPREAD = "most tasks in one directory: 2 of 3 (66.7%) from shop/src; in one file: 2 of 3 (66.7%) from shop/src/main.js";

/** A sound coverage file of the shop: every construct of the list, and both tasks. */
const coverage = () => ({
    constructs: {
        call: { tasks: ["def-add"] },
        class: { tasks: ["impl-cart"] },
        proxy: { absent: "no \"new Proxy\" in the tree" },
        getter: { gap: "one getter, no look-alike" },
    },
});

test("a set without a coverage file has no problem of coverage, and no language is held against it", (t) => {
    const real = setUpCoverage(t, {});
    assert.deepEqual(checkCoverage(SHOP_SET, real), []);
    assert.deepEqual(checkLanguage("js", real), { problems: [], notes: ["2 set(s) together: 3 tasks (definition 3)", SPREAD] });
});

test("a sound coverage file has no problems, and the notes say which set has none", (t) => {
    const real = setUpCoverage(t, { shop: coverage() });
    assert.deepEqual(checkCoverage(SHOP_SET, real), []);
    assert.deepEqual(checkLanguage("js", real), {
        problems: [],
        notes: [
            "2 set(s) together: 3 tasks (definition 3)",
            SPREAD,
            "2 of 4 constructs asked",
            "deliberate gaps, 1 of 3 (33.3%) of the constructs a tree holds: 1 (getter)",
            "absent, but not searched in every tree: 1 (proxy)",
            "without a coverage.json: depot",
        ],
    });
});

/** The language's problems, and its last note, for two coverage files. */
const together = (t, shop, depot) => {
    const { problems, notes } = checkLanguage("js", setUpCoverage(t, { shop, depot }));
    return { problems, last: notes.at(-1) };
};

test("the sets of a language cover its list together: a task beats an absence, and an absence needs every set", (t) => {
    const depot = { constructs: { proxy: { tasks: ["def-crate"] } } };
    assert.deepEqual(together(t, coverage(), depot), { problems: [], last: "in no tree: 0" });

    const absent = { constructs: { proxy: { absent: "searched" } }, beyond: { crates: ["def-crate"] } };
    assert.deepEqual(together(t, coverage(), absent), { problems: [], last: "in no tree: 1 (proxy)" });

    const silent = { constructs: {}, beyond: { crates: ["def-crate"] } };
    assert.deepEqual(together(t, coverage(), silent), {
        problems: ["proxy: no set asks about it, and depot does not say it is absent"],
        last: "in no tree: 0",
    });
});

test("a construct that one set asks about is no gap of the language, whatever another set says", (t) => {
    const depot = { constructs: { call: { gap: "one call" }, proxy: { absent: "searched" } }, beyond: { crates: ["def-crate"] } };
    const { notes } = checkLanguage("js", setUpCoverage(t, { shop: coverage(), depot }));
    assert.equal(notes[3], "deliberate gaps, 1 of 3 (33.3%) of the constructs a tree holds: 1 (getter)");
});

test("a construct that no coverage file mentions is a problem of the language", (t) => {
    const shop = coverage();
    delete shop.constructs.getter;
    assert.deepEqual(checkLanguage("js", setUpCoverage(t, { shop })).problems, ["getter: no set asks about it, and shop does not say it is absent"]);
});

/** One mistake per row, as above, in the coverage file. */
const COVERAGE_MISTAKES = [
    ["an id that is no task", (c) => { c.constructs.call.tasks.push("def-ad"); }, "call names def-ad, which is no task of this set"],
    ["a task that no construct names", (c) => { c.constructs.class = { gap: "too small" }; }, "no construct names impl-cart"],
    ["a construct that is not on the list", (c) => { c.constructs.closure = { gap: "too small" }; }, "closure is not on the js list"],
    ["a construct with an absence and a gap", (c) => { c.constructs.proxy.gap = "too small"; }, "proxy needs exactly one of tasks, gap, absent"],
    ["a construct that is null", (c) => { c.constructs.proxy = null; }, "proxy needs exactly one of tasks, gap, absent"],
    ["a gap without a reason", (c) => { c.constructs.proxy = { gap: " " }; }, "proxy gives no reason"],
    ["an empty list of tasks", (c) => { c.constructs.proxy = { tasks: [] }; }, "proxy names no task"],
    ["an empty list beyond the constructs", (c) => { c.beyond = { "a rule of the framework": [] }; }, "a rule of the framework names no task"],
    ["a language, which repos.json states", (c) => { c.language = "js"; }, "unknown field language"],
    ["constructs that are null", (c) => { c.constructs = null; }, "it must be an object with an object `constructs` and, where it has one, an object `beyond`"],
    ["one task under every construct", (c) => { Object.keys(c.constructs).forEach((id) => { c.constructs[id] = { tasks: ["def-add", ...(id === "class" ? ["impl-cart"] : [])] }; }); }, "def-add is named under 4 constructs, more than 3"],
];

for (const [what, change, problem] of COVERAGE_MISTAKES) {
    test(`the coverage check reports ${what}, and nothing else`, (t) => {
        const changed = coverage();
        change(changed);
        assert.deepEqual(checkCoverage(SHOP_SET, setUpCoverage(t, { shop: changed })), [`coverage.json: ${problem}`]);
    });
}

test("a coverage file for a language without a list is a problem, and one that is no JSON is named", (t) => {
    const real = setUpCoverage(t, { shop: coverage() });
    assert.deepEqual(checkCoverage({ ...SHOP_SET, language: "ts" }, real), ["coverage.json: constructs.json has no list for ts"]);
    writeFileSync(coveragePath("shop", real), "{");
    assert.throws(() => checkCoverage(SHOP_SET, real), /shop\/bench\/coverage\.json: /);
});

test("a directory without an entry, and an entry without a key or a language, are problems", (t) => {
    const real = setUpCoverage(t, {});
    mkdirSync(join(real, "test"));
    assert.deepEqual(checkLayout(real), []);
    mkdirSync(join(real, "attic"));
    writeFileSync(join(real, "repos.json"), JSON.stringify([SHOP_SET, { name: "depot" }, { name: "kiosk", language: "js" }]));
    assert.deepEqual(checkLayout(real), ["attic/ has no entry in repos.json", "kiosk is in repos.json and has no bench/tasks.json", "depot states no language in repos.json"]);
});

test("a kept tree is fetched once, and a fetch that fails leaves no directory in its place", (t) => {
    const target = setUp(t);
    assert.throws(() => keepTree({ ...target, repo: { ...target.repo, commit: "0".repeat(40) } }), /git fetch failed/);
    assert.equal(existsSync(target.out), false);
    keepTree(target);
    writeFileSync(join(target.out, "kept"), "");
    keepTree(target);
    assert.ok(existsSync(join(target.out, "kept")));
});

test("constructs.json gives each construct once, with its page", () => {
    for (const [language, { documentation, constructs }] of Object.entries(JSON.parse(readFileSync(join(REAL, "constructs.json"), "utf8")))) {
        assert.ok(documentation, language);
        assert.equal(new Set(constructs.map(({ id }) => id)).size, constructs.length, language);
        for (const { id, construct, source, ...others } of constructs) {
            assert.match(id, /^[a-z0-9]+(-[a-z0-9]+)*$/);
            assert.ok(construct, id);
            assert.match(source, /^https:\/\//, id);
            assert.deepEqual(others, {}, id);
        }
    }
});

test("the spread names the directory and the file that most tasks are asked from", () => {
    const tasks = ["src/a.js", "src/a.js", "src/b.js", "lib/c.js"].map((file) => ({ from: { file } }));
    assert.equal(spread(tasks), "most tasks in one directory: 3 of 4 (75.0%) from src; in one file: 2 of 4 (50.0%) from src/a.js");
});

test("the look-alikes count the definition and the resolution tasks that exclude one", () => {
    const task = (surface, ...exclusions) => ({ surface, expect: exclusions.length > 0 ? { must_not_include: exclusions } : {} });
    const tasks = [task("definition", "class Basket"), task("definition"), task("definition"), task("references", "class Basket")];
    assert.equal(lookAlikes(tasks), "a look-alike is excluded by definition 1 of 3 (33.3%) and resolution 0 of 0");
});

test("repos.json pins each repository to a full commit, once, and the README table says the same", () => {
    const repos = readRepos();
    const readme = readFileSync(join(REAL, "README.md"), "utf8");
    assert.equal(new Set(repos.map(({ name }) => name)).size, repos.length);
    for (const { name, language, url, commit, licence, licence_files: files, held_out_for_skybox: heldOut } of repos) {
        if (heldOut !== false) {
            assert.deepEqual(Object.keys(heldOut), ["up_to", "checked"], name);
            assert.match(heldOut.up_to, /^\d+\.\d+\.\d+$/, name);
            assert.match(heldOut.checked, /^\d{4}-\d{2}-\d{2}$/, name);
        }
        assert.match(commit, /^[0-9a-f]{40}$/, name);
        const row = readme.split("\n").find((line) => line.startsWith(`| \`${name}\` |`)) ?? "";
        for (const cell of [`| ${language} |`, url.replace(/\.git$/, ""), commit, `| ${licence} |`, ...files, `| ${heldOut ? `up to ${heldOut.up_to}` : "no"} |`]) {
            assert.ok(row.includes(cell), `${name}: the README row lacks ${cell}`);
        }
        assert.equal(tasksPath(name), join(REAL, name, "bench", "tasks.json"));
    }
});

// As text 0.9.0 is above 0.10.0.
for (const [version, upTo, held] of [
    ["0.9.0", "0.10.0", true],
    ["0.10.0", "0.10.0", true],
    ["0.12.0", "0.10.0", false],
    ["0.12.1", "0.10.0", false],
    ["0.13.0", "0.10.0", false],
    ["0.9.0", "0.12.0", true],
    ["0.12.0", "0.12.0", true],
    ["0.12.1", "0.12.0", false],
    ["0.13.0", "0.12.0", false],
    ["1.0.0", "0.12.0", false],
]) {
    test(`skybox ${version} is ${held ? "" : "not "}held out on a repository held out up to ${upTo}`, () => {
        const label = heldOutLabel({ up_to: upTo, checked: "2026-12-24" }, version);
        assert.ok(label.startsWith(`${held ? "Held" : "Not held"} out for skybox ${version}: `), label);
        assert.ok(label.includes(`up to ${upTo} (checked 2026-12-24)`), label);
    });
}

test("the held-out label comes from repos.json, and a version that is not x.y.z is refused", () => {
    const run = (...args) => spawnSync(process.execPath, [join(REAL, "held-out.mjs"), ...args], { encoding: "utf8" });
    assert.match(run("--name", "express", "--version", "0.9.0").stdout, /^Not held out for skybox: .*issue #242/);
    assert.match(run("--name", "koel", "--version", "0.9.0").stdout, /^Held out for skybox 0\.9\.0: /);
    assert.equal(run("--name", "koel", "--version", "latest").status, 2);
    assert.equal(run("--name", "nowhere", "--version", "0.9.0").status, 2);
});
