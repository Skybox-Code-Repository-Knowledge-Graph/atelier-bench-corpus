// One run of a language server over one lane: start, warm-up, two passes over the questions
// (bench/adapters/README.md, Warm-up).

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";

import { askLsp } from "./ask.mjs";
import { CAPABILITIES, LspClient } from "./client.mjs";

/**
 * Start the server on the lane's copy, warm it up, and ask every question. Returns `{ answers }` by
 * task id; a server that did not start, crashed or never got ready is an error on every question it
 * did not answer, and `problem` says what happened. `limits` are the client's, for tests.
 */
export async function askAll(config, lane, questions, { env, limits = {} }) {
    const client = new LspClient(config.command, config.args, { cwd: lane.root, env, settings: config.settings, ...limits });
    try {
        const initialized = await client.request("initialize", {
            processId: process.pid,
            clientInfo: { name: "atelier-bench-adapter", version: "1" },
            rootUri: lane.rootUri,
            workspaceFolders: [{ uri: lane.rootUri, name: "lane" }],
            capabilities: CAPABILITIES,
            initializationOptions: config.initialization_options ?? {},
        });
        const server = {
            capabilities: initialized?.capabilities ?? {},
            request: (method, params) => client.request(method, params),
            diagnosticsFor: (uri) => client.diagnostics.get(uri) ?? [],
        };
        client.notify("initialized", {});
        for (const { file, languageId } of sourceFiles(lane.root, config)) {
            client.notify("textDocument/didOpen", {
                textDocument: { uri: lane.uriOf(file), languageId, version: 1, text: readFileSync(join(lane.root, file), "utf8") },
            });
        }
        await client.quiet();
        for (const question of questions) {
            await askLsp(question, server, lane);
        }
        await client.quiet();

        const answers = {};
        for (const question of questions) {
            const answer = await askLsp(question, server, lane);
            if (answer !== undefined) {
                answers[question.id] = answer;
            }
        }
        return { answers, problem: client.exited === null ? undefined : `${client.exited}\n${client.stderr.trim()}` };
    } catch (error) {
        const detail = lane.scrub(error.message.split("\n")[0]).slice(0, 300);
        return {
            answers: Object.fromEntries(questions.map(({ id }) => [id, { status: "error", detail }])),
            problem: `${detail}\n${client.stderr.trim()}`,
        };
    } finally {
        await client.close();
    }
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
