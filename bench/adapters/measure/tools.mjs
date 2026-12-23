// What the measurement needs to know of each tool: the commands the scored run uses
// (<tool>/tool.mjs), what their replies report, and one query for the names of a function's callers.

import { askCbm, parseEnvelope } from "../codebase-memory-mcp/ask.mjs";
import * as cbm from "../codebase-memory-mcp/tool.mjs";
import { askSkybox, parseCypherRows } from "../skybox/ask.mjs";
import * as skybox from "../skybox/tool.mjs";

async function reply(call, tool, args) {
    const { text, isError } = await call(tool, args);
    if (isError) {
        throw new Error(`${tool} reported an error: ${text.slice(0, 300)}`);
    }
    return text;
}

/** The number `pattern` captures in `text`; null when it is not there. */
const numberIn = (text, pattern) => {
    const found = pattern.exec(text);
    return found === null ? null : Number(found[1]);
};

/** Names as a query takes them: the edits use plain identifiers only, so nothing needs escaping. */
const quoted = (name) => `'${name}'`;

export const TOOLS = {
    skybox: {
        ...skybox,
        /** What a finished index command says it did: `{ files, nodes, left_out, reply }`, null where it does not say. */
        reported: ({ stdout }) => ({
            files: numberIn(stdout, /^ +File: +(\d+)$/m),
            nodes: numberIn(stdout, /^Nodes: (\d+) total$/m),
            left_out: null,
            reply: stdout,
        }),
        session: skybox.openSession,
        ask: askSkybox,
        async callers(name, call) {
            const text = await reply(call, "cypher", { query: `MATCH (c)-[r:CodeRelation]->(t) WHERE t.name = ${quoted(name)} AND r.type = 'CALLS' RETURN DISTINCT c.name` });
            return parseCypherRows(text).map(([caller]) => caller);
        },
    },
    "codebase-memory-mcp": {
        ...cbm,
        reported: ({ status, stdout, stderr }) => {
            const reply = JSON.parse(parseEnvelope(stdout, "index_repository", status, stderr).text);
            const files = reply.not_indexed_files_count;
            // `excluded` is there only when a directory was left out; the count of files always is.
            return { files: null, nodes: reply.nodes ?? null, left_out: files === undefined ? null : { files, directories: reply.excluded?.count ?? 0 }, reply };
        },
        session: async (client, project) => (tool, args) => client.callTool(tool, { ...args, project }),
        ask: (question, call) => askCbm(question, call),
        async callers(name, call) {
            const text = await reply(call, "query_graph", { query: `MATCH (c)-[r:CALLS]->(t) WHERE t.name = ${quoted(name)} RETURN DISTINCT c.name`, format: "json" });
            return JSON.parse(text).rows.map(([caller]) => caller);
        },
    },
};
