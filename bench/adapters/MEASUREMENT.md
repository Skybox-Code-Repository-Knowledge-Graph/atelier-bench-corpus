# Measurement: speed, freshness, scale

What it costs to use a tool, measured apart from what it answers (issue #244). The code is in
[`measure/`](measure/).

A measurement is never part of `PASS`, `FAIL` or `unsupported`, and never added to an accuracy
figure. It has its own run, after the scored one, with its own copy of the lane, its own index and
its own file. The scored run records no time, so an answer file and its score stay the same bytes
whether or not anything is measured.

## Reading the figures

- **The runner is stated** with every table: its type, its processor and its memory. GitHub's hosted
  runners are shared machines whose processor differs from job to job. Their figures are marked
  *indicative*: read orders of magnitude, not a few percent.
- **No figure is a verdict.** A tool that answers fast and wrong is fast.
- **Latencies compare within one protocol only** ([README.md](README.md), Protocols). A tool that is
  asked more surfaces is asked other questions.

## The measurement file

One JSON file per tool, per lane or repository, per run: `<tool>-<lane>.measure.json` or
`scale-<tool>-<repository>.measure.json`, in the artifacts of the `score-tools` workflow.

| Field | Meaning |
| --- | --- |
| `version` | of this format: 1 |
| `type` | `lane` or `scale` |
| `tool` | `name` and `version` |
| `commit` | the corpus commit measured, `null` outside CI |
| `runner` | `type`, `cpu`, `cpus`, `memory_bytes`, and `shared`: true on a GitHub-hosted runner |
| `lane` | `type: "lane"`: which lane |
| `repository` | `type: "scale"`: `name`, `commit` and `files` |
| `index` | one entry per index run: `seconds`, `memory`; `error` when the tool failed |
| `questions` | lane only: one entry per question that reached the tool: `id`, `protocol`, `calls`, `ms`, and `error: true` when it ended in one |
| `latency` | lane only: per protocol, over the questions without an error: `questions`, `calls`, `p50_ms`, `p95_ms`, `max_ms`, and the number of `errors` |
| `server_memory` | lane only: memory while the questions were asked |
| `freshness` | lane only: one entry per edit, see below |

## Speed

**Index time** is the wall time of the tool's index command, the one the scored run uses, from its
start to its exit, on a fresh copy with empty state. A lane is indexed three times, each time from
nothing. The table gives the median and the range. The operating system's file cache is warm, and
anything a tool downloads once per machine was downloaded by the scored run before it.

**Latency** is the time of one question, from the adapter's first call to its last reply. A question can
take several calls, and their number is recorded. Every question of the lane is asked once, one at a
time, in the order of `tasks.json`, of one running server over stdio. There is no warm-up, since an agent
asks a question once. p50 and p95 are nearest-rank percentiles. A question that needs no call to the
tool has no latency and is left out.

codebase-memory-mcp is scored through its command line, one process per call. Here it is asked
through its MCP server, like skybox, with the same calls. Otherwise its latency would be the start of
a process.

## Memory

**What is measured**: the resident memory (`VmRSS`) of the tool's whole process tree, summed over its
processes, sampled every 50 ms. The peak is the largest sum. Linux only, read from `/proc`; on another
system the figure is `null`.

- **The tree** is the started process, its descendants, and every process that carries the marker
  variable the measurement sets in the tool's environment. The marker finds a daemon that has detached
  itself: it is no longer a descendant, but it has inherited the environment.
- **The launcher counts.** Both tools are installed from npm, whose command is a node process that starts
  the tool and waits for it. It is part of the tree, as it is for anyone who installs the tool that way.
- **Resident is more than allocated.** Pages of a mapped file, such as an index, count while they are in
  memory, and a page that several processes share counts once for each. The sum is an upper bound.
- **A spike between two samples** is missed by the sum. The kernel keeps each process's own high-water
  mark (`VmHWM`), so for a process that started during the measurement the peak is never below that.

`memory` holds `peak_bytes` and `processes`, the most that were alive in one sample.

## Freshness

Does an answer follow an edit, after the update path the tool documents, and how soon?

**The edits** are in [`measure/edits/`](measure/edits/), one file per lane, and are made on the tool's copy,
never in the lane. Each lane has five kinds: a function moved to another line, renamed, deleted, given
a new caller, and a file added. An edit replaces exact text that occurs once, or creates a file. The
edited lane need not build: the caller of a deleted function stays where it was, as it does halfway
through a change.

**The keys** are written by hand from the edit, for the state before and the state after. No tool's
answer is a source for them. There are two questions:

| Question | Asked as | Key |
| --- | --- | --- |
| `definition` of a name | the adapter's own `raw` lookup | the exact set of places, by file and line. Empty when the name must be gone |
| `callers` of a name | the tool's own graph query for the names of the direct callers | names that must be in the answer. A caller the edit adds must be absent before it |

**The protocol**, for every edit on its own, from nothing:

1. Copy the lane, index it, start the server.
2. Ask the edit's questions. If an answer is not the key of the state before, the tool does not know
   the construct, and no later answer could show the edit: `not_measurable`. This is not a failure to
   follow an edit. The accuracy tables say what a tool does not know.
3. Wait two seconds, so that a tool that compares modification times by the second can see the edit.
   Make the edit. The clock starts.
4. Run the update path, with the server still running.
5. Ask again, every 250 ms, until every answer is the key of the state after: `reflected`, with the time
   since the edit. If that has not happened ten seconds after the update path ended: `stale`, with the
   last answers.

A call that fails is an `error`, never `stale`.

**The update path** is the index command run again. Both tools document it: "Re-running `skybox index`
updates the graph" (skybox README), "re-run `index_repository` after changing it" (codebase-memory-mcp
README). Both also document a watcher (`skybox watch`; codebase-memory-mcp's background watcher, which by
default follows git repositories only). Those poll, so their delay is mostly their interval, and they
are not measured.

## Scale

Index time and peak memory on large public repositories, each fetched at a pinned commit in CI and
never vendored here. No questions are asked and no keys exist. One index run each. `files` is the number
of files git tracks at that commit; a tool may index fewer.

The commits are in [`measure/repositories.json`](measure/repositories.json). An index run that fails, or takes
longer than 60 minutes, is recorded with its `error` and stops nothing.
