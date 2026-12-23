// The position protocol, replayed: recorded.json holds what the five stock servers were asked and what
// they replied, on macOS, with the lane's path written as /lane and a path outside it as /outside.
// A question that is asked in any other way than the recorded one finds no reply and fails.

import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { askLsp, laneCopy } from "../ask.mjs";

const RECORDED = JSON.parse(readFileSync(new URL("recorded.json", import.meta.url), "utf8"));
const LANE = laneCopy("/lane");

const at = (file, ...lines) => lines.map((line) => ({ file, line }));

const ANSWERS = {
    gopls: {
        "def-struct-tag": { locations: [] },
        "refs-promotion-depth-loser": { locations: [...at("core/workshop/ticket.go", 61), ...at("tests/workshop_test.go", 31)] },
        "docsym-report-registry": { names: ["registry", "Register", "All", "BySlug", "Slugs", "Count"], locations: at("atelier/reports/registry.go", 11, 14, 19, 24, 29, 34) },
        // The call sites, not the calling functions (they start at lines 13 and 24).
        "card-complete-hub": { locations: at("tests/lifecycle_test.go", 16, 26) },
        // The seventh callee is fmt.Sprintf, in the standard library.
        "hierarchy-cross-package": {
            locations: [...at("app/jobs.go", 67), ...at("atelier/dataset/dataset.go", 160), ...at("core/events/events.go", 38, 48), ...at("core/events/stockwatch.go", 21, 27)],
            unlocated: 1,
        },
        "parents-class-one-plus-two": { locations: [...at("atelier/contracts/cacheable.go", 4), ...at("atelier/contracts/composite.go", 12), ...at("atelier/contracts/schedule.go", 27)] },
        "dir-interface-embeds-interface": {
            locations: [...at("atelier/reports/cash_flow.go", 19), ...at("atelier/reports/daily_revenue.go", 19), ...at("atelier/reports/monthly_revenue.go", 18), ...at("atelier/reports/weekly_revenue.go", 17)],
            reverse_locations: [...at("atelier/contracts/cacheable.go", 4), ...at("atelier/contracts/report.go", 37), ...at("atelier/contracts/schedule.go", 27)],
        },
    },
    "typescript-language-server": {
        "def-error-subclass": { locations: at("packages/core/src/errors.ts", 16, 19) },
        "docsym-report-registry": { names: ["metric", "METRICS.find() callback", "METRICS", "report", "REPORTS.find() callback", "REPORTS"], locations: at("packages/bench/src/index.ts", 69, 97, 117, 118, 122, 123) },
        "hierarchy-complete-chain": { locations: [...at("packages/core/src/errors.ts", 29), ...at("packages/core/src/models/repairOrder.ts", 43)] },
        "parents-contract-three": { status: "unsupported", note: "typeHierarchyProvider is not advertised" },
    },
    pyright: {
        "refs-decorator-usage": { locations: at("atelier_core/models/repair_order.py", 12, 38) },
        "hover-frozen-seed": { text: "```python\n(method) def seeded(cls: type[Self@Dataset]) -> Dataset\n```\n---\nFrozen seed. Changing these rows changes bench ground truth." },
        "impl-invoice-calculator": { status: "unsupported", note: "implementationProvider is not advertised" },
        "hierarchy-complete-chain": { locations: [...at("atelier_core/errors.py", 23), ...at("atelier_core/models/repair_order.py", 50)], unlocated: 1 },
    },
    phpactor: {
        // One Location, not a list. Under vendor/, which only this adapter's copy holds.
        "def-cross-crate-trait": { locations: at("vendor/laravel/framework/src/Illuminate/Contracts/Broadcasting/ShouldBroadcast.php", 5) },
        "rel-ofmany-builder": { text: "method one: `Ⓒ HasOne<RepairOrder,Customer>`\n" },
        "impl-invoice-calculator": { locations: [...at("app/Services/RushInvoiceCalculator.php", 16), ...at("app/Services/StandardInvoiceCalculator.php", 11)] },
        "hierarchy-cross-package": { status: "unsupported", note: "callHierarchyProvider is not advertised" },
    },
    "rust-analyzer": {
        // Three more places outside the lane, in tokio and core: the call stands in a #[tokio::main] function.
        "def-async-function": { locations: at("crates/atelier-app/src/lib.rs", 35), unlocated: 3 },
        "impl-invoice-calculator": { locations: [...at("crates/atelier-core/src/services/rush_invoice_calculator.rs", 27), ...at("crates/atelier-core/src/services/standard_invoice_calculator.rs", 33)] },
        "hover-free-function": /zero-padded width/,
        "docsym-report-registry": { names: ["concerns", "contracts", "dataset", "exporters", "metrics", "notifiers", "prelude", "reports", "repositories", "rules", "services", "support", "REPORTS", "METRICS", "report", "metric"], locations: at("crates/atelier-bench/src/lib.rs", 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 31, 61, 83, 91) },
    },
};

for (const { server, version, lane, capabilities, questions } of RECORDED) {
    for (const { question, exchanges } of questions) {
        test(`${server} ${version}, ${lane}: ${question.id}`, async () => {
            const left = [...exchanges];
            const request = async (method, params) => {
                const next = left.shift();
                assert.deepEqual({ method, params }, { method: next?.method, params: next?.params });
                return next.result;
            };
            const answer = await askLsp(question, { capabilities, request }, LANE);
            const expected = ANSWERS[server][question.id];
            if (expected instanceof RegExp) {
                assert.match(answer.text, expected);
            } else {
                assert.deepEqual(answer, expected);
            }
            assert.deepEqual(left, [], "every recorded request was made");
        });
    }
}

test("every expected answer has a recording", () => {
    const ids = (entries) => entries.map(([server, questions]) => [server, [...questions].sort()]);
    assert.deepEqual(
        ids(RECORDED.map(({ server, questions }) => [server, questions.map(({ question }) => question.id)])),
        ids(Object.entries(ANSWERS).map(([server, answers]) => [server, Object.keys(answers)])),
    );
});

// --- shapes and rules no recording above shows --------------------------------------------------

const ALL = Object.fromEntries(["definition", "references", "implementation", "hover", "documentSymbol", "callHierarchy", "typeHierarchy"].map((name) => [`${name}Provider`, true]));
const range = (start, end = start) => ({ start: { line: start - 1, character: 0 }, end: { line: end - 1, character: 1 } });
const item = (file, line, end = line) => ({ name: file, uri: `file:///lane/${file}`, range: range(line, end), selectionRange: range(line) });

function ask(question, replies, server = {}) {
    const from = { file: "a.x", needle: "alpha", symbol: "alpha", line: 1, text: "alpha", ...question.from };
    const asked = [];
    const request = async (method, params) => {
        asked.push({ method, params });
        const reply = replies[method];
        if (reply instanceof Error) {
            throw reply;
        }
        return typeof reply === "function" ? reply(params) : reply;
    };
    return askLsp({ id: "x", surface: "definition", kind: null, direction: null, ...question, from }, { capabilities: ALL, request, diagnosticsFor: async () => [], ...server }, LANE)
        .then((answer) => ({ answer, asked }));
}

test("the column counts UTF-16 units and honours the occurrence", async () => {
    const text = "/* 😀é */ alpha(alphabet, alpha)";
    const column = async (occurrence) => (await ask({ from: { text, line: 7, occurrence } }, { "textDocument/definition": null })).asked[0].params.position;
    assert.deepEqual(await column(undefined), { line: 6, character: 10 });
    assert.deepEqual(await column(2), { line: 6, character: 26 });
});

test("references are asked for without the declaration", async () => {
    const { asked } = await ask({ surface: "references" }, { "textDocument/references": [] });
    assert.deepEqual(asked[0].params.context, { includeDeclaration: false });
});

test("a LocationLink is read at its selection range; duplicates and foreign schemes are kept", async () => {
    const link = { targetUri: "file:///lane/b%20c.x", targetRange: range(3, 9), targetSelectionRange: range(4) };
    const { answer } = await ask({}, { "textDocument/definition": [link, link, { uri: "phar:///stubs/a.x", range: range(1) }, { uri: "file:///lane-2/a.x", range: range(1) }] });
    assert.deepEqual(answer, { locations: [{ file: "b c.x", line: 4 }, { file: "b c.x", line: 4 }], unlocated: 2 });
});

test("a caller without call sites is answered with its full range, and every prepared item is asked", async () => {
    const { answer, asked } = await ask({ surface: "call_hierarchy", direction: "callers" }, {
        "textDocument/prepareCallHierarchy": [item("a.x", 1), item("a.x", 2)],
        "callHierarchy/incomingCalls": ({ item: { range: { start } } }) => (start.line === 0
            ? [{ from: item("b.x", 5, 9), fromRanges: [] }]
            : [{ from: item("b.x", 20, 30), fromRanges: [range(22), range(24)] }]),
    });
    assert.deepEqual(answer, { locations: [{ file: "b.x", line: 5, end_line: 9 }, { file: "b.x", line: 22 }, { file: "b.x", line: 24 }] });
    assert.equal(asked.length, 3);
});

test("direction: the asked side is in locations and the other in reverse_locations", async () => {
    const replies = { "textDocument/prepareTypeHierarchy": [item("a.x", 1)], "typeHierarchy/supertypes": [item("up.x", 1)], "typeHierarchy/subtypes": [item("down.x", 1)] };
    const sides = async (kind) => {
        const { answer } = await ask({ surface: "direction", kind }, replies);
        return [answer.locations?.[0].file, answer.reverse_locations?.[0].file];
    };
    assert.deepEqual(await sides("parent_of"), ["down.x", "up.x"]);
    assert.deepEqual(await sides("used_by"), ["down.x", "up.x"]);
    assert.deepEqual(await sides("child_of"), ["up.x", "down.x"]);
    assert.equal((await ask({ surface: "direction", kind: "uses_self" }, replies)).answer.status, "unsupported");
    for (const kind of ["mro", "inherent_impl"]) {
        assert.deepEqual(await ask({ surface: "direction", kind }, replies), { answer: undefined, asked: [] });
    }
    const merged = await ask({ surface: "direction", kind: "declaration_merge" }, { "textDocument/definition": { uri: "file:///lane/a.x", range: range(2) } });
    assert.deepEqual(merged.answer, { locations: [{ file: "a.x", line: 2 }] });
});

test("nothing prepared is an empty answer, not an error", async () => {
    const { answer } = await ask({ surface: "direction", kind: "child_of" }, { "textDocument/prepareTypeHierarchy": null });
    assert.deepEqual(answer, { locations: [], reverse_locations: [] });
});

test("unsupported is told apart from an error, and an error carries no path of the copy", async () => {
    const failure = (code, message) => ask({}, { "textDocument/definition": Object.assign(new Error(message), code === undefined ? {} : { code }) }).then(({ answer }) => answer);
    assert.equal((await failure(-32601, "Unhandled method")).status, "unsupported");
    assert.deepEqual(await failure(0, "no package for file:///lane/a.x in /lane\nstack"), { status: "error", detail: "0: no package for a.x in ." });
    assert.deepEqual(await failure(undefined, "timed out after 120s"), { status: "error", detail: "timed out after 120s" });
    const { answer, asked } = await ask({ from: { symbol: null } }, {});
    assert.equal(answer.status, "unsupported");
    assert.equal(asked.length, 0);
});

test("the flat symbol form and the older hover forms are read", async () => {
    const flat = await ask({ surface: "document_symbol" }, { "textDocument/documentSymbol": [{ name: "b", location: { uri: "file:///lane/a.x", range: range(2, 5) } }, { name: "a", location: { uri: "file:///lane/a.x", range: range(1) } }] });
    assert.deepEqual(flat.answer, { names: ["b", "a"], locations: at("a.x", 1, 2) });
    const hover = async (reply) => (await ask({ surface: "hover" }, { "textDocument/hover": reply })).answer.text;
    assert.equal(await hover({ contents: ["one", { language: "x", value: "two" }] }), "one\ntwo");
    assert.equal(await hover({ contents: "plain" }), "plain");
    assert.equal(await hover(null), "");
});

test("parse errors: severity Error or none, sorted; a file the server was not shown is unsupported", async () => {
    const parse = async (diagnostics) => (await ask({ surface: "parse-negative" }, {}, { diagnosticsFor: async () => diagnostics })).answer;
    assert.deepEqual(await parse([
        { range: range(9), severity: 1, message: "late in /lane/a.x" },
        { range: range(3), message: "early" },
        { range: range(1), severity: 2, message: "a warning" },
    ]), { parse_errors: [{ file: "a.x", line: 3, message: "early" }, { file: "a.x", line: 9, message: "late in a.x" }] });
    assert.deepEqual(await parse([]), { parse_errors: [] });
    assert.equal((await parse(null)).status, "unsupported");
});

test("the reasons for unsupported are counted from the answers' own notes, over the tasks the scorer calls so", async (t) => {
    const dir = mkdtempSync(join(tmpdir(), "atelier-lsp-unsupported-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const answers = {
        unadvertised: (await ask({ surface: "references" }, {}, { capabilities: {} })).answer,
        unknown: (await ask({}, { "textDocument/definition": Object.assign(new Error("no"), { code: -32601 }) })).answer,
        nameless: (await ask({ from: { symbol: null } }, {})).answer,
        impossible: (await ask({ surface: "direction", kind: "uses_self" }, {})).answer,
        unscorable: (await ask({ from: { symbol: null } }, {})).answer,
        unseen: (await ask({ surface: "diagnostics" }, {}, { diagnosticsFor: async () => null })).answer,
    };
    const results = Object.keys(answers).map((id) => ({ id, verdict: id === "unscorable" ? "UNSCORABLE" : "UNSUPPORTED" }));
    writeFileSync(join(dir, "answers.json"), JSON.stringify({ answers }));
    writeFileSync(join(dir, "report.json"), JSON.stringify({ results }));
    const script = fileURLToPath(new URL("../unsupported.mjs", import.meta.url));
    const { stdout, stderr } = spawnSync(process.execPath, [script, join(dir, "answers.json"), join(dir, "report.json")], { encoding: "utf8" });
    assert.match(stdout, /^Unsupported: 5 tasks, 2 where the server does not advertise .*; 1 where the question names no symbol.*; 1 where LSP has no request.*; 1 for another reason \(the configuration gives/, stderr);
});
