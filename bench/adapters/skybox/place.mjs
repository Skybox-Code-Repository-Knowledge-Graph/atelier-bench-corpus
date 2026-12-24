// The `place` protocol of bench/adapters/README.md: one question put to skybox's `definition` tool by
// file, line and name, and how its reply becomes an answer. Pure: the tool call is passed in, so tests
// replay recorded replies without skybox.

import { symbolColumn, symbolColumns } from "../../score/lib/symbol.mjs";
import { ASKED_SURFACES, byFileAndLine, nameInIndex } from "./ask.mjs";

/** The tool this protocol needs. */
export const PLACE_TOOL = "definition";

/** The protocol of each surface, as the answer file states it. */
export const PLACE_PROTOCOL = Object.fromEntries([...ASKED_SURFACES].map((surface) => [surface, "place"]));

/** The fields of a reply beside `status` and `column`, by status. `moved` never gets that far. */
const FIELDS = {
    found: ["edge", "reason", "confidence", "declarations"],
    outside: ["evidence"],
    candidates: ["edge", "reason", "candidates", "candidatesTotal"],
    several: ["uses", "usesTotal", "sameName", "sameNameTotal"],
    unknown: ["why", "message", "sameName", "sameNameTotal"],
};

/**
 * Ask one question. `call(tool, args)` returns `{ text, isError }` or throws on a transport failure.
 * Returns the answer, or undefined for a surface this protocol does not ask.
 */
export async function askPlace(question, call) {
    if (!ASKED_SURFACES.has(question.surface)) {
        return undefined;
    }
    if (symbolColumn(question.from.text, question.from) === -1) {
        return { status: "unsupported", detail: "the question names no symbol, and definition requires a name" };
    }
    try {
        const { text, isError } = await call(PLACE_TOOL, placeOf(question.from));
        if (isError) {
            throw new Error(`definition reported an error: ${text.slice(0, 300)}`);
        }
        const reply = parse(text);
        const answer = answerOf(reply);
        const unexpected = Object.keys(reply).filter((field) => !["status", "column", ...FIELDS[reply.status]].includes(field));
        return unexpected.length === 0 ? answer : { ...answer, note: `${answer.note}; unexpected: ${unexpected.join(", ")}` };
    } catch (error) {
        return { status: "error", detail: error.message };
    }
}

/**
 * The arguments that name the place. A php name goes without its `$`, as skybox writes it. The column
 * is sent only when the name stands on the line more than once: from 1, in characters.
 */
function placeOf(from) {
    const { file, line, text, symbol } = from;
    const name = file.endsWith(".php") ? nameInIndex(symbol) : symbol;
    if (symbolColumns(text, name).length < 2) {
        return { file, line, name };
    }
    const at = symbolColumn(text, from) + symbol.length - name.length;
    return { file, line, name, column: [...text.slice(0, at)].length + 1 };
}

function parse(text) {
    try {
        return JSON.parse(text);
    } catch {
        throw new Error(`the definition reply is not JSON: ${text.slice(0, 300)}`);
    }
}

function answerOf(reply) {
    /** A field the reply must have for its status. */
    const need = (field, holds) => {
        if (!holds(reply[field])) {
            throw new Error(`a ${reply.status} reply of definition with ${field} ${JSON.stringify(reply[field])?.slice(0, 300)}`);
        }
        return reply[field];
    };
    const isText = (value) => typeof value === "string";
    const isLine = (value) => Number.isInteger(value) && value >= 1;
    const isRow = (row) => isText(row?.filePath) && isLine(row.startLine) && (row.nameLine === undefined || isLine(row.nameLine));
    const unchanged = (sign, changed) => {
        if (changed) {
            throw new Error(`definition says the asked file changed after it was indexed (${sign})`);
        }
    };
    unchanged("moved", reply?.moved === true);

    switch (reply?.status) {
        case "found":
            return found(need("declarations", (rows) => Array.isArray(rows) && rows.length > 0 && rows.every(isRow)), why(reply));
        case "outside":
            return { locations: [], unlocated: 1, note: `outside: ${need("evidence", isText)}` };
        case "candidates":
            need("candidates", Array.isArray);
            return { locations: [], note: `${why(reply)}; ${need("candidatesTotal", Number.isInteger)} of them` };
        case "several":
            need("uses", Array.isArray);
            return { locations: [], note: `several: the name stands on the line ${need("usesTotal", Number.isInteger)} times` };
        case "unknown":
            unchanged("file-changed", need("why", isText) === "file-changed");
            return { locations: [], note: `unknown: ${reply.why}` };
        default:
            throw new Error(`a definition reply with status ${JSON.stringify(reply?.status)}: ${JSON.stringify(reply, null, 1).slice(0, 300)}`);
    }
}

/** The status with what the tool says it rests on, each of which it may leave out. */
function why({ status, edge, reason, confidence }) {
    const grounds = [edge, reason, confidence].filter((ground) => ground !== undefined);
    return grounds.length === 0 ? status : `${status}: ${grounds.join(", ")}`;
}

/** Every declaration at the line of its name, or where the tool gives none, at its first line. */
function found(rows, note) {
    const unnamed = rows.filter(({ nameLine }) => nameLine === undefined).length;
    return {
        locations: rows.map(({ filePath, nameLine, startLine }) => ({ file: filePath, line: nameLine ?? startLine })).sort(byFileAndLine),
        note: `${note}${unnamed > 0 ? `; ${unnamed} without nameLine` : ""}`,
    };
}
