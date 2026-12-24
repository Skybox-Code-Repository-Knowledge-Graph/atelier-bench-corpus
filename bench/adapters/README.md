# Adapters

An adapter asks one code-intelligence tool the corpus's questions and writes the tool's replies in
the answer format of [`bench/score/README.md`](../score/README.md). The scorer then compares that
file with the answer key. The scorer knows nothing about any tool; everything tool-specific lives
in `bench/adapters/<tool>/`.

These rules bind every adapter, so that the numbers of different tools can be compared.

## What an adapter may know

Only the question side of a task, built by [`lib/question.mjs`](lib/question.mjs):

| Field | Use |
| --- | --- |
| `id` | to file the answer under |
| `surface`, `kind` | what sort of question it is, to decide whether and how to ask |
| `from.file`, `from.needle`, `from.line`, `from.text` | where the question is asked from |
| `from.symbol`, `from.occurrence` | which identifier on that line is asked about (issue #145) |
| `direction` | `call_hierarchy` only: `callers` or `callees`, which way the question asks; `null` elsewhere |

An adapter never reads `expect`, `note` or any other part of the answer key, and never passes
`kind` or a file taken from the key to the tool (`from.file` is the question's own file, not the
key's). `kind` may decide whether a question is asked; it must
never be used to filter or reorder what the tool returned.

## What an adapter writes

- **The tool's reply, unedited.** Every result the tool returned goes into `locations`, in a
  stable order (sorted by file, then line), so two runs over the same index write the same bytes.
  A result without a file and line is counted in `unlocated`, never dropped.
- **A negative answer is an answer.** "Not found" is `locations: []` and scores as a failure.
- **A harness failure is an error.** A timeout, a crash, or a reply the adapter cannot parse is
  `status: "error"` with a reason. It must never look like a miss by the tool.
- **`unsupported` only when it is true of the tool**: the tool has no way to be asked this. A
  question the adapter does not implement yet is left out, which the scorer reports as
  `UNANSWERED`.
- **Nothing time-dependent** in the answer file. Timings go to stderr. Speed, freshness and scale are
  measured in a run of their own and written to another file: [MEASUREMENT.md](MEASUREMENT.md).

## Protocols

An adapter states its `protocol` in the answer file. Results under different protocols are reported
in separate columns, never blended.

- **`raw`**: the fewest calls the tool needs to answer, with no help from the adapter. For a
  name-based tool that is one lookup by `from.symbol`, plus whatever call is needed to read a line
  number from the tool itself. No second guess, no disambiguation by the adapter. A `raw` score for
  a name-based tool therefore measures lookup by bare name: the tool never sees the `from` line, so
  a name that is not unique in the lane is answered with all its candidates, which fails unless the
  key lists the other candidates as known sites (python `def-property` lists the setter beside the
  getter, so both together pass).
- **`anchored`**: for surfaces whose question is asked at a declaration or a use site (`hover`,
  `call_hierarchy`, `references`, and the implementation lists), the `from` file and line are part of the question: a person hovering a name
  is looking at that line. The adapter may pass the file to the tool and take the tool's own node
  at that line; it may not pick among nodes by anything the key states. The adapter's choices
  (which step found the subject) go in `note`.
- **`file`**: for surfaces whose question names a file, not a symbol (`document_symbol`): the
  tool is asked about that file and its reply is listed as it stands.
- **`position`**: for a tool that is asked at a place in a file, not by name: a language server. See
  [The `position` protocol](#the-position-protocol).
- **`place`**: for a tool that takes a file, a line and a name, and a column only where the name stands on
  the line more than once. See [The `place` protocol](#the-place-protocol).
- Other assisted protocols (the adapter narrows candidates with the tool's own graph, for example)
  may come later, each with its own name and its own call budget, written here first.

An answer file states its protocol per surface when it uses more than one
(`"protocol": { "definition": "raw", "hover": "anchored", … }`). `note` is the adapter's remark on
an answer; the scorer never reads it. `text` holds only text the tool returned.

## The `position` protocol

For language servers, over LSP on stdio ([`lsp/`](lsp/), issue #240). Each question is asked at
`from.file`, the `from` line and the column of `from.symbol` (`from.occurrence` counts on that line).
Columns are UTF-16 code units, the LSP default and the only encoding the adapter offers. One rule set
serves every server; nothing below is decided per server.

| Surface | Request | What becomes the answer |
| --- | --- | --- |
| `definition`, `resolution`, `import-precision`, and `direction` kind `declaration_merge` | `textDocument/definition` | the first line of every location (of a `LocationLink`, its `targetSelectionRange`) |
| `references` | `textDocument/references` with `includeDeclaration: false` | the same |
| `implementation`, `cardinality` | `textDocument/implementation` | the same |
| `hover` | `textDocument/hover` | `text`: the contents, every part in the server's order |
| `document_symbol` (protocol `file`) | `textDocument/documentSymbol` | `names`: every name in the reply, nested ones included, as the server spells it |
| `call_hierarchy` | `textDocument/prepareCallHierarchy`, then `callHierarchy/incomingCalls` or `callHierarchy/outgoingCalls` for every item, by the question's `direction` | callers: one location per `fromRanges` entry, the call site; a caller without any is answered with its full range. callees: the line of the callee's name (`selectionRange`) |
| `multi-parent` | `textDocument/prepareTypeHierarchy`, then `typeHierarchy/supertypes` for every item | the line of each supertype's name |
| `direction` kinds `parent_of`, `used_by` | `prepareTypeHierarchy`, then `typeHierarchy/subtypes` and `typeHierarchy/supertypes` | subtypes in `locations`, supertypes in `reverse_locations` |
| `direction` kind `child_of` | the same | supertypes in `locations`, subtypes in `reverse_locations` |
| `parse-negative`, `diagnostics` (protocol `file`) | none; the file is closed and opened again, and after each the adapter waits until the server is quiet (see Warm-up) | `parse_errors`: the last `textDocument/publishDiagnostics` for the file, entries of severity Error or of no stated severity |

- **`includeDeclaration` is `false` for every server.** The question is where a symbol is used, and
  its declaration is not a use.
- **Hierarchies are one step.** The adapter asks for direct supertypes and subtypes and never walks
  further, and it never builds parents or callers out of other requests.
- **`unsupported`**: the server does not advertise the request in its `initialize` reply, or answers it
  with "method not found" (-32601). It is never a miss. Two more questions are `unsupported` for every
  server: `direction` kind `uses_self`, since LSP has no request for the uses edges of a type, and a
  question whose `from.symbol` is `null`, since it names no position. `direction` kinds `mro` and
  `inherent_impl` are not asked; no rule scores them.
- **An error reply is an `error`**, with the server's message. "Content modified" (-32801) and
  "server cancelled" (-32802) are the two replies LSP defines as "ask again": the adapter does, at
  most five times. An empty or `null` result is an answer: `locations: []`.
- **A location outside the lane** (a standard library, a module cache) has no lane-relative path and is
  counted in `unlocated`.
- **Diagnostics are asked for one file at a time.** A server may check only the file opened last
  (phpactor does), so the warm-up, which opens every file at once, would leave the asked one unchecked.
  Opening it again by itself is what an editor does when a person opens the file. Diagnostics are
  matched by the path the URI names, since servers differ in which characters they percent-encode.
- **No diagnostics published for the file is an `error`**, not an empty list. An empty list says the
  file is clean; silence says nothing, like a request that gets no reply. It is not left unanswered,
  since that would say the adapter did not ask. What a server publishes when the file is closed does
  not count.
- **Diagnostics are not all parse errors.** LSP does not mark which are, so a type error in the asked
  file counts as well. The rule asks whether the server says the file is broken, no more than that.
- **Timeouts.** A request has 120 seconds. One that runs out makes its question an `error`, and after
  three in a row the server counts as hung and is stopped. The server has 40 minutes for the whole
  run, warm-up and both passes included, and is stopped when they are over, so one that hangs now and
  then still leaves an answer file inside the 60 minutes of the CI job. A message that cannot be read
  stops it as well. If the server exits or is stopped, every question it has not answered is an
  `error`. Only the second pass counts, so a server that ends during the first leaves every question an
  `error`, those it answered in that pass included. The run still writes its answer file and exits 0.
  The command that states the server's version runs before all this and has 30 seconds; without the
  pinned version from it there is no run (exit 2).

### Warm-up

The same steps for every server, so that none is asked while it is still loading:

1. `initialize` with one fixed set of client capabilities, then `initialized`.
2. Open every source file of the lane (`textDocument/didOpen`), sorted by path. A source file is one
   whose extension the configuration gives a language id, outside the installed dependencies. A
   server that answers only from the projects of its open files thus knows all of them.
3. Wait until the server is quiet: no work-done progress is open, its last
   `experimental/serverStatus`, if it sends any, says `quiescent`, its `ready` notification has come,
   if the configuration names one, and it has sent nothing for 10 seconds.
4. Ask every question once and discard the replies, then wait until it is quiet again.
5. Ask every question again, one at a time, in the order of `tasks.json`. These are the answers. How
   many of them differ from the first pass is one line on stderr.

A server, or a pair, that is not quiet within 15 minutes is not ready, and every question is an `error`
saying so.
One whose `experimental/serverStatus` says `health: "error"` when it would count as ready is not ready
either, and one that says it later is stopped, so no question from there on is a miss; its `message` is
the reason. `warning` is one line on stderr per distinct message, and the run goes on. A notification the
configuration lists under `ready.failed` stops the server whenever it comes, and is the reason.

### Installed dependencies

A language server reads a project the way an editor does, after its install command. So this
adapter, unlike the others, copies the lane with the dependency directories its install wrote:
`node_modules`, `vendor` or `.venv`, as the configuration's `dependencies` names them. The rule is the
same for every server. Go and Rust keep theirs outside the lane, in the module cache and the cargo
registry, where the server finds them, and have nothing to copy. The directory must be installed
before the run; one that is missing is named in a warning on stderr. `target` and `.git` are never
copied.

What this means beside the other tools: they are given the lane's own source only, so a question
whose answer is inside a dependency (the php `vendor/` keys) is one a language server can answer and
they cannot. On every other question a language server also has the types of the libraries the lane
calls, which a tool that indexes source alone does not. That is the difference between the two kinds
of tool and is not corrected for; it is a reason to read the columns side by side and never as one
ranking.

typescript-language-server has no compiler of its own: the TypeScript in the lane's `node_modules`
gives the answers. That is 5.9.3 in the typescript lane and 5.7.3 in the javascript lane, and the
answer file states it in `tool.components`.

Its one setting besides that path is `maxTsServerMemory`, 12 GB. The server's own default runs out of
memory on nest (bench/real) once all 1,904 files are open, and so does 8 GB: tsserver exits, and without
the setting all 39 questions are an `error`. It used 11 GB there. The setting is a limit, not a
reservation.

### Two servers for Vue

Vue's own instructions for an editor other than VS Code (the
[Neovim page](https://github.com/vuejs/language-tools/wiki/Neovim) of its wiki and the README of
`@vue/language-server`) run two servers on every `.vue` file, and so does
[`vue-language-server.json`](lsp/servers/vue-language-server.json):

- `vue-language-server` has the template's HTML and the style blocks. For everything about types it asks
  the other one.
- `typescript-language-server`, with `@vue/typescript-plugin` loaded, has the script and every expression
  in the template: definition, references, implementation, call hierarchy and hover. It has the `.ts` and
  `.js` files as well.

Both are asked and their replies put together (`beside`, below). On the first 38 koel questions (bench/real),
all the set had when this was measured, the first returned nothing for any of them, so each of those answers
is the second one's. The answer file names both, the plugin and the TypeScript of the repository in `tool`.

One setting is not the default: `tsserver.useSyntaxServer` is `never`. By default
typescript-language-server starts a second, lighter TypeScript server and sends each open file to both.
With Vue's plugin that one needs more than ten minutes for koel's 1,053 files, and a hover waits for it.
The adapter then takes the server for hung and stops it, and all of those 38 questions were an `error`. By the
server's documentation the second one speeds up syntax operations and answers while projects load, so a
server that is asked after the warm-up gives up nothing by it.

### Server configuration

The server is described by a JSON file passed at run time, so any server can be run without a change
here. In every string `{root}` stands for the lane's copy, `{state}` for a directory outside it that is
the server's own for this run, and `{env:NAME}` for an environment variable: the place a server was
installed at, for example. One that is not set stops the run with exit 2.

| Field | Meaning |
| --- | --- |
| `name`, `version` | written to the answer file as `tool` |
| `version_command` | an argument list whose output must contain `version`; a run against another version stops with exit 2 |
| `command`, `args` | how to start it on stdio |
| `languages` | extension (`.ts`) to LSP language id |
| `dependencies` | directories the lane's install writes, copied with the lane. Optional |
| `components` | name to a JSON file whose `version` is written to the answer file as `tool.components`: a part of the server that comes from the lane. A file that states none stops the run with exit 2. Optional |
| `initialization_options` | sent in `initialize`. Optional |
| `settings` | by section, the answers to `workspace/configuration`. Optional |
| `ready` | the notification by which the server says that its project is loaded: its `method`, the `params` it must have, and as `failed` a list of the params by which it says that loading went wrong, each of which stops it. Without it the server is ready when it is quiet. Optional |
| `beside` | a second server that an editor runs beside this one: `version`, `version_command`, `command`, `args`, `languages`, `initialization_options`, `settings` and `ready` as above, and `forward`. Optional |

With `beside`, a question goes to every server that has the file open (its own `languages` decide) and
advertises the request, and their replies are put together, none chosen or dropped: what an editor with
both attached shows. A hierarchy item goes back to the server that gave it. Both must be quiet at the
same time, and an error reply of either is an `error`, "method not found" too. `forward` is how the first
server reaches the second: it sends the `notification` with `[id, command, arguments]`, the adapter runs the second server's
`command` (`workspace/executeCommand`) with that command and those arguments, and sends the `body` of what
comes back as the `reply` notification, `[id, body]`, with `null` when the command failed. A notification
of another shape is dropped.

## The `place` protocol

For skybox, whose `definition` tool takes a file, a line and a name ([`skybox/place.mjs`](skybox/place.mjs)).
0.12.0 is the first version that has it.
`run.mjs --protocol place` asks it; without the flag the adapter asks as it always did. A place run is a run
of its own, with its own answer file: it asks `definition`, `resolution` and `import-precision` and leaves
every other surface out. Those three are also in the `raw` run, so two runs in one file would count a task
twice. These rules were written before the first scored run.

**The question** is the one a language server gets under `position`, asked with one call and no second try:

- `file`, `line` and `name` are `from.file`, the `from` line and `from.symbol`.
- `column` is sent only when the name stands more than once on the line, which is when a task states
  `from.occurrence`. The tool says that it needs none otherwise. It counts characters from 1, a tab as one,
  so the adapter converts from the UTF-16 units that `position` sends.
- A PHP `$name` is asked as `name`, one column further on. That is how skybox itself writes the name of a
  variable or a property, and `raw` drops the `$` as well. In other languages a `$` is part of the name and stays.
  Here the adapter helps skybox: the tool asks for the name "as it stands there", which is `$name`, but does
  not know a PHP name by that spelling.
- A segment of an import path is asked like any other name. The tool's description takes the name "as it
  stands there" and makes no exception, so when it does not know the segment, that is its answer.
- The relation kinds and namespace imports that `raw` leaves out are asked: a bare name cannot put those
  questions, a place can.
- A `null` symbol is `unsupported`, as under `position`: `name` is required and there is none.

**The answer**, by the `status` of the reply:

| `status` | What becomes the answer |
| --- | --- |
| `found` | every row of `declarations`, at its `nameLine`, the line the name stands on. A row without one (a Vue component has none) is answered at its `startLine`, and `note` counts it |
| `outside` | no location, and 1 in `unlocated`, which is how `position` counts a place outside the lane |
| `candidates` | no location: the tool says it could not decide. Reason and number of candidates go into `note`, the candidates themselves nowhere |
| `several` | no location. The tool saw the name more than once where the corpus counts one; `note` says so |
| `unknown` | no location: a miss, never `unsupported`. The tool's reason goes into `note` |

Any other status, a field that is missing or of the wrong type, and a reply flagged as an error are each an
`error` that says what came. A field that does not belong to the status changes nothing and is named in `note`.
Also an `error` are `moved` and the reason `file-changed`. The tool compares the asked file with what it indexed, and the
adapter's copy does not change in between; a reply that says it did speaks about the run, not about the use.

**What still differs from `position`:**

- skybox gets the lane's own source, a language server also the installed dependencies.
- A language server is always sent the column.
- A language server has no way to say "one of these". What it is unsure about is in its answer and can fail
  it, or pass. skybox's `candidates` count as no answer even when the right one is among them.
- `position` also asks `direction` of kind `declaration_merge`, and the surfaces that are not a definition
  lookup. `place` does not.

A skybox without the tool is not asked. The adapter reads `tools/list` before it indexes, never the version
number, and stops with exit 3 and no answer file.

## What an adapter is pointed at

`--lane <name>`, one of the six lanes, or `--root <dir>`, any lane-shaped directory: one that holds
`bench/tasks.json` and the source its tasks are keyed against. Exactly one of the two, resolved by
[`lib/target.mjs`](lib/target.mjs) for every adapter. Either is copied to a temporary location
before the tool sees it, without `.git`, `node_modules`, `target`, `vendor`, `.venv` and the tool's
own state directory. The answer file's `lane` is the lane's name; for a root it is the `lane` its
`tasks.json` states, or the directory's name when it states none, which is what
`score.mjs --root` checks it against. A question asked from a file the copy leaves out is still
asked, and the adapter names those files in one warning on stderr.

A root must be self-contained. Links are copied as they are written, so a relative link that leaves
the root dangles in the copy, and the tool does not see what it pointed to. The root is only read:
`--out` inside it is refused.

## Scope

`lane`: the tool indexes one lane directory, copied to a temporary location with its own state
directory, so neither the checkout nor the user's tool configuration is touched. `repo`: the tool
indexes the whole checkout, and same-named symbols in other lanes compete. Each is a separate
column.

## The name-only baseline

[`name-only/`](name-only/) is a floor, not a competitor. It is a tags-style matcher: no install, no
parser, no index, only line patterns. Asked `from.symbol`, it answers every line of the lane that
declares that bare name. What it passes, a name alone is enough for. Compare it with a
tool task by task, within one lane and under `raw` only, the protocol that withholds the `from` line
from both. Neither a total nor the difference of two totals ranks a tool: each can pass tasks the
other fails, and the matcher answers none of the surfaces listed below as `unsupported`.

**Asked**, under `raw`: `definition`, `resolution`, `import-precision`, and `direction` of kind
`declaration_merge`. Every such question with a symbol is asked, whatever its kind, a segment of an
import path or a string key included: the matcher looks the text up as a name and usually finds
nothing. A `null` symbol is `unsupported`.

**`unsupported`**, because the matcher takes a name and knows declarations only: `hover` (no
documentation), `references`, `call_hierarchy`, `implementation`, `cardinality`, `multi-parent` and
the other `direction` kinds (no uses, no edges), `document_symbol` (asked by file, not by name),
`parse-negative` and `diagnostics` (it does not parse). No protocol is stated for them.

**How a declaration line is recognised.** A file is read by its extension, whatever the lane; other
files declare nothing. A blank line or a line that starts with a comment marker is skipped. The
*owner* of a line is the nearest line above it that is indented less, not blank, a comment or a lone `{`;
"top level" means not indented. In a `.java` file a lone `{` that starts an initializer block is an owner
too, and the lines it owns declare nothing. Names are compared exactly, case included. The rules below were
written from the languages' grammar before the matcher was scored on any lane, and the corrections made
after that changed no verdict.

| Files | A line declares a name when it starts with (after its modifiers and attributes) |
| --- | --- |
| `.go` | `func NAME` or `func (receiver) NAME`; `type NAME`; `const` or `var` and a name list at top level. In a top-level `type (`, `const (` or `var (` group, the name or name list that starts the line. Owner ends in `struct {`: the field names, or the type name of an embedded field. Owner ends in `interface {`: `NAME(` |
| `.rs` | `fn`, `struct`, `enum`, `union`, `trait`, `type`, `mod`, `const`, `static` or `macro_rules!` and the name. Owner is a `struct` or `union`: `NAME:`. Owner is an `enum`: the variant name. The `r#` of a raw identifier is not part of the name |
| `.php` | `class`, `interface`, `trait`, `enum`, `function` or `const` and the name; `define('NAME'`; a visibility, `var` or `readonly` and `$NAME` (a property, or a promoted parameter on its own line). Owner is an `enum`: `case NAME`. The `$` is not part of the name, on either side |
| `.py`, `.pyi` | `def` or `async def` and the name; `class` and the name, when `(`, `:` or `[` follows it; `type` and the name, when `=` or `[` follows it. At top level, or owner is a `class`: an assignment or annotation, `NAME =`, `NAME: T`, `A, B =` |
| `.ts`, `.tsx`, `.mts`, `.cts`, `.js`, `.jsx`, `.mjs`, `.cjs` | `function`, `class`, `interface`, `type`, `enum`, `namespace` or `module` and the name; `const`, `let` or `var` and the first name, at top level or in a `namespace`, `module` or `declare global`; `exports.NAME =` and `X.prototype.NAME =`. Owner is a `class`: a method, accessor or field, a `#` kept as part of the name. Owner ends in `constructor(`: a parameter property (a modifier and the name). Owner is an `interface` or a `type` that opens a brace: a member. Owner is an `enum`: a member. Owner opens an object literal (ends in `= {`, `({` or `return {`): `NAME(...) {` |
| `.vue` | Only the lines inside `<script>` blocks, by the row above; the template and the styles declare nothing, and nor does the file itself, so a component has no declaration line. Owner ends in `defineProps<{`, `defineEmits<{` or `defineSlots<{`: a member (`NAME:`, `NAME?:`, `NAME(`). Owner ends in `defineEmits<{`: `(e: 'NAME'`. Owner ends in `defineProps({` or `defineEmits({`: a key |
| `.java` | `class`, `interface`, `@interface`, `enum` or `record` and the name. Owner is one of these or an anonymous class (ends in `new T(...) {`, and is not a `try`, `if`, `for`, `while`, `switch`, `synchronized` or `catch`): a method, a constructor, or a field (a type and the name or name list, then `=`, `;` or the line's end). Owner is an `enum`: the constants that start the line. Owner is a `record`: its compact constructor |

A row for a new language raises the version only when it changes an answer that was already given: the
rows for `.vue` and `.java` were added at version 1, when no lane and no repository scored so far held
such a file.

**What it leaves out on purpose:** locals, parameters, imports and their aliases (`const NAME = require(...)`
and `const NAME = await import(...)` included), object-literal keys, destructured names, type parameters, doc-comment declarations (`@typedef`, `@template`),
a second declaration on a line, and a member whose owner's heading spans several lines (the owner is
then its last line). In a `.vue` file also: a macro's members written on the macro's own line, a list of
strings (`defineEmits(['close'])`), the members of an Options API component, and a name whose spelling
differs (`kebab-case` for `kebabCase`). In a `.java` file also: a record's components, the body of an
enum constant, and a method or field whose type goes on after its type arguments (`Outer<?>.Inner name`).
It does not know when a line is inside a multi-line string.

**What it gets wrong in a `.java` file:** an annotation with a `)` inside its string is cut at that `)`, so
`@Insert("insert into users (name) values (#{name})")` reads as a declaration of `values`. On mybatis that is
49 of the 14,157 names it finds, and no call is among the others.

## Tests

An adapter's tests replay recorded tool replies (`bench/adapters/<tool>/test/`). They run in the
`score` workflow on every pull request, without installing the tool and without network access.

## Adapters

| Tool | Protocol | Notes |
| --- | --- | --- |
| [name-only](name-only/) | `raw` (definition, resolution, import-precision, `direction:declaration_merge`): one lookup of `from.symbol` in the list of declaration lines, every match returned ("The name-only baseline" above). Every other surface is `unsupported` | The floor: a line matcher with no install, not a tool under test. Its version is its own rule version, raised when a rule above changes |
| [skybox](skybox/) | `raw` (definition, resolution, import-precision): one `context(name)`, plus one `cypher` lookup by node id for the line of a resolved symbol. `anchored` (hover, call_hierarchy, references, implementation, cardinality, multi-parent): `context(name, file_path)` and the node at the `from` line, falling back to `context(name)` when the file declares no such name (hover only: on the other surfaces the subject must cover the `from` line); then `cypher` by node id for `description` and `signature` (hover), for the subject's range and its `CALLS` edges (call_hierarchy), or for the `CALLS` and `USES` edges into it (references: an edge that carries a call-site line is answered at that line; one without, the using declaration's range), or for the nodes that reach it by `IMPLEMENTS` and `EXTENDS` edges at any depth, one `cypher` call per step until a step finds nothing new, at most 50 steps (implementation, cardinality) or that it reaches by one such edge (multi-parent), each at its own declaration. `file` (document_symbol): one `cypher` call for every node with a source position in the file (the schema's File, Folder, Community and Process nodes have none), each name as stored, ordered by start line then name, nothing deduplicated or renamed. direction: the two-sided kinds under `anchored`, each asked both ways (`parent_of`: implementors at any depth, opposite its own IMPLEMENTS and EXTENDS edges; `child_of` the reverse; `used_by`: `USES_TRAIT` edges into the trait, opposite out of it; `uses_self`: its own `USES` edges, opposite its own IMPLEMENTS and EXTENDS edges), the opposite in `reverse_locations`; `declaration_merge`, a definition lookup, under `raw` by bare name, stated per kind in the answer file (`"direction:declaration_merge": "raw"`). `place`, in a run of its own (`--protocol place`): one `definition` call per definition, resolution and import-precision question, and nothing else ([The `place` protocol](#the-place-protocol)). parse-negative and diagnostics: `unsupported`, asked under `file`: skybox 0.9.0 has no interface that reports a file failing to parse (no MCP diagnostics; its `index --format json` report carries node and edge counts only, and it prints nothing for the broken fixtures) | Not asked under `raw`: a symbol that is a segment of a quoted import path; the `resolution` kinds whose answer is a relation rather than the symbol's definition (`structural`, `init_order`, `mro`, `derive_generated`, `dyn_upcast`, `blanket_impl`); and the `import-precision` kinds that bind a namespace or a whole package, whose answer is the member reached through it (`namespace_import`, `namespace_prefix`, `one_member`, `dot_import`, `side_effect_only`, `no_fanout`). Under `anchored` skybox is asked about the declaration on the `from` line, so a question about a use that stands beside a declaration of the same name cannot be put to it. A `null` symbol is `unsupported`: skybox is asked by name. Hover text comes from `description` and `signature` only, never from the node's `content`, which is the source itself; skybox 0.9.0 leaves both empty on typescript, javascript and python nodes (a python docstring is only inside `content`), so hover answers there are empty. php: the tasks whose targets are under `vendor/` cannot be answered, hover included (`rel-ofmany-builder`), since the adapter's copy has no Composer packages: a miss where the scoring checkout has them (the `score-tools` job installs them), `UNRESOLVED` where it does not. A php `$variable` or `$property` symbol is asked without its `$`, which is how skybox names the node (`Property:StatusBoard:statusFilter:...`), under `raw`, `anchored` and `place`. skybox 0.9.0 records a use of a symbol as `CALLS` edges (every one with its call-site line, all lanes) and `USES` edges (php 355 and go 505, none with a line; rust 1341, 683 with a line; none in typescript, javascript or python), and has no edge for an import of a symbol or a read of a constant or variable; so a typescript, javascript or python references answer holds call sites only, and a php or go answer adds the ranges of the declarations that use the symbol; string literals and module-level variables have no node, so `name_only` event-name tasks and registry variables are answered not found. Its ambiguous reply lists at most 10 candidates; when a name has more, up to 0.10.0 which 10 it lists can change from one call to the next over one index, so the answer bytes for any name that more than 10 nodes carry can differ between runs. Seen, for example, on php `def-nullsafe-chain` and `def-blade-model-method` (both make the same call for `label`, which 12 nodes carry, and in 2 of 11 CI runs of 0.9.0 the two got different tens within the run), and on bench/real on django `def-super-context-data`, laravel `def-facade-route-has`, nest `def-decorator-use-guards` and actix-web `def-boxed-service-register`. Why the choice changes was not established. 0.11.0 words the reply differently and, for a longer list, says how many symbols there are (the note then reads like `ambiguous: 10 of 109 candidates`); for each of the four such names on these lanes it listed the same ten in 200 calls over one index, across 5 server processes (bench/real not tried) |
| [codebase-memory-mcp](codebase-memory-mcp/) | `raw` (definition, resolution, import-precision): one `search_graph` call with `name_pattern` the anchored `from.symbol` (`^Sum$`; cbm matches `name_pattern` case-insensitively, so `^total$` returns `Total` and `(?-i)` is rejected: tool behaviour, the reply is unedited, and it fails def-embedded-asset (`Banner`@`internal/audit/audit.go:42`) and def-struct-tag (`Reference` nodes)); every node of that name is an answer, at the range its reply gives (no second call; the `from` line and file are never sent). `file` (document_symbol): one `get_file_outline` call for the file, every row as listed, by start line then name. `file` (parse-negative, diagnostics): zero per-question calls, one index-time reply (no new protocol); `index_repository` reports the files it parsed partially (`parse_partial`, with error ranges), and the answer for a file is its entries there, none when cbm did not flag it; the entry's `message` is cbm's own `parse_partial` entry as JSON, no adapter prose. The reply's `parse_partial.note` says it lists examples only; the guard is `count === files.length`, so if cbm caps both, a missing file would read as a miss (not occurring on this lane: 2 files, count 2, `truncated` false). cbm 0.12.1 indexed from a lane copy under an isolated `HOME`, project name fixed with `name`, every call `cli --json <tool>` with the arguments on stdin. Not asked: the `anchored` surfaces (hover, call_hierarchy, references, implementation, cardinality, multi-parent, direction), not implemented yet and scored `UNANSWERED`; the same relation kinds and import-path segments as skybox (see there). A `null` symbol is `unsupported`. Lanes: go, typescript, javascript, python, rust, php (every lane's non-passes read and classified; the numbers are macOS, ubuntu unmeasured). The go-specific remarks below were measured on the go lane. Other lanes: every non-pass is cbm's own reply (a bare name that matches several nodes, a node at the class range where the key wants an inner line, an import alias or string key with no node, a merged declaration kept as one node, `fixtures/broken-syntax` files indexed as ordinary nodes, `Folder`/`EnvVar` rows with no range reported as `unlocated`); no adapter defect was found, so ask.mjs and run.mjs are unchanged for these lanes cbm has no node for a symbol it cannot parse (the two `fixtures/broken-syntax` files), and a bare name lists every node of that name, fields and methods included, so a name that is not unique in the lane fails `raw` unless the key lists the others. Measured on 0.12.1, not asked yet: `references` and `call_hierarchy` (anchored). `trace_path` answers by name only (caller or callee `name`, `hop`, `strategy`, `confidence`; no file and no line), so it cannot be located; `get_code_snippet` carries one node's range and source and caller and callee counts only; a `query_graph` Cypher query over the `CALLS` edges does carry the call-site line (`r.line`), but the `USAGE` edges, which hold the type and value uses, carry none, so a references answer would hold call sites only. The anchored protocol (pick the node at the `from` line, then read its edges) is left for a follow-up. Host dependence: a file whose `//go:build` constraint excludes the indexing host has no nodes (macOS: `internal/audit/platform_other.go`, `!darwin`, has an empty outline), so `def-build-tag-gated` can answer differently on another OS. Per-lane host dependence on the other lanes: the lane copy skips `node_modules`, `target`, `vendor`, `.venv`, so a clean checkout indexes the same files; python `__pycache__` on a host is not indexed. php gap: `vendor/` is never indexed, so the three `vendor-*` and `def-facade-static-call` targets (`vendor/laravel/...`) have no cbm node on any host; whether the scorer reads them as `UNRESOLVED` (no `php/vendor` in the scoring checkout) or as a miss (vendor present, as in the cbm job, which runs `composer install`) depends on the scoring checkout, not on cbm; `composer install` is also needed by `check-matrix.mjs`; the committed `public/js/filament/*.js` assets are indexed and appear as extra nodes for names like `open` and `build`. Two runs per lane compare byte-identical on macOS. `parse_partial` on these lanes lists the unclosed-class/function fixtures and not the bad-generics/destructure/indent ones (count equals the listed files, `truncated` false, so the lists are complete): the misses are cbm's own parse-detection behaviour (tool behaviour, reply unedited). |
| [lsp](lsp/), one column per server: gopls 0.24.0 (go), typescript-language-server 6.1.0 (typescript, javascript), pyright 1.1.414 (python), phpactor 2026.11.22.0 (php), rust-analyzer 1.96.0 (rust), and for bench/real only vue-language-server 3.4.4 ([with typescript-language-server](#two-servers-for-vue)) and jdtls 1.64.0 (java), configured in [`lsp/servers/`](lsp/servers/) | `position`; `file` for document_symbol, parse-negative and diagnostics. See [The `position` protocol](#the-position-protocol) | Not advertised, so `unsupported`: type hierarchy by every server but gopls and jdtls (multi-parent, direction), implementation by pyright, call hierarchy by phpactor. gopls is told `GOOS=linux`, as the lane's own check tells it, so the build-constrained files answer the same on every host. rust-analyzer runs with `checkOnSave` off: its diagnostics are its own, not those of a `cargo check` it would start. gopls excludes the go lane's broken fixtures by their build tag and says so in a warning, not in an error, so it fails all three. One departure from phpactor's defaults, for a stable answer: `indexer.exclude_patterns` adds `/vendor/**/.stubs.php` to the default list. Without it `refs-transition-to` and `def-proxy-forwarded-method` got one of two answers from run to run. The likely cause is such a file, written for an IDE and never loaded by Composer, that declares `Illuminate\Database\Eloquent\Builder` a second time without its methods, while phpactor keeps the declaration it indexes last. That was read in phpactor's source and is consistent with 9 CI runs before the setting and 4 after; it was not reproduced on demand. The setting settles on the answer 2 of the 9 gave (3 places and 1 place; the other 7 gave 1 and none). Both answers fail. The recorded replies in `lsp/test/recorded.json` are from macOS; the answers of five lanes compared byte-identical between macOS and ubuntu. rust differs in one, `def-build-script-generated`, whose path under `target/` holds a hash cargo makes per host |

To run one locally:

```
node bench/adapters/skybox/run.mjs --lane go --skybox <path to skybox> --version 0.9.0 --out go.skybox.json
node bench/score/score.mjs --lane go --answers go.skybox.json
```

The same lane asked by place, which needs skybox 0.12.0 or later (exit 3 if the tool is not there):

```
node bench/adapters/skybox/run.mjs --lane go --protocol place --skybox <path to skybox> --version 0.12.0 --out go.skybox-place.json
node bench/score/score.mjs --lane go --answers go.skybox-place.json
```

```
node bench/adapters/name-only/run.mjs --lane go --out go.name-only.json
node bench/score/score.mjs --lane go --answers go.name-only.json
```

```
node bench/adapters/codebase-memory-mcp/run.mjs --lane go --cbm <path to codebase-memory-mcp> --version 0.12.1 --out go.cbm.json
node bench/score/score.mjs --lane go --answers go.cbm.json
```

For a language server, install the lane first, with the server on `PATH`:

```
node bench/adapters/lsp/run.mjs --lane go --server bench/adapters/lsp/servers/gopls.json --out go.gopls.json
node bench/score/score.mjs --lane go --answers go.gopls.json
```

`node bench/score/disagreements.mjs --lane go --answers go.gopls.json` prints every FAIL as a table:
the key's places that were not returned and the returned places the key does not have, as the scorer
resolves them. The lane must be installed here too: a task whose key names a place in a dependency is
unresolved without it, and the script only counts those.

A directory outside the six lanes is asked and scored the same way:

```
node bench/adapters/skybox/run.mjs --root <dir> --skybox <path to skybox> --version 0.9.0 --out answers.json
node bench/score/score.mjs --root <dir> --answers answers.json
```
