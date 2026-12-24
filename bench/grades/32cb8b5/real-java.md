# Real-set grading profile (filled): Java

Language: `java`  ·  Sets: mybatis (96 tasks), petclinic (37)  ·  Commit: `32cb8b5` (32cb8b513299aeaa148721e7f302d510730bf62d)  ·  Graded by: a fresh grader (Claude Fable 5.2)  ·  Date: `2026-12-24T11:05:23Z`

Read-only grade by the wording of `bench/real/GRADING.md`. Most of it was read at `ad3cb71`. It holds at `32cb8b5`: `git diff ad3cb71 32cb8b5 --stat` names two files, the keys of the two Vue sets, and nothing of mybatis or petclinic. `check.mjs` and the required checks were run again at `32cb8b5`. The boxes are copied word for word; three links in them point back into the profile, since they would lead nowhere from here.

The trees are those of `bench/real/repos.json`: mybatis at `73a0c5d4d403efe0875c824a18717037966309ad`, petclinic at `3be767b4d6ebde5e331302c546d31a3e6884737c`. "Run" is a command I ran and whose output I saw, "read" is a line I read in a tree, and "from the record" is what I take from the readers' reports and the coordination record of the project, which is not public and which I could not run.

---

## 1. The set (each set of the language)

- [x] **1.1 The key is checked at the pinned commit on every pull request that touches it.** `real-keys`
      (`.github/workflows/real.yml`), which checks all sets, is a required check, and it passed on the last
      pull request that changed `bench/real/<name>/`.
      *Evidence:* the link to that run, and `real-keys` in the output of
      `gh api repos/{owner}/{repo}/branches/main --jq .protection.required_status_checks.contexts`.
  - Run 2026-12-24T11:05:23Z: `gh api repos/{owner}/{repo}/branches/main --jq .protection.required_status_checks.contexts` prints `["php","rust","typescript","javascript","python","go","matrix","real-keys"]`.
  - The last pull request that changed `bench/real/mybatis/` is #280; its `real-keys` run passed: https://github.com/Skybox-Code-Repository-Knowledge-Graph/atelier-bench-corpus/actions/runs/51562884146/job/159362203985
  - The last that changed `bench/real/petclinic/` is #281; its `real-keys` run passed: https://github.com/Skybox-Code-Repository-Knowledge-Graph/atelier-bench-corpus/actions/runs/51564028044/job/159365998518
  - `real-keys` became a required check on 2026-12-24, after both runs and during this grading: a first look at 10:35Z did not list it, the next at 10:36Z did. #285, the pull request between `ad3cb71` and `32cb8b5`, changed neither set; its `real-keys` run checked all sets and passed (https://github.com/Skybox-Code-Repository-Knowledge-Graph/atelier-bench-corpus/actions/runs/51568732415/job/159381849483).
- [x] **1.2 The licence allows it.** The licence file at the pinned commit is the one `repos.json` names: MIT,
      BSD or Apache-2.0. The set quotes needles and hover texts and holds no other source.
      *Evidence:* the first lines of `git -C <tree> show HEAD:<licence file>`, and the files under
      `git ls-files bench/real/<name>`: the key and the coverage file, nothing else.
  - mybatis: `repos.json` names Apache-2.0 and `LICENSE`; `git show HEAD:LICENSE` at `73a0c5d` begins "Apache License", "Version 2.0, January 2004", "https://www.apache.org/licenses/".
  - petclinic: `repos.json` names Apache-2.0 and `LICENSE.txt`; `git show HEAD:LICENSE.txt` at `3be767b` begins, after an empty line, "Apache License", "Version 2.0, January 2004", "https://www.apache.org/licenses/".
  - `git ls-files bench/real/mybatis bench/real/petclinic`: `bench/real/mybatis/bench/coverage.json`, `bench/real/mybatis/bench/tasks.json`, `bench/real/petclinic/bench/coverage.json`, `bench/real/petclinic/bench/tasks.json`. Both kinds are JSON and hold needles, hover texts, notes and the searches of the coverage file.
- [x] **1.3 The set has at least 30 tasks and asks all five surfaces**: definition, references, implementation,
      call_hierarchy and hover.
      *Evidence:* the line `node bench/real/check.mjs --name <name>` prints, with the count per surface.
  - `mybatis: all scorable, 96 tasks (definition 47, resolution 16, references 12, implementation 11, multi-parent 1, call_hierarchy 5, hover 4)`
  - `petclinic: all scorable, 37 tasks (definition 16, references 9, implementation 1, multi-parent 1, call_hierarchy 5, hover 5)`
  - Run at `32cb8b5` with `--root` on trees at the pinned commits; both exit 0. petclinic asks implementation once.
- [x] **1.4 The notes define every kind and every count.** Each `kind` in the key, and each surface whose key
      states a count or a list, has a sentence in `notes` that lets a stranger arrive at the same number: what
      a site is, what is counted once, which files count.
      *Evidence:* the kinds, from the command below, each with its sentence quoted; the same for each surface.
  - The command prints `[ 'string_key' ]` for mybatis and `[ 'view_name', 'route_url', 'entity_name' ]` for petclinic.
  - mybatis, `string_key`: "Kind string_key: a string that MyBatis or JUnit resolves to a Java method, in the method element of a provider annotation or of @Signature and in @MethodSource. The answer is the method of the class or interface named beside it (for @Signature the interface method, not an override of it), or, where no class is named, the method of the test class itself."
  - mybatis, references: "references tasks: a site is a line. exact_count is the number of lines that name the asked symbol (from.symbol) and resolve to the declaration on the from line, each line counted once however often it names the symbol; known_sites and repeated_sites together list every one of them". What counts and where: "Counted: calls, method references (Type::method), import lines, type positions and type arguments, casts, instanceof, class literals, new expressions (here a site of the class, whichever constructor they call), and extends and implements clauses, in src/main/java and src/test/java."
  - mybatis, implementation: "implementation tasks: exact_count counts the concrete classes, test classes included, that implement the interface directly, through a superclass or through another interface, each at the line that holds the class name; a nested class counts like any other, and an anonymous class counts at the line of its new expression."
  - mybatis, multi-parent: "multi-parent tasks: implementations lists the direct parents of the from declaration, one level up, and exact_count is extends_count plus implements_count."
  - mybatis and petclinic, call_hierarchy (lists): "call_hierarchy tasks: outgoing_includes names callee declarations and incoming_includes names call sites, both part of the answer and never all of it."
  - petclinic, `route_url`: "Route strings, kind route_url: from.symbol is the path as it is written in the string, in a mapping annotation, in a test that sends the request or behind redirect: in the string a handler returns, and the answer is the line that names the handler method, not the annotation above it."
  - petclinic, `view_name`: "View names, kind view_name: from.symbol is the name in the string that a handler returns, and the answer is the first line of the template src/main/resources/templates/<name>.html."
  - petclinic, `entity_name`: "Entity names, kind entity_name: from.symbol is the name of an entity in the string of a query annotation, and the answer is the line that declares the entity class; no entity here states a name other than that of its class."
  - petclinic, references: the same sentence on `exact_count` as mybatis, with "Counted: calls, those that set up or verify a mock included, import lines, type positions, class literals, new expressions (they name the class), and extends clauses, in src/main/java and src/test/java."
  - petclinic, implementation: "implementation tasks: exact_count counts the classes that extend the asked class, directly or through another class, test classes included, each at the line that holds the class name." Multi-parent: "multi-parent tasks: implementations lists the direct parents of the from declaration that the tree declares, one level up, and exact_count is extends_count plus implements_count."
- [x] **1.5 No tool is named** in the key or in the coverage file.
      *Evidence:* `check.mjs` passes, which searches the key for the tools it knows, and a reading of both
      files for any other.
  - `check.mjs` exits 0 for both sets (1.3).
  - Read, with a search of all four files for the names of code-navigation tools, language servers, editors and assistants (among them skybox, serena, sourcegraph, ctags, tree-sitter, mcp, lsp, "language server", jdtls, eclipse, intellij, vscode, copilot, cursor, and the six servers of the lanes): no tool. "cursor" hits 13 times, each the Java type `Cursor` of mybatis or a task id that holds the word. `grep` is named in the searches that task notes and coverage files report (mybatis 12 and 7 times, petclinic 9 and 31); that is the plain text search the profile asks for, and no tool under test.

```bash
node -p 'const kinds = (v) => v && typeof v === "object" ? [...(typeof v.kind === "string" ? [v.kind] : []), ...Object.values(v).flatMap(kinds)] : []; [...new Set(kinds(JSON.parse(fs.readFileSync("bench/real/<name>/bench/tasks.json")).tasks))]'
```

## 2. The truth of the keys (each set of the language)

`check.mjs` proves that a needle is on one line and that the key can be scored. It cannot tell a right answer
from a wrong one. These boxes are read by people.

- [x] **2.1 Every key was confirmed by a blind second reader**, who wrote no key of the set. The author makes the
      reader's copy. It numbers the tasks and gives of each `surface`, `from` and, where it has one, `kind`; not
      `id`, `note` or `expect`. It gives `notes` without any sentence that answers a task ("the answer is the
      registration in app.ts"): notes state rules, and what must stay in them although it answers one is
      struck from the copy. The reader wrote down their own answers from the tree before they opened the key. A
      disagreement was settled by reading the tree, and a changed key was read again.
      A set that was in the tree before this profile (`0c6795a`) and was read blind with ids and full `notes` stays
      read, except the tasks whose id or notes give the answer away. Those are read again from a copy as above.
      *Evidence:* the reader's copy and list, one line per number with the task id, their answer and "same" or
      "differs"; for each that differs, the line of the tree that settled it; the sentences struck from
      `notes`; the commit of the key they read. For an older set, the tasks that were read again, and that the
      other ids and `notes` were looked through for answers. A task added or changed after that commit
      (`git diff <that commit> HEAD -- bench/real/<name>/bench/tasks.json`) is on a list of its own.
  - **Who read.** Five readers, each a separate session that wrote no key (from the record). A read the 39 tasks mybatis had at `4b14f1f`. B read the 34 tasks added next at `ae2feab` and the 35 of petclinic at `06f79af`, then 22 more of mybatis at `f8f411c` and 2 of petclinic at `05a666d` (part 3). D read round two: the tasks whose id or notes gave the answer away, 28 of mybatis at `218d0cc` and 6 of petclinic at `6fbc718`. F read the other 31 of petclinic (round four). G read the 24 mybatis tasks that had only been read with ids and were added after `0c6795a` (round five). The letters are the same in `real-vue.md`; C and E read Vue only.
  - **Run by me:** every answer of every round compared with the key at `32cb8b5`, by a script that resolves each needle of the key in the tree. All 96 tasks of mybatis and all 37 of petclinic have a blind answer that is the key as it stands. The lists are under [Readings](#readings-21), one line per number.
  - **The copies** are not repeated here. Each is the key at the named commit cut to `surface`, `from` and `kind`, in the order of the numbers of its list, with the notes as its heading says. Run: no task object of a numbered copy has another field, and none of the struck passages stands in a copy of round two, four or five. The struck passages are under [Struck from the notes](#struck-from-the-notes-21).
  - **Differs, 1:** mybatis resolution-xpath-parser-constructor in round two. The reader gave the keyed constructor, XPathParser.java:125, and the class line :47 as a second answer. Settled by the tree: XMLMapperBuilder.java:90 passes an `InputStream` first, and of the four constructors with four parameters only :125 takes one. The class declares its constructors, so the name in the `new` expression means the one the arguments pick. The key did not change; the notes now say what a class name in a new expression means for each kind of task.
  - **By reading:** two callee lists of reader A name the methods without lines (hierarchy-query-from-database, hierarchy-load-pair-load); I matched each name to the keyed line. The hover answers of the rounds with ids name the declaration and do not quote the text; for each the keyed text is in the comment above that declaration.
  - **The older set.** mybatis was in the tree at `0c6795a`, petclinic was not. For mybatis the ids and notes of all tasks were looked through for answers (from the record: 71 of the 251 tasks the four sets had then were marked, 28 by their id and 55 by the notes), and its 28 marked tasks are round two. After round five, 27 tasks of mybatis rest on a reading with ids and full notes, all of them in the tree at `0c6795a`, and 17 on a numbered copy with full notes (part 3); the other 52 were read from a numbered copy without ids and with struck notes. All 37 tasks of petclinic were read from such copies: 6 in round two, 31 in round four.
  - **Changed after the commit that was read** (the list of its own): none is left. mybatis resolution-parameter-beside-method changed its exclusion after `f8f411c` and is number 4 of round two at `218d0cc`; impl-set-owner was added after `218d0cc` and is number 28 of round two. Four tasks of petclinic gained an exclusion after `06f79af` (def-injected-query-method, def-mocked-paged-find-all, def-method-named-like-variable, def-route-get-not-post) and were read again in round two or four. `git diff` of every commit a reader read against `32cb8b5` shows no other task with a changed `from` or `expect`.
  - **Not as the box says:** "The author makes the reader's copy." No author made one. A first reader of the Vue sets made the copies of round two and judged what gave an answer away; the coordinator made those of rounds four and five by script. I checked the copies instead (above). Finding 2.
  - **From the record, not run:** that each reader answered before opening the key. Their working directories held the pinned trees and the copies, no key. Rounds four and five were each answered within about three minutes by the timestamps of the record.
- [x] **2.2 Every `must_not_include` is a real look-alike**: something a search for the bare name would return.
      *Evidence:* each entry with its file and line, and what it has in common with the asked name.
  - Run: every entry located in the tree by script, then read. mybatis has 45 entries on 36 tasks, petclinic 10 on 9. The table is under [Look-alikes](#look-alikes-22).
  - All 45 of mybatis are a member or a class of the asked name elsewhere. Of the 10 of petclinic, 4 carry the asked name, 3 belong to route questions (the handler of the same path for the other HTTP method, a handler of the same name, the same path as a class prefix) and 3 to call questions, where they carry the name of a callee and not of the asked method. A search for the path, or for the callee, returns each.
- [x] **2.3 No key was bent to an answer.** The tree is the only source of a key, and no tool that navigates
      code found, confirmed or changed one.
      *Evidence:* each commit that changed an `expect` after the set landed
      (`git log --oneline -- bench/real/<name>/bench/tasks.json`), with the line of the tree that it, its pull
      request or the second reader gives as the reason.
  - mybatis, `git log --oneline -- bench/real/mybatis/bench/tasks.json`: `e5dcc3a` (#272, the set lands with 39 tasks), `32db2ce` (#280). Run: the 39 tasks are equal as JSON in both commits, so #280 added 57 tasks and changed no `expect`.
  - petclinic: `4ad9feb` (#281, the set lands). No later commit.
  - So no commit changed an `expect` after either set landed. Inside the pull requests, before the tasks landed, exclusions were added to five keys that a reader had seen (2.1, changed after the commit that was read), each naming a line of the tree: FifoCache.java:32 for resolution-parameter-beside-method, and for petclinic PetTypeFormatter.java:53, VetRepository.java:46, OwnerControllerTests.java:99 and OwnerController.java:155.
  - That no tool that navigates code found, confirmed or changed a key is the statement of both keys ("Every key was made with plain reads and whole-word text search; no code-navigation tool found or confirmed one") and of the pull requests. From the record, not run. The readers of 2.1 and I used plain reads and text search.

## 3. The reach of the questions (all sets of the language together)

- [x] **3.1 Coverage.** Every construct of the language's list in [`constructs.json`](../../real/constructs.json) has a
      task, a deliberate gap with its reason, or an absence with the search that found nothing, and every set
      has its [`coverage.json`](../../real/GRADING.md#the-coverage-file). A task sits on a construct when
      misreading that construct gives a wrong answer to it. A gap says why no fair key can be written (the
      declaration is in a dependency, two readers can defend two answers). That nobody has written one yet is no
      reason. Gaps are at most 20% of the constructs that a tree of the language holds, and their number stands
      beside the grade.
      *Evidence:* the notes `check.mjs` prints for the language, with no set "without a coverage.json"; for each
      construct with a task, one task id, the line that carries the construct and, in a few words, what the wrong
      answer would be; each gap with "accepted" or "refused" and why, where one refused gap leaves the
      box open; each absence searched again in every tree.
  - The notes of `check.mjs` for the language, at `32cb8b5`, with no set "without a coverage.json":

    ```
    language java
    note: 2 set(s) together: 133 tasks (definition 63, resolution 16, references 21, implementation 12, multi-parent 2, call_hierarchy 10, hover 9)
    note: most tasks in one directory: 21 of 133 (15.8%) from petclinic/src/main/java/org/springframework/samples/petclinic/owner; in one file: 6 of 133 (4.5%) from mybatis/src/main/java/org/apache/ibatis/executor/BaseExecutor.java
    note: 41 of 53 constructs asked
    note: deliberate gaps, 4 of 45 (8.9%) of the constructs a tree holds: 4 (annotation-single-element, import-static-on-demand, local-var, proxy-handler)
    note: in no tree: 8 (hidden-member, interface-constant, sealed-type, import-on-demand, import-module, module-directive, module-service, record-pattern)
    ```

  - Constructs with a task, 41: the table under [Constructs](#constructs-31). Every row is a task of mybatis; petclinic has tasks on five of the constructs and none that mybatis lacks.
  - Gaps, 4 of the 45 constructs a tree holds (8.9%), all accepted:
    - **annotation-single-element** (mybatis; petclinic declares no annotation type): accepted. mybatis declares 44 elements `value()`, and a use such as `@Param("id")` holds no name for the element. A task is asked at a symbol of the from line, and here there is none; at the string, two readers can defend the element or what the string names.
    - **import-static-on-demand** (petclinic; in no line of mybatis): accepted. The two trees hold two imports that end in `.*`, OwnerControllerTests.java:56 and VetControllerTests.java:39, both of `MockMvcResultMatchers`, a library.
    - **local-var** (mybatis; petclinic does not name it): accepted. Each tree has one `var`: mybatis OracleTestContainer.java:39, an `OracleContainer` of a dependency, and petclinic I18nPropertiesSyncTest.java:99, a reader of the JDK. In both the members called are declared outside the tree.
    - **proxy-handler** (mybatis; in no line of petclinic): accepted. Eight lines call `Proxy.newProxyInstance` (MapperProxyFactory.java:47 and seven more). At a call on a proxy the static answer is the interface method and the handler is chosen at run time: two readers can defend two answers. impl-invocation-handler asks for the handler classes without the proxy.
  - In no tree, 8, each searched again in both trees (`git grep -nE` over `*.java`; 1,396 files in mybatis, 50 in petclinic):
    - hidden-member: a script that, for each class with a superclass in the tree, compares the fields and static methods of the two files by name. petclinic: 8 pairs of classes, no name in common. mybatis: 284 pairs, 51 names in common; 42 are private in the superclass (`serialVersionUID`, `log` and the like), and the other 9 are locals (BatchExecutor.java:55) or the constants `FINALIZE_METHOD` and `WRITE_REPLACE_METHOD` of the two proxy factories, which stand in the class around a nested subclass. That is shadowing, and resolution-outer-constant-write-replace asks it. The script reads files with regular expressions, so it is a rougher search than a parser.
    - interface-constant: a script that lists the fields of every interface and searches each name as a whole word. petclinic: its three interfaces hold no field. mybatis: nine constants in four interfaces. `NO_RESULT_HANDLER` has 22 uses outside its file, each written `Executor.NO_RESULT_HANDLER`; the other eight are used in their own file only. No class reads one by inheriting it.
    - sealed-type: `sealed|permits|non-sealed`: 0 and 0.
    - import-on-demand: `^[[:space:]]*import[[:space:]]+(static[[:space:]]+)?[A-Za-z0-9_.]+[.][*][[:space:]]*;`: mybatis 0; petclinic 2, both static (the gap above).
    - import-module: `^[[:space:]]*import[[:space:]]+module`: 0 and 0.
    - module-directive: `git ls-files` holds no `module-info.java` in either tree.
    - module-service: no `module-info.java` and no path with `META-INF/services` in either tree.
    - record-pattern: `(instanceof|case)[[:space:]]+[A-Z][A-Za-z0-9_.]*(<[^>]*>)?[[:space:]]*[(]`: 0 and 0. mybatis declares 11 records, petclinic none.
  - Asked and not covered, since the lists leave frameworks out (`beyond`): in petclinic the routes, view names, beans and binder methods of Spring, repositories that no class implements, entity names inside query strings; in mybatis Javadoc, builder chains and plain methods.
- [x] **3.2 Depth.** Over the sets together at least 95 tasks, among them 40 definition, 12 resolution, 10
      references, 5 implementation, 4 hover and 3 call_hierarchy. These are the total and the floors of D.1 in the
      checklist, for the surfaces a real set asks. All six lanes met them in their grades of record.
      *Evidence:* the first note `check.mjs` prints for the language.
  - `note: 2 set(s) together: 133 tasks (definition 63, resolution 16, references 21, implementation 12, multi-parent 2, call_hierarchy 10, hover 9)`
  - Against the floors: 133 of 95 tasks, definition 63 of 40, resolution 16 of 12, references 21 of 10, implementation 12 of 5, hover 9 of 4, call_hierarchy 10 of 3. All 16 resolution tasks are of mybatis.
- [x] **3.3 Spread.** Over the sets together at most 25% of the tasks are asked from one directory, at most 15%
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
  - Language: `note: most tasks in one directory: 21 of 133 (15.8%) from petclinic/src/main/java/org/springframework/samples/petclinic/owner; in one file: 6 of 133 (4.5%) from mybatis/src/main/java/org/apache/ibatis/executor/BaseExecutor.java`
  - mybatis: `note: most tasks in one directory: 9 of 96 (9.4%) from src/main/java/org/apache/ibatis/executor; in one file: 6 of 96 (6.3%) from src/main/java/org/apache/ibatis/executor/BaseExecutor.java`
  - petclinic: `note: most tasks in one directory: 21 of 37 (56.8%) from src/main/java/org/springframework/samples/petclinic/owner; in one file: 5 of 37 (13.5%) from src/main/java/org/springframework/samples/petclinic/owner/PetController.java` This is a figure of the set, which has no limit; petclinic has 50 Java files.
  - Largest feature of the language and of petclinic: BaseEntity with its subtypes (NamedEntity, Person, Owner, Pet, PetType, Visit, Vet, Specialty), 11 tasks, 8.3% of 133 and 29.7% of 37: def-inherited-id-on-owner, def-entity-in-query-string, refs-get-pet-by-id, refs-get-pet-by-name, refs-is-new, refs-pet-add-visit, refs-set-last-name, impl-person, parents-vet, hierarchy-incoming-specialties-internal, hover-get-pet-ignore-new. Counted by the declaration that answers, or for references, implementation, multi-parent and call_hierarchy by the asked one.
  - Largest feature of mybatis: the interface Executor with the classes that implement it, 9 of 96 (9.4%): def-query-six-argument-overload, def-delegate-query-interface, def-interface-constant, refs-flush-statements-with-flag, refs-executor-create-cache-key, impl-executor, impl-do-query-cursor, hierarchy-query-from-database, resolution-nested-field-local-cache.
- [x] **3.4 Tool surface.** [The table below](../../real/GRADING.md#tool-surface) has a row for the language, its version is that of
      `bench/adapters/lsp/servers/`, and each framework extractor it names has a task or a gap with a reason.
      The surfaces a set must ask are the five of 1.3. What the server has beyond them is listed there and
      need not be asked.
      *Evidence:* the row, the `version` in the server's file, and the task ids.
  - The row: "Java | none | jdtls 1.64.0 | definition, references, implementation, call_hierarchy, hover, document_symbol, type hierarchy | ".
  - `bench/adapters/lsp/servers/jdtls.json`: `"version": "1.64.0"`.
  - The table names no framework extractor for Java, so no task id is owed. The five surfaces of 1.3 are asked by both sets.
- [x] **3.5 Look-alikes.** In each set every resolution task and at least 40% of the definition tasks exclude a
      real look-alike (2.2) by `must_not_include`. 40% is the lowest share among the nine sets at `0c6795a`
      (mybatis, 6 of 15). In the lanes it runs from 3% (go, 2 of 63) to 24% (python, 18 of 75).
      *Evidence:* the note `check.mjs` prints with both shares.
  - mybatis: `note: a look-alike is excluded by definition 19 of 47 (40.4%) and resolution 16 of 16 (100.0%)`
  - petclinic: `note: a look-alike is excluded by definition 7 of 16 (43.8%) and resolution 0 of 0`
  - mybatis is one definition task above the floor: 40% of 47 is 18.8. petclinic has no resolution task, so that half of the box holds for it with nothing to show. Finding 5.

## 4. The grader

- [x] **4.1 The grader is neither an author nor the reader.** They wrote and corrected no key of any set of the
      language, and they were not the second reader of 2.1.
      *Evidence:* who wrote the keys, from the pull requests that added or changed them, who read them, and the
      grader's own statement. The author field of a commit does not settle it.
  - Who wrote the keys, from the pull requests: mybatis #272 (39 tasks) and #280 (57 more), petclinic #281 (37). Each was written by its own session, which had no other part in this (from the record; every commit has the same author field and a co-author line of the model, which settles nothing, as the box says).
  - Who read them: the readers A, B, D, F and G of 2.1.
  - My statement: I am a session that began with this grading. I wrote and corrected no key of mybatis or of petclinic and was no reader of 2.1. No key of the two sets changed during the grading.
- [x] **4.2 The grader read at least 20 keys of their own choice against the tree**, all kinds of surface
      among them, and at least 5 in each set. The lanes were graded on 16 to 21.
      *Evidence:* the ids, each with the lines read.
  - 25 keys counted, 13 of mybatis and 12 of petclinic, chosen by me and read in the tree before I opened any reader's answer to them: definition 9, resolution 2, references 3, implementation 4, multi-parent 2, call_hierarchy 3, hover 2. A 26th, refs-executor-create-cache-key of mybatis, was read and is not counted (4.3). All 26 agree with the key. The ids and the lines are under [Keys read by the grader](#keys-read-by-the-grader-42).
- [x] **4.3 No score was opened before the grade was posted**: no report, artifact or results table of any tool.
      *Evidence:* the grader's statement.
  - **Ticked under a ruling, and open by the letter.** Two things reached me before this grade was posted. Both came with the task and neither was looked for.
  - At 10:30:51Z I read `bench/real/README.md`, the description of the directory I was grading. Its "Known limit" paragraphs name, by id or by symbol, tasks that a language server fails: three of mybatis (refs-executor-create-cache-key, impl-sql-session and the method reference of def-method-reference-nullable-on-foreach) and four of koel. I chose the keys of 4.2 after that. One of them, refs-executor-create-cache-key, is named there; it is listed in 4.2 and not counted.
  - At 10:36:27Z, after my list of 4.2 was posted (10:35:04Z), I read reader A's report for box 2.1. It quotes how many tasks of the two older sets tools passed. From then on I struck every line that names a tool from a report before reading it.
  - No judgement in this file leans on either: every box is evidenced by the tree, the keys and the readers' answers.
  - The ruling of the coordinator (2026-12-24T10:37:11Z, on the project's record and not on the issue): the box is ticked, the grade file says all of it, and a reader who does not accept the ruling should read the grade as none. Finding 1.

---

## Grade

Section 1: 5 of 5. Section 2: 3 of 3. Section 3: 5 of 5. Section 4: 3 of 3, with 25 keys read. Every box is ticked: **real-S (java: mybatis, petclinic; 4 gaps) at `32cb8b5`**, by the table of grade words.

Ticked only under a ruling: 4.3. A reader who does not accept that ruling should read this grade as none.

The grade says what the profile says a real-S says, and no more. Eight constructs of the Java list are in neither tree and stay unproven. The frameworks under `beyond`, Spring first among them, are asked, not covered. It says nothing about a tool, and it does not stand in one column with a lane grade.

## Findings

By severity. None of them opens a box by the letter of the profile; 1 is where a stricter reader would.

1. **4.3 cannot be kept by a grader who reads the directory they grade** (profile; medium). `bench/real/README.md` names by id seven tasks that a server fails, and a reader's report in the trail of 2.1 quoted totals. Either those paragraphs move to a file the profile tells the grader not to open, or 4.3 says that a known limit named in the README is no score.
2. **No copy was made by an author** (2.1; medium). The box says the author makes the reader's copy. A first reader made those of round two, the coordinator those of the later rounds. The copies are clean, which I checked, but the rule and the practice differ: one of them should change.
3. **The older-set sentence of 2.1 speaks of sets, the practice went by tasks** (profile; low). 24 tasks of mybatis were added after `0c6795a` and first read with ids and full notes. By the letter they stayed read; round five read them again from clean copies, so nothing rests on the letter now. The sentence should say "a task that was in the tree".
4. **resolution-xpath-parser-constructor stands on a rule of the notes** (mybatis; low). A reader without the rule gave the class as a second answer. The rule is now general and stated for both kinds of task; a tool that returns the class beside the constructor fails the task by it.
5. **mybatis meets 3.5 by one task** (low): 19 of 47 definition tasks exclude a look-alike, and 18 would be under 40%. One exclusion that turns out to be no look-alike opens the box. petclinic has no resolution task, so "every resolution task" holds for it with nothing behind it.
6. **petclinic has a `var` and does not name local-var** (3.1; nit). The profile allows it, since mybatis gives the gap, and the reason holds in both trees.

---

## Readings (2.1)

Answers are shortened to the last two parts of the path. For references, implementation and multi-parent the answer is the count, for call_hierarchy the number of lines given; the lines themselves were compared by script. "same" means the answer is the key at `32cb8b5`.

### mybatis

**Reader A, key at `4b14f1f`, with ids and full notes** (39)

| No. | Task | Answer | Against the key at `32cb8b5` |
| --- | --- | --- | --- |
| 1 | def-query-six-argument-overload | executor/BaseExecutor.java:143 | same |
| 2 | def-delegate-query-interface | executor/Executor.java:39 | same |
| 3 | def-register-array-overload | type/TypeHandlerRegistry.java:407 | same |
| 4 | def-get-type-handler-by-jdbc-type | type/TypeHandlerRegistry.java:224 | same |
| 5 | def-create-sql-source-from-node | xmltags/XMLLanguageDriver.java:44 | same |
| 6 | def-super-create-sql-source | xmltags/XMLLanguageDriver.java:61 | same |
| 7 | def-nullable-result-by-index | type/BaseTypeHandler.java:130 | same |
| 8 | def-load-pair-load | loader/ResultLoaderMap.java:177 | same |
| 9 | def-static-import-placeholder | executor/ExecutionPlaceholder.java:22 | same |
| 10 | def-result-map-builder-build | mapping/ResultMap.java:89 | same |
| 11 | def-sql-where-varargs | jdbc/AbstractSQL.java:296 | same |
| 12 | def-enclosing-class-configuration | xmltags/TrimSqlNode.java:35 | same |
| 13 | def-inherited-resolve-class | builder/BaseBuilder.java:100 | same |
| 14 | def-method-reference-nullable-on-foreach | session/Configuration.java:332 | same |
| 15 | def-overridden-default-method | default_method/Mapper.java:35 | same |
| 16 | resolution-cglib-proxy-factory | cglib/CglibProxyFactory.java:50 | same |
| 17 | resolution-nested-token-handler | language/VelocitySqlSourceBuilder.java:53 | same |
| 18 | refs-apply-current-namespace | count 16 | same |
| 19 | refs-param-map | count 25 | same |
| 20 | refs-null-cache-key | count 10 | same |
| 21 | refs-get-mapped-statement-names | count 9 | same |
| 22 | refs-flush-statements-with-flag | count 2 | same |
| 23 | refs-executor-create-cache-key | count 7 | same |
| 24 | refs-cglib-proxy-factory | count 16 | same |
| 25 | refs-default-method-user | count 9 | same |
| 26 | impl-sql-node | count 11 | same |
| 27 | impl-node-handler | count 8 | same |
| 28 | impl-executor | count 5 | same |
| 29 | impl-sql-session | count 4 | same |
| 30 | impl-object-factory | count 6 | same |
| 31 | parents-parameter-mapping-token-handler | count 2 | same |
| 32 | hierarchy-query-from-database | 1 lines | same: the callees are named without lines (doQuery, putObject, removeObject), which are BaseExecutor.java:288 and PerpetualCache.java:48 and :58 |
| 33 | hierarchy-load-pair-load | 2 lines | same: the callees are named without lines (getConfiguration, loadResult, setValue), which are ResultLoaderMap.java:225, ResultLoader.java:70 and MetaObject.java:128 |
| 34 | hierarchy-incoming-resolve-return-type | 3 lines | same |
| 35 | hierarchy-incoming-wrap-to-map | 2 lines | same |
| 36 | hover-get-named-params | reflection/ParamNameResolver.java:157 | same: names the declaration, and the keyed text is in the comment above it |
| 37 | hover-log-factory-marker | logging/LogFactory.java:30 | same: names the declaration, and the keyed text is in the comment above it |
| 38 | hover-resolve-method | annotation/ProviderMethodResolver.java:55 | same: names the declaration, and the keyed text is in the comment above it |
| 39 | hover-apply-transaction-timeout | statement/StatementUtil.java:49 | same: names the declaration, and the keyed text is in the comment above it |

**Reader B, key at `ae2feab`, with ids and full notes** (34)

| No. | Task | Answer | Against the key at `32cb8b5` |
| --- | --- | --- | --- |
| 1 | def-annotation-element-value | annotations/MapKey.java:48 | same |
| 2 | def-annotation-element-in-use | annotations/Options.java:107 | same |
| 3 | def-provider-method-by-string | binding/BoundBlogSql.java:22 | same |
| 4 | def-signature-method-by-string | statement/StatementHandler.java:33 | same |
| 5 | def-signature-method-element | plugin/Signature.java:46 | same |
| 6 | def-enclosing-instance-field | session/SqlSessionManager.java:40 | same |
| 7 | def-local-class | dynamic/ExpressionEvaluatorTest.java:77 | same |
| 8 | def-type-parameter-of-class | type/EnumTypeHandler.java:26 | same |
| 9 | def-bounded-generic-method-by-arity | parsing/XNode.java:173 | same |
| 10 | def-type-parameter-intersection-bound | reflection/TypeParameterResolverTest.java:421 | same |
| 11 | def-local-class-in-bound | reflection/TypeParameterResolverTest.java:418 | same |
| 12 | def-this-call-by-arity | builder/StaticSqlSource.java:38 | same |
| 13 | def-this-call-object-argument | annotation/ProviderSqlSource.java:82 | same |
| 14 | def-this-call-cast-argument | annotation/ProviderSqlSource.java:100 | same |
| 15 | def-static-import-method | jdbc/SqlBuilder.java:104 | same |
| 16 | def-record-canonical-constructor | builder/ResultMappingConstructorResolverTest.java:306 | same |
| 17 | def-record-accessor | record_type/Item.java:18 | same |
| 18 | def-select-with-lambda | session/SqlSession.java:221 | same |
| 19 | def-method-on-lambda-parameter | session/ResultContext.java:23 | same |
| 20 | def-method-on-generic-lambda-parameter | jdbc/AbstractSQL.java:104 | same |
| 21 | def-constructor-reference | builder/ResultMappingConstructorResolver.java:288 | same |
| 22 | def-unbound-method-reference | builder/ResultMappingConstructorResolver.java:373 | same |
| 23 | def-method-source-by-string | parsing/GenericTokenParserTest.java:66 | same |
| 24 | def-enum-constant-in-case-label | mapping/StatementType.java:25 | same |
| 25 | def-pattern-variable-after-if | cglib_lazy_error/Person.java:37 | same |
| 26 | resolution-parameter-beside-method | decorators/LruCache.java:49 | same |
| 27 | resolution-nested-container-annotation | annotations/Delete.java:68 | same |
| 28 | refs-map-key-annotation | count 13 | same |
| 29 | refs-options-use-generated-keys | count 22 | same |
| 30 | refs-do-action | count 2 | same |
| 31 | impl-invocation-handler | count 8 | same |
| 32 | impl-do-query-cursor | count 4 | same |
| 33 | impl-enum-constant-bodies | count 3 | same |
| 34 | hierarchy-incoming-intercept | 1 lines | same |

**Reader B, part 3, key at `f8f411c`: a numbered copy without ids, full notes** (22)

| No. | Task | Answer | Against the key at `32cb8b5` |
| --- | --- | --- | --- |
| 1 | def-enum-constant-select | mapping/SqlCommandType.java:31 | same |
| 2 | resolution-class-literal-result-map | annotations/ResultMap.java:60 | same |
| 3 | resolution-xpath-parser-constructor | parsing/XPathParser.java:125 | same |
| 4 | def-static-overload-get-log | logging/LogFactory.java:48 | same |
| 5 | resolution-nested-field-local-cache | executor/BaseExecutor.java:374 | same |
| 6 | resolution-strict-map | defaults/DefaultSqlSession.java:322 | same |
| 7 | def-interface-constant | executor/Executor.java:35 | same |
| 8 | resolution-outer-constant-write-replace | javassist/JavassistProxyFactory.java:49 | same |
| 9 | resolution-local-over-field-result-handler | resultset/DefaultResultSetHandler.java:195 | same |
| 10 | resolution-nested-vfs | io/JBoss6VFS.java:70 | same |
| 11 | resolution-superclass-vfs | io/VFS.java:35 | same |
| 12 | resolution-nested-statement-type | jdbc/AbstractSQL.java:631 | same |
| 13 | refs-statement-type-prepared | count 9 | same |
| 14 | impl-base-wrapper | count 4 | same |
| 15 | resolution-parameter-over-field | session/Configuration.java:486 | same |
| 16 | def-generic-override-handle-result | result/DefaultMapResultHandler.java:49 | same |
| 17 | resolution-super-method-reference | executor/BaseExecutorTest.java:392 | same |
| 18 | resolution-apply-if-supplier | jdbc/AbstractSQL.java:567 | same |
| 19 | def-this-method-reference | blocking_cache/BlockingCacheTest.java:69 | same |
| 20 | def-inferred-receiver | enum_interface_type_handler/Mapper.java:23 | same |
| 21 | def-type-variable-member | enum_interface_type_handler/HasValue.java:19 | same |
| 22 | impl-some-interface | count 4 | same |

**Reader D, round two, key at `218d0cc`: a numbered copy without ids, notes less the struck passages** (28)

| No. | Task | Answer | Against the key at `32cb8b5` |
| --- | --- | --- | --- |
| 1 | def-result-map-builder-build | mapping/ResultMap.java:89 | same |
| 2 | def-this-call-object-argument | annotation/ProviderSqlSource.java:82 | same |
| 3 | resolution-xpath-parser-constructor | parsing/XPathParser.java:125, parsing/XPathParser.java:47 | differs: the keyed constructor first, the class line XPathParser.java:47 as a second answer (below) |
| 4 | resolution-parameter-beside-method | decorators/LruCache.java:49 | same |
| 5 | def-query-six-argument-overload | executor/BaseExecutor.java:143 | same |
| 6 | def-delegate-query-interface | executor/Executor.java:39 | same |
| 7 | def-load-pair-load | loader/ResultLoaderMap.java:177 | same |
| 8 | def-enum-constant-in-case-label | mapping/StatementType.java:25 | same |
| 9 | resolution-nested-vfs | io/JBoss6VFS.java:70 | same |
| 10 | resolution-superclass-vfs | io/VFS.java:35 | same |
| 11 | def-get-type-handler-by-jdbc-type | type/TypeHandlerRegistry.java:224 | same |
| 12 | def-enclosing-class-configuration | xmltags/TrimSqlNode.java:35 | same |
| 13 | def-create-sql-source-from-node | xmltags/XMLLanguageDriver.java:44 | same |
| 14 | impl-enum-constant-bodies | count 3 | same |
| 15 | def-nullable-result-by-index | type/BaseTypeHandler.java:130 | same |
| 16 | def-register-array-overload | type/TypeHandlerRegistry.java:407 | same |
| 17 | def-record-canonical-constructor | builder/ResultMappingConstructorResolverTest.java:306 | same |
| 18 | def-local-class | dynamic/ExpressionEvaluatorTest.java:77 | same |
| 19 | resolution-super-method-reference | executor/BaseExecutorTest.java:392 | same |
| 20 | def-sql-where-varargs | jdbc/AbstractSQL.java:296 | same |
| 21 | def-method-source-by-string | parsing/GenericTokenParserTest.java:66 | same |
| 22 | def-signature-method-by-string | statement/StatementHandler.java:33 | same |
| 23 | def-pattern-variable-after-if | cglib_lazy_error/Person.java:37 | same |
| 24 | def-overridden-default-method | default_method/Mapper.java:35 | same |
| 25 | def-type-variable-member | enum_interface_type_handler/HasValue.java:19 | same |
| 26 | resolution-nested-token-handler | language/VelocitySqlSourceBuilder.java:53 | same |
| 27 | def-record-accessor | record_type/Item.java:18 | same |
| 28 | impl-set-owner | count 3 | same |

**Reader G, round five, key at `32cb8b5`: a numbered copy without ids, notes less the struck passages** (24)

| No. | Task | Answer | Against the key at `32cb8b5` |
| --- | --- | --- | --- |
| 1 | resolution-nested-container-annotation | annotations/Delete.java:68 | same |
| 2 | refs-map-key-annotation | count 13 | same |
| 3 | refs-options-use-generated-keys | count 22 | same |
| 4 | def-annotation-element-value | annotations/MapKey.java:48 | same |
| 5 | def-constructor-reference | builder/ResultMappingConstructorResolver.java:288 | same |
| 6 | def-unbound-method-reference | builder/ResultMappingConstructorResolver.java:373 | same |
| 7 | def-this-call-by-arity | builder/StaticSqlSource.java:38 | same |
| 8 | def-this-call-cast-argument | annotation/ProviderSqlSource.java:100 | same |
| 9 | impl-invocation-handler | count 8 | same |
| 10 | impl-do-query-cursor | count 4 | same |
| 11 | hierarchy-incoming-intercept | 1 lines | same |
| 12 | def-signature-method-element | plugin/Signature.java:46 | same |
| 13 | refs-do-action | count 2 | same |
| 14 | def-enclosing-instance-field | session/SqlSessionManager.java:40 | same |
| 15 | def-type-parameter-of-class | type/EnumTypeHandler.java:26 | same |
| 16 | def-provider-method-by-string | binding/BoundBlogSql.java:22 | same |
| 17 | def-annotation-element-in-use | annotations/Options.java:107 | same |
| 18 | def-method-on-generic-lambda-parameter | jdbc/AbstractSQL.java:104 | same |
| 19 | def-static-import-method | jdbc/SqlBuilder.java:104 | same |
| 20 | def-bounded-generic-method-by-arity | parsing/XNode.java:173 | same |
| 21 | def-local-class-in-bound | reflection/TypeParameterResolverTest.java:418 | same |
| 22 | def-type-parameter-intersection-bound | reflection/TypeParameterResolverTest.java:421 | same |
| 23 | def-method-on-lambda-parameter | session/ResultContext.java:23 | same |
| 24 | def-select-with-lambda | session/SqlSession.java:221 | same |

### petclinic

**Reader B, key at `06f79af`, with ids and full notes** (35)

| No. | Task | Answer | Against the key at `32cb8b5` |
| --- | --- | --- | --- |
| 1 | def-injected-query-method | owner/PetTypeRepository.java:37 | same |
| 2 | def-derived-query-method | owner/OwnerRepository.java:45 | same |
| 3 | def-find-by-id-redeclared | owner/OwnerRepository.java:60 | same |
| 4 | def-mocked-paged-find-all | vet/VetRepository.java:56 | same |
| 5 | def-injected-repository-type | owner/PetTypeRepository.java:30 | same |
| 6 | def-inherited-id-on-owner | model/BaseEntity.java:39 | same |
| 7 | def-same-name-pagination-model | vet/VetController.java:56 | same |
| 8 | def-validator-in-binder | owner/PetValidator.java:32 | same |
| 9 | def-method-named-like-variable | owner/OwnerControllerTests.java:77 | same |
| 10 | def-view-name-owners-list | owners/ownersList.html:1 | same |
| 11 | def-route-in-annotation | system/CrashController.java:32 | same |
| 12 | def-route-get-not-post | owner/OwnerController.java:150 | same |
| 13 | def-route-with-class-prefix | owner/PetController.java:101 | same |
| 14 | def-route-with-value | owner/OwnerController.java:180 | same |
| 15 | refs-find-by-last-name | count 14 | same |
| 16 | refs-get-pet-by-id | count 8 | same |
| 17 | refs-get-pet-by-name | count 5 | same |
| 18 | refs-is-new | count 6 | same |
| 19 | refs-pet-validator | count 3 | same |
| 20 | refs-owner-repository | count 13 | same |
| 21 | refs-pet-add-visit | count 2 | same |
| 22 | refs-set-last-name | count 9 | same |
| 23 | refs-find-all-vets | count 9 | same |
| 24 | impl-person | count 2 | same |
| 25 | parents-vet | count 1 | same |
| 26 | hierarchy-load-pet-with-visit | 4 lines | same |
| 27 | hierarchy-update-pet-details | 9 lines | same |
| 28 | hierarchy-process-find-form | 4 lines | same |
| 29 | hierarchy-incoming-find-pet-types | 9 lines | same |
| 30 | hierarchy-incoming-specialties-internal | 3 lines | same |
| 31 | hover-update-pet-details | owner/PetController.java:186 | same: names the declaration, and the keyed text is in the comment above it |
| 32 | hover-get-pet-ignore-new | owner/Owner.java:147 | same: names the declaration, and the keyed text is in the comment above it |
| 33 | hover-entity-utils-get-by-id | service/EntityUtils.java:43 | same: names the declaration, and the keyed text is in the comment above it |
| 34 | hover-locale-resolver-bean | system/WebConfiguration.java:48 | same: names the declaration, and the keyed text is in the comment above it |
| 35 | hover-cache-configuration | system/CacheConfiguration.java:28 | same: names the declaration, and the keyed text is in the comment above it |

**Reader B, part 3, key at `05a666d`: a numbered copy without ids, full notes** (2)

| No. | Task | Answer | Against the key at `32cb8b5` |
| --- | --- | --- | --- |
| 1 | def-entity-in-query-string | owner/PetType.java:28 | same |
| 2 | def-route-in-redirect | owner/OwnerController.java:180 | same |

**Reader D, round two, key at `6fbc718`: a numbered copy without ids, notes less the struck passages** (6)

| No. | Task | Answer | Against the key at `32cb8b5` |
| --- | --- | --- | --- |
| 1 | def-view-name-owners-list | owners/ownersList.html:1 | same |
| 2 | hover-get-pet-ignore-new | owner/Owner.java:147 | same |
| 3 | def-entity-in-query-string | owner/PetType.java:28 | same |
| 4 | def-find-by-id-redeclared | owner/OwnerRepository.java:60 | same |
| 5 | def-route-in-redirect | owner/OwnerController.java:180 | same |
| 6 | def-mocked-paged-find-all | vet/VetRepository.java:56 | same |

**Reader F, round four, key at `ad3cb71`: a numbered copy without ids, notes less the struck passages** (31)

| No. | Task | Answer | Against the key at `32cb8b5` |
| --- | --- | --- | --- |
| 1 | refs-is-new | count 6 | same |
| 2 | impl-person | count 2 | same |
| 3 | refs-set-last-name | count 9 | same |
| 4 | refs-get-pet-by-id | count 8 | same |
| 5 | refs-get-pet-by-name | count 5 | same |
| 6 | def-inherited-id-on-owner | model/BaseEntity.java:39 | same |
| 7 | hierarchy-process-find-form | 4 lines | same |
| 8 | def-derived-query-method | owner/OwnerRepository.java:45 | same |
| 9 | refs-find-by-last-name | count 14 | same |
| 10 | refs-owner-repository | count 13 | same |
| 11 | refs-pet-add-visit | count 2 | same |
| 12 | def-validator-in-binder | owner/PetValidator.java:32 | same |
| 13 | hierarchy-update-pet-details | 10 lines | same |
| 14 | def-injected-query-method | owner/PetTypeRepository.java:37 | same |
| 15 | hover-update-pet-details | owner/PetController.java:186 | same |
| 16 | def-injected-repository-type | owner/PetTypeRepository.java:30 | same |
| 17 | hierarchy-incoming-find-pet-types | 9 lines | same |
| 18 | refs-pet-validator | count 3 | same |
| 19 | hierarchy-load-pet-with-visit | 4 lines | same |
| 20 | hover-cache-configuration | system/CacheConfiguration.java:28 | same |
| 21 | def-route-in-annotation | system/CrashController.java:32 | same |
| 22 | hover-locale-resolver-bean | system/WebConfiguration.java:48 | same |
| 23 | hierarchy-incoming-specialties-internal | 3 lines | same |
| 24 | parents-vet | count 1 | same |
| 25 | def-same-name-pagination-model | vet/VetController.java:56 | same |
| 26 | refs-find-all-vets | count 9 | same |
| 27 | def-route-with-value | owner/OwnerController.java:180 | same |
| 28 | def-method-named-like-variable | owner/OwnerControllerTests.java:77 | same |
| 29 | def-route-get-not-post | owner/OwnerController.java:150 | same |
| 30 | def-route-with-class-prefix | owner/PetController.java:101 | same |
| 31 | hover-entity-utils-get-by-id | service/EntityUtils.java:43 | same |

## Struck from the notes (2.1)

Passages taken out of the notes for the copies of round two, because each answers a task. The copies of the later rounds are the notes of the commit they name less the same passages, where they still stood.

### mybatis

- "Asked at the class name of a new expression whose class does declare constructors, the answer is the constructor the arguments pick (in a references task of the class the same line is still a site of the class)."
- "A constant in a case label belongs to the enum type of the switch."
- "A nested class is in scope in the body of its class, not in the extends clause of that class."
- "A private member of a superclass is not inherited, so it never stands in front of one of the enclosing class."
- "Asked at an enum, it is the constants that have a body, since such a body declares an anonymous class that extends the enum; each counts at the line of the constant."
- "A record component, its accessor and the canonical constructor are declared at the record header, unless the record writes the accessor or that constructor out; no record asked about here does."
- "A new expression of a class that declares no constructor names the class."
- "super::name is the method of the superclass, also inside an override of it."
- "(for @Signature the interface method, not an override of it), or, where no class is named, the method of the test class itself"
- "A variable that an instanceof pattern binds is declared on the line of the instanceof."
- "A call on a value whose type is a type variable goes to the method of the bound."

### petclinic

- "and the answer is the first line of the template src/main/resources/templates/<name>.html. This is the only kind of question whose answer lies in a file that is not Java"
- "and the answer is the line that declares the entity class; no entity here states a name other than that of its class"
- "or of a method that repeats one of the library"
- "A redirect is a GET."

## Look-alikes (2.2)

Every `must_not_include` entry at `32cb8b5`. An entry is a path or a text; "where" is the line it matches, or for a path the line of that file that carries the name. Paths are shortened to their last two parts.

### mybatis

| Task | Asked name | Excluded | Where | In common with the asked name |
| --- | --- | --- | --- | --- |
| def-delegate-query-interface | `query` | `executor/BaseExecutor.java` | executor/BaseExecutor.java:134 | the same name |
| def-super-create-sql-source | `createSqlSource` | `scripting/LanguageDriver.java` | scripting/LanguageDriver.java:63 | the same name |
| def-result-map-builder-build | `build` | `mapping/Discriminator.java` | mapping/Discriminator.java:41 | the same name |
| def-sql-where-varargs | `WHERE` | `jdbc/SqlBuilder.java` | jdbc/SqlBuilder.java:104 | the same name |
| def-sql-where-varargs | `WHERE` | `jdbc/SelectBuilder.java` | jdbc/SelectBuilder.java:76 | the same name |
| def-enclosing-class-configuration | `configuration` | `xmltags/DynamicContext.java` | xmltags/DynamicContext.java:50 | the same name |
| def-overridden-default-method | `defaultGetUser` | `default_method/PackageMapper.java` | default_method/PackageMapper.java:24 | the same name |
| resolution-cglib-proxy-factory | `CglibProxyFactory` | `executor/loader/CglibProxyFactory.java` | loader/CglibProxyFactory.java:22 | the same name |
| resolution-nested-token-handler | `ParameterMappingTokenHandler` | `builder/ParameterMappingTokenHandler.java` | builder/ParameterMappingTokenHandler.java:36 | the same name |
| refs-default-method-user | `User` | `submitted/mapper_extend/` | submitted/mapper_extend/ (11 files), e.g. mapper_extend/GrandpaMapper.java:20 | the same name |
| def-annotation-element-value | `value` | `annotations/Param.java` | annotations/Param.java:47 | the same name |
| def-annotation-element-in-use | `useGeneratedKeys` | `session/Configuration.java` | session/Configuration.java:111 | the same name |
| def-signature-method-by-string | `prepare` | `statement/BaseStatementHandler.java` | statement/BaseStatementHandler.java:86 | the same name |
| def-signature-method-by-string | `prepare` | `statement/RoutingStatementHandler.java` | statement/RoutingStatementHandler.java:59 | the same name |
| def-signature-method-element | `method` | `annotations/SelectProvider.java` | annotations/SelectProvider.java:92 | the same name: an element method() of another annotation type |
| def-local-class | `Bean` | `dynamic/DynamicSqlSourceTest.java` | dynamic/DynamicSqlSourceTest.java:384 | the same name |
| def-static-import-method | `WHERE` | `jdbc/SelectBuilder.java` | jdbc/SelectBuilder.java:76 | the same name |
| def-static-import-method | `WHERE` | `jdbc/AbstractSQL.java` | jdbc/AbstractSQL.java:280 | the same name |
| def-select-with-lambda | `select` | `defaults/DefaultSqlSession.java` | defaults/DefaultSqlSession.java:162 | the same name |
| def-method-on-lambda-parameter | `getResultObject` | `result/DefaultResultContext.java` | result/DefaultResultContext.java:36 | the same name |
| resolution-parameter-beside-method | `size` | `cache/decorators/FifoCache.java` | decorators/FifoCache.java:32 | the same name |
| resolution-nested-container-annotation | `List` | `annotations/DeleteProvider.java` | annotations/DeleteProvider.java:111 | the same name |
| resolution-nested-container-annotation | `List` | `annotations/Insert.java` | annotations/Insert.java:68 | the same name |
| resolution-nested-statement-type | `StatementType` | `mapping/StatementType.java` | mapping/StatementType.java:21 | the same name |
| resolution-class-literal-result-map | `ResultMap` | `mapping/ResultMap.java` | mapping/ResultMap.java:30 | the same name |
| resolution-strict-map | `StrictMap` | `ibatis/session/Configuration.java` | session/Configuration.java:1111 | the same name: the other nested class StrictMap |
| resolution-nested-field-local-cache | `localCache` | `protected PerpetualCache localCache;` | executor/BaseExecutor.java:59 | the same name |
| resolution-local-over-field-result-handler | `resultHandler` | `private final ResultHandler<?> resultHandler;` | resultset/DefaultResultSetHandler.java:90 | the same name |
| resolution-parameter-over-field | `useGeneratedKeys` | `protected boolean useGeneratedKeys;` | session/Configuration.java:111 | the same name |
| resolution-super-method-reference | `shouldFetchPostWithBlogWithCompositeKey` | `executor/ReuseExecutorTest.java` | executor/ReuseExecutorTest.java:31 | the same name |
| resolution-apply-if-supplier | `applyIf` | `public T applyIf(boolean applyCondition, Consumer<T> sqlConsumer) {` | jdbc/AbstractSQL.java:545 | the same name |
| resolution-xpath-parser-constructor | `XPathParser` | `public XPathParser(Reader reader, boolean validation, Properties variables, EntityResolver entityResolver) {` | parsing/XPathParser.java:120 | the same name |
| resolution-xpath-parser-constructor | `XPathParser` | `public XPathParser(String xml, boolean validation, Properties variables, EntityResolver entityResolver) {` | parsing/XPathParser.java:115 | the same name |
| resolution-xpath-parser-constructor | `XPathParser` | `public XPathParser(Document document, boolean validation, Properties variables, EntityResolver entityResolver) {` | parsing/XPathParser.java:130 | the same name |
| resolution-nested-vfs | `VFS` | `io/VFS.java` | io/VFS.java:35 | the same name |
| resolution-superclass-vfs | `VFS` | `io/JBoss6VFS.java` | io/JBoss6VFS.java:33 | the same name |
| resolution-outer-constant-write-replace | `WRITE_REPLACE_METHOD` | `loader/AbstractEnhancedDeserializationProxy.java` | loader/AbstractEnhancedDeserializationProxy.java:37 | the same name |
| resolution-outer-constant-write-replace | `WRITE_REPLACE_METHOD` | `cglib/CglibProxyFactory.java` | cglib/CglibProxyFactory.java:53 | the same name |
| def-type-variable-member | `getValue` | `enum_interface_type_handler/Color.java` | enum_interface_type_handler/Color.java:21 | the same name |
| def-generic-override-handle-result | `handleResult` | `session/ResultHandler.java` | session/ResultHandler.java:23 | the same name |
| def-generic-override-handle-result | `handleResult` | `result/DefaultResultHandler.java` | result/DefaultResultHandler.java:42 | the same name |
| def-inferred-receiver | `getUser` | `submitted/automapping/Mapper.java` | automapping/Mapper.java:22 | the same name |
| def-inferred-receiver | `getUser` | `submitted/enum_with_method/Mapper.java` | enum_with_method/Mapper.java:20 | the same name |
| def-static-overload-get-log | `getLog` | `public static Log getLog(String logger) {` | logging/LogFactory.java:52 | the same name |
| def-enum-constant-select | `SELECT` | `jdbc/AbstractSQL.java` | jdbc/AbstractSQL.java:110 | the same name |

### petclinic

| Task | Asked name | Excluded | Where | In common with the asked name |
| --- | --- | --- | --- | --- |
| def-injected-query-method | `findPetTypes` | `owner/PetTypeFormatter.java` | owner/PetTypeFormatter.java:53 | the same name |
| def-mocked-paged-find-all | `findAll` | `Collection<Vet> findAll() throws DataAccessException;` | vet/VetRepository.java:46 | the same name |
| def-same-name-pagination-model | `addPaginationModel` | `owner/OwnerController.java` | owner/OwnerController.java:133 | the same name |
| def-method-named-like-variable | `george` | `Owner george = george();` | owner/OwnerControllerTests.java:99 | the same name |
| def-route-get-not-post | `/owners/{ownerId}/edit` | `public String processUpdateOwnerForm(@Valid Owner owner, BindingResult result,` | owner/OwnerController.java:155 | the handler of the same path for POST |
| def-route-with-class-prefix | `/owners/{ownerId}/pets/new` | `owner/OwnerController.java` | owner/OwnerController.java:73 | initCreationForm: a handler of the same name, for /owners/new |
| def-route-in-redirect | `/owners/{ownerId}` | `owner/PetController.java` | owner/PetController.java:48 | the same path, as the prefix on a class, which has no handler |
| hierarchy-load-pet-with-visit | `loadPetWithVisit` | `public void addVisit(Integer petId, Visit visit) {` | owner/Owner.java:176 | addVisit: an overload of a callee, in Owner |
| hierarchy-load-pet-with-visit | `loadPetWithVisit` | `public Pet getPet(String name) {` | owner/Owner.java:120 | getPet: the other overload of a callee |
| hierarchy-process-find-form | `processFindForm` | `vet/VetController.java` | vet/VetController.java:56 | addPaginationModel: a callee has the same name in this controller |

## Constructs (3.1)

One task for each construct that has one. The line is the from line of the task, resolved in the tree. What a misreading answers is the excluded look-alike where the task has one (2.2), and otherwise what the note of the task and the lines around it say. A star marks a task that is also among the keys of 4.2.

| Construct | Task | The line that carries it | What a misreading answers |
| --- | --- | --- | --- |
| overload-by-type | mybatis: def-register-array-overload | TypeHandlerRegistry.java:383, `register(mappedJavaTypes(…), mappedJdbcTypes(…), handler)` | another of the many `register` overloads instead of the private one over arrays at :407 |
| overload-by-arity | mybatis: def-query-six-argument-overload | BaseExecutor.java:138, `return query(ms, parameter, rowBounds, resultHandler, key, boundSql);` | the four-argument `query` the call stands in (:134) instead of the six-argument one at :143 |
| overload-varargs | mybatis: def-sql-where-varargs | SQLTest.java:265, `SELECT().WHERE("a = #{a}", "b = #{b}")` | `WHERE(String)` (AbstractSQL.java:280), or the static one of SqlBuilder or SelectBuilder, instead of the varargs method at AbstractSQL.java:296 |
| override | mybatis: def-delegate-query-interface | CachingExecutor.java:104, `delegate.query(…)` | the override in BaseExecutor (:143) instead of the interface method at Executor.java:39 |
| override-generic | mybatis: impl-set-owner | Owned.java:21, `void setOwner(OWNERTYPE owner);` | the three classes that declare `setOwner` without implementing the interface, counted with the three that do |
| abstract-method | mybatis: impl-do-query-cursor | BaseExecutor.java:291, `protected abstract <E> Cursor<E> doQueryCursor(` | a count without the subclass nested in ResultLoaderMap (the key has 4) |
| inherited-member | mybatis: def-inherited-resolve-class | XMLMapperBuilder.java:187, `resolveClass(type)` | nothing in the class itself; the method is in BaseBuilder.java:100 |
| superclass | mybatis: impl-base-wrapper | BaseWrapper.java:29, `public abstract class BaseWrapper` | the two direct subclasses without the test classes that extend those (the key has 4) |
| static-member | mybatis: hierarchy-incoming-wrap-to-map | ParamNameResolver.java:222, `public static Object wrapToMapIfCollection(` | callers without the unqualified call in its own class (:164) or without the qualified one in DefaultSqlSession.java:315 |
| super-access | mybatis: def-super-create-sql-source | RawLanguageDriver.java:45, `super.createSqlSource(…)` | the interface method (LanguageDriver.java:63) or the override the call stands in, instead of XMLLanguageDriver.java:61 |
| interface-implementors | mybatis: impl-sql-node | SqlNode.java:21, `public interface SqlNode` | the nine classes that name the interface, without the two that extend TrimSqlNode (the key has 11) |
| interface-default-method | mybatis: def-overridden-default-method | DefaultMethodTest.java:61, `mapper.defaultGetUser("User1", 1)` | the default method of the interface around it (Mapper.java:29) or of PackageMapper.java:24, instead of the override in SubMapper at Mapper.java:35 |
| member-type | mybatis: resolution-nested-token-handler | VelocitySqlSourceBuilder.java:47, `ParameterMappingTokenHandler handler = …` | the top-level class builder/ParameterMappingTokenHandler.java:36 instead of the private nested one at :53 |
| enclosing-instance | mybatis: def-enclosing-instance-field | SqlSessionManager.java:345, `SqlSessionManager.this.localSqlSession` | a member of the inner class, or nothing; the field is at :40 |
| local-class | mybatis: def-local-class | ExpressionEvaluatorTest.java:81, `new Bean()` | the nested `Bean` of DynamicSqlSourceTest.java:384 instead of the class declared in the method at :77 |
| anonymous-class | mybatis: impl-sql-session | SqlSession.java:32, `public interface SqlSession` | a count without the anonymous class in a test (the key has 4) |
| shadowed-name | mybatis: resolution-nested-field-local-cache | BaseExecutor.java:391, `localCache.getObject(key)` in a nested class | the field of the class around it (:59) instead of the field of the nested class (:374) |
| constructor-choice | mybatis: resolution-xpath-parser-constructor | XMLMapperBuilder.java:90, `new XPathParser(inputStream, true, …)` | one of the three other four-argument constructors (XPathParser.java:115, :120, :130), or the class, instead of :125 |
| constructor-invocation | mybatis: def-this-call-by-arity | StaticSqlSource.java:35, `this(configuration, sql, null);` | the constructor the call stands in, or the class, instead of the constructor at :38 |
| constructor-default | mybatis: def-local-class | ExpressionEvaluatorTest.java:81, `new Bean()` on a class without a constructor | nothing, for want of a constructor; the answer is the class line :77 |
| enum-constant | mybatis: def-enum-constant-select | MapperAnnotationBuilder.java:625, `SqlCommandType.SELECT` | `SELECT` in AbstractSQL (a method at :110, a constant of its nested enum) instead of SqlCommandType.java:31 |
| enum-constant-body | mybatis: impl-enum-constant-bodies | AutoMappingUnknownColumnBehavior.java:31, the enum | no implementation, since no class is written; the key has the three constants with a body |
| enum-constant-label | mybatis: def-enum-constant-in-case-label | RoutingStatementHandler.java:46, `case PREPARED:` | nothing, the label naming no type; StatementType.java:25 |
| record-accessor | mybatis: def-record-accessor | RecordTypeTest.java:86, `item.property()` | nothing, since no line declares the method; the record header at Item.java:18 |
| record-constructor | mybatis: def-record-canonical-constructor | ResultMappingConstructorResolverTest.java:309, `this(a, c, c);` | one of the three written constructors instead of the record header at :306 |
| annotation-type | mybatis: refs-map-key-annotation | MapKey.java:42, `public @interface MapKey` | the 16 lines of a text search, with the example in its Javadoc and a comment (the key has 13) |
| annotation-element | mybatis: def-annotation-element-value | MapperMethod.java:379, `mapKeyAnnotation.value()` | `value()` of another annotation type (Param.java:47) instead of MapKey.java:48 |
| annotation-repeatable | mybatis: resolution-nested-container-annotation | Delete.java:42, `@Repeatable(Delete.List.class)` | the `List` nested in another annotation type (DeleteProvider.java:111, Insert.java:68) instead of Delete.java:68 |
| type-parameter | mybatis: def-type-parameter-of-class | EnumTypeHandler.java:28, `private final Class<E> type;` | a type called `E`, or nothing; the class header at :26 |
| type-variable-member | mybatis: def-type-variable-member | HasValueEnumTypeHandler.java:45, `parameter.getValue()` | the override in a constant of Color (Color.java:21) instead of HasValue.java:19 |
| intersection-bound | mybatis: def-type-variable-member | HasValueEnumTypeHandler.java:45, the receiver has two bounds, Enum and HasValue | nothing, if only the first bound is read: Enum has no `getValue` |
| import-same-name | mybatis: resolution-cglib-proxy-factory | CglibProxyTest.java:61, `(CglibProxyFactory) proxyFactory` | the CglibProxyFactory of the test's own package (loader/CglibProxyFactory.java:22) instead of the imported loader/cglib/CglibProxyFactory.java:50 |
| import-static | mybatis: def-static-import-method | SqlBuilderTest.java:95, `WHERE("P.ID = A.ID");` | `WHERE` of SelectBuilder (:76) or the instance method of AbstractSQL (:280) instead of SqlBuilder.java:104 |
| lambda-implementation | mybatis: def-method-on-lambda-parameter | NestedResultHandlerTest.java:91, `context.getResultObject()` in a lambda | the method of the class DefaultResultContext (:36) instead of the interface method at ResultContext.java:23 |
| lambda-parameter | mybatis: def-method-on-lambda-parameter | NestedResultHandlerTest.java:91, `context` has no written type | nothing, for want of a type |
| method-reference | mybatis: def-method-reference-nullable-on-foreach | ForEachSqlNode.java:71, `configuration::isNullableOnForEach` | nothing; the method is at Configuration.java:332 |
| constructor-reference | mybatis: def-constructor-reference | ResultMappingConstructorResolver.java:167, `ConstructorMetaInfo::new` | the class instead of its one constructor at :288 |
| inferred-receiver | mybatis: def-inferred-receiver | EnumInterfaceTypeHandlerTest.java:77, `sqlSession.getMapper(Mapper.class).getUser(2)` | `getUser` of a `Mapper` of another test package (automapping/Mapper.java:22) instead of enum_interface_type_handler/Mapper.java:23 |
| pattern-variable | mybatis: def-pattern-variable-after-if | cglib_lazy_error/Person.java:41, `person.id` after the if statement | a field or a parameter, or nothing outside the if; the `instanceof` at :37 |
| class-literal | mybatis: resolution-class-literal-result-map | MapperAnnotationBuilder.java:399, `method.getAnnotation(ResultMap.class)` | the class mapping/ResultMap.java:30 instead of the annotation at annotations/ResultMap.java:60 |
| reflective-name | mybatis: def-provider-method-by-string | BoundBlogMapper.java:110, `method = "selectBlogsSql"` | nothing, the name being a string; BoundBlogSql.java:22 |

## Keys read by the grader (4.2)

Chosen and read before any reader's answer to them was opened. Paths are shortened; mybatis under `src/main/java/org/apache/ibatis` or `src/test/java/org/apache/ibatis`, petclinic under `src/main/java/org/springframework/samples/petclinic` or the same under `src/test`. refs-executor-create-cache-key is listed and not counted (4.3).

| Set | Task | Lines read |
| --- | --- | --- |
| mybatis | def-overridden-default-method | submitted/default_method/DefaultMethodTest.java:60-61; Mapper.java:29, 33-35 |
| mybatis | def-signature-method-by-string | plugin/PluginTest.java:78; executor/statement/StatementHandler.java:33; BaseStatementHandler.java:86; RoutingStatementHandler.java:59 |
| mybatis | def-select-with-lambda | submitted/nestedresulthandler/NestedResultHandlerTest.java:76-77; session/SqlSession.java:211, 221, 236 |
| mybatis | def-generic-override-handle-result | session/defaults/DefaultSqlSession.java:99-104; executor/result/DefaultMapResultHandler.java:30, 49; session/ResultHandler.java:23 |
| mybatis | resolution-xpath-parser-constructor | builder/xml/XMLMapperBuilder.java:88-90; parsing/XPathParser.java:115, 120, 125, 130 |
| mybatis | resolution-super-method-reference | executor/ReuseExecutorTest.java:23, 29-32; BaseExecutorTest.java:392 |
| mybatis | refs-executor-create-cache-key | whole word `createCacheKey`: 12 lines, 7 sites; the receivers at executor/CachingExecutor.java:41, resultset/DefaultResultSetHandler.java:85 and BaseExecutorTest.java:504, 534, 564, 601 |
| mybatis | refs-do-action | whole word `doAction`: 6 lines, 2 sites (resultset/DefaultResultSetHandler.java:658, 662) |
| mybatis | impl-executor | every `extends` or `implements` line that names an executor class: 6 lines, one of them the abstract BaseExecutor; no anonymous class |
| mybatis | impl-set-owner | whole words `Owned` (4 lines) and `setOwner` (9 lines); the three classes that implement Owned, each at line 46 |
| mybatis | impl-enum-constant-bodies | session/AutoMappingUnknownColumnBehavior.java:31-62 |
| mybatis | parents-parameter-mapping-token-handler | builder/ParameterMappingTokenHandler.java:36; BaseBuilder.java:35; parsing/TokenHandler.java:21 |
| mybatis | hierarchy-incoming-resolve-return-type | whole word `resolveReturnType`: 41 lines; binding/MapperMethod.java:285, builder/annotation/MapperAnnotationBuilder.java:446, reflection/Reflector.java:153 |
| mybatis | hover-resolve-method | builder/annotation/ProviderSqlSource.java:113-114; ProviderMethodResolver.java:40, 55 |
| petclinic | def-mocked-paged-find-all | vet/VetControllerTests.java:54, 79; vet/VetRepository.java:46, 56 |
| petclinic | def-inherited-id-on-owner | owner/OwnerController.java:162; model/BaseEntity.java:39, the only declaration of `getId()`; model/Person.java:29; owner/Owner.java:50 |
| petclinic | def-route-with-class-prefix | owner/PetControllerTests.java:91; owner/PetController.java:48, 100-101; owner/OwnerController.java:72 |
| petclinic | def-route-in-redirect | owner/VisitController.java:111; owner/OwnerController.java:179-180; owner/PetController.java:48; every `Mapping(` of src/main, 18 lines |
| petclinic | def-entity-in-query-string | owner/PetTypeRepository.java:36; owner/PetType.java:26-28 |
| petclinic | refs-get-pet-by-id | whole word `getPet`: 19 lines, 8 sites; owner/Owner.java:120-147, 176-181; PetClinicConcurrencyTests.java:43 |
| petclinic | refs-is-new | whole word `isNew`: 7 lines, one the declaration |
| petclinic | impl-person | `extends Person`: owner/Owner.java:50 and vet/Vet.java:45; whole word `Person`, 13 lines |
| petclinic | parents-vet | vet/Vet.java:43-45; model/Person.java:29 |
| petclinic | hierarchy-process-find-form | owner/OwnerController.java:95-147; model/Person.java:49; model/BaseEntity.java:39; vet/VetController.java:56 |
| petclinic | hierarchy-incoming-specialties-internal | whole word `getSpecialtiesInternal`: vet/Vet.java:52, 61, 67, 71 |
| petclinic | hover-locale-resolver-bean | system/WebConfiguration.java:42-48; whole word `localeResolver` is on line 48 alone |

