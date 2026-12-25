// The pages of one <version>.json (make.mjs): README.md, which is read, and <version>.md, every set in full.
// They are made from nothing else, so they can be made again after the artifacts of the run are gone.
//
// The rules it keeps are those of the score reports: every count is of one set, one rule class and one
// protocol. No row adds up sets, and no two of these are ever summed.

const REPOSITORY = "https://github.com/Skybox-Code-Repository-Knowledge-Graph/atelier-bench-corpus";

// What each run is called in a table.
const TITLES = {
    "skybox-by-name": "skybox, by name",
    "skybox-by-place": "skybox, by place",
    "codebase-memory-mcp": "codebase-memory-mcp",
    "name-only": "name matcher",
    "language-server": "language server",
};

const OUTCOME_TITLES = {
    right: "right",
    among_others: "right among others",
    some: "some of them",
    elsewhere: "other place only",
    candidates: "candidates only",
    nothing: "nothing",
    not_asked: "not asked",
    error: "error",
};

// "Where is this declared?" is asked on three surfaces, all of one rule class (exact).
const DECLARATION = new Set(["definition", "resolution", "import-precision"]);
// The surfaces every set has, apart from those three. The others are in the full file alone.
const WIDE = ["references", "implementation", "call_hierarchy", "hover"];
// The order of the kinds of question in a table; one that is not here comes last.
const ORDER = [...DECLARATION, ...WIDE, "multi-parent", "cardinality", "direction", "document_symbol", "parse-negative", "diagnostics"];
// The largest number of changed tasks the page lists; the JSON has them all.
const LISTED_CHANGES = 40;

/** A markdown table. A column that holds a word is set to the left, one of numbers to the right. */
const table = (head, rows) => [head, head.map((_, column) => (rows.some((row) => /[a-z]/i.test(row[column])) ? "---" : "---:")), ...rows]
    .map((cells) => `| ${cells.join(" | ")} |`).join("\n");

const isDeclaration = (task) => DECLARATION.has(task.surface) && task.class === "exact";
const isScored = (task, run) => task[run] !== undefined && task[run].outcome !== "not_scored";
const isRight = (task, run) => task[run].outcome === "right";
const hasReport = (set, run) => set.tools[run] !== undefined;
const declarationsOf = (set) => Object.values(set.tasks).filter(isDeclaration).length;
const askedOf = (count) => count.questions - count.not_asked;

/** Counts of one run over the tasks of one set that a filter keeps, or null when it has none of them. */
function tally(set, run, keep) {
    const cells = Object.values(set.tasks).filter((task) => keep(task) && isScored(task, run)).map((task) => task[run].outcome);
    if (cells.length === 0) {
        return null;
    }
    return { questions: cells.length, ...Object.fromEntries(Object.keys(OUTCOME_TITLES).map((key) => [key, cells.filter((cell) => cell === key).length])) };
}

/** The sets of which a run is scored on some of the declaration questions only, as [set, scored, questions]. */
const scoredInPart = (sets, run) => sets.map(([name, set]) => [name, tally(set, run, isDeclaration)?.questions, declarationsOf(set)])
    .filter(([, scored, questions]) => scored !== undefined && scored < questions);

const fullLink = (doc) => `[\`${doc.skybox}.md\`](${doc.skybox}.md)`;

export function renderPage(doc) {
    const lanes = Object.entries(doc.sets).filter(([, set]) => set.kind === "lane");
    const real = Object.entries(doc.sets).filter(([, set]) => set.kind === "real");
    const both = [["The lanes", lanes], ["The open-source repositories", real]].filter(([, sets]) => sets.length > 0);
    const perKind = (render) => both.map(([title, sets]) => `**${title}**\n\n${render(sets)}`).join("\n\n");

    return `${[
        ...intro(doc),
        ...declarations(perKind),
        ...against(perKind),
        ...otherQuestions(perKind, doc),
        ...askable(doc),
        ...since(doc),
        ...theSets(doc),
    ].join("\n\n")}\n`;
}

function intro(doc) {
    return [
        `# Results: skybox ${doc.skybox}`,
        `Made by [\`make.mjs\`](make.mjs) from [run ${doc.run}](${REPOSITORY}/actions/runs/${doc.run}) of the \`score-tools\` workflow, on corpus commit [\`${doc.commit.slice(0, 7)}\`](${REPOSITORY}/tree/${doc.commit}). \`node bench/results/make.mjs --page bench/results/${doc.skybox}.json\` makes it again. Do not edit it by hand.`,
        ...notInThisRun(doc.missing),
        "## What was asked",
        "Tools that answer questions about source code were asked questions whose answers had been worked out by hand, such as: *line 40 of this file uses `total`; where is that `total` declared?* A name is often declared in many places, and one of them is right. The questions come in sets: six **lanes**, small applications written for this corpus around cases that are hard to resolve, and pinned **open-source repositories**.",
        [
            "| Column | What it is given | What it is |",
            "| --- | --- | --- |",
            "| skybox, by name | the name alone, for a declaration; the file and line too, for every other question | the tool this page is about |",
            "| skybox, by place | the file, the line and the name; asked for declarations only | the same version through its `definition` tool |",
            "| codebase-memory-mcp | the name alone | another code-graph tool |",
            "| name matcher | the name alone | the floor: a text matcher that returns every line declaring the name |",
            "| language server | the file, the line and the column | the reference: the server an editor runs for the language. It alone is given installed packages |",
        ].join("\n"),
        "**By name and by place are two different questions.** A tool that is told only the name cannot know which of ten declarations is meant. So the tables below keep the two apart. By place, skybox may also answer that it cannot decide and list candidates.",
        [
            "| What came back | Meaning |",
            "| --- | --- |",
            "| right | what the key asks for, and nothing it does not allow |",
            "| right among others | the right place is there, with more than the key allows: the reader still has to choose |",
            "| some of them | for a question whose answer is a list: part of the list |",
            "| other place only | something came back, and the answer is not in it (a result without a file and line included) |",
            "| candidates only | skybox by place alone: it said that it could not decide, and listed candidates. Whether the right place is among them is not judged; the scorer counts it as `nothing` |",
            "| nothing | an empty answer |",
            "| not asked | the tool has no way to be asked this, or its adapter does not ask it |",
        ].join("\n"),
        "Only *right* counts as passed. The exact definitions are in [the scorer's README](../score/README.md#outcomes). **Every number counts questions of one set.** Sets differ in language, size and difficulty, so nothing here is added up over sets, and neither should a quote from it be.",
        "## How to read this page",
        "Start with the first two pairs of tables. *Told the name only* sets skybox and another code-graph tool beside the matcher, the floor. *Told the place* sets skybox beside the language server, the reference. Read along a row, not down a column. Where a tool was asked fewer questions than the set has, *asked* says how many, and its counts are out of those. Next to *right* stands *among others*: answers that had the place and did not single it out. The section after that takes the same questions one by one, since two tools with the same count can be right on different questions.",
        `${fullLink(doc)} has every tool on every kind of question, set by set.`,
    ];
}

function notInThisRun(missing) {
    const names = (keep) => Object.entries(missing).filter(([, reason]) => keep(reason));
    const absent = names((reason) => reason === "no report").map(([name]) => `\`${name}\``);
    const unusable = names((reason) => reason !== "no report").map(([name, reason]) => `\`${name}\` has a report that cannot be used (${reason})`);
    const parts = [...(absent.length === 0 ? [] : [`no report from ${absent.join(", ")}`]), ...unusable];
    return parts.length === 0 ? [] : [`**Not in this run:** ${parts.join("; ")}. Below, such a run has a \`-\` in place of its counts.`];
}

function declarations(perKind) {
    // A tool that was not asked every question of a set gets a column that says how many it was asked.
    const compared = (runs) => perKind((sets) => {
        const rows = sets.map(([name, set]) => ({ name, questions: declarationsOf(set), counts: runs.map((run) => tally(set, run, isDeclaration)) }));
        const inPart = runs.map((_, index) => rows.some(({ questions, counts }) => counts[index] !== null && askedOf(counts[index]) < questions));
        const shown = table(
            ["Set", "Questions", ...runs.flatMap((run, index) => (inPart[index] ? [`${TITLES[run]}: asked`, "right", "among others"] : [`${TITLES[run]}: right`, "among others"]))],
            rows.map(({ name, questions, counts }) => [name, questions, ...counts.flatMap((count, index) => {
                const cells = count === null ? ["-", "-", "-"] : [askedOf(count), count.right, count.among_others];
                return inPart[index] ? cells : cells.slice(1);
            })]),
        );
        const notes = runs.flatMap((run) => scoredInPart(sets, run).map(([name, scored, questions]) => `The ${TITLES[run]} is scored on ${scored} of the ${questions} questions of ${name}, and *asked* counts among those. The other ${questions - scored} have their answer inside an installed package, which its job does not have.`));
        return [shown, ...notes].join("\n\n");
    });
    // A column that is 0 for every set is left out, and named under the table.
    const rest = (run) => perKind((sets) => {
        const counts = sets.map(([name, set]) => [name, tally(set, run, isDeclaration)]);
        const known = counts.filter(([, count]) => count !== null);
        const empty = Object.keys(OUTCOME_TITLES).filter((key) => known.length > 0 && known.every(([, count]) => count[key] === 0));
        const shown = Object.keys(OUTCOME_TITLES).filter((key) => !empty.includes(key));
        const rows = counts.map(([name, count]) => [name, ...shown.map((key) => count?.[key] ?? "-")]);
        const note = empty.length === 0 ? "" : `\n\n0 in every set${known.length < counts.length ? " with a report" : ""}: ${empty.map((key) => `*${OUTCOME_TITLES[key]}*`).join(", ")}.`;
        return `${table(["Set", ...shown.map((key) => OUTCOME_TITLES[key])], rows)}${note}`;
    });
    return [
        "## Where is it declared?",
        "The same questions in all four tables: surfaces `definition`, `resolution` and `import-precision`, rule class exact.",
        "### Told the name only",
        compared(["skybox-by-name", "codebase-memory-mcp", "name-only"]),
        "### Told the place",
        compared(["skybox-by-place", "language-server"]),
        "### Every answer of skybox",
        "By name:",
        rest("skybox-by-name"),
        "By place:",
        rest("skybox-by-place"),
    ];
}

function against(perKind) {
    const pairs = (run, others) => perKind((sets) => [table(
        ["Set", ...others.flatMap(([, title]) => [`skybox, not ${title}`, `${title}, not skybox`])],
        sets.map(([name, set]) => [name, ...others.flatMap(([other]) => {
            const shared = Object.values(set.tasks).filter((task) => isDeclaration(task) && isScored(task, run) && isScored(task, other));
            return shared.length === 0
                ? ["-", "-"]
                : [shared.filter((task) => isRight(task, run) && !isRight(task, other)).length, shared.filter((task) => !isRight(task, run) && isRight(task, other)).length];
        })]),
    ), ...others.flatMap(([other, title]) => scoredInPart(sets, other).map(([name, scored, questions]) => `${name}: the pair with the ${title} is over ${scored} of the ${questions} questions, those that the ${title} is scored on.`))].join("\n\n"));
    return [
        "## Where one is right and the other is not",
        "The same declaration questions, one by one: how many the first is right on and the second is not. A question that one of the two was not asked counts as not right for it.",
        "### skybox by name",
        "All three are told the name only.",
        pairs("skybox-by-name", [["name-only", "matcher"], ["codebase-memory-mcp", "codebase-memory-mcp"]]),
        "### skybox by place",
        "The server is told the place as well. The matcher is told less than skybox here, the name only, so a question that it is right on and skybox is not weighs more.",
        pairs("skybox-by-place", [["language-server", "server"], ["name-only", "matcher"]]),
    ];
}

function otherQuestions(perKind, doc) {
    const cells = (render) => perKind((sets) => table(["Set", "References", "Implementations", "Calls", "Hover"], sets.map(([name, set]) => [name, ...WIDE.map((surface) => {
        const tasks = Object.values(set.tasks).filter((task) => task.surface === surface && task.class !== undefined);
        return tasks.length === 0 ? "-" : render(tasks, set);
    })])));
    const asked = (tasks, run) => tasks.some((task) => isScored(task, run) && task[run].outcome !== "not_asked");
    const right = (tasks, run) => (asked(tasks, run) ? tasks.filter((task) => isScored(task, run) && isRight(task, run)).length : "-");
    const only = (tasks, run, other) => tasks.filter((task) => isScored(task, run) && isScored(task, other) && isRight(task, run) && !isRight(task, other)).length;
    return [
        "## Who uses it, what implements it, who calls it, what does it say?",
        "Asked of skybox and the language server, both told the place. The other tools are not asked these. *References* and *implementations* want the whole list and nothing else (rule class exact). *Calls* and *hover* are recall-only: they pass when what the key lists is there, whatever else came back, so a pass there means less.",
        "Each cell: **skybox right / server right / questions**. A `-` stands for a tool that cannot be asked, or has no report in this run.",
        cells((tasks) => `${right(tasks, "skybox-by-name")} / ${right(tasks, "language-server")} / ${tasks.length}`),
        "Each cell: **skybox right and the server not / the server right and skybox not**. A question the server cannot be asked counts as not right for it.",
        cells((tasks, set) => (hasReport(set, "skybox-by-name") && hasReport(set, "language-server") ? `${only(tasks, "skybox-by-name", "language-server")} / ${only(tasks, "language-server", "skybox-by-name")}` : "-")),
        `The lanes ask a few more kinds of question, too few per set for a table here. They are only in ${fullLink(doc)}.`,
    ];
}

function askable(doc) {
    const place = (surface) => (ORDER.includes(surface) ? ORDER.indexOf(surface) : ORDER.length);
    const surfaces = [...new Set(Object.values(doc.sets).flatMap((set) => Object.values(set.tasks).map((task) => task.surface)))]
        .sort((left, right) => place(left) - place(right));
    const rows = surfaces.map((surface) => [`\`${surface}\``, ...Object.keys(TITLES).map((run) => {
        const cells = Object.values(doc.sets).flatMap((set) => Object.values(set.tasks))
            .filter((task) => task.surface === surface && isScored(task, run)).map((task) => task[run]);
        const asked = cells.filter(({ outcome }) => outcome !== "not_asked");
        if (cells.length === 0) {
            return "-";
        }
        if (asked.length === 0) {
            return cells.every(({ verdict }) => verdict === "UNSUPPORTED") ? "cannot" : "not put";
        }
        return asked.length === cells.length ? "yes" : "in part";
    })]);
    return [
        "## What each can be asked",
        "`in part`: some questions of the kind, or not in every language. `cannot`: the tool offers no such question. `not put`: [its adapter](../adapters/README.md) does not ask it. `-`: no part of the run by place, or no report.",
        table(["Kind of question", ...Object.values(TITLES)], rows),
    ];
}

function since(doc) {
    if (doc.since === null) {
        return ["## What changed", "No results of an earlier version are kept here."];
    }
    const { skybox, run, commit, compared, not_compared: apart, changes } = doc.since;
    const reasons = [
        ...(apart.no_report === 0 ? [] : [`${apart.no_report} because one of the two runs has no report for them`]),
        ...(apart.changed === 0 ? [] : [`${apart.changed} because the question, its key or the way of asking is not the same`]),
    ];
    const word = (outcome) => OUTCOME_TITLES[outcome] ?? "not scored";
    const out = [
        `## What changed since ${skybox}`,
        `Against [run ${run}](${REPOSITORY}/actions/runs/${run}) on corpus commit \`${commit.slice(0, 7)}\`, task by task, for skybox alone.${reasons.length === 0 ? "" : ` Not compared: ${reasons.join("; ")}.`}`,
    ];
    if (changes.length === 0) {
        out.push(compared === 0 ? "No answer could be compared." : "Nothing: every compared answer has the outcome it had.");
        return out;
    }
    out.push(table(["Set", "Question", "Asked", "Was", "Is"], changes.slice(0, LISTED_CHANGES).map((change) => [change.set, `\`${change.id}\``, TITLES[change.run].replace("skybox, ", ""), word(change.before), word(change.after)])));
    out.push(`${changes.length > LISTED_CHANGES ? `The first ${LISTED_CHANGES} of ${changes.length} are listed; [\`${doc.skybox}.json\`](${doc.skybox}.json) has them all. ` : ""}Every other compared answer has the outcome it had.`);
    return out;
}

function theSets(doc) {
    const unscored = Object.values(doc.sets).some((set) => Object.values(set.tasks).some((task) => task.class === undefined));
    const vendor = Object.entries(doc.sets).flatMap(([name, set]) => Object.keys(set.tools).map((run) => ({
        name,
        run,
        count: Object.values(set.tasks).filter((task) => task[run]?.verdict === "UNRESOLVED").length,
    }))).filter(({ count }) => count > 0);
    const server = (set) => {
        const tool = set.tools["language-server"];
        return tool === undefined ? "-" : [`${tool.name} ${tool.version}`, ...Object.entries(tool.components ?? {}).map(([name, version]) => `${name} ${version}`)].join(", ");
    };
    const versions = [...new Set(Object.values(doc.sets).map((set) => set.tools["codebase-memory-mcp"]?.version).filter(Boolean))];
    return [
        "## The sets",
        `*Held out*: there is no record that the repository was used in developing skybox up to ${doc.skybox} ([how that is known](../real/README.md#what-this-set-is-not)). The lanes are public and are not held out.${versions.length === 0 ? "" : ` codebase-memory-mcp is ${versions.join(", ")} in every set.`}`,
        table(["Set", "Language", "Kind", "Questions", "No rule scores", `Held out for ${doc.skybox}`, "Language server"], Object.entries(doc.sets).map(([name, set]) => {
            const tasks = Object.values(set.tasks);
            return [name, set.language, set.kind === "lane" ? "lane" : "open source", tasks.length, tasks.filter((task) => task.class === undefined).length, set.held_out ? "yes" : "no", server(set)];
        })),
        ...(unscored ? ["*No rule scores*: questions whose key does not say which answer is right in a way a rule can read. The column *Questions* counts them, no other table does; [the scorer's README](../score/README.md#key-shapes-no-rule-scores) gives the reasons."] : []),
        ...(vendor.length === 0 ? [] : [`**Keys under \`vendor/\`.** ${vendor.map(({ name, run, count }) => `${count} questions of ${name} have their answer inside an installed package, and the job of the ${TITLES[run]} does not install packages, so they are not scored for it`).join("; ")}. The other tools are scored on them, though only the language server is given the packages.`]),
    ];
}

/** <version>.md: per set, every run on every kind of question it was asked. */
export function renderFull(doc) {
    const sections = Object.entries(doc.sets).flatMap(([name, set]) => {
        const groups = [["declarations", isDeclaration]];
        for (const task of Object.values(set.tasks).sort((left, right) => ORDER.indexOf(left.surface) - ORDER.indexOf(right.surface))) {
            const label = `${task.surface}${task.class === "recall" ? " (recall-only)" : ""}`;
            if (task.class !== undefined && !isDeclaration(task) && !groups.some(([known]) => known === label)) {
                groups.push([label, (other) => other.surface === task.surface && other.class === task.class]);
            }
        }
        const rows = groups.flatMap(([label, keep]) => Object.keys(TITLES).flatMap((run) => {
            // Only a declaration is asked by the bare name, and by place nothing else is asked.
            const title = run === "skybox-by-name" && label !== "declarations" ? "skybox" : TITLES[run];
            if (!hasReport(set, run)) {
                return run === "skybox-by-place" && label !== "declarations" ? [] : [[label, title, "-", ...Object.keys(OUTCOME_TITLES).map(() => "-")]];
            }
            const count = tally(set, run, keep);
            return count === null || count.not_asked === count.questions ? [] : [[label, title, ...Object.values(count)]];
        }));
        return [`## ${name}`, table(["Kind of question", "Tool", "Questions", ...Object.values(OUTCOME_TITLES)], rows)];
    });
    return `${[
        `# skybox ${doc.skybox}: every set in full`,
        `All that [run ${doc.run}](${REPOSITORY}/actions/runs/${doc.run}) says of skybox ${doc.skybox} and the tools beside it, set by set. [The page](README.md), which is always of the latest version, says what was asked and what the words mean. *Declarations* are the surfaces \`definition\`, \`resolution\` and \`import-precision\`. A tool that was asked none of a kind has no row there; one without a report has a \`-\` in every column. Rows and sets are never added up. The outcome of every question is in [\`${doc.skybox}.json\`](${doc.skybox}.json).`,
        ...sections,
    ].join("\n\n")}\n`;
}
