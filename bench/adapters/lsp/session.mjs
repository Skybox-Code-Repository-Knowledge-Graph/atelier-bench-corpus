// One run of a language server over one lane: start, warm-up, two passes over the questions
// (bench/adapters/README.md, Warm-up).

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";

import { askLsp, METHOD_NOT_FOUND, PROVIDERS } from "./ask.mjs";
import { CAPABILITIES, LspClient, pathOf } from "./client.mjs";

/**
 * Start the server on the lane's copy, with the one `beside` it if the configuration has one, warm up,
 * and ask every question. Returns `{ answers }` by
 * task id; a server that did not start, crashed or never got ready is an error on every question it
 * did not answer, and `problem` says what happened. `differing` counts the answers that are not
 * what the first pass got: a warm-up that is long enough leaves few. `limits` are the client's, for
 * tests.
 */
export async function askAll(config, lane, questions, { env, limits = {} }) {
    const { beside } = config;
    // The second server of a pair comes first: it has a file open before the other one asks it about it.
    const servers = [...(beside ? [beside] : []), config].map((part) => ({ part, client: new LspClient(part.command, part.args, {
        cwd: lane.root,
        env,
        settings: part.settings,
        ready: part.ready,
        ...(part === config && beside?.forward ? { onNotification: (message) => forward(message) } : {}),
        ...limits,
    }) }));
    const clients = servers.map(({ client }) => client);

    /** Hand a request the first server makes by notification to the second, as an editor does. */
    async function forward({ method, params }) {
        if (method !== beside.forward.notification) {
            return;
        }
        const [id, command, argument] = Array.isArray(params?.[0]) ? params[0] : [];
        if (typeof command !== "string") {
            return;
        }
        const reply = await clients[0].request("workspace/executeCommand", { command: beside.forward.command, arguments: [command, argument] }).catch(() => null);
        clients[1].notify(beside.forward.reply, [[id, reply?.body ?? null]]);
    }

    try {
        await Promise.all(servers.map(async (server) => {
            const initialized = await server.client.request("initialize", {
                processId: process.pid,
                clientInfo: { name: "atelier-bench-adapter", version: "1" },
                rootUri: lane.rootUri,
                workspaceFolders: [{ uri: lane.rootUri, name: "lane" }],
                capabilities: CAPABILITIES,
                initializationOptions: server.part.initialization_options ?? {},
            });
            server.capabilities = initialized?.capabilities ?? {};
        }));
        const server = {
            ...(servers.length === 1 ? { capabilities: servers[0].capabilities, request: (method, params) => clients[0].request(method, params) } : pair(servers)),
            async diagnosticsFor(uri) {
                const shown = servers.filter(({ documents }) => documents.has(uri));
                if (shown.length === 0) {
                    return null;
                }
                // A server may clear the list when the file is closed. That is not about the open file.
                shown.forEach(({ client }) => client.notify("textDocument/didClose", { textDocument: { uri } }));
                await quiet(clients);
                shown.forEach(({ client }) => client.diagnostics.delete(pathOf(uri)));
                shown.forEach(({ client, documents }) => client.notify("textDocument/didOpen", { textDocument: documents.get(uri) }));
                await quiet(clients);
                const published = shown.map(({ client }) => client.diagnostics.get(pathOf(uri))).filter((diagnostics) => diagnostics !== undefined);
                if (published.length === 0) {
                    throw new Error("the server published no diagnostics for the file");
                }
                return published.flat();
            },
        };
        for (const { client } of servers) {
            client.notify("initialized", {});
        }
        for (const entry of servers) {
            entry.documents = new Map(sourceFiles(lane.root, { ...entry.part, dependencies: config.dependencies }).map(({ file, languageId }) => {
                const uri = lane.uriOf(file);
                return [uri, { uri, languageId, version: 1, text: readFileSync(join(lane.root, file), "utf8") }];
            }));
            for (const textDocument of entry.documents.values()) {
                entry.client.notify("textDocument/didOpen", { textDocument });
            }
        }
        await quiet(clients);
        const first = {};
        for (const question of questions) {
            first[question.id] = JSON.stringify(await askLsp(question, server, lane));
        }
        await quiet(clients);

        const answers = {};
        for (const question of questions) {
            const answer = await askLsp(question, server, lane);
            if (answer !== undefined) {
                answers[question.id] = answer;
            }
        }
        const differing = Object.keys(answers).filter((id) => JSON.stringify(answers[id]) !== first[id]).length;
        const gone = clients.find(({ exited }) => exited !== null);
        return { answers, differing, problem: gone && `${gone.exited}\n${gone.stderr.trim()}` };
    } catch (error) {
        const detail = lane.scrub(error.message.split("\n")[0]).slice(0, 300);
        return {
            answers: Object.fromEntries(questions.map(({ id }) => [id, { status: "error", detail }])),
            problem: `${detail}\n${clients.map(({ stderr }) => stderr.trim()).join("\n")}`,
        };
    } finally {
        await Promise.all(clients.map((client) => client.close()));
    }
}

/** Wait until every server is quiet at the same time: one of a pair can wake the other. */
async function quiet(clients) {
    const from = Date.now();
    do {
        await Promise.all(clients.map((client) => client.quiet(from)));
    } while (clients.length > 1 && !clients.every((client) => client.isQuiet()));
}

/**
 * Two servers asked as one, the way an editor with both attached to a file does: every server that has
 * the file and advertises the request is asked, and their replies are put together, none chosen or
 * dropped. A hierarchy item goes back to the server it came from. An error reply of one is an error, "method
 * not found" included: it says nothing of the other.
 */
function pair(servers) {
    const owners = new WeakMap();
    const ask = (client, method, params) => client.request(method, params).catch((error) => {
        throw error.code === METHOD_NOT_FOUND ? new Error(`${error.code}: ${error.message}`) : error;
    });
    return {
        capabilities: Object.assign({}, ...servers.map(({ capabilities }) => Object.fromEntries(Object.entries(capabilities).filter(([, value]) => value)))),
        async request(method, params) {
            if (params.item !== undefined) {
                return ask(owners.get(params.item), method, params);
            }
            const asked = servers.filter(({ capabilities, documents }) => capabilities[PROVIDERS[method]] && documents.has(params.textDocument.uri));
            if (asked.length === 0) {
                throw Object.assign(new Error("no server for this file has the request"), { code: METHOD_NOT_FOUND });
            }
            const replies = await Promise.all(asked.map(async ({ client }) => {
                const reply = await ask(client, method, params);
                if (method.startsWith("textDocument/prepare")) {
                    (reply ?? []).forEach((item) => owners.set(item, client));
                }
                return reply;
            }));
            if (method === "textDocument/hover") {
                return { contents: replies.flatMap((reply) => reply?.contents ?? []) };
            }
            return replies.flatMap((reply) => reply ?? []);
        },
    };
}

/** The lane's source files with their language id, sorted by path. */
function sourceFiles(root, { languages, dependencies = [] }) {
    const files = [];
    const walk = (directory) => {
        for (const entry of readdirSync(join(root, directory), { withFileTypes: true })) {
            const path = directory === "" ? entry.name : `${directory}/${entry.name}`;
            const extension = Object.keys(languages).find((suffix) => entry.name.endsWith(suffix));
            if (entry.isDirectory() && !dependencies.includes(entry.name)) {
                walk(path);
            } else if (entry.isFile() && extension !== undefined) {
                files.push({ file: path, languageId: languages[extension] });
            }
        }
    };
    walk("");
    return files.sort((left, right) => (left.file < right.file ? -1 : 1));
}
