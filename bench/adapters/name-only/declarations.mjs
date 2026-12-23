// Which lines of a file declare which names: the matcher of the name-only baseline.
//
// Line patterns only, no parser. The rules are stated per language in bench/adapters/README.md ("The
// name-only baseline"); this file is their only implementation, and a change here is a change there
// and a new VERSION. They come from each language's grammar and not from any lane's answer key.

import { readdirSync } from "node:fs";
import { extname, join } from "node:path";

import { fileLines } from "../../score/lib/resolve.mjs";

/** The version of the rules, written to the answer file as the tool's version. */
export const VERSION = "1";

const ID = "[\\p{ID_Start}_$][\\p{ID_Continue}$]*";
const LIST = `${ID}(?:\\s*,\\s*${ID})*`;
const RUST = "(?:#\\[[^\\]]*\\]\\s*)*(?:pub(?:\\([^)]*\\))?\\s+)?";
// A raw identifier: `r#match` declares `match`.
const RAW = "(?:r#)?";
const PHP_MODIFIERS = "(?:(?:abstract|final|static|readonly|var|(?:public|protected|private)(?:\\(set\\))?)\\s+)";
const PHP = `(?:#\\[[^\\]]*\\]\\s*)*${PHP_MODIFIERS}*`;
const JS = "(?:(?:export|default|declare|abstract|async)\\s+)*";
const JS_MEMBER = "(?:@[\\w.]+(?:\\([^)]*\\))?\\s+)*(?:(?:public|private|protected|static|readonly|abstract|override|declare|async|accessor|get|set)\\s+)*\\*?\\s*";
// Java: annotations and modifiers, then a type, as they stand before a declared name.
const JAVA = "(?:@(?!interface\\b)[\\w.]+(?:\\([^)]*\\))?\\s+|(?:public|protected|private|static|final|abstract|default|sealed|non-sealed|synchronized|native|strictfp|transient|volatile)\\s+)*";
const JAVA_TYPE = `${ID}(?:\\.${ID})*(?:<.*>)?(?:\\[\\])*`;
const re = (source) => new RegExp(source, "u");

const C_COMMENT = /^(?:\/\/|\/\*|\*(?:[\s/]|$))/;

// A statement whose head can hold a `new T(...)` before its brace: that brace opens a block and no class.
const JAVA_STATEMENT = "(?:\\}\\s*)?(?:else\\s+)?(?:try|if|for|while|switch|synchronized|catch)\\b";

/** A line that opens the body of a java type: a declaration, or an anonymous class. */
const JAVA_BODY = re(`^(?:${JAVA}(?:class|interface|@interface|enum|record)\\s.*|(?!${JAVA_STATEMENT}).*\\bnew\\s+[\\w.]+(?:<.*>)?\\(.*\\)\\s*)\\{$`);

/**
 * One entry per language: the file extensions, what a comment line starts with, a trailing comment
 * (taken off an owner line before its end is read), and the rules. A rule has a pattern whose first
 * group is the declared name, or a list of names parted by commas. `owner` is a pattern the owner
 * line must match (`ownerTop`: and the owner is not indented); `top` accepts a line that is not
 * indented. A rule with both takes either, a rule with neither takes any line. The first rule that
 * matches a line decides its names. `within` names the sections of a file that are read, by the line
 * that opens one and the line that closes it; without it the whole file is. `initializers`: a lone
 * `{` with no heading above it opens a block of its own, whose lines declare nothing.
 */
const LANGUAGES = [
    {
        extensions: [".go"],
        comment: C_COMMENT,
        trailing: /\s+\/\/.*$/,
        rules: [
            { line: re(`^func\\s+(?:\\([^)]*\\)\\s*)?(${ID})\\s*[(\\[]`) },
            { line: re(`^type\\s+(${ID})`) },
            { top: true, line: re(`^(?:const|var)\\s+(${LIST})`) },
            { ownerTop: true, owner: /^(?:type|const|var)\s*\($/, line: re(`^(${LIST})`) },
            // An embedded field: a type and nothing else, declared under the type's own name.
            { owner: /\bstruct\s*\{$/, line: re(`^\\*?(?:${ID}\\.)?(${ID})(?:\\[.*\\])?(?:\\s+\`.*\`)?(?:\\s*//.*)?$`) },
            { owner: /\bstruct\s*\{$/, line: re(`^(${LIST})\\s+\\S`) },
            { owner: /\binterface\s*\{$/, line: re(`^(${ID})\\(`) },
        ],
    },
    {
        extensions: [".rs"],
        comment: C_COMMENT,
        trailing: /\s+\/\/.*$/,
        rules: [
            { line: re(`^${RUST}(?:(?:default|const|async|unsafe|extern(?:\\s+"[^"]*")?)\\s+)*fn\\s+${RAW}(${ID})`) },
            { line: re(`^${RUST}(?:(?:unsafe|auto)\\s+)*(?:struct|enum|union|trait|type|mod)\\s+${RAW}(${ID})`) },
            { line: re(`^${RUST}(?:const|static)\\s+(?:mut\\s+)?${RAW}(${ID})\\s*:`) },
            { line: re(`^macro_rules!\\s*${RAW}(${ID})`) },
            { owner: re(`^${RUST}(?:struct|union)\\b.*\\{$`), line: re(`^${RUST}${RAW}(${ID})\\s*:(?!:)`) },
            { owner: re(`^${RUST}enum\\b.*\\{$`), line: re(`^${RUST}${RAW}(${ID})\\s*(?:[,({=]|$)`) },
        ],
    },
    {
        extensions: [".php"],
        comment: /^(?:\/\/|\/\*|\*(?:[\s/]|$)|#(?!\[))/,
        trailing: /\s+\/\/.*$/,
        rules: [
            { line: re(`^${PHP}(?:class|interface|trait|enum)\\s+(${ID})`) },
            { line: re(`^${PHP}function\\s+&?\\s*(${ID})\\s*\\(`) },
            { line: re(`^${PHP}const\\s+(?:[\\w\\\\|&?()]+\\s+)?(${ID})\\s*=`) },
            { line: /^define\(\s*['"]([^'"]+)['"]/ },
            // A property or a promoted parameter: static alone is a local static.
            { line: re(`^(?:#\\[[^\\]]*\\]\\s*)*(?:(?:static|abstract|final)\\s+)*(?:readonly|var|(?:public|protected|private)(?:\\(set\\))?)\\s+${PHP_MODIFIERS}*(?:[\\w\\\\|&?()]+\\s+)?\\$(${ID})`) },
            { owner: re(`^${PHP}enum\\b`), line: re(`^case\\s+(${ID})`) },
        ],
    },
    {
        extensions: [".py", ".pyi"],
        comment: /^#/,
        trailing: /\s+#.*$/,
        rules: [
            { line: re(`^(?:async\\s+)?def\\s+(${ID})`) },
            { line: re(`^class\\s+(${ID})\\s*[(:\\[]`) },
            { line: re(`^type\\s+(${ID})\\s*[=\\[]`) },
            { top: true, owner: /^class\b.*:$/, line: re(`^(${LIST})\\s*(?::(?!=)\\s*\\S|=(?!=))`) },
        ],
    },
    {
        extensions: [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"],
        comment: C_COMMENT,
        trailing: /\s+\/\/.*$/,
        rules: [
            { line: re(`^${JS}function\\s*\\*?\\s*(${ID})\\s*[(<]`) },
            { line: re(`^${JS}class\\s+(?!(?:extends|implements)\\b)(${ID})`) },
            { line: re(`^${JS}interface\\s+(${ID})`) },
            { line: re(`^${JS}type\\s+(${ID})\\s*(?:[<=]|$)`) },
            { line: re(`^${JS}(?:const\\s+)?enum\\s+(${ID})`) },
            { line: re(`^${JS}(?:namespace|module)\\s+(${ID})`) },
            { top: true, owner: re(`^(?:${JS}(?:namespace|module)\\b.*|(?:declare\\s+)?global\\s*)\\{$`), line: re(`^${JS}(?:const|let|var)\\s+(?!enum\\b)(${ID})(?![\\p{ID_Continue}$]|\\s*=\\s*(?:require|await\\s+import)\\s*\\()`) },
            { line: re(`^(?:module\\.)?exports\\.(${ID})\\s*=(?!=)`) },
            { line: re(`^(?:${ID}\\.)+prototype\\.(${ID})\\s*=(?!=)`) },
            { owner: re(`(?:^${JS}|[=(>]\\s*|\\breturn\\s+)class(?:\\s.*)?\\{$`), line: re(`^${JS_MEMBER}(#?${ID})\\s*(?:[(<:;=?!]|$)`) },
            // A parameter property: a constructor parameter with a modifier is a field of the class.
            { owner: /\bconstructor\s*\($/, line: re(`^(?:(?:public|private|protected|override|readonly)\\s+)+(${ID})\\s*[:?=,]`) },
            { owner: re(`^${JS}(?:interface|type)\\b.*\\{$`), line: re(`^(?:(?:readonly|get|set)\\s+)*(${ID})\\??\\s*[(<:]`) },
            { owner: re(`^${JS}(?:const\\s+)?enum\\b.*\\{$`), line: re(`^(${ID})\\s*(?:[,=]|$)`) },
            { owner: /(?:(?:^|[^=!<>])=|\(|\breturn)\s*\{$/, line: re(`^(?:(?:async|get|set)\\s+)*\\*?\\s*(${ID})\\s*\\((?=.*\\{$)`) },
        ],
    },
    {
        extensions: [".java"],
        comment: C_COMMENT,
        trailing: /\s+\/\/.*$/,
        initializers: true,
        rules: [
            { line: re(`^${JAVA}(?:class|interface|@interface|enum)\\s+(${ID})`) },
            { line: re(`^${JAVA}record\\s+(${ID})\\s*[(<]`) },
            { owner: re(`^${JAVA}enum\\s.*\\{$`), line: re(`^${JAVA}(${LIST})\\s*(?:[(,;{]|$)`) },
            { owner: JAVA_BODY, line: re(`^${JAVA}(?:<.*>\\s+)?${JAVA_TYPE}\\s+(${ID})\\s*\\(`) },
            // A constructor: a name and no type. The compact one of a record has no parentheses.
            { owner: JAVA_BODY, line: re(`^${JAVA}(?:<.*>\\s+)?(${ID})\\s*\\(`) },
            { owner: re(`^${JAVA}record\\s.*\\{$`), line: re(`^${JAVA}(?!static\\b)(${ID})\\s*\\{$`) },
            { owner: JAVA_BODY, line: re(`^${JAVA}${JAVA_TYPE}\\s+(${LIST})\\s*(?:\\[\\]\\s*)*(?:[=;]|$)`) },
        ],
    },
];

// A .vue file: what its <script> blocks declare, by the rules above, and the members of the type a
// compiler macro is given. The component itself has no declaration line: the file is its declaration.
// An event called 'update:amount' is no identifier, so no question asks for it.
const QUOTE = "(?:[\"'](?=[^\"':]*[\"']))?";
const JAVASCRIPT = LANGUAGES.find(({ extensions }) => extensions.includes(".js"));
LANGUAGES.push({
    ...JAVASCRIPT,
    extensions: [".vue"],
    within: { open: /^<script\b(?!.*<\/script>)/, close: /^<\/script>/ },
    rules: [
        ...JAVASCRIPT.rules,
        { owner: /\bdefine(?:Props|Emits|Slots)<\{$/, line: re(`^(?:readonly\\s+)?${QUOTE}(${ID})["']?\\??\\s*[(<:]`) },
        { owner: /\bdefineEmits<\{$/, line: re(`^\\(\\s*${ID}\\s*:\\s*["'](${ID})["']`) },
        { owner: /\bdefine(?:Props|Emits)\(\{$/, line: re(`^${QUOTE}(${ID})["']?\\s*(?:[(:,]|$)`) },
    ],
});

const languageOf = (file) => LANGUAGES.find((language) => language.extensions.includes(extname(file)));

/** Every declared name of a file's lines, as { name, line } with `line` counted from 1. */
export function declarationsIn(file, lines) {
    const language = languageOf(file);
    if (language === undefined) {
        return [];
    }
    const found = [];
    let inside = language.within === undefined;
    // The lines above, each indented more than the one before it: the last is the next line's owner.
    const owners = [];
    lines.forEach((raw, index) => {
        if (language.within !== undefined && (inside ? language.within.close : language.within.open).test(raw)) {
            inside = !inside;
            owners.length = 0;
            return;
        }
        if (!inside) {
            return;
        }
        const text = raw.trim();
        if (text === "" || language.comment.test(text)) {
            return;
        }
        const indent = raw.length - raw.trimStart().length;
        // A brace on its own line opens the body of the line above it, which stays the owner, unless
        // that line has ended or opened its own body: then the brace starts an initializer block.
        const above = owners.at(-1);
        const heading = text === "{" && !(language.initializers && above !== undefined
            && (/[;}]$/.test(above.text) || (above.text.endsWith("{") && above.indent < indent)));
        while (!heading && owners.length > 0 && owners.at(-1).indent >= indent) {
            owners.pop();
        }
        const owner = owners.at(-1);
        if (!heading) {
            owners.push({ indent, text: text.replace(language.trailing, "") });
        }

        for (const rule of language.rules) {
            const anywhere = rule.top === undefined && rule.owner === undefined;
            const owned = owner !== undefined && rule.owner?.test(owner.text) && !(rule.ownerTop && owner.indent > 0);
            if (!anywhere && !(rule.top && indent === 0) && !owned) {
                continue;
            }
            const names = rule.line.exec(text)?.[1];
            if (names !== undefined) {
                found.push(...names.split(",").map((name) => ({ name: name.trim(), line: index + 1 })));
                break;
            }
        }
    });
    return found;
}

/** The files under `root`, relative to it, links not followed, in one order on every host. */
function filesUnder(root, directory = "") {
    return readdirSync(join(root, directory), { withFileTypes: true })
        .flatMap((entry) => {
            const path = directory === "" ? entry.name : `${directory}/${entry.name}`;
            return entry.isDirectory() ? filesUnder(root, path) : entry.isFile() ? [path] : [];
        })
        .sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
}

/**
 * Read every file under `root` and return the lookup: a bare name to every line that declares it, by
 * file, then line. In a php file the `$` of a variable is not part of its name, so `$total` and
 * `total` find the same php lines; everywhere else a name is what is written.
 */
export function indexNames(root) {
    const names = new Map();
    for (const file of filesUnder(root)) {
        if (languageOf(file) === undefined) {
            continue;
        }
        for (const { name, line } of declarationsIn(file, fileLines(root, file))) {
            const key = file.endsWith(".php") ? `$${name}` : name;
            if (!names.has(key)) {
                names.set(key, []);
            }
            names.get(key).push({ file, line, php: file.endsWith(".php") });
        }
    }
    return (symbol) => {
        const asked = [symbol, symbol.startsWith("$") ? symbol : `$${symbol}`];
        return [...new Set(asked)]
            .flatMap((key) => (names.get(key) ?? []).filter((entry) => entry.php || key === symbol))
            .map(({ file, line }) => ({ file, line }))
            .sort((left, right) => (left.file < right.file ? -1 : left.file > right.file ? 1 : left.line - right.line));
    };
}
