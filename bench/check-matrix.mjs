#!/usr/bin/env node
// Cross-lane task matrix + verifier conformance check.
//
//   node bench/check-matrix.mjs            # verify bench/matrix.json matches reality; exit 0/1
//   node bench/check-matrix.mjs --write    # regenerate bench/matrix.json from the lanes (the
//                                           # only way to add a canonical id)
//   node bench/check-matrix.mjs --write --matrix-only
//                                           # write the same bench/matrix.json after the static
//                                           # guards (step 0) alone: no lane verifier and no
//                                           # conformance run (steps 1 and 4), so nothing compiles
//
// Node built-ins only, run from the repository root. CI runs the default (read-only) mode.
// `--write` and `--write --matrix-only` are one function (runWrite): the matrix is built by the same
// buildMatrix() and written by the same serialize(), so for one tree both write the same bytes.
// `--matrix-only` exists for whoever may not compile (the rust verifier is `cargo run`); the
// default check stays the full run. `--matrix-only` without `--write` is an error, and so is any
// argument other than these two (a typo must never fall through to the full, compiling run).
//
// 0. Static guards, before any verifier runs: bench/conformance/src/crlf.txt still ends every line
//    in CRLF (the c-crlf case is no CRLF test otherwise) and .gitattributes still keeps it out of
//    line-ending normalisation; every task id, in each lane and in bench/conformance, is lower-case
//    kebab-case and unique there; every hover task states a `contains` string, byte-present in its
//    lane's source, and a hover id shared by several lanes uses one string in all of them; and a
//    list task that states a count lists exactly that many implementations; and bench/TOOL-SURFACE.md
//    (what checklist section E is graded against) names only task ids its lanes have, quotes only
//    text its lanes' READMEs have (a gap quote that names the extractor and says gap, a server
//    source that names the server and its version), lists each lane's extractors as
//    SKYBOX_EXTRACTORS pins them, each in the class its own R3 table gives it, and pins the skybox
//    version score-tools.yml installs (issue #223). Where git is asked (tracked files, the `text`
//    attribute), it is asked about the checked tree only, whatever repository the caller exports.
// 1. For each lane in matrix.json's `lanes`, runs its verifier from the lane directory and
//    requires exit 0.
// 2. Cross-checks the ids each verifier reported against that lane's bench/tasks.json, then
//    builds {lane -> {id -> surface}} straight from tasks.json.
// 3. Asserts every task id is listed in matrix.canonical, every canonical entry's `lanes` array
//    matches reality, any id shared by two or more lanes carries the same `surface` in each, and
//    an id shared by two or more lanes on the cardinality / multi-parent surfaces states an
//    `exact_count` in every lane that carries it, and the same one.
// 4. Runs every lane verifier against bench/conformance/ (via --root) and diffs stdout against
//    bench/conformance/expected.txt byte for byte.
// 5. Prints a coverage grid and `matrix: OK (<n> canonical ids, <m> lanes)`, or the first
//    violation, and exits accordingly.

import { readFileSync, writeFileSync, existsSync, readdirSync, realpathSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import process from "node:process";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MATRIX_PATH = join(REPO_ROOT, "bench", "matrix.json");
const CONFORMANCE_DIR = join(REPO_ROOT, "bench", "conformance");
const EXPECTED_PATH = join(CONFORMANCE_DIR, "expected.txt");
const CRLF_FIXTURE_PATH = join(CONFORMANCE_DIR, "src", "crlf.txt");
const CONFORMANCE_MANIFEST_PATH = join(CONFORMANCE_DIR, "bench", "tasks.json");
const GITATTRIBUTES_PATH = join(REPO_ROOT, ".gitattributes");
// Task ids are lower-case words of a-z and 0-9 joined by single hyphens (duplicateIdProblem).
const TASK_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// The surfaces whose answer is an `implementations` list (listCountProblem).
const LIST_SURFACES = new Set(["implementation", "cardinality", "multi-parent"]);
const TOOL_SURFACE_PATH = join(REPO_ROOT, "bench", "TOOL-SURFACE.md");
const SCORE_TOOLS_PATH = join(REPO_ROOT, ".github", "workflows", "score-tools.yml");
// The language each lane is written in, as bench/TOOL-SURFACE.md's quoted list names it.
const LANE_LANGUAGES = { php: "PHP", rust: "Rust", typescript: "TypeScript", javascript: "JavaScript", python: "Python", go: "Go" };
const EXTRACTOR_CLASSES = new Set(["route parser", "ORM, schema or serialization", "other"]);
// The framework extractors `npm view @skylence-ai/skybox@<version> readme` lists for each lane's
// language (section "Supported languages", column "Framework extractors"; ruling R2), pinned with
// that version. bench/TOOL-SURFACE.md quotes them; a version bump re-runs the command and updates
// both this constant and the file.
const SKYBOX_EXTRACTORS = {
    version: "0.9.0",
    Rust: ["Axum routes", "Reqwest HTTP"],
    PHP: ["Laravel routes", "Eloquent", "Guzzle", "Inertia (PHP side)", "Blade"],
    TypeScript: ["Express", "NestJS", "Hono", "Fastify", "Remix", "SvelteKit", "Nuxt", "Expo"],
    JavaScript: ["Express", "NestJS", "Hono", "Fastify", "Remix", "SvelteKit", "Nuxt", "Expo"],
    Python: ["FastAPI", "Flask", "Django", "SQLAlchemy", "Pydantic"],
    Go: ["net/http", "gorilla/mux", "chi", "gin", "echo", "fiber", "resty"],
};
// A README quote in bench/TOOL-SURFACE.md (a deliberate gap, a language-server source) has at least
// this many words, so a fragment such as "a" or a bare name cannot stand in for a statement.
const QUOTE_MIN_WORDS = 5;
// A deliberate-gap quote says so: the word "gap" or "gaps", in any case, joined to no other letter, digit or hyphen ("stop-gap" is not one).
const GAP_WORD = /(?<![-A-Za-z0-9])gaps?(?![-A-Za-z0-9])/i;
// An attribute name git takes in .gitattributes (attr.c attr_name_valid): not a `-`, and no other character.
const ATTRIBUTE_NAME = /^[A-Za-z0-9_.][-A-Za-z0-9_.]*$/;
const KNOWN_ARGS = ["--write", "--matrix-only"];
// The variables through which a caller's environment tells git WHICH repository, work tree and index
// to use (git exports them to hooks; `git rev-parse --local-env-vars` lists them). check-matrix asks
// git about the repository REPO_ROOT sits in, so its git calls drop them (git()); the variables that
// carry configuration stay.
const GIT_LOCATING_ENV = ["GIT_DIR", "GIT_WORK_TREE", "GIT_IMPLICIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_COMMON_DIR", "GIT_OBJECT_DIRECTORY",
    "GIT_ALTERNATE_OBJECT_DIRECTORIES", "GIT_GRAFT_FILE", "GIT_SHALLOW_FILE", "GIT_NAMESPACE", "GIT_PREFIX"];
// POSIX character classes of a .gitattributes bracket expression, as regex class bodies
// (bracketExpression). Declared here, above the entry call below, like every other constant.
const POSIX_CLASSES = {
    alnum: "A-Za-z0-9", alpha: "A-Za-z", blank: " \\t", cntrl: "\\x00-\\x1f\\x7f", digit: "0-9", graph: "\\x21-\\x7e", lower: "a-z",
    print: "\\x20-\\x7e", punct: "\\x21-\\x2f\\x3a-\\x40\\x5b-\\x60\\x7b-\\x7e", space: " \\t\\n\\v\\f\\r", upper: "A-Z", xdigit: "0-9A-Fa-f",
};

// Known lane verify commands. A lane is included only when its directory carries
// bench/tasks.json on disk -- a lane that does not exist yet is simply omitted (issue #5).
const LANE_DEFS = [
    { name: "php", verify: ["php", "bench/verify_tasks.php"] },
    { name: "rust", verify: ["cargo", "run", "-q", "-p", "bench-verify"] },
    { name: "typescript", verify: ["node", "bench/verify-tasks/verify.mjs"] },
    { name: "javascript", verify: ["node", "bench/verify-tasks/verify.mjs"] },
    { name: "python", verify: ["python3", "bench/verify_tasks.py"] },
    { name: "go", verify: ["go", "run", "./bench/verify"] },
];

const args = process.argv.slice(2);
const unknown = args.find((arg) => !KNOWN_ARGS.includes(arg));
const write = args.includes("--write");
const matrixOnly = args.includes("--matrix-only");

// exitCode, not process.exit(): the grid (about 25 KB) reaches a pipe in full before the process
// ends. With process.exit() a piped stdout lost its tail on Linux CI (issue #221's pattern).
process.exitCode = unknown !== undefined
    ? fail(`unknown argument ${unknown} (known: ${KNOWN_ARGS.join(", ")})`)
    : matrixOnly && !write
        ? fail("--matrix-only needs --write (the default check always runs every lane verifier)")
        : write ? runWrite({ matrixOnly }) : runCheck();

/**
 * `--write`, and `--write --matrix-only`. matrixOnly skips the lane verifiers (step 1) and the
 * conformance run (step 4) and nothing else: the static guards, buildMatrix(), serialize(), the
 * grid and the OK line are the plain `--write` path's own.
 */
function runWrite({ matrixOnly }) {
    const lanes = presentLanes();

    const problem = staticProblem(lanes);
    if (problem !== undefined) {
        return fail(problem);
    }

    if (!matrixOnly) {
        for (const lane of lanes) {
            const result = runVerifier(lane);
            if (!verifierPassed(result)) {
                return fail(`${lane.name} verifier exited ${exitDescription(result)}`);
            }
        }
    }

    const built = buildMatrix(lanes);
    if (built.conflicts.length > 0) {
        return fail(built.conflicts[0]);
    }

    writeFileSync(MATRIX_PATH, serialize(built.matrix));

    if (!matrixOnly) {
        const conformanceCode = runConformance(lanes);
        if (conformanceCode !== 0) {
            return conformanceCode;
        }
    }

    printGrid(built.matrix);
    report(built.matrix);
    if (matrixOnly) {
        console.error("matrix: --matrix-only: no lane verifier and no conformance run; the default check is the full run");
    }
    return 0;
}

function runCheck() {
    if (!existsSync(MATRIX_PATH)) {
        return fail("bench/matrix.json missing (run --write)");
    }

    const committed = JSON.parse(readFileSync(MATRIX_PATH, "utf8"));
    const lanes = Object.keys(committed.lanes).map((name) => {
        const known = LANE_DEFS.find((lane) => lane.name === name);
        return known ?? { name, verify: committed.lanes[name].verify };
    });

    const problem = staticProblem(lanes);
    if (problem !== undefined) {
        return fail(problem);
    }

    for (const lane of lanes) {
        const manifestPath = join(REPO_ROOT, lane.name, "bench", "tasks.json");
        if (!existsSync(manifestPath)) {
            return fail(`lane ${lane.name} is in matrix.json but ${lane.name}/bench/tasks.json is missing`);
        }

        const result = runVerifier(lane);
        if (!verifierPassed(result)) {
            return fail(`${lane.name} verifier exited ${exitDescription(result)}`);
        }

        const reportedIds = parseReportedIds(result.stdout ?? "");
        const taskIds = new Set(readLaneTasks(lane).keys());
        for (const id of reportedIds) {
            if (!taskIds.has(id)) {
                return fail(`${lane.name} verifier reported ${id}, which is not in ${lane.name}/bench/tasks.json`);
            }
        }
        for (const id of taskIds) {
            if (!reportedIds.has(id)) {
                return fail(`${lane.name}/bench/tasks.json has ${id}, but the verifier never reported it`);
            }
        }
    }

    const built = buildMatrix(lanes);
    if (built.conflicts.length > 0) {
        return fail(built.conflicts[0]);
    }

    for (const [id, entry] of Object.entries(built.matrix.canonical)) {
        const committedEntry = committed.canonical[id];
        if (!committedEntry) {
            return fail(`${id} is present in lane(s) ${entry.lanes.join(", ")} but missing from matrix.canonical`);
        }
        if (committedEntry.surface !== entry.surface) {
            return fail(`${id} surface mismatch: matrix.json says "${committedEntry.surface}", tasks.json says "${entry.surface}"`);
        }
        const committedLanes = [...committedEntry.lanes].sort().join(",");
        const actualLanes = [...entry.lanes].sort().join(",");
        if (committedLanes !== actualLanes) {
            return fail(`${id} lanes mismatch: matrix.json says [${committedLanes}], reality is [${actualLanes}]`);
        }
    }
    for (const id of Object.keys(committed.canonical)) {
        if (!built.matrix.canonical[id]) {
            return fail(`${id} is in matrix.canonical but no lane's tasks.json has it`);
        }
    }

    const conformanceCode = runConformance(lanes);
    if (conformanceCode !== 0) {
        return conformanceCode;
    }

    printGrid(built.matrix);
    report(built.matrix);
    return 0;
}

/** The first static guard that fails, or undefined. Reads files only; spawns nothing. */
function staticProblem(lanes) {
    return crlfFixtureProblem()
        ?? crlfAttributesProblem()
        ?? duplicateIdProblem(lanes)
        ?? hoverContainsProblem(lanes)
        ?? listCountProblem(lanes)
        ?? toolSurfaceProblem(lanes);
}

/**
 * bench/TOOL-SURFACE.md cannot rot (issue #223, checklist section E):
 *   - it has exactly one `Pinned version:` line outside a code block, the skybox version
 *     .github/workflows/score-tools.yml installs and SKYBOX_EXTRACTORS pins;
 *   - its quoted extractor list for each lane's language equals SKYBOX_EXTRACTORS, and each lane's
 *     coverage table ("### <lane>" under "## Per-lane coverage") has one row per extractor of that
 *     list, in that order. Both are the FIRST table of their section (markdownTables reads no
 *     other), told by the start of the header: another table put first is refused as such;
 *   - its "Classes (ruling R3)" table places every extractor of each lane's language in exactly one
 *     class, and a coverage row's Class cell is that class: a route parser relabelled `other`
 *     could otherwise take a deliberate gap. The file's own table is the one source of the
 *     classes; this script holds no second copy of it;
 *   - each row fills exactly one of Scored by (backticked ids, each in the lane's tasks.json),
 *     Deliberate gap (double-quoted lane README text that names the extractor as a whole word and
 *     holds the word "gap"; never for a route parser, ruling R3) and Not yet (`not yet`);
 *   - each lane section has one `Language server (E.5): ` line, `not pinned yet` or a server with
 *     its version, ending in `; source "<lane README text>"` that carries every version the line
 *     names and names the server: every word the line writes before its first version and every
 *     name the line backticks, each as a whole word.
 * A quote has at least QUOTE_MIN_WORDS words. Names match in any case (hasWord); versions match
 * as written.
 * NOT proven: that a listed task really exercises the extractor (a reviewer's read, ruling R16);
 * that SKYBOX_EXTRACTORS is what the package prints (re-run the command in the file); that a quote
 * holding the name and "gap" is a sentence declaring the gap; or that the words before the first
 * version are a language server's name and that the README sentence pins it (a quote holding
 * those words and the version passes, whatever it says of them).
 */
function toolSurfaceProblem(lanes) {
    const where = relative(TOOL_SURFACE_PATH);
    if (!existsSync(TOOL_SURFACE_PATH)) {
        return `${where} is missing: checklist section E is graded against it`;
    }
    const tables = markdownTables(readFileSync(TOOL_SURFACE_PATH, "utf8"));

    const pinLines = [...tables.values()].flatMap((section) => section.lines).filter((line) => line.startsWith("Pinned version:"));
    if (pinLines.length !== 1) {
        return `${where}: needs exactly one "Pinned version:" line outside a code block (${pinLines.length} found)`;
    }
    const pinned = /^Pinned version: `(\d+\.\d+\.\d+)`$/.exec(pinLines[0])?.[1];
    const installed = existsSync(SCORE_TOOLS_PATH)
        ? /inputs\.skybox_version \|\| '(\d+\.\d+\.\d+)'/.exec(readFileSync(SCORE_TOOLS_PATH, "utf8"))?.[1]
        : undefined;
    if (pinned === undefined || pinned !== installed) {
        return `${where}: pinned version ${pinned ?? "(no \"Pinned version: `x.y.z`\" line)"} is not the one ${relative(SCORE_TOOLS_PATH)} installs (${installed ?? "none found"}); re-run the npm view command at that version and update the file`;
    }
    if (installed !== SKYBOX_EXTRACTORS.version) {
        return `${where}: ${relative(SCORE_TOOLS_PATH)} installs skybox ${installed}, but SKYBOX_EXTRACTORS in bench/check-matrix.mjs is the list of ${SKYBOX_EXTRACTORS.version}; re-run the npm view command at ${installed} and update both`;
    }

    // A section's first table is the only one read (markdownTables), so it must be the table this
    // guard expects there, told by the start of its header: a notes table put first is refused by
    // that name, not read as the rows.
    const firstTable = (key, ...head) => {
        const found = tables.get(key);
        if (found === undefined || found.header === null) {
            return { rows: [] };
        }
        return head.every((cell, index) => found.header[index] === cell)
            ? { rows: found.rows }
            : { problem: `${where}: the first table under "${key.split(" > ").at(-1)}" must be the one whose header starts "${head.join(" | ")}" (it starts "${found.header.slice(0, head.length).join(" | ")}"); put any other table after it` };
    };
    const quotedList = firstTable("Framework extractors (ruling R2)", "Language", "Framework extractors");
    if (quotedList.problem !== undefined) {
        return quotedList.problem;
    }
    const quoted = new Map(quotedList.rows.map(([language, list = ""]) => [language, list.split(", ")]));
    const serverPrefix = "Language server (E.5): ";

    // Ruling R3's classes, from the file's own table: "<language>\n<extractor>" -> every class the
    // table lists it under. A cell reads "Rust: Axum routes. TypeScript and JavaScript: Express, NestJS".
    const classTable = firstTable("Classes (ruling R3)", "Class", "Extractors");
    if (classTable.problem !== undefined) {
        return classTable.problem;
    }
    const classesOf = new Map();
    for (const [label = "", listed = ""] of classTable.rows) {
        const klass = [...EXTRACTOR_CLASSES].find((known) => known.toLowerCase() === label.replace(/\s*\(E\.\d+\)$/, "").toLowerCase());
        if (klass === undefined) {
            return `${where}: the "Classes (ruling R3)" table has a class ${JSON.stringify(label)} that is not one of: ${[...EXTRACTOR_CLASSES].join("; ")}`;
        }
        for (const group of listed.split(". ")) {
            const [, languages = "", extractors = ""] = /^([^:]+): (.+?)\.?$/.exec(group) ?? [];
            for (const language of languages.split(/, | and /)) {
                for (const extractor of extractors.split(", ")) {
                    const key = `${language}\n${extractor}`;
                    classesOf.set(key, [...(classesOf.get(key) ?? []), klass]);
                }
            }
        }
    }

    for (const lane of lanes) {
        const language = LANE_LANGUAGES[lane.name];
        const manifestPath = join(REPO_ROOT, lane.name, "bench", "tasks.json");
        if (language === undefined || !existsSync(manifestPath)) {
            continue;
        }
        const expected = SKYBOX_EXTRACTORS[language];
        if ((quoted.get(language) ?? []).join("\n") !== expected.join("\n")) {
            return `${where}: the quoted ${language} list is [${(quoted.get(language) ?? []).join(", ")}], but skybox ${SKYBOX_EXTRACTORS.version} ships [${expected.join(", ")}] (SKYBOX_EXTRACTORS, ruling R2)`;
        }
        for (const extractor of expected) {
            const placed = classesOf.get(`${language}\n${extractor}`) ?? [];
            if (placed.length !== 1) {
                return `${where}: the "Classes (ruling R3)" table places ${language} ${extractor} in ${placed.length === 0 ? "no class" : `${placed.length} classes (${placed.join("; ")})`}; every extractor of the quoted list sits in exactly one class`;
            }
        }
        const coverage = firstTable(`Per-lane coverage > ${lane.name}`, "Extractor", "Class");
        if (coverage.problem !== undefined) {
            return coverage.problem;
        }
        const rows = coverage.rows;
        if (rows.length === 0) {
            return `${where}: no coverage table for lane ${lane.name} (a "### ${lane.name}" section under "## Per-lane coverage")`;
        }
        const listed = rows.map(([extractor]) => extractor);
        if (listed.join("\n") !== expected.join("\n")) {
            return `${where}: ${lane.name} rows are [${listed.join(", ")}], but the ${language} list is [${expected.join(", ")}]; one row per extractor, in that order`;
        }

        const ids = new Set(readLaneTasks(lane).keys());
        const readme = existsSync(join(REPO_ROOT, lane.name, "README.md")) ? readFileSync(join(REPO_ROOT, lane.name, "README.md"), "utf8") : "";
        // Lane README text, double-quoted, of QUOTE_MIN_WORDS words or more, holding every one of
        // `words` as a whole word (any case) and every one of `parts` as written.
        const quotes = (quote, words, parts = []) => quote !== undefined
            && readme.includes(quote)
            && quote.trim().split(/\s+/).length >= QUOTE_MIN_WORDS
            && words.every((word) => hasWord(quote, word))
            && parts.every((part) => quote.includes(part));
        for (const [extractor, klass, scoredBy = "", gap = "", notYet = ""] of rows) {
            const at = `${where}: ${lane.name} ${extractor}`;
            if (!EXTRACTOR_CLASSES.has(klass)) {
                return `${at}: class ${JSON.stringify(klass)} is not one of: ${[...EXTRACTOR_CLASSES].join("; ")}`;
            }
            const ruled = classesOf.get(`${language}\n${extractor}`)[0];
            if (klass !== ruled) {
                return `${at}: class ${JSON.stringify(klass)}, but the "Classes (ruling R3)" table of this file places ${extractor} under ${JSON.stringify(ruled)}`;
            }
            const filled = [scoredBy, gap, notYet].filter((cell) => cell !== "").length;
            if (filled !== 1) {
                return `${at}: fill exactly one of Scored by, Deliberate gap and Not yet (${filled} filled)`;
            }
            if (scoredBy !== "") {
                if (!/^`[^`]+`(?:, `[^`]+`)*$/.test(scoredBy)) {
                    return `${at}: Scored by must be backticked task ids separated by ", "`;
                }
                const missing = scoredBy.slice(1, -1).split("`, `").find((id) => !ids.has(id));
                if (missing !== undefined) {
                    return `${at}: task ${missing} is not in ${lane.name}/bench/tasks.json; update this row whenever a task id it names is renamed or retired`;
                }
            }
            if (gap !== "" && klass === "route parser") {
                return `${at}: a route parser cannot be a deliberate gap (ruling R3 reads E.1 literally); add a route task for it`;
            }
            // The extractor's own name, without a generic tail: "Reqwest HTTP" -> Reqwest, "Inertia (PHP side)" -> Inertia.
            const name = extractor.replace(/\s*\(.*\)$/, "").replace(/ (?:routes|HTTP)$/, "");
            const gapQuote = /^"(.+)"$/.exec(gap)?.[1];
            if (gap !== "" && !(quotes(gapQuote, [name]) && GAP_WORD.test(gapQuote))) {
                return `${at}: Deliberate gap must quote, in double quotes, ${lane.name}/README.md text of ${QUOTE_MIN_WORDS} or more words that names ${name} as a deliberate gap (the name as a whole word, and the word "gap")`;
            }
            if (notYet !== "" && notYet !== "not yet") {
                return `${at}: the Not yet cell reads ${JSON.stringify(notYet)}; write "not yet" or fill another cell`;
            }
        }

        const servers = (tables.get(`Per-lane coverage > ${lane.name}`)?.lines ?? []).filter((line) => line.startsWith(serverPrefix));
        if (servers.length !== 1) {
            return `${where}: the ${lane.name} section needs exactly one "${serverPrefix}..." line (${servers.length} found)`;
        }
        const server = servers[0].slice(serverPrefix.length);
        if (server !== "not pinned yet") {
            const [, named = "", source] = /^(.*); source "(.+)"$/.exec(server) ?? [];
            const versions = named.match(/\d+\.\d+(?:\.\d+)*/g) ?? [];
            // The server's name: every word before the line's first version (a `v` joined to the
            // version aside), and every name the line backticks.
            const lead = versions.length > 0 ? named.slice(0, named.indexOf(versions[0])).replace(/v$/, "") : "";
            const names = [...lead.split(/\s+/), ...[...named.matchAll(/`([^`]+)`/g)].map(([, name]) => name)]
                .map((word) => word.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, ""))
                .filter((word) => word !== "");
            if (versions.length === 0 || names.length === 0 || !quotes(source, names, versions)) {
                return `${where}: ${lane.name} language server: name the server with its version, then end the line with ; source "<${lane.name}/README.md text of ${QUOTE_MIN_WORDS} or more words that names that server and pins that version>" (the text must hold every word the line writes before its first version and every name the line backticks, as whole words, and every version the line names), or write "not pinned yet"`;
            }
        }
    }
    return undefined;
}

/** Whether `text` holds `word` as a whole word, in any case: no letter, digit or hyphen joined to either end. */
function hasWord(text, word) {
    const literal = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?<![-A-Za-z0-9])${literal}(?![-A-Za-z0-9])`, "i").test(text);
}

/**
 * A Markdown file's sections, keyed by the headings above them ("h2" or "h2 > h3"): each section's
 * first table (`header`, `rows`; a later table in the same section is not read) and its other
 * non-empty lines (`lines`). Fenced blocks are skipped. Separator rows (`---`, `:---:`) are dropped.
 */
function markdownTables(text) {
    const sections = new Map();
    let key = "";
    let h2 = "";
    let fenced = false;
    const section = () => {
        if (!sections.has(key)) {
            sections.set(key, { header: null, rows: [], lines: [], ended: false });
        }
        return sections.get(key);
    };
    for (const line of text.split(/\r?\n/)) {
        if (line.startsWith("```")) {
            fenced = !fenced;
        } else if (fenced) {
            continue;
        } else if (line.startsWith("## ")) {
            h2 = line.slice(3).trim();
            key = h2;
        } else if (line.startsWith("### ")) {
            key = `${h2} > ${line.slice(4).trim()}`;
        } else if (line.startsWith("|")) {
            const current = section();
            if (current.ended) {
                continue;
            }
            const cells = line.trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, "").split(/(?<!\\)\|/)
                .map((cell) => cell.trim().replaceAll("\\|", "|"));
            if (current.header === null) {
                current.header = cells;
            } else if (!cells.every((cell) => /^:?-+:?$/.test(cell))) {
                current.rows.push(cells);
            }
        } else {
            const current = section();
            current.ended ||= current.header !== null;
            if (line.trim() !== "") {
                current.lines.push(line.trim());
            }
        }
    }
    return sections;
}

/**
 * A list task that states a count lists exactly that many entries (issue #223; the cross-lane
 * exact_count guard proves only presence and agreement). On the implementation, cardinality and
 * multi-parent surfaces, a task with an `implementations` array and a count (`exact_count`, or
 * `extends_count` plus `implements_count`, which must agree when both are stated: the scorer's
 * listCount in bench/score/lib/plan.mjs) has exactly count entries. A task with no count is not
 * checked. NOT proven: that each entry resolves to a distinct line, or that the count is true of
 * the tree (bench/score/test/sites.test.mjs resolves the entries; the tree is a reviewer's read).
 */
function listCountProblem(lanes) {
    for (const lane of lanes) {
        const manifestPath = join(REPO_ROOT, lane.name, "bench", "tasks.json");
        if (!existsSync(manifestPath)) {
            continue;
        }
        for (const task of JSON.parse(readFileSync(manifestPath, "utf8")).tasks) {
            const expect = task.expect ?? {};
            if (!LIST_SURFACES.has(task.surface) || !Array.isArray(expect.implementations)) {
                continue;
            }
            const exact = Number.isInteger(expect.exact_count) ? expect.exact_count : null;
            const split = Number.isInteger(expect.extends_count) && Number.isInteger(expect.implements_count)
                ? expect.extends_count + expect.implements_count
                : null;
            if (exact !== null && split !== null && exact !== split) {
                return `${lane.name}:${task.id}: exact_count ${exact} disagrees with extends_count + implements_count ${split}; recount and make them agree`;
            }
            const count = exact ?? split;
            if (count !== null && count !== expect.implementations.length) {
                return `${lane.name}:${task.id}: the key states a count of ${count} but lists ${expect.implementations.length} implementations; recount from the tree and make the count and the list agree`;
            }
        }
    }
    return undefined;
}

/**
 * Hover `contains` strings are a cross-lane string contract (issue #223, C.6 and F.3):
 *   (0) every hover task states a non-empty `contains` string, lane-local ones too;
 *   (a) every hover task's `contains` is byte-present in its lane: in from.file, or else in another
 *       file git tracks under <lane>/ outside <lane>/bench/, Markdown excluded. The fallback exists
 *       because a hover asked at a call site shows the doc comment of a declaration in another file,
 *       and the key does not name that file;
 *   (b) a hover id carried by two or more lanes states a `contains` string in every lane that
 *       carries it, and the same one (an absent string never passes as agreement).
 * NOT proven: that the string sits in the doc comment of the hovered symbol, or anywhere a hover
 * would show it. (a) proves only that the lane's source quotes the string somewhere; reading the
 * declaration is still the reviewer's job.
 */
function hoverContainsProblem(lanes) {
    const stringsById = new Map();
    for (const lane of lanes) {
        const manifestPath = join(REPO_ROOT, lane.name, "bench", "tasks.json");
        if (!existsSync(manifestPath)) {
            continue;
        }
        let sources;
        for (const task of JSON.parse(readFileSync(manifestPath, "utf8")).tasks) {
            if (task.surface !== "hover") {
                continue;
            }
            const contains = typeof task.expect?.contains === "string" && task.expect.contains.trim() !== "" ? task.expect.contains : undefined;
            if (contains === undefined) {
                // A hover key with no string checks nothing (no scorer rule takes it either).
                return `${lane.name}:${task.id}: hover task states no contains string; quote the expected hover text from the source as expect.contains`;
            }
            if (!stringsById.has(task.id)) {
                stringsById.set(task.id, []);
            }
            stringsById.get(task.id).push([lane.name, contains]);

            const fromFile = typeof task.from?.file === "string" ? join(REPO_ROOT, lane.name, task.from.file) : undefined;
            if (fromFile !== undefined && existsSync(fromFile) && readFileSync(fromFile, "utf8").includes(contains)) {
                continue;
            }
            sources ??= laneSources(lane.name);
            if (sources.error !== undefined) {
                return sources.error;
            }
            if (!sources.paths.some((path) => readFileSync(path, "utf8").includes(contains))) {
                return `${lane.name}:${task.id}: hover contains ${JSON.stringify(contains)} is not byte-present in ${task.from?.file} or in any other tracked ${lane.name}/ source outside ${lane.name}/bench/`;
            }
        }
    }
    for (const [id, stated] of [...stringsById].sort(([a], [b]) => a.localeCompare(b))) {
        if (stated.length < 2) {
            continue;
        }
        // (0) above already refused a hover task without a string, so every lane here states one.
        if (new Set(stated.map(([, contains]) => contains)).size > 1) {
            const detail = stated.map(([name, contains]) => `${name}=${JSON.stringify(contains)}`).join(", ");
            return `${id}: shared hover id uses more than one contains string (${detail})`;
        }
    }
    return undefined;
}

/** Walk <dir> on disk, skipping dependency/build directories. Paths are repo-relative with "/". */
function walkLane(dir, prefix) {
    const out = [];
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (["vendor", "node_modules", "target", "__pycache__", ".git"].includes(entry.name)) {
            continue;
        }
        if (entry.isDirectory()) {
            out.push(...walkLane(join(dir, entry.name), `${prefix}${entry.name}/`));
        } else if (entry.isFile()) {
            out.push(`${prefix}${entry.name}`);
        }
    }
    return out;
}

/**
 * Absolute paths of the lane's source files, minus <lane>/bench/ and Markdown. Uses `git ls-files`
 * when REPO_ROOT is the top of a git work tree (inOwnWorkTree); anywhere else (a `git archive` or
 * tarball extract, also one unpacked inside another repository) it walks <lane>/ on disk instead.
 */
function laneSources(lane) {
    const result = inOwnWorkTree() ? git(["ls-files", "-z", "--", `${lane}/`]) : undefined;
    let listed;
    if (result !== undefined && !result.error && result.status === 0) {
        listed = result.stdout.split("\0");
    } else if (existsSync(join(REPO_ROOT, lane))) {
        listed = walkLane(join(REPO_ROOT, lane), `${lane}/`);
    } else {
        return { error: `${lane}/ not found: hover contains strings cannot be checked` };
    }
    const paths = listed
        .filter((path) => path !== "" && !path.startsWith(`${lane}/bench/`) && !path.endsWith(".md"))
        .map((path) => join(REPO_ROOT, path))
        .filter((path) => existsSync(path));
    return { paths };
}

/** git, run in REPO_ROOT, about the repository REPO_ROOT sits in whatever the caller exports. */
function git(args) {
    const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !GIT_LOCATING_ENV.includes(name)));
    return spawnSync("git", args, { cwd: REPO_ROOT, encoding: "utf8", env });
}

/**
 * Whether REPO_ROOT is the top of a git work tree. False for a copy unpacked inside another
 * repository: git answers there too, but about the outer repository's index and attributes.
 */
function inOwnWorkTree() {
    const top = git(["rev-parse", "--show-toplevel"]);
    return !top.error && top.status === 0 && top.stdout.trim() !== "" && realpathSync(top.stdout.trim()) === realpathSync(REPO_ROOT);
}

/**
 * A task id repeated inside one tasks.json, a lane's or bench/conformance's. Every later step keys
 * tasks by id (Maps and Sets), so a repeat would collapse silently and both copies would pass; it
 * must fail by name instead. Ids must also be lower-case kebab-case (TASK_ID), so a case or
 * whitespace variant can never pass as a different id. A lane without tasks.json is skipped here
 * and reported by the verifier loop.
 */
function duplicateIdProblem(lanes) {
    const manifests = [
        ...lanes.map((lane) => join(REPO_ROOT, lane.name, "bench", "tasks.json")),
        CONFORMANCE_MANIFEST_PATH,
    ];
    for (const manifestPath of manifests) {
        if (!existsSync(manifestPath)) {
            continue;
        }
        const seen = new Set();
        for (const task of JSON.parse(readFileSync(manifestPath, "utf8")).tasks) {
            if (typeof task.id !== "string" || !TASK_ID.test(task.id)) {
                return `${relative(manifestPath)}: task id ${JSON.stringify(task.id)} is not lower-case kebab-case (words of a-z and 0-9 joined by single hyphens); rename it`;
            }
            if (seen.has(task.id)) {
                return `${relative(manifestPath)} repeats task id ${task.id}`;
            }
            seen.add(task.id);
        }
    }
    return undefined;
}

/**
 * .gitattributes keeps bench/conformance/src/crlf.txt out of line-ending normalisation (issue
 * #223; crlfFixtureProblem checks only the bytes checked out now): its `text` attribute must be
 * unset. In a git work tree git itself is asked (`git check-attr text`). Outside one (a `git
 * archive` or tarball extract) parsedTextAttribute computes the attribute from the .gitattributes
 * files on the path, in git's own order.
 * What that fallback reads as git does: `*`, `?`, the double star (leading or between slashes, also
 * written `**\/`: zero or more directories; trailing: everything inside), bracket expressions
 * (ranges, `!` or `^` negation, `[:class:]`), a backslash escape (the escaped character is read as
 * it stands, never case-folded), a pattern without a slash matched against the file name, a
 * double-quoted pattern, `[attr]` macros defined in the top-level file (also double-quoted, as git
 * reads the prefix on the unquoted name) and `binary`, a later line or a later attribute on a line
 * overriding an earlier one, and a line git drops whole because one of its attribute names is
 * invalid (a `#` comment after the attributes, `eol:crlf`) or reserved (`builtin_`), which the
 * parser skips too.
 * Where it differs from git, and how:
 *   - case: git folds case when core.ignorecase is true (what `git init` sets on a
 *     case-insensitive file system); an extract has no configuration to read. The file passes
 *     only when `text` is unset under BOTH readings, so a line that reaches the file only when
 *     case is folded is counted when it sets `text` and not counted when it unsets it;
 *   - a double-quoted pattern that is never closed, or that holds an escape other than `\\`, is
 *     refused by name (git reads C-style escapes there; the fixture's path needs none);
 *   - $GIT_DIR/info/attributes and the user's and the system's attributes files are not read (an
 *     extract has no $GIT_DIR), nor are git's limits on line length and file size applied;
 *   - the `builtin_` reservation is the one git 2.50.1 applies; no table row pins it, since another
 *     git version may reserve other names;
 *   - the parser was compared with `git check-attr` on the rows of the test table and on 14 more
 *     cases (among them a trailing comment, `eol:crlf`, `builtin_x`, the same comment in a nested
 *     file, an escaped capital, `**\/`, a quoted `[attr]`); a pattern form outside both was not
 *     compared.
 */
function crlfAttributesProblem() {
    const target = relative(CRLF_FIXTURE_PATH);
    const fix = `keep "${target} -text" in .gitattributes, after every line that sets text for it`;
    if (!existsSync(GITATTRIBUTES_PATH)) {
        return `.gitattributes is missing; ${fix}`;
    }
    const state = gitTextAttribute(target) ?? parsedTextAttribute(target);
    if (!state.unset) {
        return `.gitattributes lets git normalise the line endings of ${target} (${state.why}); ${fix}`;
    }
    return undefined;
}

/** `git check-attr text` for a path, when REPO_ROOT is the top of a git work tree; else undefined. */
function gitTextAttribute(path) {
    if (!inOwnWorkTree()) {
        return undefined;
    }
    const attr = git(["check-attr", "text", "--", path]);
    const value = /: text: (\S+)\s*$/.exec(attr.stdout ?? "")?.[1];
    if (attr.error || attr.status !== 0 || value === undefined) {
        return undefined;
    }
    return { unset: value === "unset", why: `git check-attr says text: ${value}` };
}

/**
 * The fallback outside a work tree: `text` for a path as git computes it. Every .gitattributes
 * from the root down to the file's directory is read; git then takes the lines deepest file
 * first, last line first, last attribute first, and the FIRST value it meets for an attribute
 * stands. A macro that a line sets is expanded on the spot, by the same rule.
 */
function parsedTextAttribute(path) {
    const exact = parsedAttribute(path, "text", false);
    if (!exact.unset) {
        return exact;
    }
    const folded = parsedAttribute(path, "text", true);
    return folded.unset ? exact : { unset: false, why: `${folded.why}, which reaches the file when git ignores case (core.ignorecase)` };
}

/** Whether git takes an attribute token of a .gitattributes line: a name after an optional `-` or `!`, up to any `=`. */
function gitAttributeTokenIsValid(token) {
    const name = /^[-!]?([^=]*)/.exec(token)[1];
    return ATTRIBUTE_NAME.test(name) && !name.startsWith("builtin_");
}

/** One attribute of a path from the .gitattributes files on it; `ignoreCase` as core.ignorecase. */
function parsedAttribute(path, attribute, ignoreCase) {
    const dirs = path.split("/").slice(0, -1).map((_, index, parts) => `${parts.slice(0, index + 1).join("/")}/`);
    const macros = new Map([["binary", ["-diff", "-merge", "-text"]]]);
    const lines = [];
    for (const dir of ["", ...dirs]) {
        const file = join(REPO_ROOT, dir, ".gitattributes");
        if (!existsSync(file)) {
            continue;
        }
        for (const raw of readFileSync(file, "utf8").split(/\r?\n/)) {
            const line = raw.trim();
            if (line === "" || line.startsWith("#")) {
                continue;
            }
            const where = dir === "" ? "" : ` in ${dir}.gitattributes`;
            const quoted = line.startsWith('"') ? /^"((?:[^"\\]|\\.)*)"(?:\s+(.*))?$/.exec(line) : null;
            if (line.startsWith('"') && (quoted === null || !/^(?:[^\\]|\\\\)*$/.test(quoted[1]))) {
                return { unset: false, why: `the line "${line}"${where} quotes its pattern in a way this check does not read outside a git work tree` };
            }
            const [pattern, ...attributes] = quoted === null
                ? line.split(/\s+/)
                : [quoted[1].replaceAll("\\\\", "\\"), ...(quoted[2] ?? "").split(/\s+/).filter((word) => word !== "")];
            // git drops a line whole when one of its attribute names is invalid (a `#` comment after
            // the attributes, `eol:crlf`) or reserved (`builtin_`): it warns and reads nothing of it.
            if (!attributes.every(gitAttributeTokenIsValid)) {
                continue;
            }
            if (pattern.startsWith("[attr]")) { // git reads the prefix on the unquoted name: a quoted `"[attr]x"` defines a macro too
                // A macro definition counts in the top-level file only; the last one of a name wins.
                if (dir === "") {
                    macros.set(pattern.slice("[attr]".length), attributes);
                }
                continue;
            }
            // (git ignores a line whose pattern starts with `!`; read as a literal it cannot match a
            // path that does not start with one, so the fixture needs no case made of it.)
            if (gitPatternMatches(pattern, path.slice(dir.length), ignoreCase)) {
                lines.push({ attributes, why: `the last line setting ${attribute} for it is "${line}"${where}` });
            }
        }
    }

    const values = new Map();
    const take = (token, why) => {
        const [, prefix, name, value] = /^([-!]?)([^=\s]+?)(?:=(.*))?$/.exec(token) ?? [];
        if (name === undefined || values.has(name)) {
            return;
        }
        const set = prefix === "" && value === undefined;
        values.set(name, { state: prefix === "-" ? "unset" : prefix === "!" ? "unspecified" : set ? "set" : value, why });
        if (set && macros.has(name)) {
            for (const inner of [...macros.get(name)].reverse()) {
                take(inner, why);
            }
        }
    };
    for (const { attributes, why } of [...lines].reverse()) {
        for (const token of [...attributes].reverse()) {
            take(token, why);
        }
    }
    const found = values.get(attribute);
    return found === undefined
        ? { unset: false, why: `no line unsets ${attribute} for it` }
        : { unset: found.state === "unset", why: found.why };
}

/**
 * A .gitattributes pattern against a path relative to that file's directory, as git's wildmatch
 * reads it. A bracket expression never matches a slash; one that is never closed, or that names
 * an unknown `[:class:]`, makes the whole pattern match nothing. With `ignoreCase` (git's
 * core.ignorecase) the path and the pattern's literal characters are folded to lower case, as git
 * folds them; inside a bracket expression git folds a range and `[:upper:]` but not a single
 * member, so `[T]` then matches neither `t` nor `T`.
 */
function gitPatternMatches(pattern, path, ignoreCase = false) {
    if (pattern.endsWith("/")) {
        return false; // a directory-only pattern never matches a file
    }
    // A slash at the start or in the middle anchors the pattern to the file's directory.
    const anchored = pattern.includes("/");
    const glob = pattern.startsWith("/") ? pattern.slice(1) : pattern;
    const fold = (text) => (ignoreCase ? text.replace(/[A-Z]/g, (char) => char.toLowerCase()) : text);
    const subject = fold(anchored ? path : path.slice(path.lastIndexOf("/") + 1));
    const literal = (char) => char.replace(/[.*+?^${}()|[\]\\/-]/g, "\\$&");
    let regex = "";
    for (let index = 0; index < glob.length;) {
        const doubleStar = glob.startsWith("**/", index) ? 3 : glob.startsWith("**\\/", index) ? 4 : 0;
        if (doubleStar > 0 && (index === 0 || glob[index - 1] === "/")) {
            regex += "(?:.*/)?"; // `**/` (or `**\/`) at the start and `/**/` match zero or more directories
            index += doubleStar;
        } else if (glob.startsWith("/**", index) && index + 3 === glob.length) {
            regex += "/.*"; // a trailing `/**` matches everything inside
            index += 3;
        } else if (glob[index] === "*") {
            regex += "[^/]*";
            while (glob[index] === "*") {
                index += 1;
            }
        } else if (glob[index] === "?") {
            regex += "[^/]";
            index += 1;
        } else if (glob[index] === "[") {
            const bracket = bracketExpression(glob, index, literal, ignoreCase);
            if (bracket === undefined) {
                return false;
            }
            regex += bracket.regex;
            index = bracket.end;
        } else if (glob[index] === "\\") {
            if (index + 1 === glob.length) {
                return false; // a backslash that escapes nothing
            }
            regex += literal(glob[index + 1]); // an escaped character is read as it stands, never folded
            index += 2;
        } else {
            regex += literal(fold(glob[index]));
            index += 1;
        }
    }
    return new RegExp(`^${regex}$`).test(subject);
}

/**
 * The bracket expression that opens at glob[start]: its regex and the index after it, or undefined.
 * `ignoreCase`: the text it meets is already lower case (gitPatternMatches), so a range also takes
 * the lower-case form of the capitals it spans, and `[:upper:]` takes every letter.
 */
function bracketExpression(glob, start, literal, ignoreCase) {
    let index = start + 1;
    const negated = glob[index] === "!" || glob[index] === "^";
    index += negated ? 1 : 0;
    let body = "";
    for (let first = true; index < glob.length; first = false) {
        if (glob[index] === "]" && !first) {
            return { regex: `(?!/)[${negated ? "^" : ""}${body}]`, end: index + 1 };
        }
        const named = glob.startsWith("[:", index) ? /^\[:([^\]]*):\]/.exec(glob.slice(index)) : null;
        if (named !== null) {
            if (POSIX_CLASSES[named[1]] === undefined) {
                return undefined;
            }
            body += ignoreCase && named[1] === "upper" ? POSIX_CLASSES.alpha : POSIX_CLASSES[named[1]];
            index += named[0].length;
            continue;
        }
        // One member, a backslash escaping the next character; then a range when a `-` follows.
        const escaped = glob[index] === "\\" && index + 1 < glob.length;
        const low = glob[index + (escaped ? 1 : 0)];
        index += escaped ? 2 : 1;
        if (glob[index] === "-" && index + 1 < glob.length && glob[index + 1] !== "]") {
            const highEscaped = glob[index + 1] === "\\" && index + 2 < glob.length;
            const high = glob[index + (highEscaped ? 2 : 1)];
            index += highEscaped ? 3 : 2;
            if (low <= high) { // a range written backwards holds nothing
                body += `${literal(low)}-${literal(high)}`;
                const [from, to] = [low > "A" ? low : "A", high < "Z" ? high : "Z"];
                body += ignoreCase && from <= to ? `${from.toLowerCase()}-${to.toLowerCase()}` : "";
            }
        } else {
            body += literal(low);
        }
    }
    return undefined;
}

/**
 * bench/conformance/src/crlf.txt exists for the c-crlf case ("CRLF line endings resolve like LF"), so
 * its bytes are the point: every line must end in CRLF. `.gitattributes` marks it `-text` so git
 * never normalizes it; this catches a recommit that loses the CR bytes anyway (it was committed
 * LF-only from 9d9e6d4 until issue #223).
 */
function crlfFixtureProblem() {
    if (!existsSync(CRLF_FIXTURE_PATH)) {
        return `missing ${relative(CRLF_FIXTURE_PATH)}`;
    }
    const text = readFileSync(CRLF_FIXTURE_PATH, "latin1");
    const crlf = text.split("\r\n").length - 1;
    const bareLf = text.replaceAll("\r\n", "").split("\n").length - 1;
    const bareCr = text.replaceAll("\r\n", "").split("\r").length - 1;
    if (crlf === 0 || bareLf > 0 || bareCr > 0 || !text.endsWith("\r\n")) {
        return `${relative(CRLF_FIXTURE_PATH)} must end every line in CRLF (found ${crlf} CRLF, ${bareLf} bare LF, ${bareCr} bare CR); keep it -text in .gitattributes and recommit the CR bytes`;
    }
    return undefined;
}

/** Lanes whose directory carries bench/tasks.json, in LANE_DEFS order. */
function presentLanes() {
    return LANE_DEFS.filter((lane) => existsSync(join(REPO_ROOT, lane.name, "bench", "tasks.json")));
}

/** Run one lane's verifier from its lane directory, optionally against an alternate --root. */
function runVerifier(lane, extraArgs = []) {
    const cwd = join(REPO_ROOT, lane.name);
    const [cmd, ...cmdArgs] = lane.verify;
    // `cargo run` needs a `--` separator before args meant for the binary itself,
    // or it rejects them as unknown cargo flags. php/node take extra args directly.
    const args = extraArgs.length > 0 && cmd === "cargo"
        ? [...cmdArgs, "--", ...extraArgs]
        : [...cmdArgs, ...extraArgs];
    return spawnSync(cmd, args, { cwd, encoding: "utf8" });
}

function verifierPassed(result) {
    return !result.error && result.status === 0;
}

function exitDescription(result) {
    return result.error ? `with error: ${result.error.message}` : String(result.status);
}

/** `<id>: OK` / `<id>: FAIL ...` lines -> the set of ids the verifier reported on. */
function parseReportedIds(stdout) {
    const ids = new Set();
    for (const line of stdout.split("\n")) {
        const match = /^([^\s:]+): (OK|FAIL)\b/.exec(line);
        if (match) {
            ids.add(match[1]);
        }
    }
    return ids;
}

/** One lane's bench/tasks.json -> Map<id, surface>. */
function readLaneTasks(lane) {
    const manifestPath = join(REPO_ROOT, lane.name, "bench", "tasks.json");
    const data = JSON.parse(readFileSync(manifestPath, "utf8"));
    const tasks = new Map();
    for (const task of data.tasks) {
        tasks.set(task.id, task.surface);
    }
    return tasks;
}

/** Same as readLaneTasks, but id -> expect.exact_count for the tasks that carry one. */
function readLaneExactCounts(lane) {
    const manifestPath = join(REPO_ROOT, lane.name, "bench", "tasks.json");
    const data = JSON.parse(readFileSync(manifestPath, "utf8"));
    const counts = new Map();
    for (const task of data.tasks) {
        const count = task.expect?.exact_count;
        if (Number.isInteger(count)) {
            counts.set(task.id, count);
        }
    }
    return counts;
}

/**
 * Shared ids on the cardinality and multi-parent surfaces count a DOMAIN invariant
 * (48 rules, 24 reports, 3 parents), so every lane that carries such an id must state an
 * exact_count, and the same number (issue #223: an absent count used to pass as agreement).
 * Other surfaces (glob imports, overload sets) count lane-specific facts and are not compared.
 * An id carried by one lane only is not shared and is not checked. Returns a conflict message
 * or undefined.
 */
function exactCountConflict(id, surface, inLanes, laneCounts) {
    if ((surface !== "cardinality" && surface !== "multi-parent") || inLanes.length < 2) {
        return undefined;
    }
    const missing = inLanes.filter((name) => !laneCounts.get(name).has(id));
    if (missing.length > 0) {
        return `${id}: shared ${surface} id states no exact_count in ${missing.join(", ")} (every lane carrying it must state the same one)`;
    }
    const stated = inLanes.map((name) => [name, laneCounts.get(name).get(id)]);
    const distinct = new Set(stated.map(([, count]) => count));
    if (distinct.size <= 1) {
        return undefined;
    }
    const detail = stated.map(([name, count]) => `${name}=${count}`).join(", ");
    return `${id}: exact_count differs across lanes (${detail})`;
}

/**
 * Build {version, lanes, canonical} purely from each lane's tasks.json (no verifier
 * execution). Deterministic and side-effect free, so both --write and the read-only
 * check can compare against the exact same computation.
 */
function buildMatrix(lanes) {
    const laneTasks = new Map(lanes.map((lane) => [lane.name, readLaneTasks(lane)]));

    const ids = new Set();
    for (const tasks of laneTasks.values()) {
        for (const id of tasks.keys()) {
            ids.add(id);
        }
    }

    const canonical = {};
    const conflicts = [];
    const laneCounts = new Map(lanes.map((lane) => [lane.name, readLaneExactCounts(lane)]));
    for (const id of [...ids].sort()) {
        const inLanes = lanes.filter((lane) => laneTasks.get(lane.name).has(id)).map((lane) => lane.name);
        const surfaces = new Set(inLanes.map((name) => laneTasks.get(name).get(id)));
        if (surfaces.size > 1) {
            conflicts.push(`${id}: surface differs across lanes (${[...surfaces].join(", ")})`);
            continue;
        }
        const surface = [...surfaces][0];
        const countConflict = exactCountConflict(id, surface, inLanes, laneCounts);
        if (countConflict !== undefined) {
            conflicts.push(countConflict);
            continue;
        }
        canonical[id] = { surface, lanes: inLanes };
    }

    const matrixLanes = {};
    for (const lane of lanes) {
        matrixLanes[lane.name] = { verify: lane.verify };
    }

    return { matrix: { version: 1, lanes: matrixLanes, canonical }, conflicts };
}

function serialize(matrix) {
    return `${JSON.stringify(matrix, null, 2)}\n`;
}

/** Runs every lane verifier against bench/conformance/ and diffs stdout byte for byte. */
function runConformance(lanes) {
    if (!existsSync(EXPECTED_PATH)) {
        return fail(`missing ${relative(EXPECTED_PATH)}`);
    }
    const expected = readFileSync(EXPECTED_PATH, "utf8");

    for (const lane of lanes) {
        const result = runVerifier(lane, ["--root", CONFORMANCE_DIR]);
        const actual = result.stdout ?? "";
        if (actual !== expected) {
            return fail(`conformance drift in ${lane.name}: stdout does not match ${relative(EXPECTED_PATH)} byte for byte`);
        }
    }

    return 0;
}

function relative(path) {
    return path.startsWith(`${REPO_ROOT}/`) ? path.slice(REPO_ROOT.length + 1) : path;
}

/** Coverage grid: rows = canonical ids, columns = lanes, checkmark or middle dot per cell. */
function printGrid(matrix) {
    const laneNames = Object.keys(matrix.lanes);
    const ids = Object.keys(matrix.canonical).sort();
    const idWidth = Math.max("canonical id".length, ...ids.map((id) => id.length));

    console.log(`${"canonical id".padEnd(idWidth)}  ${laneNames.join(" ")}`);
    for (const id of ids) {
        const laneSet = new Set(matrix.canonical[id].lanes);
        const row = laneNames.map((name) => (laneSet.has(name) ? "✓" : "·").padEnd(name.length)).join(" ");
        console.log(`${id.padEnd(idWidth)}  ${row}`);
    }
}

function report(matrix) {
    const idCount = Object.keys(matrix.canonical).length;
    const laneCount = Object.keys(matrix.lanes).length;
    console.log(`matrix: OK (${idCount} canonical ids, ${laneCount} lanes)`);
}

function fail(message) {
    console.error(`matrix: FAIL ${message}`);
    return 1;
}
