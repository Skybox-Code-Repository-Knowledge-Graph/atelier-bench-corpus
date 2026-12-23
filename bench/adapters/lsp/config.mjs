// A server configuration: a JSON file passed at run time (bench/adapters/README.md, Server
// configuration). Nothing in this directory but the files under servers/ names a server.

import { readFileSync } from "node:fs";

const isString = (value) => typeof value === "string" && value !== "";
const isStrings = (value) => Array.isArray(value) && value.every((item) => typeof item === "string");
const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);

/** Field to [required, check, what it must be]. */
const FIELDS = {
    name: [true, isString, "a non-empty string"],
    version: [true, isString, "a non-empty string"],
    version_command: [true, (value) => isStrings(value) && value.length > 0, "a non-empty list of strings"],
    command: [true, isString, "a non-empty string"],
    args: [true, isStrings, "a list of strings"],
    languages: [true, (value) => isObject(value) && Object.entries(value).every(([ext, id]) => ext.startsWith(".") && isString(id)), "an object from extension (\".ts\") to language id"],
    dependencies: [false, isStrings, "a list of strings"],
    components: [false, (value) => isObject(value) && Object.values(value).every(isString), "an object from name to the path of a JSON file"],
    initialization_options: [false, isObject, "an object"],
    settings: [false, isObject, "an object"],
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
    const unknown = Object.keys(config).filter((key) => !Object.hasOwn(FIELDS, key));
    if (unknown.length > 0) {
        return { problem: `${path}: unknown field ${unknown.join(", ")}` };
    }
    for (const [key, [required, check, what]] of Object.entries(FIELDS)) {
        if (config[key] === undefined ? required : !check(config[key])) {
            return { problem: `${path}: ${key} must be ${what}` };
        }
    }
    return { config };
}

/** `value` with `{root}` in every string, at any depth, replaced by the lane copy's path. */
export function withRoot(value, root) {
    if (typeof value === "string") {
        return value.replaceAll("{root}", () => root);
    }
    if (Array.isArray(value)) {
        return value.map((item) => withRoot(item, root));
    }
    return isObject(value) ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, withRoot(item, root)])) : value;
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
