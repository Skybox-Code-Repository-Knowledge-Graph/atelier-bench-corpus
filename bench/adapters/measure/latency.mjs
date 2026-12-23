// Per-question latencies, summed up per protocol (MEASUREMENT.md, Speed).

/** The nearest-rank percentile of ascending `sorted`: the value at rank ceil(p * n). */
export const percentile = (sorted, p) => sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)];

/** Below this many questions the 95th percentile is the maximum, or close to it, and is not given. */
const P95_FROM = 20;

/** `questions` as run.mjs records them, to `{ <protocol>: { questions, calls, p50_ms, ... } }`. */
export function latencyByProtocol(questions) {
    const out = {};
    for (const protocol of [...new Set(questions.map((question) => question.protocol))].sort()) {
        const asked = questions.filter((question) => question.protocol === protocol);
        const answered = asked.filter((question) => !question.error);
        const ms = answered.map((question) => question.ms).sort((left, right) => left - right);
        out[protocol] = {
            questions: answered.length,
            calls: answered.reduce((sum, question) => sum + question.calls, 0),
            p50_ms: percentile(ms, 0.5) ?? null,
            p95_ms: ms.length < P95_FROM ? null : percentile(ms, 0.95),
            max_ms: ms.at(-1) ?? null,
            errors: asked.length - answered.length,
        };
    }
    return out;
}
