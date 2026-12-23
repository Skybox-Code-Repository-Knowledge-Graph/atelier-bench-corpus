// What the measurement needs to know of each tool: the commands the scored run uses
// (<tool>/tool.mjs), and one query for the names of a function's callers.

import { askCbm } from "../codebase-memory-mcp/ask.mjs";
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

/** Names as a query takes them: the edits use plain identifiers only, so nothing needs escaping. */
const quoted = (name) => `'${name}'`;

export const TOOLS = {
    skybox: {
        ...skybox,
        session: skybox.openSession,
        ask: askSkybox,
        async callers(name, call) {
            const text = await reply(call, "cypher", { query: `MATCH (c)-[r:CodeRelation]->(t) WHERE t.name = ${quoted(name)} AND r.type = 'CALLS' RETURN DISTINCT c.name` });
            return parseCypherRows(text).map(([caller]) => caller);
        },
    },
    "codebase-memory-mcp": {
        ...cbm,
        session: async (client, project) => (tool, args) => client.callTool(tool, { ...args, project }),
        ask: (question, call) => askCbm(question, call),
        async callers(name, call) {
            const text = await reply(call, "query_graph", { query: `MATCH (c)-[r:CALLS]->(t) WHERE t.name = ${quoted(name)} RETURN DISTINCT c.name`, format: "json" });
            return JSON.parse(text).rows.map(([caller]) => caller);
        },
    },
};
