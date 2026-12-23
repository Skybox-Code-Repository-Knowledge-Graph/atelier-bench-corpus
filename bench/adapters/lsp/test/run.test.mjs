// run.mjs end to end against the scorer fixture, with fake-server.mjs as the configured server. The
// real warm-up runs, two waits of 10 seconds, so the one full run does everything at once.

import test from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import process from "node:process";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "..", "..", "..", "..");
const RUN = join(REPO_ROOT, "bench", "adapters", "lsp", "run.mjs");
const FAKE = join(HERE, "fake-server.mjs");

function start(args) {
    const child = spawn(process.execPath, [RUN, ...args], { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
        stderr += chunk;
    });
    return new Promise((done) => {
        child.on("exit", (status) => done({ status, stderr }));
    });
}

function setUp(t, config = {}) {
    const dir = mkdtempSync(join(tmpdir(), "atelier-lsp-run-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const root = join(dir, "root");
    cpSync(join(REPO_ROOT, "bench", "score", "test", "fixture", "lane"), root, { recursive: true });
    writeFileSync(join(dir, "server.json"), JSON.stringify({
        name: "fake-server",
        version: "1.2.3",
        version_command: [process.execPath, FAKE, "--version"],
        command: process.execPath,
        args: [FAKE, "normal"],
        languages: { ".txt": "plaintext" },
        ...config,
    }));
    return { dir, root, args: ["--root", root, "--server", join(dir, "server.json"), "--out", join(dir, "answers.json")] };
}

test("a root is asked and its answer file is scored", async (t) => {
    const { dir, root, args } = setUp(t, { dependencies: ["node_modules", "vendor"], components: { engine: "{root}/node_modules/engine.json" } });
    mkdirSync(join(root, "node_modules"));
    writeFileSync(join(root, "node_modules", "engine.json"), JSON.stringify({ version: "5.4.3" }));
    writeFileSync(join(root, "node_modules", "app.txt"), "not a source file of the lane");
    // Beside it, since its time limit is real as well: a version command that answers and never ends.
    const hung = setUp(t, { version_command: [process.execPath, "-e", "console.log('1.2.3'); setInterval(() => {}, 1000)"] });
    const [{ status, stderr }, refused] = await Promise.all([start(args), start(hung.args)]);
    assert.equal(refused.status, 2, refused.stderr);
    assert.match(refused.stderr, /does not report 1\.2\.3: .*ETIMEDOUT/);
    assert.equal(existsSync(join(hung.dir, "answers.json")), false);

    assert.equal(status, 0, stderr);
    assert.match(stderr, /vendor not installed/);
    assert.match(stderr, /fake-server 1\.2\.3, lane fixture: \d+ answered, \d+ unsupported, \d+ errors/);

    assert.match(stderr, /1 of \d+ answers differ between the two passes/);

    const text = readFileSync(join(dir, "answers.json"), "utf8");
    assert.equal(text.includes(tmpdir()), false, "no temporary path in the answer file");
    const document = JSON.parse(text);
    assert.deepEqual(document.run, { dependencies: ["node_modules"] });
    assert.deepEqual(document.tool, { name: "fake-server", version: "1.2.3", components: { engine: "5.4.3" } });
    assert.deepEqual(document.answers["s-pass"], { locations: [{ file: "src/app.txt", line: 1 }] });

    const scored = spawnSync(process.execPath, [join(REPO_ROOT, "bench", "score", "score.mjs"), "--root", root, "--answers", join(dir, "answers.json"), "--format", "json"], { encoding: "utf8" });
    assert.equal(scored.status, 0, scored.stderr);
    const verdicts = Object.fromEntries(JSON.parse(scored.stdout).results.map(({ id, verdict }) => [id, verdict]));
    const expected = { "s-pass": "PASS", "s-wrong-line": "FAIL", "s-hover-pass": "PASS", "s-hover-miss": "FAIL", "s-refs": "UNSUPPORTED", "s-impl": "UNSUPPORTED", "s-docsym": "ERROR" };
    assert.deepEqual(Object.fromEntries(Object.keys(expected).map((id) => [id, verdicts[id]])), expected);
});

test("a run that cannot be made exits 2 with a message, and writes nothing", (t) => {
    const refused = (config, change, message) => {
        const { dir, root, args } = setUp(t, config);
        const { status, stderr } = spawnSync(process.execPath, [RUN, ...change(args, { dir, root })], { encoding: "utf8" });
        assert.equal(status, 2, stderr);
        assert.match(stderr, message);
        assert.doesNotMatch(stderr, /\n +at /, "no stack trace");
        assert.equal(existsSync(join(dir, "answers.json")), false);
    };
    const same = (args) => args;
    refused({ version: "1.2.4" }, same, /does not report 1\.2\.4: fake-server v1\.2\.3/);
    refused({ beside: { version: "1.2.4", version_command: [process.execPath, FAKE, "--version"], command: process.execPath, args: [FAKE, "helper"], languages: {} } }, same, /does not report 1\.2\.4: fake-server v1\.2\.3/);
    refused({ version_command: ["/absent/server"] }, same, /does not report 1\.2\.3: .*ENOENT/);
    refused({ components: { engine: "{root}/absent.json" } }, same, /components\.engine: .*ENOENT/);
    refused({ components: { engine: "{root}/bench/tasks.json" } }, same, /components\.engine: .*states no version/);
    refused({ args: undefined }, same, /args must be a list of strings/);
    refused({ args: ["{env:ATELIER_NOT_SET}"] }, same, /needs ATELIER_NOT_SET, which is not set/);
    refused({}, (args) => args.slice(0, 4), /usage/);
    refused({}, (args) => [...args, "--lane", "go"], /exactly one of --lane and --root/);
    refused({}, (args, { root }) => [...args.slice(0, 5), join(root, "answers.json")], /--out .* is inside/);
    refused({}, (args, { dir }) => [...args, "--keep-work", join(dir, "server.json")], /ENOTDIR.*another --keep-work/);
    refused({}, (args, { root }) => [...args, "--keep-work", root], /overlaps/);
});
