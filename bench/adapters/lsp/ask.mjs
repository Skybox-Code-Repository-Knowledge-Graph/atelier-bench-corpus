// How one corpus question is put to a language server, and how its reply becomes an answer: the
// `position` protocol of bench/adapters/README.md. Pure: the server is passed in, so tests replay
// recorded replies without one.

import { fileURLToPath, pathToFileURL } from "node:url";
import { join, relative, sep } from "node:path";

import { symbolColumn } from "../../score/lib/symbol.mjs";

/** Surface to protocol, as the answer file states it. */
export const PROTOCOL = {
    definition: "position",
    resolution: "position",
    "import-precision": "position",
    references: "position",
    implementation: "position",
    cardinality: "position",
    "multi-parent": "position",
    direction: "position",
    hover: "position",
    call_hierarchy: "position",
    document_symbol: "file",
    "parse-negative": "file",
    diagnostics: "file",
};

/** Request to the field of the `initialize` reply that advertises it. */
export const PROVIDERS = {
    "textDocument/definition": "definitionProvider",
    "textDocument/references": "referencesProvider",
    "textDocument/implementation": "implementationProvider",
    "textDocument/hover": "hoverProvider",
    "textDocument/documentSymbol": "documentSymbolProvider",
    "textDocument/prepareCallHierarchy": "callHierarchyProvider",
    "textDocument/prepareTypeHierarchy": "typeHierarchyProvider",
};

export const METHOD_NOT_FOUND = -32601;
const SEVERITY_ERROR = 1;

/** Kinds of the `direction` surface no rule scores: not asked. */
const UNSCORED_DIRECTIONS = new Set(["mro", "inherent_impl"]);
/** Which way a `direction` question asks; the other way fills `reverse_locations`. */
const DIRECTIONS = {
    parent_of: ["typeHierarchy/subtypes", "typeHierarchy/supertypes"],
    used_by: ["typeHierarchy/subtypes", "typeHierarchy/supertypes"],
    child_of: ["typeHierarchy/supertypes", "typeHierarchy/subtypes"],
};

class Unsupported extends Error {}

/** The lane's copy as the server sees it. `root` is a real path. */
export function laneCopy(root) {
    const rootUri = pathToFileURL(root).href;
    return {
        root,
        rootUri,
        uriOf: (file) => pathToFileURL(join(root, file)).href,
        /** The lane-relative path of a URI, or null when it names no file in the lane. */
        fileOf(uri) {
            let path;
            try {
                path = relative(root, fileURLToPath(uri));
            } catch {
                return null;
            }
            return path === "" || path === ".." || path.startsWith(`..${sep}`) ? null : path.split(sep).join("/");
        },
        /** Text with the copy's temporary location taken out, so that two runs write the same bytes. */
        scrub: (text) => [`${rootUri}/`, `${root}/`, rootUri, root].reduce((result, path) => result.replaceAll(path, path.endsWith("/") ? "" : "."), text),
    };
}

/**
 * Ask one question. `server` is `{ capabilities, request(method, params), diagnosticsFor(uri) }`;
 * `request` resolves to the result or throws, with a `code` for an error reply; `diagnosticsFor`
 * resolves to what the server publishes for the file when it is opened, or null when it was never
 * shown the file. Returns the answer, or undefined for a question that is not asked.
 */
export async function askLsp(question, server, lane) {
    if (question.surface === "direction" && UNSCORED_DIRECTIONS.has(question.kind)) {
        return undefined;
    }
    const request = (method, params) => {
        const provider = PROVIDERS[method];
        if (provider !== undefined && !server.capabilities[provider]) {
            throw new Unsupported(`${provider} is not advertised`);
        }
        return server.request(method, params);
    };
    try {
        return await answer(question, { ...server, request }, lane);
    } catch (error) {
        if (error instanceof Unsupported || error.code === METHOD_NOT_FOUND) {
            const why = error instanceof Unsupported ? error.message : `method not found (${METHOD_NOT_FOUND})`;
            return { status: "unsupported", note: why };
        }
        const code = error.code === undefined ? "" : `${error.code}: `;
        return { status: "error", detail: lane.scrub(`${code}${error.message}`.split("\n")[0]).slice(0, 300) };
    }
}

async function answer(question, server, lane) {
    const { surface, kind, from } = question;
    const textDocument = { uri: lane.uriOf(from.file) };

    if (surface === "parse-negative" || surface === "diagnostics") {
        const diagnostics = await server.diagnosticsFor(textDocument.uri);
        if (diagnostics === null) {
            throw new Unsupported("the configuration gives this file no language id, so the server is not shown it");
        }
        const parseErrors = diagnostics
            .filter(({ severity }) => severity === undefined || severity === SEVERITY_ERROR)
            .map(({ range, message }) => ({ file: from.file, line: range.start.line + 1, message: lane.scrub(message) }));
        return { parse_errors: sorted(parseErrors) };
    }
    if (surface === "document_symbol") {
        const symbols = flatten(await server.request("textDocument/documentSymbol", { textDocument }));
        return { names: symbols.map(({ name }) => name), ...locate(symbols.map((symbol) => symbolPlace(symbol, textDocument.uri)), lane) };
    }

    const character = symbolColumn(from.text, from);
    if (character === -1) {
        throw new Unsupported("the question names no symbol, so there is no position to ask at");
    }
    const at = { textDocument, position: { line: from.line - 1, character } };
    /** `prepare`, then each of `methods` for every item: one list of replies per method. */
    const hierarchy = async (prepare, methods) => {
        const items = (await server.request(prepare, at)) ?? [];
        const replies = [];
        for (const method of methods) {
            const all = [];
            for (const item of items) {
                all.push(...((await server.request(method, { item })) ?? []));
            }
            replies.push(all);
        }
        return replies;
    };

    if (surface === "hover") {
        const reply = await server.request("textDocument/hover", at);
        return { text: lane.scrub(hoverText(reply?.contents)) };
    }
    if (surface === "references") {
        const reply = await server.request("textDocument/references", { ...at, context: { includeDeclaration: false } });
        return locate(places(reply), lane);
    }
    if (surface === "implementation" || surface === "cardinality") {
        return locate(places(await server.request("textDocument/implementation", at)), lane);
    }
    if (surface === "call_hierarchy") {
        if (question.direction === "callees") {
            const [calls] = await hierarchy("textDocument/prepareCallHierarchy", ["callHierarchy/outgoingCalls"]);
            return locate(calls.map(({ to }) => itemPlace(to)), lane);
        }
        const [calls] = await hierarchy("textDocument/prepareCallHierarchy", ["callHierarchy/incomingCalls"]);
        return locate(calls.flatMap(callSites), lane);
    }
    if (surface === "multi-parent") {
        const [parents] = await hierarchy("textDocument/prepareTypeHierarchy", ["typeHierarchy/supertypes"]);
        return locate(parents.map(itemPlace), lane);
    }
    if (surface === "direction" && kind !== "declaration_merge") {
        if (!Object.hasOwn(DIRECTIONS, kind)) {
            throw new Unsupported(`LSP has no request for ${kind}`);
        }
        const [asked, reverse] = await hierarchy("textDocument/prepareTypeHierarchy", DIRECTIONS[kind]);
        return { ...locate(asked.map(itemPlace), lane), reverse_locations: locate(reverse.map(itemPlace), lane).locations };
    }
    return locate(places(await server.request("textDocument/definition", at)), lane);
}

/** A definition-like reply (Location, Location[], LocationLink[] or null) as `{ uri, start }` places. */
function places(reply) {
    return [reply ?? []].flat().map((location) => ({
        uri: location.targetUri ?? location.uri,
        start: (location.targetSelectionRange ?? location.range).start.line + 1,
    }));
}

/** A hierarchy item, at the line of its name. */
const itemPlace = ({ uri, selectionRange }) => ({ uri, start: selectionRange.start.line + 1 });

/** One caller: its call sites, or its whole range when the server names none. */
function callSites({ from, fromRanges }) {
    if (!fromRanges?.length) {
        return [{ uri: from.uri, start: from.range.start.line + 1, end: from.range.end.line + 1 }];
    }
    return fromRanges.map((range) => ({ uri: from.uri, start: range.start.line + 1 }));
}

/** DocumentSymbol (nested) or SymbolInformation (flat), in the server's order, parents first. */
function flatten(symbols) {
    return (symbols ?? []).flatMap((symbol) => [symbol, ...flatten(symbol.children)]);
}

const symbolPlace = (symbol, uri) => ({ uri: symbol.location?.uri ?? uri, start: (symbol.selectionRange ?? symbol.location.range).start.line + 1 });

/** Hover contents: MarkupContent, a MarkedString, or a list of them. */
function hoverText(contents) {
    return [contents ?? []].flat().map((part) => (typeof part === "string" ? part : part.value)).join("\n");
}

/** Places as the answer's sorted `locations`, with those outside the lane counted in `unlocated`. */
function locate(found, lane) {
    const locations = [];
    let unlocated = 0;
    for (const { uri, start, end } of found) {
        const file = lane.fileOf(uri);
        if (file === null) {
            unlocated += 1;
        } else {
            locations.push({ file, line: start, ...(end === undefined ? {} : { end_line: end }) });
        }
    }
    return { locations: sorted(locations), ...(unlocated > 0 ? { unlocated } : {}) };
}

/** By file, line, end line, message: a total order, so two runs write the same bytes. */
function sorted(entries) {
    const compare = (left, right) => (left < right ? -1 : left > right ? 1 : 0);
    return entries.sort((left, right) => compare(left.file, right.file) || left.line - right.line
        || (left.end_line ?? 0) - (right.end_line ?? 0) || compare(left.message ?? "", right.message ?? ""));
}
