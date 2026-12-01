# atelier-bench-corpus / python lane

Accuracy-bench corpus for agent/tool evaluation over a real Python application graph.
Same repair-atelier domain as the other five lanes (customers, devices, repair orders, parts,
technicians), with deliberate **Python** language edges for definition/reference/resolution tasks:
the resolution problems Python creates that the other lanes cannot — decorators that graft
methods, `__getattr__` forwarding, multiple inheritance and the MRO, Protocols vs ABCs, string-keyed
`getattr`/`importlib` dispatch, PEP 562 module `__getattr__`, descriptors, name mangling, and type
hints as the only static-typing surface.

## Stack

| Piece | Pin / constraint |
| --- | --- |
| Python | `>=3.12` (CI runs 3.12; PEP 695 generics and `match` are used) |
| Layout | four importable packages at the lane root (`atelier_core`, `atelier_bench`, `atelier_app`, `atelier_frameworks`); no build step, no install: run from the lane root |
| Dependencies | `requirements.txt` (runtime): `Flask==3.1.1`, and for the lane-only `atelier_frameworks/` `fastapi==0.165.0`, `Django==6.1.3`, `SQLAlchemy==2.1.9`, `pydantic==2.14.4`, every transitive dependency exact-pinned (31 distributions in both files, resolved for CPython 3.12 on Linux and macOS; no platform-marked dependency applies). `requirements-dev.txt`: `mypy==1.17.1` (type gate), `httpx2==2.16.2` (FastAPI's in-process `TestClient`), `pyright==1.1.414` (the pinned language server, `bench/lsp_check.py`) |
| Test runner | `unittest` (stdlib), `python -m unittest discover -s tests -t .` |
| Dataset | `Dataset.seeded()` — fixed rows, **no randomness**; revenue `58325c`, part cost `46300c`, gross profit `12025c` |

## Packages

| Package | Role | .py files |
| --- | --- | --- |
| `atelier_core/` | Domain: models, Money, enums, Protocols, container, events, policy, both `Formatter` halves, intake channels, the stock ledger (Python data-model hooks) | 41 |
| `atelier_bench/` | Breadth subsystem: 10 contracts, 8 concerns, 8 abstract bases, 24 reports, 16 metrics, 8 exporters, 8 notifiers, 8 repositories, 12 services, 48 rules, dataset, registry | 140 |
| `atelier_app/` | Application surface: Flask routes, console commands, jobs (callback / Future / async) | 12 |
| `atelier_frameworks/` | Lane-only framework modules: FastAPI routes (`fastapi_app.py`), a Django site (`django_site/`), a SQLAlchemy model (`orm.py`), Pydantic models (`schemas.py`) | 8 |
| `tests/` | 81 unittest tests incl. request-level (Flask test client, FastAPI `TestClient`, Django test `Client`), the every-file sweep, the module-specifier check and the language-server replay | 18 |
| `bench/` | `tasks.json` + `verify_tasks.py` (stdlib only) + `mypy-allowlist.txt` + `lsp_check.py` (stdlib only) + `lsp-check.md` | 5 |
| `fixtures/broken-syntax/` | Intentionally invalid Python, **DO NOT FIX** | 2 |

## Coverage map

| Surface | Where |
| --- | --- |
| Enums with methods | `atelier_core/support/{status,priority}.py` (`transitions_to`, `surcharge_bp`) — `str` Enums |
| Mixin class (MRO) vs class decorator (`setattr`) | `concerns/has_reference.py`: `Customer(HasReference)` inherits `reference()`; `@with_reference()` grafts the same methods onto `RepairOrder`, which has no base and no declaration (`def-mixin-method` asks the MRO half, `refs-decorator-usage` the decorator; `def-setattr-mixin` the setattr graft, a common candidate that javascript asks under its `def-mixin-method`) |
| `__getattr__` forwarding | `concerns/forwards_to_schedule.py`: `technician.next_slot()` resolves to `Schedule` at runtime |
| Protocol (structural) + 2 implementors + container binding | `contracts/invoice_calculator.py`, `services/{standard,rush}_invoice_calculator.py`, `container.py` |
| Same-name shadow pair (aliases) | `billing/formatter.py` vs `reporting/formatter.py`, aliased in `atelier_app/state.py`, called in `http/report.py` |
| Barrel + relative imports + `TYPE_CHECKING` | `atelier_core/__init__.py` re-exports only; `if TYPE_CHECKING:` imports are type-only edges |
| Operator overloads, `__slots__`, `@classmethod` / `@staticmethod` | `money.py` |
| `@property` with setter | `support/schedule.py` |
| `@dataclass`, `NamedTuple`, `TypedDict`, `Enum` | `support/tree_node.py`, `contracts/report_contract.py`, `contracts/notifier_contract.py`, `models/note.py` |
| `__init_subclass__` registries | `models/device.py` (`Device.KINDS`), `atelier_bench/support/abstract_report.py` (`REGISTRY` → the 24-entry report registry, no hand-written list) |
| Structural pattern matching | `policy.py` (`case Actor(role=..., id=...)`) |
| PEP 695 generics, `@overload` | `support/pick.py`, `support/helpers.py`, `contracts/repository.py` |
| Multiple inheritance / MRO | `contracts/composite_contract.py` (three parent ABCs), `support/abstract_composite_report.py` (one base + two mixins), `reports/cash_flow.py` (diamond) |
| Descriptor, name mangling, `types.MethodType` rebinding | `support/abstract_notifier.py` |
| `functools.singledispatch` | `contracts/formatter_contract.py` (`format_cell`) |
| `@contextmanager`, generators, `async def`, `concurrent.futures` | `support/abstract_service.py`, `dataset.py` (`__iter__`), `atelier_app/jobs.py` |
| String-keyed dispatch | `services/order_volume_service.py` (`getattr(self, f"scope_{...}")`), `atelier_app/commands/export_report.py` (importlib table) |
| PEP 562 module `__getattr__` + dynamic `importlib.import_module` | `atelier_bench/__init__.py` (`RULES` supplied lazily; `load_report(slug)` unresolvable statically) |
| Star import with `__all__` | `atelier_bench/support/metric_glob.py` |
| String-named events | `atelier_core/events.py` (`dispatcher.on("repair.completed", ...)`) |
| Cardinality (exact-count fan-in) | `RuleContract` — 24 nominal subclasses + 24 structural `AdHocRule` values = 48; `ReportContract` — 24 concrete reports |
| Direction / import-precision / collision / multi-parent | tasks `dir-*`, `imp-*`, `lane-local-*`, `parents-*` in `bench/tasks.json` (same ids as the other lanes) |
| Same-name functions in two modules | `atelier_app/commands/recalculate_inventory.py` vs `atelier_app/jobs.py` |
| HTTP surface (Flask) | `atelier_app/__init__.py`: `GET /report/<reference>`, `GET /api/orders`, `POST /api/orders/<id>/notes`, `GET /api/reports/<slug>`, `GET /health` |
| Tests (incl. request-level) | 81 unittest tests: money, lifecycle, forwarding, shadow pair, events, structure, breadth, http, console (all four command spellings), jobs, intake, lane-only uses, frameworks, Python hooks, the language-server replay, the every-file sweep, module specifiers |
| Guards no other gate runs | `tests/test_module_specifiers.py` resolves every import (`TYPE_CHECKING` and function-local ones included), every dotted `atelier_*` path and every `.py` path (brace lists expanded) written in any string constant, docstring or comment, the literal prefix of every `import_module(...)` argument, and every dotted string in a `*MODULES*` table, over `atelier_core`, `atelier_bench`, `atelier_app`, `atelier_frameworks`, `tests` and `bench`; `tests/test_every_file.py` imports every module on disk and calls what the other tests never reach, so the whole suite runs every function body in the four packages that has something to run at least once (measured with `sys.settrace` over the suite in wave 3: 201 files, 582 bodies, none left unrun; the 17 bodies that are a bare `...`, abstract and overload stubs, never run) |
| Broken-syntax fixtures | `fixtures/broken-syntax`, **DO NOT FIX** (outside every package; `--lint` requires them to fail `py_compile`) |
| Document-symbol + call-hierarchy | `atelier_core/models/repair_order.py` (18 named symbols) and `atelier_bench/__init__.py` (8) for the symbol listing; `complete` → `transition_to`, three of the four functions that call `transition_to`, and `atelier_app.commands.recalculate_inventory` → `atelier_core` `SendCompletionNotice.subscribe` for the call graph |
| Metaclass method, virtual subclass, `_missing_`, `__post_init__`, `__call__`, `cached_property` | `atelier_core/support/intake.py`; the `Schedule.capacity` setter's only write site is `Technician.set_capacity` in `models/technician.py` |
| Python data-model hooks no call site names | `atelier_core/support/stock_ledger.py`: `Sku.__new__` (a `str` subclass, no `__init__`), `Ledger.__enter__` / `__aenter__` and the `as` binding to the `LedgerSession` they return, `Ledger.__contains__`, `MovementTotals.__missing__`, `StockLevel.__bool__` / `__format__` / `__radd__` (through `sum()`), `Interned.__call__` (the metaclass behind `Bin(...)`), `Shelf.__class_getitem__`, `Countable.__subclasshook__`, `Ledger.__reversed__`, `Ledger.__len__` behind a truth test, `Aisle.__getitem__` behind a for loop, `ReservedUnits.__delete__` behind `del`, `PartFamily.__init_subclass__` taking a class keyword, `Columns.__prepare__` binding a class-body name, `MovementKind._generate_next_value_` behind `auto()`, and a walrus target that outlives its generator, read past a list comprehension whose own loop target has the same name; `@total_ordering` filling in `Money.__ge__` from `__lt__` (`money.py`); `Endpoint.__set_name__` (`atelier_bench/support/abstract_notifier.py`); the 26 class statements that run `AbstractReport.__init_subclass__` |
| Frameworks other than Flask (lane-only) | `atelier_frameworks/`: FastAPI (`fastapi_app.py`: `@router.get` / `@router.post` path operations, a Pydantic body, a `Depends` session), Django (`django_site/urls.py` `urlpatterns`, `views.py`), SQLAlchemy (`orm.py`: `Mapped` columns, `ForeignKey("parts.sku")`, `relationship(back_populates=...)`), Pydantic (`schemas.py`: `Field`, `@field_validator`) |

## Consumption (runner)

1. Check out the pinned SHA.
2. `cd python && pip install -r requirements-dev.txt` (exact pins; `requirements.txt` alone is enough to run the app).
3. No remote artifacts beyond PyPI, no SSH private remotes, no secrets. The one exception is optional and outside CI: `bench/lsp_check.py` runs pyright on the node found on PATH, and with no node there the pyright wheel's nodeenv downloads one on first run.

Local use (from `python/`):

```bash
python3 -m unittest discover -s tests -t . -v   # 81 tests
python3 -m atelier_app seed                      # summary + 16 metric lines + rules line
python3 -m atelier_app export-report gross-profit   # csv export
python3 -m atelier_app recalculate-inventory         # "recalculated 1 part(s)"
python3 -m atelier_app serve 8080
```

### Lane-only extras

Not part of the shared set (`bench/S-PLUS-CHECKLIST.md` B.5), listed so a parity check can tell them apart:

| Extra | Where |
| --- | --- |
| Command spellings `report [slug]` and `recalculate` | `atelier_app/commands/__init__.py`: aliases that parse to the same commands as the shared names `export-report` and `recalculate-inventory` (`tests/test_console.py` runs both spellings of each through `main`) |
| FastAPI routes `GET /api/parts/low-stock`, `GET /api/parts/{sku}`, `POST /api/parts/{sku}/adjustments` | `atelier_frameworks/fastapi_app.py` (not mounted on the Flask app; `tests/test_frameworks.py` drives them through `TestClient`) |
| Django routes `customers/<int:customer_id>/orders/` (`customer-orders`) and `parts/low-stock/` (`low-stock-parts`) | `atelier_frameworks/django_site/urls.py` (`tests/test_frameworks.py` drives them through Django's test `Client`) |
| SQLAlchemy models `PartRow`, `StockMovementRow`; Pydantic models `PartOut`, `StockAdjustment` | `atelier_frameworks/orm.py`, `atelier_frameworks/schemas.py` |
| Stock ledger (`Ledger`, `LedgerSession`, `Sku`, `StockLevel`, `MovementTotals`, `recount`, `recount_async`) | `atelier_core/support/stock_ledger.py` (`tests/test_python_hooks.py`) |

## Ground truth

| Artifact | Role |
| --- | --- |
| `bench/tasks.json` | 128 needle-based accuracy tasks (`from` → `expect` file/needle pairs), five of them ids carried from the common candidates of the php, rust and typescript lanes (issue #223: `refs-trait-usage`, `def-first-class-callable`, `def-operator-overload`, `def-closure-field`, `impl-abstract-report`; shared ids, in no one-lane count): 70 definition, 15 resolution, 12 references, 6 import-precision, 6 implementation, 4 hover, 4 direction, 3 call_hierarchy, 2 document_symbol, 2 cardinality, 2 multi-parent, 2 parse-negative; 48 of the ids are carried by this lane alone (see Lane-only ids) |
| `bench/verify_tasks.py` | Self-check that every task needle still resolves to exactly one line, each `optional_sites` needle to one line and each `repeated_sites` needle to exactly its `lines` count; **standard library only** |
| Lane-specific `kind` strings (each defined in the `notes`) | `barrel`, `class_creation_hook` (`__init_subclass__`), `class_getitem`, `class_keyword`, `context_enter` (`with` / `async with` entry and the `as` binding), `context_manager`, `dataclass_generated`, `dataclass_hook` (`__post_init__`), `descriptor`, `dunder_new`, `dynamic_attribute` (`__getattr__` forwarding), `enum_auto`, `enum_missing` (`Enum._missing_`), `field_validator` (pydantic), `foreign_key` (SQLAlchemy), `forward_annotation` (a type written as a string), `glob`, `metaclass` (method defined on the metaclass), `metaclass_call`, `missing_hook` (`dict.__missing__`), `module_getattr` (PEP 562), `mro`, `name_mangling`, `name_only`, `namespace_import`, `operator_hook` (`in`, truth test, format spec, reflected `__radd__`), `pattern_match`, `prepare_namespace`, `property`, `relative_import`, `same_name`, `sequence_protocol`, `set_name_hook`, `setattr_mixin` (method grafted by a class decorator), `shadow_alias`, `singledispatch`, `string_key`, `structural`, `subclass_hook`, `syntax_error`, `total_ordering`, `truth_fallback`, `type_only`, `virtual_subclass` (registered at runtime, no inheritance edge), `walrus_scope` |
| `bench/mypy-allowlist.txt` | The exact `mypy` diagnostics `--lint` accepts (5 at the pinned version: the setattr-grafted `reference()`/`reference_number` the lane exists to exercise); regenerate with `--lint --write-allowlist` |

```bash
python3 bench/verify_tasks.py            # resolve every file+needle pair
python3 bench/verify_tasks.py --lint     # py_compile over the lane + broken-fixture guard + mypy allowlist gate (needs requirements-dev)
python3 bench/verify_tasks.py --root <dir>   # verify another lane-shaped directory (used by bench/check-matrix.mjs)
```

Task `file` paths are relative to this lane root (`python/`), not to the repository root.

**Regenerate discipline:** any edit under `atelier_*/`, `tests/` or `fixtures/` must leave
`python3 bench/verify_tasks.py` at **exit 0**. If needles move, update `bench/tasks.json` in the same change.

## Lane-only ids

48 ids are carried by this lane alone (counted over the six lanes' `bench/tasks.json`). Ruling R20 (issue #223) grades box D.2 on its own words: a lane-local id passes when its `from` or `expect` sits on a construct only Python or its framework has, and it is not a duplicate or a renamed copy. The R19 trace (would a mechanism-blind resolver, receiver type then member by name, the nearest preceding binding for a name, land on the answer?) is published beside it and decides no box.

| Count | Ids |
| --- | --- |
| (a) one-lane ids in `bench/tasks.json` | 48 (58 before ten common candidates were carried into sibling lanes, see "After the cross-lane pass" below) |
| (b) of those, on a construct only Python or its framework has (common candidates, duplicates and the 2 route variants left out) | 30 |
| (c) of those, also passing the R19 trace | 27: the 26 the bounce-2 review of PR #238 kept, plus `def-walrus-scope` on this lane's own trace after its re-key, not yet reviewed |

| Sort | Count | Ids |
| --- | --- | --- |
| In (b) and (c): Python-specific, the R19 trace passes (review of bounce 2) | 26 | `def-descriptor`, `def-enum-missing-hook`, `def-init-subclass-registry`, `def-metaclass-method`, `def-module-getattr`, `def-post-init`, `def-singledispatch`, `impl-intake-contract`, `def-with-enter`, `def-enter-as-target`, `def-async-enter`, `def-dict-missing`, `def-dunder-bool`, `def-set-name-hook`, `refs-init-subclass-hook`, `def-metaclass-call`, `def-class-getitem`, `def-dunder-reversed`, `resolution-sqlalchemy-foreign-key`, `resolution-pydantic-field-validator`, `def-prepare-namespace`, `def-truth-len-fallback`, `def-getitem-iteration`, `def-enum-auto-value`, `def-descriptor-delete`, `parse-negative-bad-indent` |
| In (b) and (c) on this lane's own trace, not yet reviewed | 1 | `def-walrus-scope`: the read of `short` sits three lines below the walrus, after a list comprehension whose own loop target is also `short`; the nearest preceding binding is that comprehension target, which the key excludes, so a mechanism-blind lookup misses the answer |
| In (b) only: close calls, each on a Python-only construct, outside (c) | 3 | `def-dunder-contains` (a class answering the `in` operator; javascript's `in` tests property keys), `def-string-forward-annotation` (a type written as a string that the type system evaluates), `def-class-keyword` (a class-statement keyword handed to `__init_subclass__`; it asks the same hook from the same kind of line as `def-init-subclass-registry`) |
| Route variants (R14; framework-only constructs, reported beside (b), not in it) | 2 | `def-route-fastapi`, `def-route-django` |
| Common candidates at the wave-3 merge (a sibling lane could ask the same question unchanged; not counted, source untouched); 10 of them are carried since and are no longer one-lane ids, 16 stay | 26 | `def-dynamic-import-module` (javascript, typescript), `def-super-cooperative` (typescript, javascript, php), `def-future-style` (javascript, typescript, rust), `def-generic-pep695` (typescript, rust, go), `def-match-class-pattern` (rust), `def-property` (javascript, typescript), `resolution-property-setter` (javascript, typescript), `def-string-key-dispatch` (javascript, typescript, php), `def-string-key-exporter` (javascript, php), `def-typed-dict-key` (typescript, rust, go), `imp-relative-import` (typescript, javascript, rust), `refs-dunder-call` (php), `def-dunder-new` (javascript, typescript, php), `def-dunder-format` (go, php, javascript), `def-reflected-radd` (rust), `def-total-ordering` (rust), `def-setattr-mixin` (javascript, typescript: the graft javascript asks under `def-mixin-method`), `def-subclass-hook` (javascript, typescript: `static [Symbol.hasInstance]` decides `instanceof`), `hover-cached-property` (javascript, typescript: a memoised getter), `refs-cached-property` (javascript, typescript: a memoised getter), `def-dataclass-field` (typescript, javascript, php: a construction call with no written constructor), `def-namedtuple-field` (typescript, javascript, php: a construction call with no written constructor), `dir-mro-linearization` (php, typescript: the order of a class's listed parents), `resolution-diamond-mro` (php, typescript, rust: a parent reached by two paths, counted once), `def-context-manager` (php, typescript, javascript: a plain call of an inherited method lands on `def audited` whatever `@contextmanager` does), `def-name-mangling` (javascript `#sent`: the read inside the class lands on its own write) |

OPEN for this lane: box D.2 and the section D lane-only row. (b) = 30 meets the floor of 30 with zero margin, (c) = 27 is below it, and 16 of the 26 common candidates stay one-lane after the cross-lane pass (below).

### After the cross-lane pass (issue #223)

One rule for all six lanes (operator decision of 2026-11-30): a common candidate is carried into a sibling lane only where that lane's code already has the construct, under the same id, keyed from that lane's tree; no application code is written to create one. What follows is this lane's state after that pass.

- **Column (a)**, one-lane ids in `bench/tasks.json`: **48** (58 before the pass). Columns (b) and (c) are unchanged: no id of theirs was touched.
- **Carried out of this lane** (10, now shared ids, in no one-lane count): `def-dunder-format` (rust, typescript, go), `def-generic-pep695` (typescript), `def-match-class-pattern` (rust), `def-name-mangling` (typescript, javascript), `def-property` (typescript), `def-string-key-exporter` (php), `def-super-cooperative` (php), `def-typed-dict-key` (rust, typescript, go), `imp-relative-import` (typescript, javascript), `resolution-diamond-mro` (php, typescript).
- **Carried into this lane** (5, keyed from this tree): `def-closure-field`, `def-first-class-callable`, `def-operator-overload`, `impl-abstract-report`, `refs-trait-usage`.

**Common candidates that stay one-lane (16), each with the reason per sibling lane.** B2: the sibling's code lacks the construct though its language has it. B3: the sibling's language or framework lacks it. B4: the sibling asks it under a shared id. B5: the sibling asks the same question under its own one-lane id (no id is renamed in this pass). B6: a plain question (both the line asked from and the answer line are plain) that every sibling asks under shared ids. B2, B4, B5 and B6 keep box D.2 open; B3 does not. The class is the own-lines test ruled for this pass: a = the line asked from or the answer line is written in syntax or an API only this language or framework has, b = both lines are plain.

- `def-dynamic-import-module` (a). javascript: B5, same question under `def-dynamic-require` (packages/bench/src/index.cjs:142, a template-string require, 24 modules, same kind and count); differs: require of a path, not an import of a dotted name. typescript: B2. Non-literal `import()` appears only at packages/routes/tests/routes.test.ts:142 and :184, loading a path a framework scan returned (one remix module; the nitro handlers); no module chosen by a string built from an argument.
- `def-future-style` (a). javascript: B5, same question under `def-promise-style` (packages/app/src/jobs.js:100 to :78); differs: a hand-built Promise, not a concurrent.futures.Future. typescript: B2. packages/app/src/jobs.ts holds the callback form only (`recalculateInventory(` at :37, asked by `def-callback-style`); no promise or future twin of the job (`new Promise(` = 0). rust: B2. `fn recalculate_inventory*` = 0 lines; no function returns `impl Future` or a `JoinHandle`; the lane's job has the callback form only (`def-callback-style`).
- `resolution-property-setter` (b). javascript: B4-like listing: the lane's only write to the accessor, packages/core/tests/forwarding.test.js:34 `schedule.capacity = 1;`, is the from line of its one-lane id `def-setter-accessor`, whose answer is the setter (support/schedule.js:44). Same line, same answer; javascript scores it as a definition, python as a resolution with the getter excluded. Not carried (it would be a second task on that line); counts for D.2. typescript: B2. Setter declarations = 0 lines (control matched).
- `def-string-key-dispatch` (a). javascript: B2. A member chosen by a built string (`x[`..${}`]`, `x[".." + ]`) = 0 lines in application code (2 hits are array indexing in a test). typescript: B2. 0 lines. php: B2. No method chosen by a built name among a closed set: `->{$method}(` at app/Concerns/ForwardsToSchedule.php:30 forwards any method (the shared `def-proxy-forwarded-method`), and `call_user_func('...::forPriority')` names one method in full (`def-callable-string`).
- `refs-dunder-call` (a). php: B2. `function __invoke(` = 0 lines (control matched).
- `def-dunder-new` (a). javascript: B3. No allocation step apart from the constructor; no `Sku` type and no subclass of a built-in value (`extends String|Number|Array|Map|Set|Date` = 0). typescript: B3, as javascript (0 lines). php: B3. A class cannot extend a scalar and construction is one `__construct` step; `Sku` = 0 lines.
- `def-reflected-radd` (a). rust: B2. No operator impl on a foreign left operand (`impl Add<T> for <primitive>` = 0); the lane has `impl Add for Money` (asked by `def-operator-overload`) and `impl Sum` (asked by `resolution-sum-by-item-type`).
- `def-total-ordering` (a). rust: B2. Ordering on Money is derived (crates/atelier-core/src/money.rs:10 `#[derive(... PartialOrd, Ord ...)]`); no hand-written `impl PartialOrd` whose one method the other operators fall back to.
- `def-setattr-mixin` (b). javascript: B4, asked under the shared id `def-mixin-method`: packages/core/tests/lifecycle.test.js:38 `order.shortReference()` to concerns/hasReference.js:34, a method `withReference` copies onto the prototype with Object.assign, which is this graft. typescript: B4, asked under the shared id `def-mixin-method`: packages/core/tests/lifecycle.test.ts:59 `seededOrder().reference()` to concerns/hasReference.ts:33, the same call and the same answer; RepairOrder has no such base and gets the method from the mixin factory.
- `def-subclass-hook` (a). javascript: B2. `Symbol.hasInstance` = 0 lines. typescript: B2. 0 lines.
- `hover-cached-property` (hover). javascript: B2. The string "the second read never runs this body" is not in the lane, and no getter memoises (`??=` and `Object.defineProperty(this` = 0 lines; the four getters are clientVisible, cents, euros, capacity). typescript: B2. The string is not in the lane; its one getter does not memoise.
- `refs-cached-property` (a). javascript: B2. No memoised getter (as above). typescript: B2. No memoised getter.
- `def-dataclass-field` (b). typescript: B6. A construction call resolving to the class statement is asked under the shared `def-error-subclass` (packages/app/src/http/report.ts:30 to core/src/errors.ts:16); a constructor generated from field annotations has no form in TypeScript (parameter properties are a written constructor). javascript: B6. Shared `def-error-subclass` (packages/app/src/http/report.js:33 to core/src/errors.js:31); no generated constructor in JavaScript. php: B6. Shared `def-error-subclass` (app/Support/Canonical/CanonicalProbe.php:48 to NotFoundError.php:8); a promoted constructor is a written constructor.
- `def-namedtuple-field` (a). typescript: B3. ReportRow is an interface built by object literals; no type whose constructor is generated from positional fields, so there is no construction call (`new ReportRow(` = 0). javascript: B3. ReportRow is a JSDoc typedef built by object literals (`new ReportRow(` = 0). php: B3. No tuple type with a generated constructor (`new ReportRow(` = 0).
- `dir-mro-linearization` (a). php: B3. One `extends` only; `abstract class AbstractReport extends AbstractService implements ReportContract` (app/Bench/Support/AbstractReport.php:7): the order of the list decides nothing. A class's parents are asked under the shared `parents-class-one-plus-two`. typescript: B3. One `extends` only (packages/bench/src/support/abstractReport.ts:9); parents asked under the shared `parents-class-one-plus-two`.
- `def-context-manager` (a). php: B3. No statement that enters and leaves a resource (`audited` = 0 lines). typescript: B2. TypeScript 5.7 has `using`; `using x =` and `Symbol.dispose` = 0 lines. javascript: B3 as the lane runs it: Node 22 does not parse `using`; 0 lines.

**Which sibling lanes were searched.** A candidate was judged for the sibling lanes its entry names, for every lane that now carries it and, once three lanes carried it, for every remaining lane (the box B.1 rows of that lane). Judged means: the lane was searched for the construct, or the verdict is a statement about its language. Of the 26 candidates this lane had at the wave-3 merge, 5 were judged for all five sibling lanes: `def-typed-dict-key`, `imp-relative-import`, `def-dunder-format`, `resolution-diamond-mro`, `def-name-mangling`. The other 21 were judged for fewer, named here: `def-dynamic-import-module` (typescript, javascript), `def-super-cooperative` (typescript, javascript, php), `def-future-style` (typescript, javascript, rust), `def-generic-pep695` (typescript, go, rust), `def-match-class-pattern` (rust), `def-property` (typescript, javascript), `resolution-property-setter` (typescript, javascript), `def-string-key-dispatch` (typescript, javascript, php), `def-string-key-exporter` (javascript, php), `refs-dunder-call` (php), `def-dunder-new` (typescript, javascript, php), `def-reflected-radd` (rust), `def-total-ordering` (rust), `def-setattr-mixin` (typescript, javascript), `def-subclass-hook` (typescript, javascript), `hover-cached-property` (typescript, javascript), `refs-cached-property` (typescript, javascript), `def-dataclass-field` (typescript, javascript, php), `def-namedtuple-field` (typescript, javascript, php), `dir-mro-linearization` (typescript, php), `def-context-manager` (typescript, javascript, php). For those, the lanes not named were not looked at in this pass: "stays one-lane" and "carried wherever the construct exists" hold for the lanes named and say nothing about the others. A sweep of the lanes not named is left to a later pass.

**The same question under two ids** (same surface, the same kind of answer line; no id is renamed or re-keyed in this pass, and which name survives is left to a later ruling): `def-dynamic-import-module` here and `def-dynamic-require` in javascript; `def-super-cooperative` here and `def-explicit-parent-method-call` in javascript; `def-future-style` here and `def-promise-style` in javascript; `def-property` here and `def-getter-private-field` in javascript; `def-string-key-exporter` here and `def-string-key-require` in javascript; `def-dunder-format` here and `def-symbol-keyed-method` in javascript; `def-generic-pep695` here and `def-jsdoc-template` in javascript; `def-generic-pep695` here and `def-generic-constraint-union` in go; `def-generic-pep695` here and `def-hrtb-bound` in rust.

**Ids that three or more lanes carry and this lane does not (box B.1; the list was empty on main).** Each came into its third lane through this pass. A row that says the language lacks the construct is a statement about the language; the other rows say what this lane's code holds or lacks.

- `def-nullsafe-chain`: Python lacks the construct: Python has no null-safe member operator.
- `card-complete-hub`: NOT covered by the box's clause (the language has the construct, this lane's code does not): `complete` has one caller in this lane (tests/test_lifecycle.py), so there is no hub of two; incoming callers are asked on `transition_to` under the shared `hierarchy-incoming-transition`.
- `def-cross-crate-trait`: NOT covered by the box's clause (the language has the construct, this lane's code does not): the repository contract is a Protocol satisfied by shape, and no class names it as a base; the implementors are asked under the shared `impl-repository-generic`.
- `def-generic-pinned-method`: NOT covered by the box's clause (the language has the construct, this lane's code does not): the lane's only `find` calls run over a list of all eight repositories, so no call sits on one pinned class.
- `def-new-in-initializer`: NOT covered by the box's clause (the language has the construct, this lane's code does not): a call can be written in a parameter default, and no def of the lane has one.

Box B.1 for this lane: open on 4 ids (marked above); the other one is mapped.

**Box D.2 after the pass: OPEN.** 48 ids are one-lane; the box can be ticked as written only when none of them is a question a sibling lane could ask unchanged, and the candidates listed above under B2, B4, B5 or B6 are such questions. The verdict does not depend on the lanes that were not searched: one such candidate keeps the box open. The list of reasons is complete only for the lanes searched (the paragraph "Which sibling lanes were searched").

## Indexer surface

The tools under test and their python extractors, from `bench/TOOL-SURFACE.md` (rulings R1 to R3): routes FastAPI, Flask, Django; ORM and schema SQLAlchemy, Pydantic. Each is scored, so this lane names no deliberate gap.

| Extractor | Scored by |
| --- | --- |
| Flask routes (the lane's main framework, `atelier_app/__init__.py`) | `def-route-to-handler` |
| FastAPI routes (`atelier_frameworks/fastapi_app.py`) | `def-route-fastapi` |
| Django routes (`atelier_frameworks/django_site/urls.py`) | `def-route-django` |
| SQLAlchemy (`atelier_frameworks/orm.py`) | `resolution-sqlalchemy-foreign-key` |
| Pydantic (`atelier_frameworks/schemas.py`) | `resolution-pydantic-field-validator` |

Known-hard resolution classes (checklist E.3), each exercised:

| Class | Task ids |
| --- | --- |
| Dynamic dispatch | `def-init-subclass-registry`, `refs-init-subclass-hook`, `def-class-keyword`, `def-truth-len-fallback`, `def-getitem-iteration`, `def-descriptor-delete`, `def-enum-auto-value`, `def-metaclass-call`, `def-subclass-hook`, `def-dunder-reversed`, `def-class-getitem`, `def-singledispatch`, `def-proxy-forwarded-method`, `impl-intake-contract`, `def-with-enter`, `def-enter-as-target`, `def-async-enter`, `def-dunder-contains`, `def-dunder-bool`, `def-dunder-format`, `def-reflected-radd`, `def-dict-missing` |
| String-keyed lookup | `def-prepare-namespace`, `def-string-forward-annotation`, `def-string-key-dispatch`, `def-string-key-exporter`, `def-module-getattr`, `refs-string-event-name`, `resolution-sqlalchemy-foreign-key`, `resolution-pydantic-field-validator` |
| Alias divergence | `def-import-alias`, `def-shadow-alias-billing`, `def-shadow-alias-reporting`, `resolution-shadow-type-billing`, `resolution-shadow-type-reporting` |
| Re-export chain | `def-through-barrel`, `imp-barrel-no-fanout`, `imp-glob-import` |
| Generated code | `def-dataclass-field`, `def-namedtuple-field`, `def-post-init`, `def-total-ordering` |
| Conditional compilation | Python compiles nothing conditionally; its counterpart is the import under `if TYPE_CHECKING:`, which never runs: `resolution-type-only-import`, `imp-type-only-no-value-edge` |
| Runtime-built import | `def-dynamic-import-module` |

E.4 (a task the indexer is known to get wrong) follows the key freeze (ruling R4) and is not part of this README yet.

## Language server

| Server | Pin | Check |
| --- | --- | --- |
| pyright 1.1.414 | `pyright==1.1.414` in `requirements-dev.txt`; the wheel bundles that pyright build and runs it on node | `python bench/lsp_check.py` (from `python/`, in the lane's venv) starts the venv's `pyright-langserver --stdio` over the `hover`, `document_symbol`, `call_hierarchy` and `implementation` keys and writes `bench/lsp-check.md` |

Committed run (`bench/lsp-check.md`): 15 tasks, 7 agree (4 hover, 3 call_hierarchy), 2 disagree, 6 with no answer.

- Both disagreements are `document_symbol`: the server also lists parameters, locals and attributes assigned through `self`, which the notes' document-symbol rule excludes. Every key name is in the server's list, so the keys are right by the tree and stay as they are.
- The 6 with no answer are the `implementation` tasks: pyright answers `-32601 Unhandled method textDocument/implementation`. Those keys rest on the class statements read from the tree.
- No key was changed because of the server.

The live run needs node and is not part of CI. `tests/test_lsp_check.py` replays recorded replies through the script's comparison and report code, and checks that the committed report lists every task of the four surfaces. Those tests check the committed `bench/lsp-check.md` for internal consistency only (its counts line against its verdict lines, a tree reading under every line that is not an agreement, every task listed once); they never start the server, so only a live `python bench/lsp_check.py` run regenerates the report.

## License

MIT. Corpus content is clean-room for bench use.
