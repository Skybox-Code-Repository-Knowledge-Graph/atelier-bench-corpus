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

`32cb8b5/real-<language>.md` are the two filled copies of `bench/real/GRADING.md` for the real sets of Vue and Java at `32cb8b5` (issue #278), the first grades by that profile.
They grade keys and say nothing about a tool. The profile has four sections where the checklist has six, so the two kinds of grade share no column and no table, and a real-S is never written as S.
A real set takes what its repositories hold: ten constructs of the Vue list and eight of the Java list are in no tree and stay unproven. The gaps beside each grade are constructs that a tree holds and for which no fair key can be written.
The seven other real repositories have no grade.

| Language | Sets (tasks) | 1 | 2 | 3 | 4 (keys read) | Grade | Ticked only under a ruling | Open |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| vue | koel (85), soybean-admin (40) | 5/5 | 3/3 | 5/5 | 3/3 (24) | real-S (vue: koel, soybean-admin; 5 gaps) | 4.3 | none |
| java | mybatis (96), petclinic (37) | 5/5 | 3/3 | 5/5 | 3/3 (25) | real-S (java: mybatis, petclinic; 4 gaps) | 4.3 | none |

Box 4.3 is ticked under a ruling that is not on the issue. Before the grades were posted the grader had read `bench/real/README.md`, whose known limits name tasks that a language server fails, and one reader's report that quoted totals. Each copy says what was seen and when. A reader who does not accept the ruling reads both grades as none.

What the copies find and no box holds open:

- **2.1**: no author made a reader's copy, as the box asks. A first reader and the coordinator made them, and the grader checked them.
- **2.2**: five exclusions of soybean-admin are sibling names one word apart, which only a search that is not exact returns.
- **3.1**: soybean-admin gives `plugin` as absent and calls `app.use` three times with plugins of libraries. Read as a gap, Vue has 6 of 43.
- **3.5**: mybatis stands one task above the floor, 19 of 47 definition tasks (40.4%).

After these grades, and for their findings (issue #287), the known limits moved to [`KNOWN-LIMITS.md`](../real/KNOWN-LIMITS.md), box 2.1 got a script for the reader's copy and speaks of a task, and coverage files, notes and exclusions of soybean-admin, petclinic and mybatis were changed, none of which was read blind or graded, so the grades stay those of `32cb8b5`.
