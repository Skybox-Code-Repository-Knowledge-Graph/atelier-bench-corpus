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
A measurement that fails or runs out of time costs its file and nothing else: the scored job stays as it
is, and the table says "no measurement file" in that row, as it does for a file that cannot be read.

| Field | Meaning |
| --- | --- |
| `version` | of this format: 1 |
| `type` | `lane` or `scale` |
| `tool` | `name` and `version` |
| `commit` | the corpus commit measured, `null` outside CI |
| `runner` | `type`, `cpu`, `cpus`, `memory_bytes`, and `shared`: true on a GitHub-hosted runner |
| `lane` | `type: "lane"`: which lane |
| `repository` | `type: "scale"`: `name`, `commit` and `files` |
| `index` | one entry per index run: `seconds`, `memory`, and `error` when the tool failed. Otherwise what its reply reports: `files`, `nodes` and `left_out` (`null` where it does not say), and the `reply` itself |
| `questions` | lane only: one entry per question that reached the tool: `id`, `protocol`, `calls`, `ms`, and `error: true` when it ended in one |
| `latency` | lane only: per protocol, over the questions without an error: `questions`, `calls`, `p50_ms`, `p95_ms` (`null` under 20 questions), `max_ms`, and the number of `errors` |
| `server_memory` | lane only: memory while the questions were asked |
| `freshness` | lane only: one entry per edit, see below |

## Speed

**The index commands** are those of the scored run:

| Tool | Command | What that includes |
| --- | --- | --- |
| skybox | `skybox index <directory> --no-embed --name <name>` | the graph, without the embedding stage and so without semantic search |
| codebase-memory-mcp | `codebase-memory-mcp cli --json index_repository`, with `repo_path` and `name` on stdin | its default mode, `full`: "full indexing with semantic analysis" (its README) |

**Index time** is the wall time of that command, from its start to its exit, on a fresh copy with empty
state. A daemon that the command leaves behind is not waited for. A lane is indexed three times, each
time from nothing. The table gives the median and the range. The operating system's file cache is warm,
and anything a tool downloads once per machine was downloaded by the scored run before it.

**Latency** is the time of one question, from the adapter's first call to its last reply. A question can
take several calls, and their number is recorded. Every question of the lane is asked once, one at a
time, in the order of `tasks.json`, of one running server over stdio. There is no warm-up, since an agent
asks a question once. A question that needs no call to the tool has no latency and is left out.

p50 and p95 are nearest-rank percentiles. Under 20 questions, as under the `file` protocol of every
lane, the table gives the maximum in place of p95 and calls it `max`.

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
- **Shared pages count more than once; short spikes and swap are missed.** A page that several processes
  share counts once for each, and pages of a mapped file, such as an index, count while they are in
  memory. So the figure can be too high or too low, and it is not a bound.
- **The machine caps it.** A process cannot be resident beyond what the machine has. A scale run whose peak
  is above 80% of the machine's memory is marked: with more memory it could have used more.
- **The sampler shares the event loop** that times the questions, so a latency can include a sample.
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
| `callers` of a name | the tool's own graph query for the names of the direct callers | names that must be in the answer. A caller the edit adds must be absent before it. The list is not complete: other callers can exist, and naming more is not held against a tool |

Every edit also asks, before and after it, for something that must be found. A `deleted` edit asks for a
second function that stays, so an update that empties the index is not taken for a deletion. A
`file_added` edit asks for a function like the one it adds, which the lane already has, so a tool that
does not know the construct is `not_measurable` and not `stale`.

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

The entry also holds `update_ms`, the update command's own time from start to exit, and the `nodes` and
the `reply` it reported. The table rounds to 0.1 s. The times of codebase-memory-mcp come in steps of about
0.25 s, so two of its cells that differ by one step do not differ.

On php, codebase-memory-mcp updates two to four times faster after the `deleted` edit than after the other
four. Its reply shows a whole graph, one node smaller than before, and the second function is still found,
so the index is not emptied. Why this update is faster is not explained.

**The update path** is the index command run again. Both tools document it: "Re-running `skybox index`
updates the graph" (skybox README), "re-run `index_repository` after changing it" (codebase-memory-mcp
README). Both also document a watcher (`skybox watch`; codebase-memory-mcp's background watcher, which by
default follows git repositories only). Those poll, so their delay is mostly their interval, and they
are not measured.

## Scale

Index time and peak memory on large public repositories, each fetched at a pinned commit in CI and
never vendored here. No questions are asked and no keys exist. One index run each, so a row also shows the
processor it ran on: the two tools' runs for one repository can land on different ones.

**The two tools do not do the same work.** The commands are those under Speed: skybox leaves out its
embeddings, codebase-memory-mcp includes its semantic analysis. They also choose their files themselves.
"Tracked" is the number of files git tracks at the commit. The other counts are the tool's own, from the
reply of its index command, and "not reported" where the reply has none:

- skybox reports the file nodes and all nodes of its graph. Its reply ends with a second, lower count, which
  the table quotes beside the file nodes: "Indexed: 25116 changed" next to 29773 for next.js. skybox does not
  define that count. It does not say what it left out either.
- codebase-memory-mcp reports its nodes, and how many files and directories it left out, with a few examples
  of each. It gives no count of the files it indexed, and its count of files left out does not include
  those inside a directory it left out. The reasons its examples give are `ignored-suffix`, for example
  `.svg`, `.png` or `.woff2`, and `symlink`. The directories are for example `.git`, `vendor`, `dist` and
  `node_modules`. A general note in the reply says "Excluded by design (gitignore/.cbmignore/skip-lists)".
  A reply that lists no directory is shown as 0 directories.

A node is not the same thing in both graphs, so the counts show whether a tool skipped most of a
repository, and not which graph is the richer.

The commits are in [`measure/repositories.json`](measure/repositories.json). An index run that fails, or takes
longer than 60 minutes, is recorded with its `error` and stops nothing.
