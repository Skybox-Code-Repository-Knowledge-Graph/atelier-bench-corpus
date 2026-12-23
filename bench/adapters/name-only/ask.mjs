// How one corpus question is put to the name-only baseline, and how its lookup becomes an answer.
//
// Protocol "raw" (bench/adapters/README.md, "The name-only baseline"): the bare `from.symbol` is looked
// up once in the list of declaration lines and every match is the answer. The `from` file and line are
// not used, and `kind` only tells a declaration_merge direction question, a definition lookup, from the
// two-sided ones, which ask for an edge.

/** The surfaces and `surface:kind` pairs asked, with their protocol: the answer file's `protocol`. */
export const PROTOCOL = {
    definition: "raw",
    resolution: "raw",
    "import-precision": "raw",
    "direction:declaration_merge": "raw",
};

/** Answer one question. `lookup(name)` returns the declaration lines of a bare name. */
export function askNames(question, lookup) {
    if (!Object.hasOwn(PROTOCOL, question.surface) && !Object.hasOwn(PROTOCOL, `${question.surface}:${question.kind}`)) {
        return { status: "unsupported", detail: "the matcher takes a name and knows declaration lines only" };
    }
    const { symbol } = question.from;
    if (symbol === null) {
        return { status: "unsupported", detail: "the question has no single identifier, and the matcher is asked by name" };
    }
    if (typeof symbol !== "string") {
        return undefined;
    }
    const locations = lookup(symbol);
    return { locations, note: `${locations.length} declaration line(s) of ${symbol}` };
}
