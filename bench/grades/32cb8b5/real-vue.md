# Real-set grading profile (filled): Vue

Language: `vue`  ·  Sets: koel (85 tasks), soybean-admin (40)  ·  Commit: `32cb8b5` (32cb8b513299aeaa148721e7f302d510730bf62d)  ·  Graded by: a fresh grader (Claude Fable 5.2)  ·  Date: `2026-12-24T11:05:23Z`

Read-only grade by the wording of `bench/real/GRADING.md`. Most of it was read at `ad3cb71`. It holds at `32cb8b5`: `git diff ad3cb71 32cb8b5 --stat` names two files, the keys of koel and soybean-admin, and seven deleted lines, which are the two exclusions of box 2.2. `check.mjs`, the required checks and box 2.2 were read again at `32cb8b5`. The boxes are copied word for word; three links in them point back into the profile, since they would lead nowhere from here.

The trees are those of `bench/real/repos.json`: koel at `1cd9caa89911ddf6d781d5bed38111158c590b45`, soybean-admin at `af8c2d7a8474920a502bfd9a4aa481fb98790b61`. "Run" is a command I ran and whose output I saw, "read" is a line I read in a tree, and "from the record" is what I take from the readers' reports and the coordination record of the project, which is not public and which I could not run.

---

## 1. The set (each set of the language)

- [x] **1.1 The key is checked at the pinned commit on every pull request that touches it.** `real-keys`
      (`.github/workflows/real.yml`), which checks all sets, is a required check, and it passed on the last
      pull request that changed `bench/real/<name>/`.
      *Evidence:* the link to that run, and `real-keys` in the output of
      `gh api repos/{owner}/{repo}/branches/main --jq .protection.required_status_checks.contexts`.
  - Run 2026-12-24T11:05:23Z: `gh api repos/{owner}/{repo}/branches/main --jq .protection.required_status_checks.contexts` prints `["php","rust","typescript","javascript","python","go","matrix","real-keys"]`.
  - The last pull request that changed `bench/real/koel/` and `bench/real/soybean-admin/` is #285, merged as `32cb8b5`. Its `real-keys` run passed: https://github.com/Skybox-Code-Repository-Knowledge-Graph/atelier-bench-corpus/actions/runs/51568732415/job/159381849483
  - Before it: koel #279 (https://github.com/Skybox-Code-Repository-Knowledge-Graph/atelier-bench-corpus/actions/runs/51562884287/job/159362205057) and soybean-admin #283 (https://github.com/Skybox-Code-Repository-Knowledge-Graph/atelier-bench-corpus/actions/runs/51565295910/job/159370287974), both passed. `real-keys` became a required check on 2026-12-24, during this grading: a first look at 10:35Z did not list it, the next at 10:36Z did.
- [x] **1.2 The licence allows it.** The licence file at the pinned commit is the one `repos.json` names: MIT,
      BSD or Apache-2.0. The set quotes needles and hover texts and holds no other source.
      *Evidence:* the first lines of `git -C <tree> show HEAD:<licence file>`, and the files under
      `git ls-files bench/real/<name>`: the key and the coverage file, nothing else.
  - koel: `repos.json` names MIT and `LICENSE.md`; `git show HEAD:LICENSE.md` at `1cd9caa` begins "The MIT License (MIT)", "Copyright (c) 2015 Phan An".
  - soybean-admin: `repos.json` names MIT and `LICENSE`; `git show HEAD:LICENSE` at `af8c2d7` begins "MIT License", "Copyright (c) 2021 Soybean".
  - `git ls-files bench/real/koel bench/real/soybean-admin`: `bench/real/koel/bench/coverage.json`, `bench/real/koel/bench/tasks.json`, `bench/real/soybean-admin/bench/coverage.json`, `bench/real/soybean-admin/bench/tasks.json`. Both kinds are JSON and hold needles, hover texts, notes and the searches of the coverage file.
- [x] **1.3 The set has at least 30 tasks and asks all five surfaces**: definition, references, implementation,
      call_hierarchy and hover.
      *Evidence:* the line `node bench/real/check.mjs --name <name>` prints, with the count per surface.
  - `koel: all scorable, 85 tasks (definition 42, resolution 11, references 20, implementation 3, call_hierarchy 5, hover 4)`
  - `soybean-admin: all scorable, 40 tasks (definition 14, resolution 3, references 14, implementation 2, call_hierarchy 4, hover 3)`
  - Run at `32cb8b5` with `--root` on trees at the pinned commits; both exit 0.
- [x] **1.4 The notes define every kind and every count.** Each `kind` in the key, and each surface whose key
      states a count or a list, has a sentence in `notes` that lets a stranger arrive at the same number: what
      a site is, what is counted once, which files count.
      *Evidence:* the kinds, from the command below, each with its sentence quoted; the same for each surface.
  - The command prints `[ 'string_key' ]` for koel and for soybean-admin.
  - koel, `string_key`: "Kind string_key: a name that is a string. For a component or directive registered on the application the answer is the registration in app.ts, the application that the asked component runs in; for an event of the event bus, the member of Events; for a route name, the name entry in config/routes.ts; for inject('name'), the provide call of the application that gives the same string […]; for the string in useTemplateRef('name'), the ref attribute of the template."
  - koel, references (`exact_count`, `known_sites`, `repeated_sites`, `optional_sites`): "references tasks: a site is a line. exact_count is the number of lines that name the asked symbol (from.symbol) and resolve to the declaration on the from line, […] each line counted once however often it names the symbol; known_sites and repeated_sites together list every one of them". What counts: "Counted: imports, calls, type positions, a function passed on as a value, and specs." Which files: "Scope: the front end under resources/assets/js, its .vue and .ts files, specs included."
  - koel, implementation (`exact_count`): "implementation tasks: exact_count counts the classes that extend the asked class, or the methods of those classes that carry out the asked abstract method."
  - koel, call_hierarchy (lists): "call_hierarchy tasks: outgoing_includes names callee declarations and incoming_includes names call sites, both part of the answer and never all of it."
  - koel, definition (`known_sites`): "known_sites of a definition holds lines that also carry the name on its way there and may be returned beside the answer: a destructuring of what a composable returns, a defineExpose list, an import that renames […]".
  - soybean-admin, `string_key`: "Kind string_key: a name that is a string where it is used. An i18n key resolves to its entry in each of the two locale files, and the answer is both, exact_count of them. References to an entry are the strings that spell its whole dotted key." This is also the sentence for the one definition task with a count.
  - soybean-admin, references: the same sentence on `exact_count` as koel, with "Counted: imports, the lines of an index file that import a name and export it again, calls, type positions, a function passed on as a value, a destructuring that takes the name out of a store or a hook and every use of the name it binds, and the line of a returned object that hands the name out." Which files: "Scope: the whole pnpm workspace, so the application under src, its packages under packages, and build."
  - soybean-admin, implementation: "implementation tasks: the repository has no class that extends or implements anything, so they ask for the interfaces that extend the asked interface by name, each at the line with its name."
  - soybean-admin, call_hierarchy: the same sentence as koel. Definition: "known_sites of a definition holds lines that also carry the name on its way there and may be returned beside the answer: a destructuring of what a store or a hook returns, the line of the returned object that hands the name out, and the lines of an index file that pass it on."
  - One resolution task of soybean-admin has `known_sites` (resolution-same-action-in-three-stores), and the sentence speaks of "a definition" only. It reads on for a resolution without strain, since the sentence before it is about "definition and resolution tasks". Finding 9.
- [x] **1.5 No tool is named** in the key or in the coverage file.
      *Evidence:* `check.mjs` passes, which searches the key for the tools it knows, and a reading of both
      files for any other.
  - `check.mjs` exits 0 for both sets (1.3).
  - Read, with a search of all four files for the names of code-navigation tools, language servers, editors and assistants (among them skybox, serena, sourcegraph, ctags, tree-sitter, mcp, lsp, "language server", volar, vue-tsc, tsserver, jdtls, eclipse, intellij, vscode, copilot, cursor, and the six servers of the lanes): no hit. The coverage file of koel names `grep` in 15 of the searches it reports; that is the plain text search the profile asks for, and no tool under test.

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
  - **Who read.** Six readers, each a separate session that wrote no key (from the record). A read the 38 tasks koel had at `2bab48b`. C read the 26 tasks added next at `db12188` and the 40 of soybean-admin at `ab57e30`, then 15 more koel tasks at `c4b0661` (part 3). D read round two: the tasks whose id or notes gave the answer away, 26 of koel at `c4b0661` and 12 of soybean-admin at `e24203b`. E read the 6 koel tasks added last (round three). F read koel impl-rewind and the other 28 of soybean-admin (round four). G read the 14 koel tasks that had only been read with ids and were added after `0c6795a` (round five). The letters are the same in `real-java.md`.
  - **Run by me:** every answer of every round compared with the key at `32cb8b5`, by a script that resolves each needle of the key in the tree. All 85 tasks of koel and all 40 of soybean-admin have a blind answer that is the key as it stands. The lists are under [Readings](#readings-21), one line per number.
  - **The copies** are not repeated here. Each is the key at the named commit cut to `surface`, `from` and `kind`, in the order of the numbers of its list, with the notes as its heading says. Run: no task object of a numbered copy has another field, and none of the struck passages stands in a copy of round two, four or five. The struck passages are under [Struck from the notes](#struck-from-the-notes-21).
  - **Differs, 1:** koel refs-async-component in round two. The reader counted 3 lines, the key has 1. Settled by the tree: the from line is `const Auth = defineAsyncComponent(…)` at remote/App.vue:46, and its one use is remote/App.vue:20. App.vue:79 declares another constant `Auth` for the same component, and App.vue:28 is the use of that one. A reference resolves to the declaration on the from line, so the two lines of App.vue are no site. The key did not change; the notes now state the rule for a constant that holds a component.
  - **Changed key, 1:** soybean-admin def-slot-typed-by-define-slots. The key read had the member of the `defineSlots` type (admin-layout/index.vue:44). Reader C gave :44 with the element at :134 beside it, reader D gave :134. Settled by the tree: :134 is the only `<slot name="header">` of the repository. The key took D's line, with :44 as a line that may be returned beside it. It was not read a third time: the key as it stands is D's blind answer.
  - **The older set.** koel was in the tree at `0c6795a`, soybean-admin was not. For koel the ids and notes of all tasks were looked through for answers by reader C (from the record: 71 of the 251 tasks the four sets had then were marked, 28 by their id and 55 by the notes), and its 26 marked tasks are round two. After round five, 31 tasks of koel rest on a reading with ids and full notes, all of them in the tree at `0c6795a`, and 7 on a numbered copy with full notes (part 3). All 40 tasks of soybean-admin were read from numbered copies without ids: 12 in round two, 28 in round four.
  - **Changed after the commit that was read** (the list of its own). In each of these the reader's blind answer is the answer of the key as it stands; what changed is what may or may not stand beside it. koel def-slot-prop (`known_sites` and an exclusion added), def-directive-object and def-destructured-prop (an exclusion added): read at `db12188`, changed inside pull request #279, looked at again by reader C, who knew the answers by then, and read blind again in round five. koel def-v-model-by-hand and soybean-admin def-route-view: one exclusion each removed by #285. soybean-admin def-slot-typed-by-define-slots: as above. `git diff` of every commit a reader read against `32cb8b5` shows no other task with a changed `from` or `expect` that was not read again.
  - **Not as the box says:** "The author makes the reader's copy." No author made one. Reader C made the copies of round two and judged what gave an answer away; the coordinator made those of rounds three, four and five by script. I checked the copies instead (above). Finding 2.
  - **From the record, not run:** that each reader answered before opening the key. Their working directories held the pinned trees and the copies, no key. Rounds four and five were each answered within about three minutes by the timestamps of the record.
- [x] **2.2 Every `must_not_include` is a real look-alike**: something a search for the bare name would return.
      *Evidence:* each entry with its file and line, and what it has in common with the asked name.
  - Run at `32cb8b5`: every entry located in the tree by script, then read. koel has 62 entries on 42 tasks, soybean-admin 31 on 21. The table is under [Look-alikes](#look-alikes-22).
  - 86 of the 93 carry the asked name: on another declaration or use, in another case, or inside a longer name. 2 belong to a call question of soybean-admin and carry the name of a callee (`resetStore` in two other stores). 5 of soybean-admin are sibling names one word apart (clearLeftTabs, clearRightTabs, getTabByRoute, handleSelectSecondLevelMenu, isActiveSecondLevelMenuHasChildren). Only a search that is not exact returns those. I tick them as look-alikes and name them as weak. A sixth is weak in another way: `global-header/index.vue` under def-slot-typed-by-define-slots carries `header` only in `themeStore.header` (:41) and in its own path. Finding 5.
  - At `ad3cb71` two more entries shared only the asked line and no part of the name: `const activeTab = ref<SideSheetTab | null>(null)` under koel def-v-model-by-hand and `base: BaseLayout,` under soybean-admin def-route-view. I reported them and left the box open; #285 removed them.
- [x] **2.3 No key was bent to an answer.** The tree is the only source of a key, and no tool that navigates
      code found, confirmed or changed one.
      *Evidence:* each commit that changed an `expect` after the set landed
      (`git log --oneline -- bench/real/<name>/bench/tasks.json`), with the line of the tree that it, its pull
      request or the second reader gives as the reason.
  - koel, `git log --oneline -- bench/real/koel/bench/tasks.json`: `457eefd` (#273, the set lands with 38 tasks), `31ed6e2` (#279), `32cb8b5` (#285). Run: the 38 tasks are equal as JSON in `457eefd` and `31ed6e2`, so #279 added 47 tasks and changed no `expect`. #285 removed one exclusion of def-v-model-by-hand; the reason is SideSheet.vue:110, which declares the variable bound on the asked line and shares no name with `v-model` (this grading, box 2.2).
  - soybean-admin: `ad3cb71` (#283, the set lands), `32cb8b5` (#285). #285 removed one exclusion of def-route-view; the reason is src/router/elegant/imports.ts:13, the other half of the asked string.
  - Inside pull requests, before a set or its tasks landed, three keys changed after a reader had seen them: impl-rewind is asked at the abstract declaration, BasePlaybackService.ts:98 (#273); a constant that holds a component is asked as the constant, remote/App.vue:46 (#279); a slot is declared at its element, admin-layout/index.vue:134 (#283). Each names a line of the tree, and the last is the second reader's.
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
    language vue
    note: 2 set(s) together: 125 tasks (definition 56, resolution 14, references 34, implementation 5, call_hierarchy 9, hover 7)
    note: most tasks in one directory: 10 of 125 (8.0%) from koel/resources/assets/js/components/ui/equalizer; in one file: 5 of 125 (4.0%) from koel/resources/assets/js/components/ui/equalizer/Equalizer.vue
    note: 37 of 52 constructs asked
    note: deliberate gaps, 5 of 42 (11.9%) of the constructs a tree holds: 5 (attribute-fallthrough, slot-dynamic, slot-typed, provide-app, global-property)
    note: in no tree: 10 (component-namespaced, model-modifier, directive-local, plugin, script-src, css-module, options-mixin, jsx, functional-component, custom-element)
    ```

  - Constructs with a task, 37: the table under [Constructs](#constructs-31).
  - Gaps, 5 of the 42 constructs a tree holds (11.9%), all accepted:
    - **attribute-fallthrough** (koel; soybean-admin does not name it): accepted. Searched `useAttrs|\$attrs`: koel has 12 lines, of which three read `name` or `aria-label` from `useAttrs()` (ColorPicker.vue:17, TextArea.vue:19, TextInput.vue:20) and the others pass `$attrs` on whole; soybean-admin has 3 (svg-icon.vue:22, which reads class and style, and button-icon.vue:36). No line declares such an attribute, so each parent that sets it is as good an answer as the next.
    - **slot-dynamic** (soybean-admin; in no line of koel): accepted. layout-mode-card.vue:90 is `<slot :name="key">`, and `key` runs over the keys of an object of the script (:35). The element and the key can both be called the declaration.
    - **slot-typed** (soybean-admin; in no line of koel): accepted. Four components call `defineSlots` (admin-layout/index.vue:53 and three under page-tab), and each typed slot also has its element. Two readers did give two answers to such a slot (2.1, def-slot-typed-by-define-slots), which is the reason the profile names. The task is counted to slot-named. Finding 7.
    - **provide-app** (koel; in no line of soybean-admin): accepted. app.ts:19, `.provide(RouterKey, new Router())`, is the only one. The key is a constant (config/symbols.ts:9) and one function injects it (useRouter.ts:10), so a question at the key is answered by the constant. refs-key-provided-by-application counts the provide line as a use of it.
    - **global-property** (soybean-admin; in no line of koel): accepted. `$t(` stands in 47 .vue files; 45 import `$t` from the application's own module, where it is a binding of the script. Two use it without an import (vertical-hybrid-header-first.vue, views/home/index.vue), and that one is declared by vue-i18n, a dependency.
  - In no tree, 10, each searched again in both trees (`git grep -nE` over the .vue and .ts files; koel under resources/assets/js, soybean-admin under src and packages):
    - component-namespaced: a tag with a dot, `<[A-Z][A-Za-z]*\.[A-Z][A-Za-z]*[ />]` in .vue files: 0 and 0.
    - model-modifier: `v-model(:[a-zA-Z-]+)?\.[a-z]+|[mM]odifiers`: koel 2 lines, a `v-model.number` on an `<input>` (CrossfadePreferenceRow.vue:15) and the modifiers of a directive (directives/tooltip.ts:61); soybean-admin 0. No component reads a modifier of its model.
    - directive-local: a variable `vName` declared or imported: 0 and 0.
    - plugin: `\.use\(|install *[(:]`: koel 0. soybean-admin 7 lines and no `install`: three are `app.use` (locales/index.ts:19, router/index.ts:22, store/index.ts:11), each given an object that vue-i18n, vue-router or Pinia made; the others are axios, echarts and a Pinia plugin. No plugin is written in either tree. Finding 6.
    - script-src: `<(script|template|style)[^>]* src=`: 0 and 0.
    - css-module: `<style[^>]* module|\$style|useCssModule`: 0 and 0.
    - options-mixin: `mixins *:|extends *: *[A-Za-z]`: 0 and 0.
    - jsx: `git ls-files '*.tsx' '*.jsx'` prints nothing in either tree, and no script tag has `lang="tsx"` or `lang="jsx"`.
    - functional-component: `FunctionalComponent`: 0 and 0. Functions that return `h(`: koel 2, both the render of a component in a spec; soybean-admin 2 (use-svg-icon-render.ts:44, plugins/app.ts:40), both handed to a library as a renderer and used as no tag.
    - custom-element: `defineCustomElement|customElements`: 0 and 0.
  - Asked and not covered, since the lists leave frameworks out (`beyond`): in koel the application's own router, its typed event bus, an abstract class with its subclasses, methods of stores; in soybean-admin components that a build plugin registers, vue-i18n keys, generated files, the other packages of the workspace, fields added to RouteMeta.
- [x] **3.2 Depth.** Over the sets together at least 95 tasks, among them 40 definition, 12 resolution, 10
      references, 5 implementation, 4 hover and 3 call_hierarchy. These are the total and the floors of D.1 in the
      checklist, for the surfaces a real set asks. All six lanes met them in their grades of record.
      *Evidence:* the first note `check.mjs` prints for the language.
  - `note: 2 set(s) together: 125 tasks (definition 56, resolution 14, references 34, implementation 5, call_hierarchy 9, hover 7)`
  - Against the floors: 125 of 95 tasks, definition 56 of 40, resolution 14 of 12, references 34 of 10, implementation 5 of 5, hover 7 of 4, call_hierarchy 9 of 3. Implementation stands exactly on its floor.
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
  - Language: `note: most tasks in one directory: 10 of 125 (8.0%) from koel/resources/assets/js/components/ui/equalizer; in one file: 5 of 125 (4.0%) from koel/resources/assets/js/components/ui/equalizer/Equalizer.vue`
  - koel: `note: most tasks in one directory: 10 of 85 (11.8%) from resources/assets/js/components/ui/equalizer; in one file: 5 of 85 (5.9%) from resources/assets/js/components/ui/equalizer/Equalizer.vue`
  - soybean-admin: `note: most tasks in one directory: 4 of 40 (10.0%) from src/store/modules/auth; in one file: 4 of 40 (10.0%) from src/store/modules/auth/index.ts`
  - Largest feature of the language and of koel: the equalizer (Equalizer.vue with the four components only it uses), 9 tasks, 7.2% of 125 and 10.6% of 85: def-template-handler, def-exposed-method, def-prop-from-attribute, refs-emitted-event, refs-prop-points, callers-of-exposed-method, calls-from-apply-selection, calls-from-confirm-delete, hover-exposed-method. Counted by the declaration that answers, or for references, implementation and call_hierarchy by the asked one; def-renamed-import is not among them, as the profile says.
  - Largest feature of soybean-admin: the tab store (store/modules/tab with the file only it uses), 5 of 40 (12.5%): def-store-state-under-another-name, def-store-action-destructured, def-store-used-by-store, def-store-imported-function, callers-of-clear-tabs.
- [x] **3.4 Tool surface.** [The table below](../../real/GRADING.md#tool-surface) has a row for the language, its version is that of
      `bench/adapters/lsp/servers/`, and each framework extractor it names has a task or a gap with a reason.
      The surfaces a set must ask are the five of 1.3. What the server has beyond them is listed there and
      need not be asked.
      *Evidence:* the row, the `version` in the server's file, and the task ids.
  - The rows: "Vue | none | vue-language-server 3.4.4 | definition, references, hover, document_symbol | implementation, call_hierarchy, type hierarchy" and "Vue, beside it | | typescript-language-server 6.1.0 with `@vue/typescript-plugin` 3.4.4 | definition, references, implementation, call_hierarchy, hover, document_symbol | type hierarchy".
  - `bench/adapters/lsp/servers/vue-language-server.json`: `"version": "3.4.4"`, and under `beside` `"version": "6.1.0"`. The file states no version for the plugin; it reads it from the installed package.
  - The table names no framework extractor for Vue, so no task id is owed. The five surfaces of 1.3 are asked by both sets.
- [x] **3.5 Look-alikes.** In each set every resolution task and at least 40% of the definition tasks exclude a
      real look-alike (2.2) by `must_not_include`. 40% is the lowest share among the nine sets at `0c6795a`
      (mybatis, 6 of 15). In the lanes it runs from 3% (go, 2 of 63) to 24% (python, 18 of 75).
      *Evidence:* the note `check.mjs` prints with both shares.
  - koel: `note: a look-alike is excluded by definition 25 of 42 (59.5%) and resolution 11 of 11 (100.0%)`
  - soybean-admin: `note: a look-alike is excluded by definition 9 of 14 (64.3%) and resolution 3 of 3 (100.0%)`
  - Both at `32cb8b5`, after two exclusions left the keys (2.2). At `ad3cb71` the definition shares were 26 of 42 and 10 of 14.

## 4. The grader

- [x] **4.1 The grader is neither an author nor the reader.** They wrote and corrected no key of any set of the
      language, and they were not the second reader of 2.1.
      *Evidence:* who wrote the keys, from the pull requests that added or changed them, who read them, and the
      grader's own statement. The author field of a commit does not settle it.
  - Who wrote the keys, from the pull requests: koel #273 (38 tasks) and #279 (47 more), soybean-admin #283 (40). Each was written by its own session, which had no other part in this (from the record; every commit has the same author field and a co-author line of the model, which settles nothing, as the box says). #285 removed two exclusions; the coordinator wrote and merged it, on a finding of this grading.
  - Who read them: the readers A, C, D, E, F and G of 2.1.
  - My statement: I am a session that began with this grading. I wrote and corrected no key of koel or of soybean-admin and was no reader of 2.1. I reported the two exclusions that #285 removed. I did not write that change, and I did not look at it before it was merged.
- [x] **4.2 The grader read at least 20 keys of their own choice against the tree**, all kinds of surface
      among them, and at least 5 in each set. The lanes were graded on 16 to 21.
      *Evidence:* the ids, each with the lines read.
  - 24 keys, 13 of koel and 11 of soybean-admin, chosen by me and read in the tree before I opened any reader's answer to them: definition 8, resolution 3, references 7, implementation 2, call_hierarchy 2, hover 2. All 24 agree with the key. The ids and the lines are under [Keys read by the grader](#keys-read-by-the-grader-42).
- [x] **4.3 No score was opened before the grade was posted**: no report, artifact or results table of any tool.
      *Evidence:* the grader's statement.
  - **Ticked under a ruling, and open by the letter.** Two things reached me before this grade was posted. Both came with the task and neither was looked for.
  - At 10:30:51Z I read `bench/real/README.md`, the description of the directory I was grading. Its "Known limit" paragraphs name, by id, tasks that a language server fails: four of koel (def-global-component and def-global-directive by the names they ask, `Icon` and `v-koel-tooltip`, then callers-of-exposed-method and calls-from-apply-selection) and three of mybatis. None of the four is among the 24 keys of 4.2.
  - At 10:36:27Z, after my list of 4.2 was posted (10:35:04Z), I read reader A's report for box 2.1. It quotes how many tasks of the two older sets tools passed. From then on I struck every line that names a tool from a report before reading it.
  - No judgement in this file leans on either: every box is evidenced by the tree, the keys and the readers' answers.
  - The ruling of the coordinator (2026-12-24T10:37:11Z, on the project's record and not on the issue): the box is ticked, the grade file says all of it, and a reader who does not accept the ruling should read the grade as none. Finding 1.

---

## Grade

Section 1: 5 of 5. Section 2: 3 of 3. Section 3: 5 of 5. Section 4: 3 of 3, with 24 keys read. Every box is ticked: **real-S (vue: koel, soybean-admin; 5 gaps) at `32cb8b5`**, by the table of grade words.

Ticked only under a ruling: 4.3. A reader who does not accept that ruling should read this grade as none.

The grade says what the profile says a real-S says, and no more. Ten constructs of the Vue list are in neither tree and stay unproven. The frameworks under `beyond` are asked, not covered. It says nothing about a tool, and it does not stand in one column with a lane grade.

## Findings

By severity. None of them opens a box by the letter of the profile; 1 is where a stricter reader would.

1. **4.3 cannot be kept by a grader who reads the directory they grade** (profile; medium). `bench/real/README.md` names by id seven tasks that a server fails, and a reader's report in the trail of 2.1 quoted totals. Either those paragraphs move to a file the profile tells the grader not to open, or 4.3 says that a known limit named in the README is no score.
2. **No copy was made by an author** (2.1; medium). The box says the author makes the reader's copy. A first reader made those of round two, the coordinator those of the later rounds. The copies are clean, which I checked, but the rule and the practice differ: one of them should change.
3. **The older-set sentence of 2.1 speaks of sets, the practice went by tasks** (profile; low). 14 tasks of koel were added after `0c6795a` and first read with ids and full notes. By the letter they stayed read; round five read them again from clean copies, so nothing rests on the letter now. The sentence should say "a task that was in the tree".
4. **refs-async-component stands on a rule of the notes** (koel; low). A reader without the rule counted 3 and defended it. The key is right by the general rule for references, and the notes now say so for a constant that holds a component. A set where a second file did not declare a constant of the same name would not need the rule.
5. **Five exclusions of soybean-admin are sibling names, and a sixth shares a common word** (2.2; low): clearLeftTabs, clearRightTabs, getTabByRoute, handleSelectSecondLevelMenu, isActiveSecondLevelMenuHasChildren, and the file global-header/index.vue for the slot `header`. An exact search for the asked name does not return their declarations. If 2.2 means an exact search, four tasks lose their look-alike, three of them definition tasks, and 3.5 would still hold with 6 of 14 (42.9%).
6. **plugin is given as absent in soybean-admin, which has three `app.use` calls** (3.1; low). The plugins are objects that libraries made, and no `install` is written in the tree, so "absent" is defensible. Read as a gap (the declaration is in a dependency), the language has 6 gaps of 43 (14.0%), still under 20%, and the grade words would say 6.
7. **slot-typed is a gap and is asked** (3.1; low). def-slot-typed-by-define-slots asks a slot that `defineSlots` types and is counted to slot-named. The gap is fair, since two readers split on it, but the coverage file could count the task to slot-typed and have 4 gaps.
8. **Three keys changed after their last blind reading and were not read again** (2.1; low): koel def-v-model-by-hand and soybean-admin def-route-view (an exclusion removed by #285), soybean-admin def-slot-typed-by-define-slots (the key took the second reader's line). In each the blind answer is the key's answer. A reading from a copy would close it.
9. **`known_sites` is defined for "a definition"** in the notes of soybean-admin, and resolution-same-action-in-three-stores has one (1.4; nit).

---

## Readings (2.1)

Answers are shortened to the last two parts of the path. For references and implementation the answer is the count, for call_hierarchy the number of lines given; the lines themselves were compared by script. "same" means the answer is the key at `32cb8b5`.

### koel

**Reader A, key at `2bab48b`, with ids and full notes** (38)

| No. | Task | Answer | Against the key at `32cb8b5` |
| --- | --- | --- | --- |
| 1 | def-template-handler | equalizer/Equalizer.vue:64 | same |
| 2 | def-exposed-method | equalizer/EqualizerBands.vue:106 | same |
| 3 | def-emitted-event | message-toaster/MessageToast.vue:61 | same |
| 4 | def-prop-from-attribute | equalizer/EqualizerHeader.vue:48 | same |
| 5 | def-v-model-argument | smart-playlist/SmartPlaylistFormTabs.vue:69 | same |
| 6 | def-composable-function | composables/useLyricsOverlay.ts:7 | same |
| 7 | def-store-method | stores/radioStationStore.ts:117 | same |
| 8 | def-named-slot | ui/ShelfSection.vue:8 | same |
| 9 | def-global-component | js/app.ts:20 | same |
| 10 | def-global-directive | js/app.ts:23 | same |
| 11 | def-abstract-method | services/BasePlaybackService.ts:102 | same |
| 12 | def-renamed-import | config/audio.ts:1 | same |
| 13 | def-type-from-component | screens/SettingsScreen.vue:85 | same |
| 14 | resolution-handler-beside-event | message-toaster/MessageToaster.vue:91 | same |
| 15 | resolution-wrapped-library-function | utils/helpers.ts:142 | same |
| 16 | resolution-ambient-type | js/types.d.ts:346 | same |
| 17 | resolution-service-by-key | services/RadioPlaybackService.ts:110 | same |
| 18 | refs-component-hook-slot | count 9 | same |
| 19 | refs-component-with-closing-tags | count 8 | same |
| 20 | refs-composable-use-download | count 17 | same |
| 21 | refs-force-reload-window | count 12 | same |
| 22 | refs-function-from-template | count 3 | same |
| 23 | refs-emitted-event | count 3 | same |
| 24 | refs-prop-points | count 12 | same |
| 25 | refs-type-from-component | count 8 | same |
| 26 | refs-store-method | count 7 | same |
| 27 | impl-playback-service | count 2 | same |
| 28 | impl-rotate-repeat-mode | count 2 | same |
| 29 | impl-rewind-from-component | services/QueuePlaybackService.ts:625, services/RadioPlaybackService.ts:98 | the task is gone: it was asked at MiniPlayer.vue then and is impl-rewind now (round four) |
| 30 | callers-of-exposed-method | 2 lines | same |
| 31 | callers-of-clear-silently | 1 lines | same |
| 32 | callers-of-replace-playables | 3 lines | same |
| 33 | calls-from-apply-selection | 3 lines | same |
| 34 | calls-from-confirm-delete | 3 lines | same |
| 35 | hover-exposed-method | equalizer/EqualizerBand.vue:42 | same: names the declaration, and the keyed text is in the comment above it |
| 36 | hover-force-reload-window | utils/helpers.ts:101 | same: names the declaration, and the keyed text is in the comment above it |
| 37 | hover-renamed-import | utils/supports.ts:16 | same: names the declaration, and the keyed text is in the comment above it |
| 38 | hover-function-in-template | utils/formatters.ts:34 | same: names the declaration, and the keyed text is in the comment above it |

**Reader C, key at `db12188`, with ids and full notes** (26)

| No. | Task | Answer | Against the key at `32cb8b5` |
| --- | --- | --- | --- |
| 1 | def-slot-prop | app-footer/AudioPlayer.vue:4 | same |
| 2 | def-renamed-slot-prop | album/AlbumTable.vue:76 | same |
| 3 | def-slot-prop-on-v-for | ui/VirtualScroller.vue:15 | same |
| 4 | refs-named-slot | count 4 | same |
| 5 | def-slot-through-slots-object | sidebar/SidebarItem.vue:32 | same |
| 6 | refs-injection-key | count 50 | same |
| 7 | refs-injection-key-of-composable | count 14 | same |
| 8 | refs-injection-key-two-providers | count 14 | same |
| 9 | def-directive-object | directives/focus.ts:3 | same |
| 10 | refs-directive-by-string | count 25 | same |
| 11 | def-default-v-model | two-factor/OneTimeCodeInput.vue:24 | same |
| 12 | def-v-model-by-hand | side-sheet/SideSheetTabHeader.vue:58 | same |
| 13 | def-method-through-use-template-ref | two-factor/TwoFactorChallengeInput.vue:81 | same |
| 14 | def-template-ref-by-string | two-factor/TwoFactorChallengeForm.vue:3 | same |
| 15 | def-component-type-parameter | ui/BasicListSorter.vue:31 | same |
| 16 | resolution-v-for-alias | ui/BasicListSorter.vue:14 | same |
| 17 | def-bus-event-by-string | config/events.ts:22 | same |
| 18 | refs-bus-event | count 4 | same |
| 19 | def-static-method-through-composable | js/router.ts:259 | same |
| 20 | def-route-by-name | config/routes.ts:128 | same |
| 21 | def-as-const-member | config/hooks.ts:2 | same |
| 22 | def-re-export | services/httpUpload.ts:16 | same |
| 23 | def-prop-from-shorthand-attribute | album/AlbumCard.vue:64 | same |
| 24 | refs-prop-read-by-shorthand | count 3 | same |
| 25 | def-function-in-second-script | podcast/EpisodeItem.vue:64 | same |
| 26 | def-destructured-prop | podcast/PodcastItem.vue:65 | same |

**Reader C, part 3, key at `c4b0661`: a numbered copy without ids, full notes** (15)

| No. | Task | Answer | Against the key at `32cb8b5` |
| --- | --- | --- | --- |
| 1 | resolution-parameter-over-ref | side-sheet/SideSheet.vue:143 | same |
| 2 | resolution-prop-through-recursive-tag | sidebar/PlaylistFolderSidebarItem.vue:43 | same |
| 3 | refs-component-in-dynamic-table | count 1 | same |
| 4 | resolution-local-over-exports | radio/RadioStationContextMenu.vue:41 | same |
| 5 | def-prop-through-this | screens/AlbumScreen.spec.ts:31 | same |
| 6 | resolution-prop-in-bound-object | home/AlbumArtistShelf.vue:42 | same |
| 7 | resolution-store-state | stores/overviewStore.ts:9 | same |
| 8 | def-setup-return | settings/BrandingImageField.spec.ts:11 | same |
| 9 | def-binding-in-style-block | ui/VirtualGridScroller.vue:121 | same |
| 10 | refs-key-provided-by-application | count 6 | same |
| 11 | def-directive-in-options | directives/hideBrokenIcon.ts:3 | same |
| 12 | refs-async-component | count 1 | same |
| 13 | def-inject-by-string | remote/App.vue:56 | same |
| 14 | resolution-store-method-through-this | stores/podcastStore.ts:10 | same |
| 15 | def-component-in-render-function | utils/helpers.spec.ts:102 | same |

**Reader D, round two, key at `c4b0661`: a numbered copy without ids, notes less the struck passages** (26)

| No. | Task | Answer | Against the key at `32cb8b5` |
| --- | --- | --- | --- |
| 1 | def-static-method-through-composable | js/router.ts:259 | same |
| 2 | def-route-by-name | config/routes.ts:128 | same |
| 3 | def-prop-from-shorthand-attribute | album/AlbumCard.vue:64, album/AlbumGrid.vue:27 | same |
| 4 | def-renamed-slot-prop | album/AlbumTable.vue:76 | same |
| 5 | def-bus-event-by-string | config/events.ts:22 | same |
| 6 | def-template-ref-by-string | two-factor/TwoFactorChallengeForm.vue:3 | same |
| 7 | def-default-v-model | two-factor/OneTimeCodeInput.vue:24 | same |
| 8 | def-abstract-method | services/BasePlaybackService.ts:102 | same |
| 9 | def-v-model-by-hand | side-sheet/SideSheetTabHeader.vue:58 | same |
| 10 | def-slot-through-slots-object | sidebar/SidebarItem.vue:32 | same |
| 11 | refs-component-in-dynamic-table | count 1 | same |
| 12 | resolution-ambient-type | js/types.d.ts:346 | same |
| 13 | resolution-wrapped-library-function | utils/helpers.ts:142 | same |
| 14 | def-prop-through-this | screens/AlbumScreen.spec.ts:31 | same |
| 15 | resolution-prop-in-bound-object | home/AlbumArtistShelf.vue:42 | same |
| 16 | def-setup-return | settings/BrandingImageField.spec.ts:11 | same |
| 17 | resolution-v-for-alias | ui/BasicListSorter.vue:14 | same |
| 18 | def-component-type-parameter | ui/BasicListSorter.vue:31 | same |
| 19 | def-global-component | js/app.ts:20 | same |
| 20 | def-global-directive | js/app.ts:23 | same |
| 21 | def-binding-in-style-block | ui/VirtualGridScroller.vue:121 | same |
| 22 | resolution-service-by-key | services/RadioPlaybackService.ts:110 | same |
| 23 | def-directive-in-options | directives/hideBrokenIcon.ts:3 | same |
| 24 | refs-async-component | count 3 | differs: 3, where the key has 1 (below) |
| 25 | def-inject-by-string | remote/App.vue:56 | same |
| 26 | def-re-export | services/httpUpload.ts:16 | same |

**Reader E, round three, key at `ad3cb71`: a numbered copy without ids, the notes as they stood before the rules for these six tasks were written** (6)

| No. | Task | Answer | Against the key at `32cb8b5` |
| --- | --- | --- | --- |
| 1 | def-field-of-reactive-store | stores/podcastStore.ts:7 | same |
| 2 | refs-destructured-prop | count 3 | same |
| 3 | def-prop-in-render-function | ui/Popover.vue:14 | same |
| 4 | def-member-of-injected-value | config/symbols.ts:52 | same |
| 5 | def-directive-of-options-in-template | directives/hideBrokenIcon.ts:3 | same |
| 6 | def-event-of-async-component | auth/Auth.vue:43 | same |

**Reader F, round four, key at `ad3cb71`: a numbered copy without ids, notes less the struck passages** (1)

| No. | Task | Answer | Against the key at `32cb8b5` |
| --- | --- | --- | --- |
| 1 | impl-rewind | count 2 | same |

**Reader G, round five, key at `32cb8b5`: a numbered copy without ids, notes less the struck passages** (14)

| No. | Task | Answer | Against the key at `32cb8b5` |
| --- | --- | --- | --- |
| 1 | def-directive-object | directives/focus.ts:3 | same |
| 2 | refs-directive-by-string | count 25 | same |
| 3 | def-as-const-member | config/hooks.ts:2 | same |
| 4 | refs-prop-read-by-shorthand | count 3 | same |
| 5 | def-method-through-use-template-ref | two-factor/TwoFactorChallengeInput.vue:81 | same |
| 6 | def-slot-prop | app-footer/AudioPlayer.vue:4 | same |
| 7 | def-function-in-second-script | podcast/EpisodeItem.vue:64 | same |
| 8 | def-destructured-prop | podcast/PodcastItem.vue:65 | same |
| 9 | def-slot-prop-on-v-for | ui/VirtualScroller.vue:15 | same |
| 10 | refs-named-slot | count 4 | same |
| 11 | refs-bus-event | count 4 | same |
| 12 | refs-injection-key | count 50 | same |
| 13 | refs-injection-key-two-providers | count 14 | same |
| 14 | refs-injection-key-of-composable | count 14 | same |

### soybean-admin

**Reader C, key at `ab57e30`, with ids and full notes** (40)

| No. | Task | Answer | Against the key at `32cb8b5` |
| --- | --- | --- | --- |
| 1 | def-store-state-under-another-name | tab/index.ts:43 | same |
| 2 | def-store-getter | auth/index.ts:39 | same |
| 3 | def-store-action-destructured | tab/index.ts:331 | same |
| 4 | def-store-used-by-store | tab/index.ts:142 | same |
| 5 | def-store-state-from-hook | app/index.ts:21 | same |
| 6 | def-store-imported-function | tab/shared.ts:42 | same |
| 7 | def-injected-context-function | context/index.ts:56 | same |
| 8 | def-i18n-key | langs/en-us.json:13, langs/zh-cn.json:13 | same |
| 9 | def-route-by-name | elegant/routes.ts:67 | same |
| 10 | def-route-view | elegant/imports.ts:23 | same |
| 11 | def-kebab-case-tag | typings/components.d.ts:24 | same |
| 12 | def-constant-of-workspace-package | src/constant.ts:5 | same |
| 13 | def-slot-typed-by-define-slots | admin-layout/index.vue:44 | same as the key stands: the reader gave the member at :44 and the element at :134 beside it; the key now has them the other way round |
| 14 | def-event-kebab-case | components/first-level-menu.vue:25 | same |
| 15 | resolution-same-action-in-three-stores | theme/index.ts:91 | same |
| 16 | resolution-global-namespace-type | typings/app.d.ts:243 | same |
| 17 | resolution-route-meta-field | typings/router.d.ts:32 | same |
| 18 | refs-store-state | count 12 | same |
| 19 | refs-store-action | count 8 | same |
| 20 | refs-plugin-registered-component | count 12 | same |
| 21 | refs-kebab-case-tag | count 2 | same |
| 22 | refs-inject-hook | count 8 | same |
| 23 | refs-injected-context-value | count 9 | same |
| 24 | refs-hook-of-workspace-package | count 24 | same |
| 25 | refs-prop-kebab-case | count 12 | same |
| 26 | refs-named-slot | count 6 | same |
| 27 | refs-emitted-event | count 3 | same |
| 28 | refs-generated-function | count 8 | same |
| 29 | refs-type-and-component-of-one-name | count 4 | same |
| 30 | refs-i18n-key | count 3 | same |
| 31 | refs-function-called-in-templates | count 11 | same |
| 32 | impl-request-instance | count 3 | same |
| 33 | impl-service-config | count 2 | same |
| 34 | callers-of-clear-tabs | 6 lines | same |
| 35 | callers-of-reset-route-cache | 3 lines | same |
| 36 | calls-from-handle-routes | 7 lines | same |
| 37 | calls-from-login | 7 lines | same: the reader wrote router.ts:98 for the function declared at :96 |
| 38 | hover-hook-of-workspace-package | src/use-context.ts:15 | same: names the declaration, and the keyed text is in the comment above it |
| 39 | hover-colour-function | shared/colord.ts:59 | same: names the declaration, and the keyed text is in the comment above it |
| 40 | hover-route-meta-field | typings/router.d.ts:63 | same: names the declaration, and the keyed text is in the comment above it |

**Reader D, round two, key at `e24203b`: a numbered copy without ids, notes less the struck passages** (12)

| No. | Task | Answer | Against the key at `32cb8b5` |
| --- | --- | --- | --- |
| 1 | def-i18n-key | langs/en-us.json:13, langs/zh-cn.json:13, typings/app.d.ts:325 | same |
| 2 | def-kebab-case-tag | typings/components.d.ts:24 | same |
| 3 | def-route-by-name | elegant/routes.ts:67 | same |
| 4 | def-slot-typed-by-define-slots | admin-layout/index.vue:134 | same as the key stands; it differed from the key read, which had the member of the type at :44 (below) |
| 5 | def-store-imported-function | tab/shared.ts:42 | same |
| 6 | def-store-state-from-hook | app/index.ts:21 | same |
| 7 | resolution-global-namespace-type | typings/app.d.ts:243 | same |
| 8 | def-store-state-under-another-name | tab/index.ts:43 | same |
| 9 | def-route-view | elegant/imports.ts:23 | same |
| 10 | resolution-route-meta-field | typings/router.d.ts:32 | same |
| 11 | hover-route-meta-field | typings/router.d.ts:66 | same |
| 12 | impl-service-config | count 2 | same |

**Reader F, round four, key at `ad3cb71`: a numbered copy without ids, notes less the struck passages** (28)

| No. | Task | Answer | Against the key at `32cb8b5` |
| --- | --- | --- | --- |
| 1 | impl-request-instance | count 3 | same |
| 2 | refs-hook-of-workspace-package | count 24 | same |
| 3 | refs-type-and-component-of-one-name | count 4 | same |
| 4 | refs-emitted-event | count 3 | same |
| 5 | refs-prop-kebab-case | count 12 | same |
| 6 | refs-function-called-in-templates | count 11 | same |
| 7 | def-store-getter | auth/index.ts:39 | same |
| 8 | hover-colour-function | shared/colord.ts:65 | same |
| 9 | refs-injected-context-value | count 9 | same |
| 10 | hover-hook-of-workspace-package | src/use-context.ts:20 | same |
| 11 | refs-inject-hook | count 8 | same |
| 12 | def-event-kebab-case | components/first-level-menu.vue:25 | same |
| 13 | def-injected-context-function | context/index.ts:56 | same |
| 14 | def-store-action-destructured | tab/index.ts:331 | same |
| 15 | refs-named-slot | count 6 | same |
| 16 | resolution-same-action-in-three-stores | theme/index.ts:91 | same |
| 17 | refs-generated-function | count 8 | same |
| 18 | def-constant-of-workspace-package | src/constant.ts:5 | same |
| 19 | refs-store-state | count 12 | same |
| 20 | calls-from-login | 11 lines | same |
| 21 | refs-store-action | count 8 | same |
| 22 | def-store-used-by-store | tab/index.ts:142 | same |
| 23 | callers-of-reset-route-cache | 3 lines | same |
| 24 | calls-from-handle-routes | 10 lines | same |
| 25 | callers-of-clear-tabs | 11 lines | same |
| 26 | refs-i18n-key | count 3 | same |
| 27 | refs-plugin-registered-component | count 12 | same |
| 28 | refs-kebab-case-tag | count 2 | same |

## Struck from the notes (2.1)

Passages taken out of the notes for the copies of round two, because each answers a task. The copies of the later rounds are the notes of `ad3cb71` less the same passages, where they still stood.

### koel

- "For a component or directive registered on the application the answer is the registration in app.ts, the application that the asked component runs in; for an event of the event bus, the member of Events; for a route name, the name entry in config/routes.ts; for inject('name'), the provide call of the application that gives the same string, and the declaration of the value provided may be returned beside it, while what a spec provides is no answer; for the string in useTemplateRef('name'), the ref attribute of the template."
- "An attribute without a value (:name) names the prop it sets, or on a <slot> element the slot prop, and the declaration of the value it reads may be returned beside the answer."
- "A use of a name that only the template binds, in a slot scope or as the alias of a v-for, asks for the line of the template that binds it, also where the slot scope renames the slot prop."
- "An event of the event bus is declared as a member of the interface Events in config/events.ts, and"
- "A v-model without an argument names the model that defineModel declares without a name; in a component without defineModel it names the prop modelValue, and the emit of update:modelValue may be returned beside it."
- "A call through playback(type) resolves by the type map of playbackManager.ts: 'radio' to RadioPlaybackService, 'current' to the abstract base class."
- "and $slots.name in that component names the same element. For a question asked at $slots.name, and only there, the template tag of a parent that fills the slot may be returned beside it"
- "A component named in a table that <component :is> reads has a site at its entry there."
- "A declaration in types.d.ts is global and is used without an import."
- "A prop of the Options API is declared by its string in the props option, and a name in a directives option asks for the directive object."
- "An object that v-bind spreads on <component :is> sets the props of the component that stands in the same entry, so a key of that object names a prop of it."
- "A name in the template string of such a component asks for the constant that setup() returns under it, and the return may be returned beside it;"
- "A type parameter of a component is declared in the generic attribute of the script tag."
- "for a name registered on the application, the other registrations of it, the test harness included, and the directive object"
- "only where v-bind names a binding of the script, which is a use of that binding"
- "A component loaded by defineAsyncComponent is held by a constant, so references to it are asked at that constant and are the uses of the constant in its file."
- "A line that exports a name again from another module may be returned beside the declaration."

### soybean-admin

- "the second declaration of a component in components.d.ts, and the entries of a translation in the two locale files or in the type of their schema"
- "An i18n key resolves to its entry in each of the two locale files, and the answer is both, exact_count of them."
- "src/typings/components.d.ts is written by the components plugin and declares components that templates use without an import, each of them twice: a member of GlobalComponents, which is the declaration asked from or answered, and a const for TSX. The path in it is no site. An icon tag has no .vue file, so its line there is the only declaration; a tag that is missing from that file is not asked about."
- "src/router/elegant/routes.ts, imports.ts and transform.ts are written by the router plugin. A route is declared by its name in routes.ts, and the view of a route by its key in the views table of imports.ts."
- "The path of the same route in routeMap and RouteMap may be returned beside it. The unions of route keys in src/typings/elegant-router.d.ts are types and no declaration of a route."
- "A slot that defineSlots types is declared by the member of that type, and the <slot> element of the same component may be returned beside it. Without defineSlots the <slot> element is the declaration."
- "A function that a store imports and returns is declared in the file it is imported from."
- "A destructuring that renames (bool: reloadFlag) declares the new name."
- "A declaration in a .d.ts file under src/typings is global and is used without an import; the augmentation of RouteMeta in router.d.ts declares the fields of meta."
- "also where it gives the value another name (tabs: allTabs)"
- "An interface that extends a type computed from the asked one (Pick) is none of them."

## Look-alikes (2.2)

Every `must_not_include` entry at `32cb8b5`. An entry is a path or a text; "where" is the line it matches, or for a path the line of that file that carries the name. Paths are shortened to their last two parts.

### koel

| Task | Asked name | Excluded | Where | In common with the asked name |
| --- | --- | --- | --- | --- |
| def-exposed-method | `loadPreset` | `visualizers/projectm/index.ts` | projectm/index.ts:45 | the same name |
| def-emitted-event | `dismiss` | `const dismiss = () => {` | message-toaster/MessageToast.vue:92 | the same name |
| def-emitted-event | `dismiss` | `const dismiss = (id: string) => {` | message-toaster/MessageToaster.vue:91 | the same name |
| def-prop-from-attribute | `custom-selected` | `const customSelected = computed(` | equalizer/Equalizer.vue:43 | the same name in another case |
| def-v-model-argument | `rule-groups` | `const ruleGroups = ref<SmartPlaylistRuleGroup[]>` | smart-playlist/CreateSmartPlaylistForm.vue:46, smart-playlist/EditSmartPlaylistForm.vue:45 | the same name in another case |
| def-store-method | `toggleFavorite` | `resources/assets/js/stores/albumStore.ts` | stores/albumStore.ts:143 | the same name |
| def-store-method | `toggleFavorite` | `resources/assets/js/stores/artistStore.ts` | stores/artistStore.ts:143 | the same name |
| def-store-method | `toggleFavorite` | `resources/assets/js/stores/playableStore.ts` | stores/playableStore.ts:475 | the same name |
| def-store-method | `toggleFavorite` | `resources/assets/js/stores/podcastStore.ts` | stores/podcastStore.ts:44 | the same name |
| def-named-slot | `actions` | `screens/search/SearchResultBlock.vue` | search/SearchResultBlock.vue:8 | the same name |
| def-abstract-method | `seekTo` | `resources/assets/js/services/QueuePlaybackService.ts` | services/QueuePlaybackService.ts:634 | the same name: the method that overrides the abstract one |
| def-abstract-method | `seekTo` | `resources/assets/js/services/RadioPlaybackService.ts` | services/RadioPlaybackService.ts:102 | the same name |
| resolution-handler-beside-event | `dismiss` | `message-toaster/MessageToast.vue` | message-toaster/MessageToast.vue:61 | the same name |
| resolution-wrapped-library-function | `defineAsyncComponent` | `defineAsyncComponent as baseDefineAsyncComponent` | utils/helpers.ts:4 | the same name |
| resolution-ambient-type | `SmartPlaylistRuleGroup` | `smart-playlist/SmartPlaylistRuleGroup.vue` | smart-playlist/SmartPlaylistRuleGroup.vue | the same name: a component file called like the type |
| resolution-service-by-key | `toggle` | `resources/assets/js/services/QueuePlaybackService.ts` | services/QueuePlaybackService.ts:385 | the same name |
| resolution-service-by-key | `toggle` | `resources/assets/js/services/BasePlaybackService.ts` | services/BasePlaybackService.ts:96 | the same name |
| refs-function-from-template | `dismiss` | `components/ui/message-toaster/MessageToaster.vue` | message-toaster/MessageToaster.vue:91 | the same name |
| refs-emitted-event | `commit` | `(e: 'commit'): void` | equalizer/EqualizerBands.vue:50 | the same name |
| refs-emitted-event | `commit` | `@commit="save"` | equalizer/Equalizer.vue:13 | the same name |
| impl-rewind | `rewind` | `components/mini-player/MiniPlayer.vue` | mini-player/MiniPlayer.vue:179 | the same name |
| def-slot-prop | `progress` | `layout/app-footer/SongWaveform.vue` | app-footer/SongWaveform.vue:20 | the same name |
| def-renamed-slot-prop | `row` | `const openContextMenuForRow = async (row: SelectableRow<Album>` | album/AlbumTable.vue:138 | the same name |
| def-slot-prop-on-v-for | `item` | `ui/VirtualGridScroller.vue` | ui/VirtualGridScroller.vue:23 | the same name: a slot prop item on a slot with a v-for, in another scroller |
| refs-named-slot | `actions` | `screens/search/SearchResultBlock.vue` | search/SearchResultBlock.vue:8 | the same name |
| def-slot-through-slots-object | `badge` | `badge?: () => string \| null` | sidebar/SidebarManageSection.vue:48 | the same name |
| def-directive-object | `focus` | `context-menu/ContextMenuItem.vue` | context-menu/ContextMenuItem.vue:39 | the same name: a function focus of the component |
| def-default-v-model | `v-model` | `two-factor/TwoFactorChallengeInput.vue` | two-factor/TwoFactorChallengeInput.vue:52 | a default model declared by the same text in the component beside it |
| def-default-v-model | `v-model` | `v-model="digits[i]"` | two-factor/OneTimeCodeInput.vue:7 | the same name |
| def-method-through-use-template-ref | `reset` | `resources/assets/js/stores/albumStore.ts` | stores/albumStore.ts:175 | the same name |
| def-method-through-use-template-ref | `reset` | `resources/assets/js/stores/artistStore.ts` | stores/artistStore.ts:126 | the same name |
| def-method-through-use-template-ref | `reset` | `resources/assets/js/stores/podcastStore.ts` | stores/podcastStore.ts:40 | the same name |
| def-component-type-parameter | `T` | `composables/useForm.ts` | composables/useForm.ts:11 | the same name: a type parameter T of another file |
| resolution-v-for-alias | `item` | `(item: BasicListSorterDropDownItem<T>) => item.field` | ui/BasicListSorter.vue:51 | the same name |
| def-static-method-through-composable | `url` | `const url = new URL(link.href, location.href)` | js/router.ts:125 | the same name |
| def-re-export | `postWithProgress` | `services/uploadService.spec.ts` | services/uploadService.spec.ts:18 | the same name |
| def-prop-from-shorthand-attribute | `show-release-year` | `const { album, showReleaseYear } = toRefs(props)` | album/AlbumCard.vue:78 | the same name in another case |
| refs-prop-read-by-shorthand | `showReleaseYear` | `components/album/AlbumCard.vue` | album/AlbumCard.vue:78 | the same name |
| refs-prop-read-by-shorthand | `showReleaseYear` | `components/screens/ArtistScreen.vue` | screens/ArtistScreen.vue:80 | the same name in another case |
| def-destructured-prop | `podcast` | `components/podcast/PodcastCard.vue` | podcast/PodcastCard.vue:11 | the same name |
| resolution-parameter-over-ref | `activeTab` | `const activeTab = ref<SideSheetTab \| null>(null)` | side-sheet/SideSheet.vue:110 | the same name |
| resolution-local-over-exports | `playbackService` | `services/RadioPlaybackService.ts` | services/RadioPlaybackService.ts:119 | the same name |
| resolution-local-over-exports | `playbackService` | `services/QueuePlaybackService.ts` | services/QueuePlaybackService.ts:677 | the same name |
| resolution-local-over-exports | `playbackService` | `layout/app-footer/index.vue` | app-footer/index.vue:125 | the same name |
| resolution-store-method-through-this | `byId` | `stores/playlistStore.ts` | stores/playlistStore.ts:77 | the same name |
| resolution-store-method-through-this | `byId` | `stores/playableStore.ts` | stores/playableStore.ts:421 | the same name |
| resolution-store-method-through-this | `byId` | `stores/radioStationStore.ts` | stores/radioStationStore.ts:35 | the same name |
| resolution-store-state | `state` | `stores/recentlyPlayedStore.ts` | stores/recentlyPlayedStore.ts:17 | the same name |
| resolution-store-state | `state` | `stores/albumStore.ts` | stores/albumStore.ts:28 | the same name |
| resolution-store-state | `state` | `stores/artistStore.ts` | stores/artistStore.ts:29 | the same name |
| resolution-prop-in-bound-object | `stateKey` | `home/PlayableShelf.vue` | home/PlayableShelf.vue:43 | the same name |
| resolution-prop-through-recursive-tag | `folder` | `const { folder } = toRefs(props)` | sidebar/PlaylistFolderSidebarItem.vue:47, playlist/PlaylistFolderContextMenu.vue:34 | the same name |
| resolution-prop-through-recursive-tag | `folder` | `v-for="folder in rootFolders"` | sidebar/SidebarPlaylistsSection.vue:15 | the same name |
| refs-async-component | `Auth` | `resources/assets/js/App.vue` | js/App.vue:79 | the same name |
| def-inject-by-string | `state` | `remote/components/RemoteFooter.spec.ts` | components/RemoteFooter.spec.ts:23 | the same name |
| def-prop-through-this | `album` | `album?: Album,` | album/AlbumCard.spec.ts:30, screens/AlbumScreen.spec.ts:42 | the same name |
| def-setup-return | `model` | `const { model } = renderComponent()` | settings/BrandingImageField.spec.ts:43 | the same name |
| def-event-of-async-component | `logged-in` | `auth/CredentialsLoginForm.vue` | auth/CredentialsLoginForm.vue:47 | the same name in another case |
| def-event-of-async-component | `logged-in` | `auth/PasskeyLoginButton.vue` | auth/PasskeyLoginButton.vue:26 | the same name in another case |
| def-event-of-async-component | `logged-in` | `sso/SsoLoginOptions.vue` | sso/SsoLoginOptions.vue:17 | the same name in another case |
| def-directive-of-options-in-template | `hide-broken-icon` | `resources/assets/js/app.ts` | js/app.ts:24 | the same directive registered as koel-hide-broken-icon, the name inside a longer one |
| def-field-of-reactive-store | `podcasts` | `stores/searchStore.ts` | stores/searchStore.ts:12 | the same name |

### soybean-admin

| Task | Asked name | Excluded | Where | In common with the asked name |
| --- | --- | --- | --- | --- |
| def-store-state-under-another-name | `tabs` | `const tabs = ref<App.Global.Tab[]>([]);` | tab/index.ts:32 | the same name |
| def-store-getter | `isLogin` | `src/router/guard/route.ts` | guard/route.ts:27 | the same name |
| def-store-used-by-store | `clearTabs` | `async function clearLeftTabs(` | tab/index.ts:223 | a sibling name, one word apart; its body calls clearTabs at :229 (weak) |
| def-store-used-by-store | `clearTabs` | `async function clearRightTabs(` | tab/index.ts:237 | a sibling name, one word apart; its body calls clearTabs at :240 and :249 (weak) |
| def-store-imported-function | `getTabIdByRoute` | `export function getTabByRoute(` | tab/shared.ts:62 | a sibling name, one word apart; its body calls getTabIdByRoute at :73 (weak) |
| def-injected-context-function | `handleSelectFirstLevelMenu` | `function handleSelectSecondLevelMenu(` | context/index.ts:99 | a sibling name, one word apart, declared beside it (weak) |
| def-kebab-case-tag | `icon-gridicons-fullscreen` | `IconGridiconsFullscreenExit` | typings/components.d.ts:25, typings/components.d.ts:100 | the name inside a longer one |
| def-constant-of-workspace-package | `BACKEND_ERROR_CODE` | `packages/alova/` | packages/alova/ (8 files), e.g. packages/alova/src/constant.ts:2 | the same name: a constant of another package |
| def-slot-typed-by-define-slots | `header` | `src/layouts/modules/global-header/index.vue` | global-header/index.vue:41 | header in themeStore.header, and in the name of the file that fills the slot (weak) |
| def-event-kebab-case | `toggle-sider-collapse` | `function toggleSiderCollapse() {` | components/first-level-menu.vue:55 | the same name in another case |
| def-event-kebab-case | `toggle-sider-collapse` | `src/store/modules/app/index.ts` | app/index.ts:24 | the same name in another case |
| resolution-same-action-in-three-stores | `resetStore` | `src/store/modules/auth/index.ts` | auth/index.ts:42 | the same name |
| resolution-same-action-in-three-stores | `resetStore` | `src/store/modules/route/index.ts` | route/index.ts:135 | the same name |
| resolution-global-namespace-type | `Tab` | `type TabRoute = ` | typings/app.d.ts:239 | the name inside a longer one |
| resolution-route-meta-field | `constant` | `src/router/elegant/routes.ts` | elegant/routes.ts:16 | the same name |
| resolution-route-meta-field | `constant` | `src/router/routes/builtin.ts` | routes/builtin.ts:11 | the same name |
| refs-store-state | `mixSiderFixed` | `src/typings/storage.d.ts` | typings/storage.d.ts:18 | the same name |
| refs-store-action | `resetStore` | `routeStore.resetStore();` | auth/index.ts:54 | the same name |
| refs-store-action | `resetStore` | `themeStore.resetStore();` | modules/config-operation.vue:34 | the same name |
| refs-injected-context-value | `isActiveFirstLevelMenuHasChildren` | `isActiveSecondLevelMenuHasChildren` | context/index.ts:89, context/index.ts:102, context/index.ts:165, modules/vertical-hybrid-header-first.vue:33, modules/vertical-hybrid-header-first.vue:49 | a sibling name, one word apart, declared beside it (weak) |
| refs-prop-kebab-case | `tooltipContent` | `const tooltipContent = computed(` | common/lang-switch.vue:28, common/theme-schema-switch.vue:40 | the same name |
| refs-named-slot | `suffix` | `packages/materials/src/libs/page-tab/` | packages/materials/src/libs/page-tab/ (10 files), e.g. page-tab/button-tab.vue:49 | the same name |
| refs-named-slot | `suffix` | `src/components/advanced/table-header-operation.vue` | advanced/table-header-operation.vue:70 | the same name |
| refs-named-slot | `suffix` | `src/components/custom/count-to.vue` | custom/count-to.vue:50 | the same name |
| refs-emitted-event | `changeLang` | `function changeLang(` | common/lang-switch.vue:46 | the same name |
| refs-emitted-event | `changeLang` | `@select="changeLang"` | common/lang-switch.vue:52 | the same name |
| refs-type-and-component-of-one-name | `LayoutMode` | `src/layouts/modules/theme-drawer/modules/layout/index.vue` | layout/index.vue:19 | the same name |
| refs-type-and-component-of-one-name | `LayoutMode` | `src/layouts/modules/theme-drawer/modules/layout/modules/layout-mode.vue` | modules/layout-mode.vue:8 | the same name |
| impl-service-config | `ServiceConfigItem` | `interface SimpleServiceConfig extends` | typings/app.d.ts:636 | the line names ServiceConfigItem, inside Pick<…> |
| calls-from-login | `login` | `src/store/modules/route/index.ts` | route/index.ts:135 | resetStore: a callee of login has the same name in this store |
| calls-from-login | `login` | `src/store/modules/theme/index.ts` | theme/index.ts:91 | resetStore: a callee of login has the same name in this store |

## Constructs (3.1)

One task for each construct that has one. The line is the from line of the task, resolved in the tree. What a misreading answers is the excluded look-alike where the task has one (2.2), and otherwise what the note of the task and the lines around it say. A star marks a task that is also among the 24 of 4.2.

| Construct | Task | The line that carries it | What a misreading answers |
| --- | --- | --- | --- |
| template-binding | koel: def-renamed-import | EqualizerHeader.vue:13, `v-for="preset in builtInPresets"` | the import line that renames the constant, or no binding at all, instead of config/audio.ts:1 |
| setup-return | koel: def-setup-return | BrandingImageField.spec.ts:21, `v-model="model"` in a template string | the `model` a test below takes from `renderComponent()` (:43) instead of the constant that `setup()` returns (:11) |
| event-handler | koel: def-template-handler | Equalizer.vue:13, `@user-change="onUserChange"` | the event `user-change` of the child instead of the function at :64 |
| v-for-alias | koel: resolution-v-for-alias | BasicListSorter.vue:18, `@click="sort(item.field)"` | the parameter `item` of a callback in the script (:51) instead of the `v-for` at :14 |
| same-name-shorthand | koel: def-prop-from-shorthand-attribute | AlbumGrid.vue:12, `:show-release-year` | the `showReleaseYear` that AlbumCard takes from `toRefs` (:78) instead of its prop at AlbumCard.vue:64 |
| component-local | koel: refs-component-hook-slot | App.vue:74, `import HookSlot from …` | a count without the tags in templates (the key has 9 lines) |
| component-global | koel: def-global-component | FavoriteButton.vue:3, `<Icon …>` without an import | nothing, or the registration of the second application or of the test harness, instead of app.ts:20 |
| component-kebab-case | soybean-admin: def-kebab-case-tag | full-screen.vue:18, `<icon-gridicons-fullscreen v-else />` | `IconGridiconsFullscreenExit` (components.d.ts:25), or nothing for the kebab-case spelling, instead of components.d.ts:24 |
| component-dynamic | koel: resolution-prop-in-bound-object | HomeScreen.vue:87, `stateKey: 'recentlyAddedAlbums'` in a table that `<component :is>` reads | the prop of PlayableShelf, another component of the same table, instead of AlbumArtistShelf.vue:42 |
| component-recursive | koel: resolution-prop-through-recursive-tag | PlaylistFolderSidebarItem.vue:21, the component's own tag | the `folder` of `toRefs` (:47) or the `v-for` of the parent (SidebarPlaylistsSection.vue:15) instead of the prop at :43 |
| component-async | koel: def-event-of-async-component | remote/App.vue:20, `<Auth @logged-in=…>`, Auth being a constant of `defineAsyncComponent` | the `loggedIn` that a child form declares (CredentialsLoginForm.vue:47) instead of Auth.vue:43 |
| component-generic | koel: def-component-type-parameter | BasicListSorter.vue:54, `(field: T)` | a `T` of another file (useForm.ts:11), or nothing, instead of the `generic` attribute at :31 |
| prop | koel: refs-prop-points | EqualizerCurve.vue:70, `defineProps<{ points: … }>()` | a count without the attribute in the parent's template (the key has 12 lines) |
| prop-kebab-case | koel: def-prop-from-attribute | Equalizer.vue:6, `:custom-selected="customSelected"` | the computed `customSelected` of the parent (:43) instead of the prop at EqualizerHeader.vue:48 |
| prop-destructured | koel: refs-destructured-prop | ListFilter.vue:32, `const { label = 'Filter', … } = defineProps<` | a count of 1, which takes the variable for a local and misses the attributes in two parents (the key has 3) |
| prop-object-binding | koel: resolution-prop-in-bound-object | HomeScreen.vue:87, a key of the object that `v-bind` spreads | the key itself, as a member of a plain object |
| emit | koel: def-emitted-event | MessageToaster.vue:6, `@dismiss="dismiss(message.id)"` | one of the two functions `dismiss` (MessageToast.vue:92, MessageToaster.vue:91) instead of `defineEmits` at MessageToast.vue:61 |
| model-default | koel: def-default-v-model | TwoFactorEnrollment.vue:15, `<OneTimeCodeInput v-model="data.code"` | the model of the component beside it (TwoFactorChallengeInput.vue:52) or the `v-model` on the input inside (OneTimeCodeInput.vue:7) instead of :24 |
| model-argument | koel: def-v-model-argument | EditSmartPlaylistForm.vue:8, `v-model:rule-groups="ruleGroups"` | the ref `ruleGroups` of the parent (:45) instead of the model at SmartPlaylistFormTabs.vue:69 |
| model-by-hand | koel: def-v-model-by-hand | SideSheet.vue:13, `<SideSheetTabHeader … v-model="activeTab" />` | nothing, since the child has no `defineModel`; the answer is the prop `modelValue` at SideSheetTabHeader.vue:58 |
| slot-named | koel: def-named-slot | PlayableShelf.vue:4, `<template #actions>` | the slot of the same name in SearchResultBlock.vue:8 instead of ShelfSection.vue:8 |
| slot-scoped | koel: def-slot-prop | app-footer/index.vue:8, `v-slot="{ progress }"` | the prop `progress` of SongWaveform.vue:20 instead of the attribute of the slot at AudioPlayer.vue:4 |
| slot-conditional | koel: def-slot-through-slots-object | SidebarItem.vue:28, `v-if="$slots.badge"` | a member `badge?:` of another component (SidebarManageSection.vue:48) instead of the slot element at :32 |
| inject-symbol | koel: def-member-of-injected-value | ScreenHeaderPinned.vue:4, `screenHeader?.columnHeaderTop.value` | nothing, unless the type that the key carries is followed to config/symbols.ts:52 |
| inject-string | koel: def-inject-by-string | VolumeControl.vue:29, `inject<RemoteState>('state')` | what a spec provides (RemoteFooter.spec.ts:23), or the constant the line declares, instead of the `provide` at remote/App.vue:56 |
| template-ref | koel: def-template-ref-by-string | TwoFactorChallengeForm.vue:41, the string in `useTemplateRef` | the constant that the same line declares instead of the `ref` attribute at :3 |
| component-exposed | koel: def-exposed-method | Equalizer.vue:58, `bandsRef.value?.loadPreset(` | `loadPreset` of visualizers/projectm/index.ts:45 instead of EqualizerBands.vue:106 |
| directive-global | koel: def-global-directive | RepeatModeSwitch.vue:3, `v-koel-tooltip` | nothing, or the directive object, instead of the registration at app.ts:23 |
| composable | koel: def-composable-function | LyricsPane.vue:22, `@click="openLyricsOverlay"` | the destructuring in the script instead of useLyricsOverlay.ts:7 |
| two-script-blocks | koel: def-function-in-second-script | EpisodeItem.vue:132, a call in the setup block | nothing, if only the setup block is read; the function is in the plain block at :64 |
| css-v-bind | koel: def-binding-in-style-block | VirtualGridScroller.vue:274, `v-bind(cssColumns)` in the style block | nothing, the name standing in CSS; the binding is at :121 |
| options-member | koel: def-prop-through-this | AlbumScreen.spec.ts:34, `this.album.description` | a parameter `album?: Album` of the spec (:42) instead of the `props` option at :31 |
| options-registration | koel: def-directive-of-options-in-template | hideBrokenIcon.spec.ts:11, `v-hide-broken-icon` | the registration of the application under a longer name (app.ts:24) instead of the directive object at hideBrokenIcon.ts:3 |
| render-function | koel: def-prop-in-render-function | Popover.spec.ts:18, `anchor: trigger.value,` in the object given to `h()` | the key itself, read as plain TypeScript, instead of the prop at Popover.vue:14 |
| store-reactive | koel: def-field-of-reactive-store | PodcastListScreen.vue:107, `podcastStore.state.podcasts` | the field of the same name in searchStore.ts:12 instead of podcastStore.ts:7 |
| store-pinia | soybean-admin: def-store-state-under-another-name | global-tab/index.vue:211, `tabStore.tabs` | the ref `tabs`, which the store does not return (tab/index.ts:32), instead of the computed at :43 |
| route | soybean-admin: def-route-by-name | hooks/common/router.ts:77, `routerPushByKey('login', options)` | the view of the route, or a union of route keys in a type file, instead of the entry at elegant/routes.ts:67 |

## Keys read by the grader (4.2)

Chosen and read before any reader's answer to them was opened. Paths are shortened; koel under `resources/assets/js`.

| Set | Task | Lines read |
| --- | --- | --- |
| koel | def-v-model-argument | components/playlist/smart-playlist/EditSmartPlaylistForm.vue:8; SmartPlaylistFormTabs.vue:69 |
| koel | def-slot-through-slots-object | components/layout/main-wrapper/sidebar/SidebarItem.vue:28, 32; SidebarManageSection.vue:8-18, 48 |
| koel | def-inject-by-string | remote/components/VolumeControl.vue:29; remote/App.vue:51, 56; `provide('state'` is on one line of the tree |
| koel | def-field-of-reactive-store | components/screens/PodcastListScreen.vue:107; stores/podcastStore.ts:5-8; stores/searchStore.ts:12, 20, 32 |
| koel | resolution-prop-through-recursive-tag | components/layout/main-wrapper/sidebar/PlaylistFolderSidebarItem.vue:21, 43, 47 |
| koel | resolution-service-by-key | composables/usePlaybackToggle.ts:58; services/playbackManager.ts:37-58; RadioPlaybackService.ts:110; BasePlaybackService.ts:96; QueuePlaybackService.ts:385 |
| koel | refs-injection-key | whole word `CurrentStreamableKey`: 51 lines, one the declaration (config/symbols.ts:35), 50 sites |
| koel | refs-prop-read-by-shorthand | whole words `showReleaseYear` (12 lines) and `show-release-year` (3); components/album/AlbumGrid.vue:12, 27, 28; components/screens/AlbumListScreen.vue:88-93; 3 sites, AlbumGrid.spec.ts:25 optional |
| koel | refs-async-component | whole word `Auth` under remote/: App.vue:20 and 46, 1 site |
| koel | refs-bus-event | whole word `PASSKEY_ADDED`: 6 lines, the declaration (config/events.ts:22), 4 sites and the assertion AddPasskeyForm.spec.ts:39 |
| koel | impl-rewind | services/BasePlaybackService.ts:98; QueuePlaybackService.ts:51, 625; RadioPlaybackService.ts:8, 98; `extends BasePlaybackService` is on 2 lines |
| koel | callers-of-clear-silently | whole word `clearSilently`: stores/queueStore.ts:134 and components/screens/QueueScreen.vue:152 |
| koel | hover-renamed-import | components/screens/UploadScreen.vue:78, 109; utils/supports.ts:14, the only line with the text |
| soybean-admin | def-slot-typed-by-define-slots | src/layouts/base-layout/index.vue:120-140; packages/materials/src/libs/admin-layout/index.vue:44, 134, the only `<slot name="header"` of the tree |
| soybean-admin | def-store-state-under-another-name | src/layouts/modules/global-tab/index.vue:211; src/store/modules/tab/index.ts:32, 43, 362 |
| soybean-admin | def-i18n-key | src/components/common/exception-base.vue:39; src/locales/langs/en-us.json:9-13; zh-cn.json:13; src/typings/app.d.ts:325; whole word `backToHome` is on these 4 lines |
| soybean-admin | def-route-view | src/router/elegant/routes.ts:45; imports.ts:17-23 |
| soybean-admin | resolution-same-action-in-three-stores | src/layouts/modules/theme-drawer/modules/config-operation.vue:11, 34; src/store/modules/theme/index.ts:91, 293 |
| soybean-admin | refs-store-action | whole word `resetStore`: 15 lines, each traced to its store; 8 sites of the auth store |
| soybean-admin | refs-named-slot | whole word `suffix`: 20 lines; the six `#suffix` templates, each with the opening `<SettingItem` tag above it |
| soybean-admin | refs-kebab-case-tag | whole words `IconUilSearch` (src/typings/components.d.ts:32, 107) and `icon-uil-search` (2 lines) |
| soybean-admin | impl-service-config | whole word `ServiceConfigItem`: src/typings/app.d.ts:619, 626, 631, 636 and build/config/proxy.ts:30 |
| soybean-admin | calls-from-login | src/store/modules/auth/index.ts:99-129 |
| soybean-admin | hover-route-meta-field | src/store/modules/tab/shared.ts:47; src/typings/router.d.ts:63, 66 |

