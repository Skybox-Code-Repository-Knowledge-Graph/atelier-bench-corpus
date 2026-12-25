#!/usr/bin/env node
// Say whether a skybox version is measured blind on a repository.
//
//   node bench/real/held-out.mjs --name koel --version 0.10.0
//
// `held_out_for_skybox` in repos.json is false, or the last version it holds for (`up_to`) and the day
// that was `checked`. Prints one line, the label of a skybox score. Exit 2 when the arguments cannot be used.

import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import process from "node:process";

import { readRepos } from "./fetch.mjs";

/** Whether version `a` is above version `b`, both x.y.z, compared as numbers. */
function isAbove(a, b) {
    const [left, right] = [a, b].map((version) => version.split(".").map(Number));
    const index = left.findIndex((part, place) => part !== right[place]);
    return index !== -1 && left[index] > right[index];
}

/** Whether skybox `version` is measured blind on a repository with this `held_out_for_skybox`. */
export function isHeldOut(heldOut, version) {
    return heldOut !== false && !isAbove(version, heldOut.up_to);
}

/** The label of a score of skybox `version` on a repository with this `held_out_for_skybox`. */
export function heldOutLabel(heldOut, version) {
    if (heldOut === false) {
        return "Not held out for skybox: this repository was already indexed in an earlier skybox query-quality audit (decision on issue #242).";
    }
    const { up_to: upTo, checked } = heldOut;
    if (!isHeldOut(heldOut, version)) {
        return `Not held out for skybox ${version}: the repository was held out up to ${upTo} (checked ${checked}). Its tasks are public from their publication on, so a later version is not measured blind here.`;
    }
    return `Held out for skybox ${version}: no record of the repository's use in developing skybox up to ${upTo} (checked ${checked}).`;
}

function main([nameFlag, name, versionFlag, version]) {
    const repo = readRepos().find((entry) => entry.name === name);
    if (nameFlag !== "--name" || versionFlag !== "--version" || repo === undefined || !/^\d+\.\d+\.\d+$/.test(version)) {
        process.stderr.write("usage: held-out.mjs --name <name in repos.json> --version <x.y.z>\n");
        return 2;
    }
    process.stdout.write(`${heldOutLabel(repo.held_out_for_skybox, version)}\n`);
    return 0;
}

// Run only as a script: the tests import the function above.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
    process.exitCode = main(process.argv.slice(2));
}
