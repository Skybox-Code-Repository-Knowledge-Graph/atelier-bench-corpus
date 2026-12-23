// A server configuration: a JSON file passed at run time (bench/adapters/README.md, Server
// configuration). Nothing in this directory but the files under servers/ names a server.

import { readFileSync } from "node:fs";

const isString = (value) => typeof value === "string" && value !== "";
const isStrings = (value) => Array.isArray(value) && value.every((item) => typeof item === "string");
const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);

/** How a server is started and spoken to. Field to [required, check, what it must be]. */
const SERVER_FIELDS = {
    command: [true, isString, "a non-empty string"],
    args: [true, isStrings, "a list of strings"],
    languages: [true, (value) => isObject(value) && Object.entries(value).every(([ext, id]) => ext.startsWith(".") && isString(id)), "an object from extension (\".ts\") to language id"],
    initialization_options: [false, isObject, "an object"],
    settings: [false, isObject, "an object"],
    definition_links: [false, (value) => typeof value === "boolean", "true or false"],
    ready: [false, (value) => isObject(value) && isString(value.method) && isObject(value.params) && (value.failed === undefined || isObject(value.failed)), "an object with a method, its params and, if there is one, the params of a failure"],
};

const FIELDS = {
    name: [true, isString, "a non-empty string"],
    version: [true, isString, "a non-empty string"],
    version_command: [true, (value) => isStrings(value) && value.length > 0, "a non-empty list of strings"],
    ...SERVER_FIELDS,
    dependencies: [false, isStrings, "a list of strings"],
    components: [false, (value) => isObject(value) && Object.values(value).every(isString), "an object from name to the path of a JSON file"],
    beside: [false, isObject, "an object"],
};

/** The second server of a pair, and how the first one's requests reach it. */
const BESIDE_FIELDS = {
    ...SERVER_FIELDS,
    forward: [false, (value) => isObject(value) && ["notification", "command", "reply"].every((key) => isString(value[key])), "an object with a notification, a command and a reply"],
};

/** Read and check a configuration file. Returns `{ config }` or `{ problem }`. */
export function readConfig(path) {
    let config;
    try {
        config = JSON.parse(readFileSync(path, "utf8"));
    } catch (error) {
        return { problem: `cannot read ${path}: ${error.message}` };
    }
    if (!isObject(config)) {
        return { problem: `${path} is not a JSON object` };
    }
    const problem = problemIn(config, FIELDS) ?? (config.beside && problemIn(config.beside, BESIDE_FIELDS, "beside."));
    return problem ? { problem: `${path}: ${problem}` } : { config };
}

function problemIn(value, fields, prefix = "") {
    const unknown = Object.keys(value).filter((key) => !Object.hasOwn(fields, key));
    if (unknown.length > 0) {
        return `unknown field ${unknown.map((key) => prefix + key).join(", ")}`;
    }
    const wrong = Object.entries(fields).find(([key, [required, check]]) => (value[key] === undefined ? required : !check(value[key])));
    return wrong && `${prefix}${wrong[0]} must be ${wrong[1][2]}`;
}

/**
 * `value` with the placeholders in every string, at any depth, filled in: `{root}` is the lane copy's
 * path, `{state}` a directory outside it that is the server's own for this run, `{env:NAME}` a variable
 * of `env`. Throws when that variable is not set.
 */
export function fillIn(value, places) {
    if (typeof value === "string") {
        return value.replace(/\{(?:(root|state)|env:(\w+))\}/g, (_, place, name) => {
            const text = place ? places[place] : places.env[name];
            if (!text) {
                throw new Error(`the configuration needs ${name ?? place}, which is not set`);
            }
            return text;
        });
    }
    if (Array.isArray(value)) {
        return value.map((item) => fillIn(item, places));
    }
    return isObject(value) ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, fillIn(item, places)])) : value;
}

/**
 * The versions of the parts a server takes from the lane, such as the compiler that gives the
 * answers: each file's `version`. Returns `{ versions }` or `{ problem }`.
 */
export function componentVersions(components = {}) {
    const versions = {};
    for (const [name, path] of Object.entries(components)) {
        try {
            versions[name] = JSON.parse(readFileSync(path, "utf8")).version;
        } catch (error) {
            return { problem: `components.${name}: ${error.message}` };
        }
        if (!isString(versions[name])) {
            return { problem: `components.${name}: ${path} states no version` };
        }
    }
    return { versions };
}

/** Does `output` state exactly `version`? A leading `v` is allowed; 1.2.3 is not found in 1.2.30. */
export function statesVersion(output, version) {
    const literal = version.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?<![\\w.-])v?${literal}(?![\\w-]|\\.\\w)`).test(output);
}
