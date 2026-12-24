# Grading the real sets

[`S-PLUS-CHECKLIST.md`](../S-PLUS-CHECKLIST.md) grades a lane: its code, its verifier, its place in the
matrix, the domain it shares with the other lanes. A set on a third-party repository has none of these, so
it is graded here instead (issue #278). The checklist is frozen and says nothing about real sets; this file
says nothing about lanes.

What is graded is a **language**: all the sets of `bench/real` in that language, at one commit of this
repository. One repository rarely holds every construct of a language, so its sets are judged together.

Copy the boxes, fill them in with the evidence each one asks for, and keep the copy as
`bench/grades/<commit>/real-<language>.md`. A box without its evidence is open. `<name>` is a set, `<tree>` a
directory made by `node bench/real/fetch.mjs --name <name> --out <tree>`.

## The grade words

A grade is written with the prefix, the sets it covers and the number of deliberate gaps, as in
"real-S (vue: koel; 3 gaps) at `<commit>`". Never write a bare S for a real set, and never put the two kinds
of grade in one column.

| Grade | Rule |
| --- | --- |
| real-S | Every box ticked |
| real-A | Sections 1, 2 and 4 ticked, one or two boxes of section 3 open, each named beside the grade |
| real-B | Sections 1, 2 and 4 ticked, more than two boxes of section 3 open |
| none | Anything else. A key that nobody else has read, or that a pull request can break unseen, has no grade |

**What real-S proves, and what it does not.** A real-S set shows that its keys are true of code nobody wrote for
a benchmark, that two people read each of them from the source, and that the questions reach every construct
on the language's list that the pinned repositories hold, but for the gaps counted beside the grade.
A lane at S proves things a real set cannot. Its code was written so that each hard case is there, with a
look-alike beside it, and so that a shared question has the same meaning in six languages; its source parses, installs from a lock file and runs its own tests in
CI. A real set takes what its repositories happen to hold: a construct in none of them stays unproven, however
good the grade, and a score on it cannot be compared with a score in another language. Neither grade says
anything about a tool.

## 1. The set (each set of the language)

- [ ] **1.1 The key is checked at the pinned commit on every pull request that touches it.** `real-keys`
      (`.github/workflows/real.yml`), which checks all sets, is a required check, and it passed on the last
      pull request that changed `bench/real/<name>/`.
      *Evidence:* the link to that run, and `real-keys` in the output of
      `gh api repos/{owner}/{repo}/branches/main --jq .protection.required_status_checks.contexts`.
- [ ] **1.2 The licence allows it.** The licence file at the pinned commit is the one `repos.json` names: MIT,
      BSD or Apache-2.0. The set quotes needles and hover texts and holds no other source.
      *Evidence:* the first lines of `git -C <tree> show HEAD:<licence file>`, and the files under
      `git ls-files bench/real/<name>`: the key and the coverage file, nothing else.
- [ ] **1.3 The set has at least 30 tasks and asks all five surfaces**: definition, references, implementation,
      call_hierarchy and hover.
      *Evidence:* the line `node bench/real/check.mjs --name <name>` prints, with the count per surface.
- [ ] **1.4 The notes define every kind and every count.** Each `kind` in the key, and each surface whose key
      states a count or a list, has a sentence in `notes` that lets a stranger arrive at the same number: what
      a site is, what is counted once, which files count.
      *Evidence:* the kinds, from the command below, each with its sentence quoted; the same for each surface.
- [ ] **1.5 No tool is named** in the key or in the coverage file.
      *Evidence:* `check.mjs` passes, which searches the key for the tools it knows, and a reading of both
      files for any other.

```bash
node -p 'const kinds = (v) => v && typeof v === "object" ? [...(typeof v.kind === "string" ? [v.kind] : []), ...Object.values(v).flatMap(kinds)] : []; [...new Set(kinds(JSON.parse(fs.readFileSync("bench/real/<name>/bench/tasks.json")).tasks))]'
```

## 2. The truth of the keys (each set of the language)

`check.mjs` proves that a needle is on one line and that the key can be scored. It cannot tell a right answer
from a wrong one. These boxes are read by people.

- [ ] **2.1 Every key was confirmed by a blind second reader**, who wrote no key of the set. The reader's
      copy is made with [`reader-copy.mjs`](reader-copy.mjs), and the passages to strike are chosen by somebody
      who is not the reader. The copy numbers the tasks in a random order and gives of each `surface`, `from`
      and, where it has one, `kind`; not `id`, `note` or `expect`. It gives `notes` without any sentence that
      answers a task ("the answer is the registration in app.ts"): notes state rules, and what must stay in
      them although it answers one is struck from the copy. The reader wrote down their own answers from the
      tree before they opened the key. A disagreement was settled by reading the tree, and a changed key was
      read again.
      A task that was in the tree before this profile (`0c6795a`) and was read blind with its id and the full
      `notes` stays read, unless the id or the notes give its answer away. Such a task is read again from a
      copy as above. A reading from a copy made before the script stays too, when the grader has checked that
      the copy held no `id`, `note`, `expect` or struck passage.
      *Evidence:* the reader's copy and list, one line per number with the task id, their answer and "same" or
      "differs"; for each that differs, the line of the tree that settled it; the sentences struck from
      `notes` and who chose them; the commit of the key they read. Where tasks stay read from before the
      profile, the ones that were read again, and that the other ids and `notes` were looked through for
      answers. A task added or changed after that commit
      (`git diff <that commit> HEAD -- bench/real/<name>/bench/tasks.json`, or
      `reader-copy.mjs --since <that commit>`) is on a list of its own.
- [ ] **2.2 Every `must_not_include` is a real look-alike**: something a search for the bare name would return.
      *Evidence:* each entry with its file and line, and what it has in common with the asked name.
- [ ] **2.3 No key was bent to an answer.** The tree is the only source of a key, and no tool that navigates
      code found, confirmed or changed one.
      *Evidence:* each commit that changed an `expect` after the set landed
      (`git log --oneline -- bench/real/<name>/bench/tasks.json`), with the line of the tree that it, its pull
      request or the second reader gives as the reason.

## 3. The reach of the questions (all sets of the language together)

- [ ] **3.1 Coverage.** Every construct of the language's list in [`constructs.json`](constructs.json) has a
      task, a deliberate gap with its reason, or an absence with the search that found nothing, and every set
      has its [`coverage.json`](#the-coverage-file). A task sits on a construct when
      misreading that construct gives a wrong answer to it. A gap says why no fair key can be written (the
      declaration is in a dependency, two readers can defend two answers). That nobody has written one yet is no
      reason. Gaps are at most 20% of the constructs that a tree of the language holds, and their number stands
      beside the grade.
      *Evidence:* the notes `check.mjs` prints for the language, with no set "without a coverage.json"; for each
      construct with a task, one task id, the line that carries the construct and, in a few words, what the wrong
      answer would be; each gap with "accepted" or "refused" and why, where one refused gap leaves the
      box open; each absence searched again in every tree.
- [ ] **3.2 Depth.** Over the sets together at least 95 tasks, among them 40 definition, 12 resolution, 10
      references, 5 implementation, 4 hover and 3 call_hierarchy. These are the total and the floors of D.1 in the
      checklist, for the surfaces a real set asks. All six lanes met them in their grades of record.
      *Evidence:* the first note `check.mjs` prints for the language.
- [ ] **3.3 Spread.** Over the sets together at most 25% of the tasks are asked from one directory, at most 15%
      from one file, and at most 25% are about one feature. Each set's own three figures stand beside them,
      without a limit.
      A feature is a component with the components that only it uses, a class with its subtypes, or a module (a
      composable, a store) with what only it uses. A task counts to the feature that holds the declaration it is
      answered by; for references, implementation and call_hierarchy that is the asked declaration.
      In koel `def-exposed-method` counts to the equalizer, because its answer is in `EqualizerBands.vue`.
      `def-renamed-import` does not: it is asked in `EqualizerHeader.vue` and answered in `config/audio.ts`.
      The most concentrated lanes ask 23% from one directory (typescript, 34 of 147) and 14% from one file
      (python, 19 of 137), counted at `0c6795a`.
      *Evidence:* the note with both shares that `check.mjs` prints for the language and the one it prints for
      each set, and the largest feature of the language and of each set, with the ids counted to it.
- [ ] **3.4 Tool surface.** [The table below](#tool-surface) has a row for the language, its version is that of
      `bench/adapters/lsp/servers/`, and each framework extractor it names has a task or a gap with a reason.
      The surfaces a set must ask are the five of 1.3. What the server has beyond them is listed there and
      need not be asked.
      *Evidence:* the row, the `version` in the server's file, and the task ids.
- [ ] **3.5 Look-alikes.** In each set every resolution task and at least 40% of the definition tasks exclude a
      real look-alike (2.2) by `must_not_include`. 40% is the lowest share among the nine sets at `0c6795a`
      (mybatis, 6 of 15). In the lanes it runs from 3% (go, 2 of 63) to 24% (python, 18 of 75).
      *Evidence:* the note `check.mjs` prints with both shares.

## 4. The grader

- [ ] **4.1 The grader is neither an author nor the reader.** They wrote and corrected no key of any set of the
      language, and they were not the second reader of 2.1.
      *Evidence:* who wrote the keys, from the pull requests that added or changed them, who read them, and the
      grader's own statement. The author field of a commit does not settle it.
- [ ] **4.2 The grader read at least 20 keys of their own choice against the tree**, all kinds of surface
      among them, and at least 5 in each set. The lanes were graded on 16 to 21.
      *Evidence:* the ids, each with the lines read.
- [ ] **4.3 No score was opened before the grade was posted**: no report, artifact or results table of any tool,
      and not [`KNOWN-LIMITS.md`](KNOWN-LIMITS.md). What is handed to the grader as evidence for 2.1 carries no
      line on a tool.
      *Evidence:* the grader's statement.

## The construct lists

[`constructs.json`](constructs.json) has a list for Vue, 52 constructs, and one for Java, 53. They were taken
from the documentation of the languages, page by page, and not from koel or mybatis: the Vue guide and API
reference, and the Java Language Specification for Java SE 25, with two entries from the API documentation of
`java.base` for what a string or a proxy reaches at run time. `source` is the page or section.

A construct is on a list when it lets one place in the code name something declared elsewhere, so that "where
is this declared" or "who uses it" has an answer a reader can point to. What has no such answer is left out: lifecycle
hooks, `$event`, built-in components, operators. So is what the script language does by itself in a Vue
file (a class, a renamed import): TypeScript's own list would hold it.

Frameworks are not on the lists, apart from the two libraries the Vue guide itself gives a chapter: the router
and Pinia. Components registered by a build plugin, or the routes and beans of Spring, go under `beyond` in the
coverage file, and a grade names them as asked, not as covered.

The other languages of `bench/real` have no list yet, so their sets cannot tick 3.1. A list is changed by a
pull request that gives the page of the documentation, never because a construct turned out to be hard to key.

## The coverage file

`bench/real/<name>/bench/coverage.json` is written by the author of the set. The language is the one its entry
in `repos.json` states.

```json
{
    "constructs": {
        "slot-named": { "tasks": ["def-named-slot"] },
        "css-module": { "gap": "one class, declared in two style blocks: two readers can defend either" },
        "jsx": { "absent": "git ls-files '*.tsx' '*.jsx' prints nothing" }
    },
    "beyond": {
        "an abstract class in a .ts file": ["def-abstract-method"]
    }
}
```

Each construct has exactly one of `tasks`, `gap` and `absent`. `beyond` holds the tasks about something the list does
not have. `check.mjs` reports an id that is no task of the set, a task the file does not name, a task named under
more than three constructs, and a construct that is not on the list.

Then it reads the files of a language together. A set may leave out a construct that another set asks or gives as
a gap. One that no set asks or gives as a gap must be `absent` in every set that has a file, since each tree needs its
own search. A set without the file still passes, with a note, and until every set has one the absences are not
counted as "in no tree".

## Tool surface

[`TOOL-SURFACE.md`](../TOOL-SURFACE.md) lists what the tools under test have for each lane's language. Vue and
Java are not in it, because it is the list of section E of the lane checklist: it says itself that languages without a
lane are outside that section, and `check-matrix.mjs` compares its rows with a lane's tasks and README, which these
two do not have. Their rows are here. As there, this is a list of capabilities, and no answer to a task was
read for it.

| Language | Framework extractors | Stock server | Advertised | Not advertised |
| --- | --- | --- | --- | --- |
| Vue | none | vue-language-server 3.4.4 | definition, references, hover, document_symbol | implementation, call_hierarchy, type hierarchy |
| Vue, beside it | | typescript-language-server 6.1.0 with `@vue/typescript-plugin` 3.4.4 | definition, references, implementation, call_hierarchy, hover, document_symbol | type hierarchy |
| Java | none | jdtls 1.64.0 | definition, references, implementation, call_hierarchy, hover, document_symbol, type hierarchy | |

- **Extractors:** the rows "Vue SFC" and "Java" of the table "Supported languages" in the README packed in
  `@skylence-ai/skybox@0.9.0`, whose column "Framework extractors" is empty for both. `TOOL-SURFACE.md` pins that
  version and gives the command.
- **The two Vue servers:** their replies to `initialize`, sent the client capabilities of
  `bench/adapters/lsp/client.mjs`, on 2026-12-24. No file was open and nothing else was asked.
- **jdtls:** read in its source at the tag `v1.64.0` (`InitHandler.registerCapabilities`), for a client that
  registers nothing dynamically, as that one does. The server was not started for it.
