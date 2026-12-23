`f0198a7/<lane>.md` are the six filled copies of `bench/S-PLUS-CHECKLIST.md` from the grade of every lane at `f0198a7` (issue #223): the graders' board copies (`grade-<lane>`) with local home paths redacted to `~/`, nothing else changed.
They record the tree as it was at `f0198a7`, not the current one: later commits close some of the gaps they list, so re-grade before quoting a box.

`c2a0315/<lane>.md` are the six filled copies for the freeze commit `c2a0315` (issue #223; section "Freeze" of the checklist): the grade of record.
Some boxes were read at an earlier commit (`4e7301a`, `3307709` or `c4aef93`). The head of each copy says which, and why the grade holds at `c2a0315`.
CI on `c2a0315` itself passed: corpus run 51203325299 (six lane jobs and the matrix job) and score run 51203325314.
Every lane grades S: A and B ticked, C spot-checked. No lane is S+.

| Lane | A | B | C (tasks read) | D | E | F | Grade | Ticked only under a ruling | Open |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| php | 8/8 | 6/6 | 7/7 (20) | 1/3 | 5/5 | 5/5 | S | A.5, A.8, B.1, B.5, E.1, E.5 | D.2, D.3 |
| rust | 8/8 | 6/6 | 7/7 (20) | 2/3 | 5/5 | 4/5 | S | A.2, A.5, A.8, B.1, B.5, D.3, E.1, E.2, E.5 | D.2, F.5 |
| typescript | 8/8 | 6/6 | 7/7 (21) | 1/3 | 5/5 | 5/5 | S | A.2, A.5, A.8, B.1, B.5, E.1, E.2 | D.2, D.3 |
| javascript | 8/8 | 6/6 | 7/7 (16) | 1/3 | 5/5 | 5/5 | S | A.2, A.5, A.8, B.1, B.5, E.1, E.2 | D.2, D.3 |
| python | 8/8 | 6/6 | 7/7 (20) | 2/3 | 5/5 | 5/5 | S | A.2, A.5, A.8, B.1, B.5, D.3, E.1, E.2, E.5 | D.2 |
| go | 8/8 | 6/6 | 7/7 (20) | 2/3 | 5/5 | 4/5 | S | A.2, A.5, A.8, B.1, B.5, D.3, E.1, E.2, E.5 | D.2, F.5 |

Section E as a whole is scoped by ruling R1 (`bench/TOOL-SURFACE.md`). The rulings are comments on issue #223; each copy names the one behind a box.

Open boxes:

- **D.2** is open in all six lanes, as decided (D1): each lane README lists one-lane ids that a sibling lane could ask too.
- **D.3** is unsure in php, typescript and javascript: the use site was not read for every one-lane id.
- **F.5** is open in go: `core/workshop/spool_others.go` builds on neither linux nor macOS, and CI never compiles the two darwin files. It is unsure in rust: no committed check lists every file and CI publishes no coverage.
