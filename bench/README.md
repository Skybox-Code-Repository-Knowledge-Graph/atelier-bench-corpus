# bench

What scores a tool against the lanes, and the rule by which a defect in a tool becomes a task.

| Path | What it is |
| --- | --- |
| [`S-PLUS-CHECKLIST.md`](S-PLUS-CHECKLIST.md) | How a lane is graded, and the freeze of 2026-12-22 |
| [`TOOL-SURFACE.md`](TOOL-SURFACE.md) | What the tools under test implement per language: the list section E is graded against |
| [`grades/`](grades/README.md) | The filled checklists, one directory per graded commit |
| `matrix.json`, `check-matrix.mjs` | Every task id and the lanes that carry it. Generated with `--write`, never edited by hand |
| `conformance/` | One small lane whose verifier report every lane's verifier must reproduce byte for byte |
| [`adapters/`](adapters/README.md) | Ask one tool the corpus's questions and write down its replies |
| [`score/`](score/README.md) | Compare the replies with the key, compare two reports, list what a tool fails today |
| [`real/`](real/README.md) | Tasks keyed by hand on pinned open-source repositories, each scored in its own column |
| [`results/`](results/README.md) | How the tools stand: a page and the outcome of every task, per scored skybox version. Made by `results/make.mjs` from one `score-tools` run |

The lanes' answer keys are in the lanes: `<lane>/bench/tasks.json`.

## Intake: from a defect to a task

A corpus that a tool already passes stops steering that tool. So a defect seen while using a scored
tool on real code comes in here, in two steps: an issue, then a task.

### 1. The issue

Whoever meets the defect files it, with the labels `intake` and `lane:<language>`. It holds:

- **Tool and version**, and how it was asked (the command or the call).
- **A minimal reproduction**: the few lines of source that show it. Code from a private repository is
  rewritten first. No name, path or text of it is copied.
- **The question**, as a task would ask it: this identifier on this line, and what is wanted of it
  (its definition, its references, its implementations).
- **What the tool returned**, unedited.
- **What the source says**: the right answer, with the line that proves it.

One defect per issue. Before filing, look for a task that already asks the same thing: the failing
lists below name every task the tool does not pass today. If one asks it, the defect is already in, and
the issue is not needed.

### 2. The task

- **It goes in the lane of that language**, on a construct the lane already has.
- **Its reason is the defect.** The `note` cites the issue number. No task is added to reach a count
  or to tick a box.
- **Its key comes from the tree.** Read the lane's source and write down the line that answers the
  question. The tool's answer is never the source of a key, not even as its opposite: that the tool is
  wrong does not say what is right.
- **It names no tool** (box B.6). The tool, its version and its answer stand in the issue and in the
  pull request.
- **It meets sections A to F of the checklist** like any other task: one needle on one line, one
  meaning per id, `notes` for a new kind, the lane README's counts, `matrix.json` regenerated.
- **The pull request shows the path to its end**: the issue, the task, and the tool's verdict on it in
  a `score-tools` run. A verdict of `PASS` means the task does not show the defect. Then the task is
  not merged as an intake.

A task stays when the tool is fixed. It then guards the fix.

### New lane code, and the freeze

Point 4 of the freeze says that no lane code is written so that a lane can carry an id. That is about
spreading ids: code added to a lane because another lane has the id. An intake starts at the other end.
The defect comes first and the id is made for it. The two fit under these limits:

- New code is the last resort. It is written only when no construct in the lane shows the defect.
- It is written in one lane, the lane of the defect's language. A sibling lane takes the new id only
  where its source already holds the construct (point 4, second sentence).
- It has a real use in the lane's application and a test that runs it (section D). A declaration that
  only the task points at is refused.

The new id opens no box in any lane (point 1), and the grade of record is not retaken.

### Failing lists

Every `score-tools` run lists, per tool and lane, the tasks the tool does not pass, each with its
verdict and the reason: folded in the job summary, and whole in the artifact as `*.failing.txt`.
`score/failing.mjs` makes the list from a score report ([`score/README.md`](score/README.md), "What a
tool fails today").

### Speed, freshness and scale

The same runs measure index time, memory, latency and whether an answer follows an edit, for skybox and
codebase-memory-mcp. The figures have files and tables of their own and never touch a verdict:
[`adapters/MEASUREMENT.md`](adapters/MEASUREMENT.md).
