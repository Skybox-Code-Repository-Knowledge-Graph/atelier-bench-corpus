import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const SCORE_DIR = join(dirname(fileURLToPath(import.meta.url)), "..");
const FAILING = join(SCORE_DIR, "failing.mjs");

function task(id, verdict, extra = {}) {
    return { id, surface: "definition", protocol: "raw", class: "exact", verdict, ...extra };
}

function report(results) {
    return { version: 1, tool: { name: "t", version: "1.0.0" }, lane: "go", scope: "lane", results };
}

function run(value, ...extra) {
    const path = join(mkdtempSync(join(tmpdir(), "failing-test-")), "report.json");
    writeFileSync(path, typeof value === "string" ? value : JSON.stringify(value));
    const { status, stdout, stderr } = spawnSync(process.execPath, [FAILING, "--report", path, ...extra], { encoding: "utf8", maxBuffer: 1 << 26 });
    return { status, stdout, stderr };
}

test("every verdict that counts against the tool is listed, sorted by id, with its line and reason", () => {
    const { status, stdout } = run(report([
        task("z", "FAIL", { detail: "no location returned" }),
        task("passed", "PASS"),
        task("a", "FAIL", { detail: "ambiguous", class: "recall", protocol: "anchored" }),
        task("e", "ERROR", { detail: "timed out" }),
        task("u", "UNSUPPORTED"),
        task("n", "UNANSWERED", { protocol: null }),
        task("key", "UNSCORABLE", { class: null, detail: "no rule" }),
        task("checkout", "UNRESOLVED", { detail: "file missing" }),
    ]));
    assert.equal(status, 0);
    assert.equal(stdout, [
        "failing: t 1.0.0   lane: go   scope: lane",
        "",
        "FAIL (2)",
        "  a [recall-only, anchored]: ambiguous",
        "  z [exact, raw]: no location returned",
        "",
        "ERROR (1)",
        "  e [exact, raw]: timed out",
        "",
        "UNSUPPORTED (1)",
        "  u [exact, raw]",
        "",
        "UNANSWERED (1)",
        "  n [exact]",
        "",
    ].join("\n"));
});

test("markdown is one fold with the counts in its heading, and a reason cannot close the fence", () => {
    const { status, stdout } = run(report([task("a", "FAIL", { detail: "one \r\n```\n\t</details>" })]), "--format", "markdown");
    assert.equal(status, 0);
    assert.equal(stdout, [
        "<details><summary>Not passed today: FAIL 1, ERROR 0, UNSUPPORTED 0, UNANSWERED 0</summary>",
        "",
        "```",
        "FAIL (1)",
        "  a [exact, raw]: one ``` </details>",
        "```",
        "",
        "</details>",
        "",
    ].join("\n"));
});

test("markdown is capped and says how many it left out; text never is", () => {
    const long = "x".repeat(5000);
    const many = report(Array.from({ length: 2000 }, (_, index) => task(`t${String(index).padStart(4, "0")}`, index < 1000 ? "FAIL" : "UNANSWERED", { detail: long })));
    const markdown = run(many, "--format", "markdown").stdout;
    assert.ok(Buffer.byteLength(markdown) < 200_000, `${Buffer.byteLength(markdown)} bytes`);
    assert.match(markdown, /^FAIL \(1000\)$/m);
    assert.match(markdown, /^ {2}\.\.\. 700 more, in the artifact$/m);
    assert.match(markdown, /^UNANSWERED \(1000\)\n {2}\.\.\. 1000 more, in the artifact$/m);
    const text = run(many).stdout;
    assert.equal(text.match(/^ {2}t\d{4} /gm).length, 2000);
    assert.ok(text.includes(long));
});

test("a report where everything passed gives an empty fold", () => {
    const { status, stdout } = run(report([task("a", "PASS")]), "--format", "markdown");
    assert.equal(status, 0);
    assert.match(stdout, /Nothing to list\./);
});

test("a real report: the list holds every scorable task that did not pass", () => {
    const fixture = ["--root", join(SCORE_DIR, "test/fixture/lane"), "--answers", join(SCORE_DIR, "test/fixture/answers-mixed.json"), "--format", "json"];
    const scored = spawnSync(process.execPath, [join(SCORE_DIR, "score.mjs"), ...fixture], { encoding: "utf8" });
    assert.equal(scored.status, 0, scored.stderr);
    const { summary, results } = JSON.parse(scored.stdout);
    const { status, stdout } = run(scored.stdout);
    assert.equal(status, 0);
    const listed = [...stdout.matchAll(/^ {2}(\S+) \[/gm)].map((match) => match[1]);
    assert.ok(listed.length > 0);
    assert.equal(listed.length, summary.scorable - summary.total.PASS);
    assert.deepEqual(listed.filter((id) => results.find((result) => result.id === id).verdict === "PASS"), []);
});

test("bad input exits 2 with one line", () => {
    for (const [value, extra, message] of [
        ["{", [], /not valid JSON/],
        [{ version: 1 }, [], /not a score report: no tool name/],
        [report([task("a", "FAIL"), task("a", "PASS")]), [], /appears twice/],
        [report([]), ["--format", "json"], /--format must be text or markdown/],
        [report([]), ["--lane", "go"], /unknown argument --lane/],
    ]) {
        const { status, stdout, stderr } = run(value, ...extra);
        assert.equal(status, 2);
        assert.equal(stdout, "");
        assert.match(stderr, message);
        assert.equal(stderr.trim().split("\n").length, 1);
    }
});
