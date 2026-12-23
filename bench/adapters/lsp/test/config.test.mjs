// Server configurations: the committed ones, and what a wrong one is told.

import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { fillIn, readConfig, statesVersion } from "../config.mjs";

const SERVERS = resolve(dirname(fileURLToPath(import.meta.url)), "..", "servers");
const VALID = { name: "x", version: "1", version_command: ["x", "--version"], command: "x", args: [], languages: { ".x": "x" } };

test("the committed configurations are the stock servers at the versions the lanes check with", () => {
    const versions = readdirSync(SERVERS).sort().map((file) => {
        const { config, problem } = readConfig(join(SERVERS, file));
        assert.equal(problem, undefined);
        assert.equal(file, `${config.name}.json`);
        return `${config.name} ${config.version}`;
    });
    assert.deepEqual(versions, [
        "gopls 0.24.0",
        "jdtls 1.64.0",
        "phpactor 2026.11.22.0",
        "pyright 1.1.414",
        "rust-analyzer 1.96.0",
        "typescript-language-server 6.1.0",
        "vue-language-server 3.4.4",
    ]);
});

test("a configuration that cannot be used is refused with the field named", (t) => {
    const dir = mkdtempSync(join(tmpdir(), "atelier-lsp-config-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const problemOf = (value) => {
        const path = join(dir, "config.json");
        writeFileSync(path, typeof value === "string" ? value : JSON.stringify(value));
        return readConfig(path).problem;
    };
    assert.equal(problemOf(VALID), undefined);
    assert.match(readConfig(join(dir, "absent.json")).problem, /cannot read .*ENOENT/);
    assert.match(problemOf("{"), /cannot read/);
    assert.match(problemOf([]), /not a JSON object/);
    assert.match(problemOf({ ...VALID, comand: "x" }), /unknown field comand/);
    assert.match(problemOf({ ...VALID, command: undefined }), /command must be a non-empty string/);
    assert.match(problemOf({ ...VALID, args: "--stdio" }), /args must be a list of strings/);
    assert.match(problemOf({ ...VALID, languages: { ts: "typescript" } }), /languages must be/);
    assert.match(problemOf({ ...VALID, version_command: [] }), /version_command must be/);
    assert.match(problemOf({ ...VALID, settings: [] }), /settings must be an object/);
    assert.match(problemOf({ ...VALID, components: { typescript: 5 } }), /components must be an object from name to the path/);
    assert.match(problemOf({ ...VALID, ready: { method: "x/status" } }), /ready must be an object with a method, its params/);
    assert.match(problemOf({ ...VALID, ready: { method: "x/status", params: {}, failed: {} } }), /ready must be .* a list of the params of a failure/);
    const beside = { version: "1", version_command: ["y", "--version"], command: "y", args: [], languages: { ".x": "x" } };
    assert.equal(problemOf({ ...VALID, beside }), undefined);
    assert.match(problemOf({ ...VALID, beside: { ...beside, name: "y" } }), /unknown field beside\.name/);
    assert.match(problemOf({ ...VALID, beside: { ...beside, version: undefined } }), /beside\.version must be a non-empty string/);
    assert.match(problemOf({ ...VALID, beside: { ...beside, command: undefined } }), /beside\.command must be a non-empty string/);
    assert.match(problemOf({ ...VALID, beside: { ...beside, forward: { notification: "x/ask" } } }), /beside\.forward must be an object with a notification/);
});

test("the placeholders are filled in in every string, at any depth", () => {
    const value = { path: "{root}/a:{root}/b", list: ["{root}", 1], deep: { on: true } };
    assert.deepEqual(fillIn(value, { root: "/copy/$&" }), { path: "/copy/$&/a:/copy/$&/b", list: ["/copy/$&", 1], deep: { on: true } });
    assert.deepEqual(fillIn(["{state}/data", "{env:HOME_OF_X}/x", "{other}"], { state: "/work/state", env: { HOME_OF_X: "/opt" } }), ["/work/state/data", "/opt/x", "{other}"]);
    assert.throws(() => fillIn("{env:HOME_OF_X}", { env: {} }), /needs HOME_OF_X, which is not set/);
});

test("a version is found as a whole", () => {
    assert.ok(statesVersion("golang.org/x/tools/gopls v0.24.0\n", "0.24.0"));
    assert.ok(statesVersion("rust-analyzer 1.96.0 (ac68faa 2026-05-25)", "1.96.0"));
    assert.ok(statesVersion("6.1.0\n", "6.1.0"));
    assert.equal(statesVersion("tool 1.96.01", "1.96.0"), false);
    assert.equal(statesVersion("tool 1.96.0.1", "1.96.0"), false);
    assert.equal(statesVersion("tool 11.96.0", "1.96.0"), false);
    assert.equal(statesVersion("tool 1.96.0-nightly", "1.96.0"), false);
    assert.equal(statesVersion("tool 1x96x0", "1.96.0"), false);
});
