# atelier-bench-corpus / rust lane

Accuracy-bench corpus for agent/tool evaluation over a real Rust application graph.
Same repair-atelier domain as the `php/` lane (customers, devices, repair orders, parts,
technicians), with deliberate **Rust** language edges for definition/reference/resolution tasks.

## Stack

| Piece | Pin / constraint |
| --- | --- |
| Rust | `1.96.0`, pinned in `rust-toolchain.toml` |
| Edition | 2024 (workspace `rust-version` floor is 1.85) |
| Layout | cargo workspace, 3 library/binary crates + 1 dependency-free verifier |
| Dataset | `Dataset::seeded()` — fixed rows, **no randomness** in the corpus seed path |
| Vendor breadth | axum, tokio, tower, serde, serde_json, chrono, uuid, indexmap, itertools, rayon, once_cell, thiserror, anyhow, tracing, tracing-subscriber — present so cross-crate resolution into `~/.cargo/registry` is exercised, not for domain depth |
| Language server | rust-analyzer `1.96.0 (ac68faa 2026-05-25)`: the `rust-analyzer` rustup component of the pinned toolchain (`rustup component add rust-analyzer` from this directory); box E.5 below |

Build from the **committed** `Cargo.lock` only (`cargo build --locked`). Do not freestyle
`cargo update` on a bench machine if you need bit-stable ground truth.

## Crates

| Crate | Role | .rs files under `src/` |
| --- | --- | --- |
| `crates/atelier-core` | Domain: models, enums, traits, container bindings, money, errors | 47 |
| `crates/atelier-bench` | Breadth subsystem: 8 contracts, 8 concerns, 7 bases, 76 implementors | 150 |
| `crates/atelier-app` | Application surface: axum router, console commands, jobs | 14 |
| `bench/verify-tasks` | Ground-truth self-check; **zero third-party dependencies** | 2 |

## Coverage map

| Surface | Where |
| --- | --- |
| Enums with methods | `crates/atelier-core/src/support/{status,priority}.rs` (`transitions_to`, `surcharge_bp`) |
| Trait with a default body, reused | `concerns/has_reference.rs` implemented by `Customer` + `RepairOrder` |
| Associated const, overridden per impl | `HasReference::PREFIX` defaults to `ATELIER_REF_PREFIX`; `Customer` and `Voucher` override it (`"CU"`, `"VO"`); the trait's default bodies read it through `Self::PREFIX` |
| Trait + 2 impls + container binding | `contracts/invoice_calculator.rs`, `services/{standard,rush}_invoice_calculator.rs`, `Arc<dyn ...>` in `container.rs` |
| Same-name shadow pair (aliases) | `billing::Formatter` vs `reporting::Formatter`, aliased in `atelier-app/src/state.rs` and called in `http/report.rs` |
| `Deref` method forwarding | `Technician` → `Schedule`: `technician.next_slot()` has no declaration on `Technician` |
| `macro_rules!`-generated methods | `support/macros.rs` → `forwards_to_schedule!(Technician)` generates `peek_next_slot` / `book_next_slot` |
| Blanket impl (local bound) | `concerns/has_formatting.rs`: `impl<T: ReportContract> HasFormatting for T` |
| Blanket impl (foreign bound) | `concerns/has_serialization.rs`: `impl<T: serde::Serialize> HasSerialization for T` |
| Re-export chain | `atelier-core/src/lib.rs` `pub use` block — definition must land on the declaring module |
| Operator overloads + newtype | `money.rs`: `Add`/`AddAssign`/`Sub`/`Mul`/`Sum`/`Display`/`FromStr` on `Money` |
| Extension trait on a primitive | `money.rs`: `impl MoneyExt for i64` — `1_500_i64.cents()` |
| Associated types | `contracts/repository.rs` (`type Id` / `type Record`), pinned by 8 implementors cross-crate |
| Trait objects + registry fan-in | `atelier-bench/src/lib.rs`: `Lazy<Vec<Box<dyn ReportContract>>>` with 24 entries |
| Error enum + `?` conversions | `errors.rs` (`#[from] ParseMoneyError`, `#[from] serde_json::Error`) |
| Events / listener / observer / policy / job | `events.rs`, `observers.rs`, `policy.rs`, `atelier-app/src/jobs.rs` |
| Async + HTTP surface | `atelier-app/src/lib.rs` router; handlers in `http/{report,api}.rs`; `IntoResponse` in `http/errors.rs` |
| Parallel iteration (rayon) | `services/revenue_service.rs::metric_sweep` — also what forces `MetricContract: Send + Sync` |
| Wide contract implementation | 24 reports, 16 metrics, 8 exporters, 8 notifiers, 8 repositories, 12 services |
| Deterministic seed | `atelier-bench/src/dataset.rs::seeded` — revenue `58_325c`, part cost `46_300c`, gross profit `12_025c` |
| Tests (incl. request-level) | 111 tests: domain lifecycle, shadow pair, Deref/macro forwarding, not-found conversion, breadth registry, every exporter and notifier plus the repositories, services, timestamp concern and device observer no other test reaches (`tests/every_component.rs`, each asserting hand-computed seed values), the core models no other test reaches (`tests/every_model.rs`), canonical-parity constructs, open-order iterator, topic subscription, axum routes (the generic export route included), console commands under both spellings and the binary itself, the method calls `support/method_pick.rs` picks by rule (`tests/method_pick.rs`), the verifier's JSON parser and key checks; plus the feature-gated rule under `--features extra-rules` (45). `bench/lsp-check.test.mjs` (7, node) covers the language-server check. Reach, measured by stripping comments and strings, ignoring names declared in two files, and looking for each `src/` file's public names (or its module path) in test-reached code: every file is found that way except `rules/generated.rs` (its types come from `define_rules!`; the `RULES` registry names them and `support/rule_summary.rs`'s test evaluates all 48), `concerns/forwards_to_schedule.rs` (a `Deref` impl, run by `technician.next_slot()` in `tests/schedule_forwarding.rs`), `main.rs` (spawned through `CARGO_BIN_EXE` in `tests/console.rs`) and the `mod.rs` / `lib.rs` / `prelude.rs` files that hold only `mod` and `use` lines |
| Build-script generated item | `crates/atelier-core/build.rs` writes `generated_units()` into `OUT_DIR`; `support/generated_units.rs` splices it in with `include!` — no textual definition under `src/` |
| `#[path]` module | `support/mod.rs`: `#[path = "pathed/tally_sheet.rs"] pub mod ledger;` — module name and file name differ |
| Trait diamond, method passed by path, `super::` import | `support/handover.rs` (`Courier: Giver + Taker`, both `: Party`), `support/courier_rota.rs` (`Runner::desk_label`, `use super::handover::Runner`), run by `tests/handover.rs` |
| Lifetimes, HRTB, GAT | `support/borrowed.rs` (`Borrowed<'a>`, `for<'x> Fn(&'x str)`), `support/lender.rs` (`type Loan<'a> where Self: 'a`) |
| Broken-syntax fixtures | `fixtures/broken-syntax`, **DO NOT FIX** (negative cases; outside every crate, so cargo never sees them) |
| Shared-id mapping: `parse-negative-unclosed-class` | Rust has no classes; the same question (a type body left open) is asked by lane-local `parse-negative-unclosed-impl` (`fixtures/broken-syntax/unclosed_impl.rs`) |
| Cardinality: macro-generated half of a wide contract | `contracts/rule_contract.rs` + `rules/`: 48 `RuleContract` implementors, 24 textual (one file each) + 24 from `define_rules!` in `rules/generated.rs` |
| Direction: parent/child/self-reference/inherent | `dir-contract-parent`/`dir-implementor-child` (`ReportContract` ↔ `CashFlowReport`), `support/expr.rs` (`Expr` self-reference), `money.rs` inherent `impl Money` |
| Import-precision: one-of-siblings, cross-crate, glob | `support/pair.rs` (`Left`/`Right`, only `Left` imported), `dataset.rs` (`Money` without `ParseMoneyError`), `support/report_glob.rs` (`use ...report_contract::*;`) |
| Collision: lane-local identifiers | `Money`, `Customer`, `Dataset`, `ATELIER_REF_PREFIX`, `InvoiceCalculator::calculate`, `billing::Formatter` — same names exist in the php/typescript/javascript lanes |
| Multi-parent: three-way supertrait fan-in | `contracts/composite_contract.rs`: `CompositeContract: ReportContract + CacheableContract + ScheduleContract`, implemented by `CashFlowReport`; `&dyn CompositeContract` upcasts to `&dyn ReportContract` |
| Breadth: const generics, closures, async traits, cfg-gating | `support/grid.rs`, `support/closure_predicate.rs`, `support/pair_map.rs`, `support/rule_summary.rs` (`#[derive(Serialize)]`), `atelier-app/src/async_check.rs`, `rules/cfg_gated.rs`, `prelude.rs` + `rules_probe.rs` (two-level re-export) |
| Dedicated error type behind `#[from]` | `errors.rs`: `NotFoundError` is its own type; `AtelierError::NotFound(#[from] NotFoundError)` converts it, and `http/report.rs` constructs it at the lookup site |
| Multi-parent: one impl line, two inherited supertraits | `contracts/digest_contract.rs` (`DigestContract: HasAudit + HasMetadata`) implemented by `support/audit_digest.rs`'s `AuditDigest` |
| Structural look-alike that is NOT an implementor | `support/plain_row_formatter.rs`: `HasFormatting`'s method set declared inherently, no `impl HasFormatting`, and the `T: ReportContract` blanket does not reach it |
| Import-precision: barrel, type-position-only | `repositories/customer_repository.rs` (`use atelier_core::Customer;` through the crate-root `pub use`), `models/repair_order.rs` (`Container` named only in a signature) |
| Document-symbol + call-hierarchy | `crates/atelier-core/src/models/repair_order.rs` (31 named symbols) and `crates/atelier-bench/src/lib.rs` (16) for the symbol listing; `complete` → `transition_to`, three callers of `transition_to`, and `atelier-app` `commands::recalculate_inventory::run` → `atelier-core` `Dispatcher::register` for the call graph |
| Callback-style entry point | `atelier-app/src/jobs.rs`: `run_with_callback` takes the continuation as a parameter and forwards to `run` |
| Hand-written iterator (rust's generator) | `atelier-bench/src/dataset.rs`: `OpenOrders::next` is the yield point; `Dataset::open_labour_minutes` drives it with a `for` loop |
| Namespace-bound module import | `atelier-bench/src/support/rule_namespace_user.rs`: `use crate::rules;` binds the module, only `rules::RULES` is read |
| String-keyed subscription | `atelier-core/src/events.rs`: `Dispatcher::on` matches on a topic literal; `DomainEvent::topic` writes the same literal per variant |
| Axum route variant: generic handler | `atelier-app/src/lib.rs` registers `GET /api/exports/{slug}` as `get(export_rows::<CsvExporter>)` on one line, `export_rows` imported from `http::api`; `http/api.rs` declares `export_rows<E: ExporterContract + Default>` |
| `?` conversion and `IntoResponse` | `http/report.rs` `show`: the `?` on a `NotFoundError` converts through `impl From<NotFoundError> for ApiError`, and axum turns the `ApiError` into the response through `impl IntoResponse for ApiError` (`http/errors.rs`) |
| Method picked by a rule, not by its name | `atelier-bench/src/support/method_pick.rs`, run by `tests/method_pick.rs`: `caption` of `Brief` (the one of two traits the test imports) and of `Verbose` (through `Verbose::caption(self)`); `describe` per type argument (`impl Tagged<&str>`, `impl Tagged<u32>`); `measure` per asked type (`Measure<String>`, `Measure<u32>`); `Stamp::stamp(self)` found before the inherent `stamp(&self)`; `collect()` and `sum()` into `Workload` (`FromIterator<Ticket>`, `Sum<Ticket>`, `Sum<&Ticket>`). Each look-alike is written before its answer, except in `resolution-trait-path-call`, where `impl Verbose for Ticket` (the answer) comes before `impl Brief for Ticket` (the look-alike), so its trace passes only in the path form |
| Std conversions reaching lane code | `"12.34".parse()` → `impl FromStr for Money`; `.into()` into `AtelierError` → `NotFound(#[from] NotFoundError)`; `StandardInvoiceCalculator::default()` → its `#[derive(Default)]` |
| References of macro, macro-generated and cfg-gated items | `forwards_to_schedule!` (3 sites), the macro-generated `book_next_slot` (4 calls), the `extra-rules`-gated `ExperimentalRule` (2 sites) |

## Consumption (runner)

1. Check out the pinned SHA.
2. `cargo build --locked` (no unlock, no update).
3. No remote artifacts beyond crates.io, no SSH private remotes, no secrets.

Local use:

```bash
cargo test --workspace          # 111 tests
cargo test -p atelier-bench --features extra-rules   # 45 tests, incl. the feature-gated ExperimentalRule
RUSTDOCFLAGS="-D rustdoc::broken_intra_doc_links" \
  cargo doc --workspace --no-deps --document-private-items --all-features   # every intra-doc link resolves
cargo clippy --workspace --all-targets -- -D warnings
cargo run -p atelier-app -- serve 8080
cargo run -p atelier-app -- seed
cargo run -p atelier-app -- export-report gross-profit
cargo run -p atelier-app -- recalculate-inventory
node --test bench/lsp-check.test.mjs                 # the language-server check's own tests
node --test bench/keyed-counts.test.mjs              # recounts the keyed counts from the .rs files, as text (no cargo)
rustup component add rust-analyzer && node bench/lsp-check.mjs   # box E.5 report
```

HTTP surface: `GET /report/{reference}` (e.g. `AT-2026-000001`), `GET /api/orders`,
`GET /api/reports/{slug}`, `POST /api/orders/{id}/notes`, `GET /health`, plus the lane-only
`GET /api/exports/{slug}` (below).

## Ground truth

| Artifact | Role |
| --- | --- |
| `bench/tasks.json` | 126 needle-based accuracy tasks (`from` → `expect` file/needle pairs): 73 shared canonical ids (three or more lanes), 5 two-lane ids (`def-crate-const`, `def-namedtuple-field`, `def-operator-overload`, `parse-negative-bad-generics`, `refs-rule-registry`) and 48 one-lane ids (box D.2 below). Ten of the 126 are ids carried from the common candidates of the python, php, typescript and javascript lanes (issue #223: `def-match-class-pattern`, `def-typed-dict-key`, `refs-trait-usage`, `card-complete-hub`, `def-readonly-promoted`, `def-generic-pinned-method`, `def-dunder-format`, `def-namedtuple-field`, `refs-format-reference`, `resolution-calculate-through-binding`), and three more came in when box B.1 was closed (below) |
| `bench/lsp-check.mjs` | Runs rust-analyzer over the hover, document_symbol, call_hierarchy and implementation keys and prints one verdict per task; never changes a key. Its committed output is `bench/lsp-check.md` |
| `bench/verify-tasks` | Self-check that every task needle still resolves to exactly one line (`optional_sites` included), every `repeated_sites` needle to exactly its `lines` count (a whole number, 2 or more), every references `exact_count` equals its `known_sites` entries plus the sum of `lines` with no line counted twice, and every `must_not_include` entry written as text or as a `.*` pattern occurs in the code of the lane's sources (outside `//` and `/* */` comments and string and char literals) |

```bash
cargo run -p bench-verify           # resolve every file+needle pair
cargo run -p bench-verify -- --lint # cargo check + broken-fixture guard
```

The verifier has **no third-party dependencies** — it ships its own JSON reader — so it also runs
on a machine that has never fetched the corpus dependency tree:

```bash
# run from this lane root: without cargo it resolves task paths against the cwd
rustc --edition 2024 bench/verify-tasks/src/main.rs -o /tmp/bench-verify && /tmp/bench-verify
```

Task `file` paths are relative to this lane root (`rust/`), not to the repository root.

**Regenerate discipline:** any edit under `crates/` or `fixtures/` must leave
`cargo run -p bench-verify` at **exit 0**. If needles move, update `bench/tasks.json` in the same
change (bench lane owns `bench/`; crate lanes keep needles green).

## Lane-only extras

| Extra | What it is |
| --- | --- |
| `report [slug]`, `recalculate` | This lane's older spellings of the shared `export-report` and `recalculate-inventory` commands; both still parse to the same command |
| `serve [port]`, `seed` | Start the HTTP surface; print the seed summary |
| `GET /api/exports/{slug}` | One registered report as CSV through the generic handler `export_rows::<CsvExporter>`: the axum route variant of box E.1 |

## One-lane ids (box D.2)
Three counts (ruling R20). **(a)** One-lane ids in `bench/tasks.json`: 48 (53 with the five
two-lane ids, the looser reading of "lane-only"). **(b)** Of those, ids whose `from` or `expect`
sits on a construct only Rust or axum has, common candidates and duplicates excluded: 38. The less
obvious ones: `def-cfg-gated` and `refs-cfg-gated-type` sit on `#[cfg(feature = ...)]` items (go's
build tags gate whole files), `resolution-assoc-const-override` and `refs-assoc-const-override` on
a trait const with a default that an impl overrides, `def-async-trait-method` on an `async fn` in a
trait, and `resolution-trait-path-call` on a `Trait::method(receiver)` call that picks between two
traits' methods of one name. **(c)** Of those, ids that also pass the R19 trace (a resolver blind to
the mechanism, receiver type then member by name and the nearest preceding binding for a name,
misses the keyed answer): 32, the wave-3 review's 23 plus 9 of the 10 added in its bounce, each
traced in the PR body. The six named above are the close calls the review and this lane name;
`resolution-trait-path-call` passes the trace, but php's `insteadof` is a native form of the same
choice. One call of the review's 23 that this lane's own trace disputes: `def-const-generic`, whose
keyed struct line name lookup finds; only its `implementations` entry needs the mechanism.
Excluded from (b): 11 common candidates other lanes could carry unchanged (`def-cross-crate-trait`,
`def-error-conversion`, `def-registry-entry`, `def-serde-tagged-enum`, `def-impl-trait-return`,
`def-lifetime-struct`, `def-hrtb-bound`, `def-reexport-two-levels`, `def-operator-overload`,
`def-closure-field`, `def-generic-impl-two-params`), the route variant
`def-route-axum-generic-handler` (ruling R14) and `parse-negative-unclosed-impl`, the lane's
stand-in for the shared `parse-negative-unclosed-class` (box B.1). (a) and (b) are above 30; box
D.2 stays **OPEN**: 8 of the 11 common candidates stay one-lane after the cross-lane pass (below). Ids that only repeated a
question the lane already asks were retired in wave 3.

### After the cross-lane pass (issue #223)

One rule for all six lanes (operator decision of 2026-11-30): a common candidate is carried into a sibling lane only where that lane's code already has the construct, under the same id, keyed from that lane's tree; no application code is written to create one. What follows is this lane's state after that pass.

- **Column (a)**, one-lane ids in `bench/tasks.json`: **48** (51 before the pass). Columns (b) and (c) are unchanged: no id of theirs was touched.
- **Carried out of this lane** (3, now shared ids, in no one-lane count): `def-closure-field` (python, go), `def-cross-crate-trait` (typescript, go), `def-operator-overload` (python).
- **Carried into this lane** (10, keyed from this tree): `card-complete-hub`, `def-dunder-format`, `def-generic-pinned-method`, `def-match-class-pattern`, `def-namedtuple-field`, `def-readonly-promoted`, `def-typed-dict-key`, `refs-format-reference`, `refs-trait-usage`, `resolution-calculate-through-binding`.
- **Every carried key plans under a rule of `bench/score`**: `resolution-calculate-through-binding` under `resolution/dispatch` (both implementations are the answer, the default binding alone is incomplete; bench/score/README.md, "Counts beside a target"), every other key carried into this lane under the rule of its source-lane original.
- **`def-readonly-promoted` keys one half of the php original.** There `new self(...)` builds a `readonly class`, and the answer line is that class statement. Here `Self { threshold }` (crates/atelier-app/src/jobs.rs) resolves to the struct the impl block is for. What carries over is `Self` in a constructor expression resolving to its type; Rust has no readonly class, so that half of the php question is not asked here.

**Common candidates that stay one-lane (8), each with the reason per sibling lane.** B2: the sibling's code lacks the construct though its language has it. B3: the sibling's language or framework lacks it. B4: the sibling asks it under a shared id. B5: the sibling asks the same question under its own one-lane id (no id is renamed in this pass). B6: a plain question (both the line asked from and the answer line are plain) that every sibling asks under shared ids. B2, B4, B5 and B6 keep box D.2 open; B3 does not. The class is the own-lines test ruled for this pass: a = the line asked from or the answer line is written in syntax or an API only this language or framework has, b = both lines are plain.

- `def-error-conversion` (a). every sibling: B3. A conversion generated by an attribute has no form in the siblings.
- `def-registry-entry` (b). every sibling: B6. A construction resolving to the type's declaration is the shared `def-error-subclass`; the registry itself is asked under the shared `refs-report-registry` and `docsym-report-registry`.
- `def-serde-tagged-enum` (b). every sibling: B6. A type name resolving to its declaration is the shared `def-error-subclass`; enums are asked under the shared `def-enum-variant`.
- `def-impl-trait-return` (a). every sibling: B4, asked under the shared id `def-generator-function` (a call of a function that returns a lazy sequence resolves to that function; typescript packages/app/src/http/reportLoader.ts:25 to :17). An unnamed return type has no form there.
- `def-lifetime-struct` (a). every sibling: B3. No lifetimes.
- `def-hrtb-bound` (a). python: B4, asked under the shared id `def-generic-pep695`. go, javascript: B5, the same question (a call of a generic free function to its declaration) under `def-generic-constraint-union`, `def-jsdoc-template`; differs: no higher-ranked bound. typescript: B4 after this pass, asked under the carried shared id `def-generic-pep695`. php: B2. The lane writes type parameters as docblock `@template` tags, so they are a construct of the lane (bench/S-PLUS-CHECKLIST.md, Freeze, point 8). It has two, on an interface and on a class; no function carries one.
- `def-reexport-two-levels` (a). typescript, python: B4, asked under the two-lane id `def-through-barrel` (an import through a re-exporting index lands on the declaring module). javascript: B5, same question under `def-cjs-reexport` (packages/bench/src/index.cjs:16 through a one-line re-exporting module). go, php: B3. No re-export of a name from another package.
- `def-generic-impl-two-params` (a). go: B4, asked under the shared id `def-generic-struct-method`. typescript: B4 after this pass, asked under the carried shared id `def-generic-struct-method`. python: B2. No generic class with methods of its own. php: B2. Its `@template` tags are a construct of the lane (bench/S-PLUS-CHECKLIST.md, Freeze, point 8), but the one class that carries them (app/Support/Edge/PartCollection.php:14) has one parameter and declares no constructor. javascript: B2. `@template` stands on one typedef and four functions, never on a class.

**Candidates that are carried, and why the remaining sibling lanes do not carry them (3).** The buckets are the ones above.

- `def-cross-crate-trait` (carried by typescript, go in the pass, and by php, javascript and python since box B.1 was closed). All six lanes ask it.
- `def-operator-overload` (carried by python). typescript, javascript, go, php: B3. No operator overloading.
- `def-closure-field` (carried by python, go in the pass, and by php, typescript and javascript since box B.1 was closed). All six lanes ask it.

**Which sibling lanes were searched.** All 11 candidates this lane had at the wave-3 merge were judged for all five sibling lanes: typescript, javascript, python, php, go. Each entry above names every sibling lane that does not carry the id, or says every sibling. Judged means: the lane was searched for the construct, or the verdict is a statement about its language, given with what the language uses instead.

**The same question under two ids** (same surface, the same kind of answer line; no id is renamed or re-keyed in this pass, and which name survives is left to a later ruling): `def-async-trait-method` here and `impl-trait-abstract` in php; `def-route-axum-generic-handler` here and `def-generic-registry-instantiation` in go; `def-reexport-two-levels` here and `def-cjs-reexport` in javascript; `def-route-axum-generic-handler` here and `def-intersection-type` in php. Pairs this list named before are not in it, because one of the two ids is carried by two or more lanes, so the question is asked under a shared id: each B4 from the lane of the one-lane id, B5 from the lane of the shared id (the letters are read from the source lane, ruling 2174; no id is renamed): `def-hrtb-bound` here is asked in python under the shared `def-generic-pep695`; `def-generic-impl-two-params` here is asked in go under the shared `def-generic-struct-method`; javascript's `def-jsdoc-typedef` and php's `vendor-shouldbroadcast-contract` were asked here under the shared `def-cross-crate-trait`, the id both lanes have since taken.

**Ids that three or more lanes carry and this lane does not (box B.1; before the cross-lane pass one id was open and mapped by the README (`parse-negative-unclosed-class`)).** Each came into its third lane through the cross-lane pass or the sweep that followed it. A row that says the language lacks the construct is a statement about the language; the other rows say what this lane's code holds or lacks.

- `def-new-in-initializer`: Rust lacks the construct: Rust has no parameter defaults.
- `def-nullsafe-chain`: Rust lacks the construct: Rust has no null-safe member operator; an absent value is an Option handled by combinators.
- `impl-abstract-report`: Rust lacks the construct: Rust has no subclassing; the report types implement a trait, which `impl-report-contract` asks.
- `def-name-mangling`: Rust lacks the construct: Rust has no class-private name: a field without `pub` is an ordinary name hidden by module scope, visible to all code of its module and not to one type alone.

Box B.1 for this lane: closed. Every id above is mapped, and `parse-negative-unclosed-class`, the one id that was missing before the pass, is mapped to `parse-negative-unclosed-impl` (the shared-id mapping row of the coverage map).

**Closing box B.1** (issue #223, decision of 2026-12-02: for the open rows of this box a lane may write the construct with a real use and a test, take the shared id for its own id that asks the same question, or carry the id from another line). The three rows that were open here are closed, each with code written for it and run by crates/atelier-core/tests/handover.rs:

- `resolution-diamond-mro`: `Courier` in crates/atelier-core/src/support/handover.rs has the supertraits `Giver` and `Taker`, and `Party` is the supertrait of each.
- `def-first-class-callable`: `CourierRota::board` in crates/atelier-core/src/support/courier_rota.rs passes `Runner::desk_label` to `map`.
- `imp-relative-import`: the same file names the runner through `use super::handover::Runner;`.

**Box D.2 after the pass: OPEN.** 48 ids are one-lane; the box can be ticked as written only when none of them is a question a sibling lane could ask unchanged, and the candidates listed above under B2, B4, B5 or B6 are such questions. Every candidate of this lane was judged for all five sibling lanes, so the list of reasons is complete.

## Indexer surface (box E)

The tools under test are skybox at the version `.github/workflows/score-tools.yml` pins (ruling R1);
for Rust its published framework extractors are "Axum routes, Reqwest HTTP" (ruling R2,
`bench/TOOL-SURFACE.md`).

- **E.1 route parsers.** Axum, the only one listed: `def-route-to-handler` (`GET /report/{reference}`
  → `http::report::show`) and the lane-local variant `def-route-axum-generic-handler`
  (`GET /api/exports/{slug}` → the generic `export_rows`, instantiated by turbofish at the route).
- **E.2 integrations.** No ORM, schema or serialization integration is listed for Rust, and the stack
  has no ORM (no diesel, sqlx or sea-orm in any manifest), so none is scored as an integration; two
  tasks score serde as Rust resolution instead: `impl-derived-serialize` (the impl that
  `#[derive(Serialize)]` writes) and `resolution-foreign-bound-blanket` (a blanket impl keyed on the
  foreign bound `serde::Serialize`). `def-serde-tagged-enum` only finds a serde-annotated type and
  reads no serde attribute, so it is not counted here.
  Reqwest HTTP is a deliberate gap: the lane makes no outbound HTTP call, and adding
  reqwest would pull an HTTP client and TLS stack into a lockfile that must install offline.
- **E.3 known-hard classes.** Dynamic dispatch: `lane-local-calculate`,
  `def-trait-method-through-binding`, `resolution-dyn-upcast`. String-keyed lookup:
  `refs-string-event-name`. Alias divergence: `def-shadow-alias-billing`,
  `def-shadow-alias-reporting`, `resolution-shadow-type-billing`, `resolution-shadow-type-reporting`,
  `lane-local-formatter-billing`. Re-export chain: `def-reexport-two-levels`,
  `imp-barrel-no-fanout`. Generated code: `def-build-script-generated`, `def-macro-generated-method`,
  `def-macro-repetition-impl`, `refs-macro-generated-method`, `hover-macro-generated`,
  `impl-derived-serialize`. Conditional compilation: `def-cfg-gated`, `refs-cfg-gated-type`,
  `card-rule-contract` (excludes `ExperimentalRule` and `AlwaysTrueRule`). Every class Rust has is
  present, so no task was added for this box.
- **E.5 language server.** The stack starts rust-analyzer `1.96.0 (ac68faa 2026-05-25)`, the
  component of the toolchain `rust-toolchain.toml` pins. The `rust` job of
  `.github/workflows/corpus.yml` installs it and runs `node bench/lsp-check.mjs` over every hover,
  document_symbol, call_hierarchy and implementation task; `bench/lsp-check.md` is that run's output
  with its run id. Where the server and a key disagree the tree decides and the report says so; no key
  is changed to match the server.

### E.4 Tasks skybox 0.9.0 gets wrong today

The indexer under test is skybox 0.9.0. The evidence is the [`score-tools` run 46581783836](https://github.com/Skybox-Code-Repository-Knowledge-Graph/atelier-bench-corpus/actions/runs/46581783836) on main e9b6c32 (conclusion success): `skybox-rust/skybox-rust.report.json` holds each verdict and reason below, `skybox-rust/skybox-rust.json` what skybox returned. Paths are relative to this lane directory, and every location below is in `crates/atelier-bench/src/support/method_pick.rs`, given by line. Each task below has the verdict FAIL in that run, and in each skybox answered with a wrong location:

| Task | Construct | The key answers | Skybox returned | The report's reason |
| --- | --- | --- | --- | --- |
| `resolution-trait-in-scope-method` | `ticket.caption()` is `Brief`'s, the one trait the test file imports; both traits declare `caption` | `:56`, `Brief`'s impl | `:41`, `:46`, `:50`, the other `caption` declarations (`ambiguous: 3 candidates`) | `target not returned: expected crates/atelier-bench/src/support/method_pick.rs:56, got crates/atelier-bench/src/support/method_pick.rs:41 and 2 more; excluded "fn caption(&self) -> String" returned` |
| `resolution-impl-by-type-arg` | `Tagged(45_u32).describe()` is the `u32` impl block's, one of two blocks that each declare `describe` | `:102`, the `u32` block | `:96` only, the other block (`resolved to Method:Tagged:describe:0:crates/atelier-bench/src/support/method_pick.rs`) | `target not returned: expected crates/atelier-bench/src/support/method_pick.rs:102, got crates/atelier-bench/src/support/method_pick.rs:96; excluded "pub fn describe(&self) -> &'a str" returned` |
| `resolution-by-value-receiver-trait` | on an owned ticket `closed.stamp()` finds `Stamp::stamp(self)` before the inherent `stamp(&self)`, whose receiver is `&Ticket` | `:69`, the trait impl | `:34`, the inherent method, and `:65`, the trait declaration (`ambiguous: 2 candidates`) | `target not returned: expected crates/atelier-bench/src/support/method_pick.rs:69, got crates/atelier-bench/src/support/method_pick.rs:34 and 1 more; excluded "pub fn stamp(&self) -> String" returned` |

Each key comes from the tree and was not changed for, or because of, the tool (C.7). These failures are a dated snapshot of that run: a later skybox release may pass them, and this section is then updated while the task stays.

## License

MIT. Corpus content is clean-room for bench use.
