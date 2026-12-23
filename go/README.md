# atelier-bench-corpus / go lane

Accuracy-bench corpus for agent/tool evaluation over a real Go application graph.
Same repair-atelier domain as the other five lanes (customers, devices, repair orders, parts,
technicians), with deliberate **Go** language edges for definition/reference/resolution tasks:
the resolution problems Go creates that the other lanes cannot — method promotion through embedded
structs (one, two and four levels deep), interface satisfaction with no `implements` keyword,
pointer versus value receivers, method values and method expressions, generics with constraints,
`init()` registration with blank imports, build tags, `go:generate` and `go:embed`, a package whose
import path disagrees with its declared name, and a package that shadows a standard-library one.

## Stack

| Piece | Pin / constraint |
| --- | --- |
| Go | `go 1.23.0` with `toolchain go1.23.4` in `go.mod` (CI pins the same; `iter.Seq` and method-prefixed `ServeMux` patterns are used) |
| Layout | one module, `atelier.example/lane`, packages under `core/`, `atelier/`, `app/`, `cmd/`, `internal/`, `tools/`, and the lane-only route modules under `frameworks/`; run every command from the lane root (`go/`) |
| Dependencies | the in-tree module `atelier.example/yamlish.v2`, resolved by a `replace` to `./third_party/yamlish.v2`, and the five router frameworks the lane-only route modules under `frameworks/` are written against, each pinned in `go.mod` and locked with its transitive modules in `go.sum`: `github.com/gorilla/mux v1.8.1`, `github.com/go-chi/chi/v5 v5.3.2`, `github.com/gin-gonic/gin v1.10.1`, `github.com/labstack/echo/v4 v4.13.4`, `github.com/gofiber/fiber/v2 v2.52.16` (each at a release whose module graph keeps `go 1.23.0` / `toolchain go1.23.4`: chi v5.4 and echo v4.14 already declare go 1.24). Install step: `go mod download` (fetches exactly the `go.sum` versions from the module proxy; `go build` does the same on first use) |
| Test runner | `go test ./...` (stdlib `testing`): 105 tests, 70 in `tests/`, in-package tests for the `main` packages (`bench/verify` 11, `bench/lspcheck` 8, `cmd/atelier` 5, `tools/statusgen` 1) and 2 per route module under `frameworks/` (10) |
| Dataset | `dataset.Seeded()` — fixed rows, **no randomness**; revenue `58325c`, part cost `46300c`, gross profit `12025c` |

## Packages

| Package | Role | .go files |
| --- | --- | --- |
| `core/` | Domain: models, money, iota enums, interfaces, container, events, policy, failures, both `Formatter` halves; `workshop/` (a bench ticket: embedding depth, an interface embedded in a struct, a sealed interface, a GOOS file-name pair, error causes, the counter card, a diamond of interfaces) and `quoting/` (a second sealed interface spelled like the first) | 42 |
| `atelier/` | Breadth subsystem: 13 contract interfaces, 8 concerns, 8 embeddable bases and the generic `Registry`, 24 reports, 16 metrics, 8 exporters, 8 notifiers, 8 repositories, 12 services, 48 rules, dataset, registries | 134 |
| `app/` | Application surface: `net/http` routes, console commands, jobs (callback / channel / goroutine) | 10 |
| `cmd/atelier/` | Console entry point; blank-imports `internal/audit` for its `init()` | 2 |
| `internal/` | Internal-only audit sink, `go:embed`ded banner, a build-tag pair | 3 |
| `tools/statusgen/` | The `go:generate` generator behind `core/support/status_labels_gen.go`, and the test that regenerates it byte for byte | 2 |
| `tests/` | 70 tests incl. request-level (`net/http/httptest`) and the recounts of the keyed counts | 17 |
| `bench/` | `tasks.json`, `verify/` (stdlib only) and its test, `lspcheck/` (the language-server check) and its test, and `lsp-check.md`, that check's committed report | 8 |
| `third_party/yamlish.v2/` | In-tree module whose import path last segment (`yamlish.v2`) differs from its package name (`yamlish`) | 1 |
| `fixtures/broken-syntax/` | Intentionally invalid Go, **DO NOT FIX** (build-tag gated) | 3 |
| `frameworks/` | Lane-only route modules, one per Go route parser beyond `net/http`, each in its framework's own convention and driven by its own request-level test with no listener: `muxroutes/` (gorilla/mux), `chiroutes/` (chi), `ginroutes/` (gin), `echoroutes/` (echo), `fiberroutes/` (fiber, through `App.Test`); `orderview/` is the payload they share | 11 |

## Coverage map

| Surface | Where |
| --- | --- |
| Method promotion, one level (embedded pointer) | `core/models/technician.go` embeds `*support.Schedule`; `t.BookedCount()` resolves to `core/support/schedule.go` (`def-proxy-forwarded-method`, `refs-promoted-method-call`, `hierarchy-promoted-callee`) |
| Method promotion, two levels | `Technician` embeds `Staff`, `Staff` embeds `concerns.HasReference`; `technician.ShortReference()` is declared on neither (`def-mixin-method`) |
| Method promotion, four levels | `reports.CashFlowReport` → `support.CompositeReport` → `PeriodicReport` → `BaseReport` → `concerns.HasCache`; `cashFlow.CacheKey()` on the concrete `*reports.CashFlowReport` (`tests/promotion_test.go`, `def-embedded-promotion-four-levels`) |
| Embedded field name | `core/services/rush.go`: `c.StandardInvoiceCalculator` names the embedded FIELD, whose implicit name is its type's (`resolution-embedded-field-name`) |
| Methods on a function type | `app/http/router.go` `Handler`, used as the result type of every handler factory and as the `ServeHTTP` receiver (`def-func-type-implements-interface`, `refs-func-type-handler`) |
| Named result set by a deferred closure | `app/jobs.go` `SafeRun`'s `err` (`def-named-result-deferred`, `def-defer-recover`) |
| Many functions named `init` | `atelier/reports/`: 24 `init` functions, one per report file (`hierarchy-init-outgoing`, `def-init-registration`) |
| Route parsers | `net/http` in `app/http/router.go` (`def-route-to-handler`, `def-route-default-mux`); gorilla/mux, chi, gin, echo, fiber under `frameworks/` (`def-route-gorilla-mux`, `def-route-chi`, `def-route-gin`, `def-route-echo`, `def-route-fiber`) |
| Shadowing a promoted method | `core/services/rush.go`: `Calculate` overrides the promoted one and calls it back as `c.StandardInvoiceCalculator.Calculate(order)` |
| Interface satisfaction without `implements` | every nominal implementor carries a `var _ Contract = (*Type)(nil)` assertion (`cash_flow.go` three, one per contract it satisfies); the 24 ad-hoc rules in `atelier/rules/adhoc/` carry none at all, and `contracts.RuleLike`, the structural twin of `RuleContract`, is asserted nowhere: it is used only as the constraint of `contracts.SatisfiedBy` |
| Pointer vs value receivers | `core/money/money.go` is value-receiver throughout; `core/models/repairorder.go` is pointer-receiver throughout; `atelier/rules/*.go` assert on the value type |
| Method value / method expression | `core/support/schedule.go`: `book := s.BookSlot` and `booker := (*Schedule).BookSlot` |
| Generics | `core/support/helpers.go` (constraint union `~int | ~int64 | ~float64`), `pair.go` (two parameters, plus a free function for the third), `atelier/support/registry.go` (`Registry[T]` instantiated five times), `core/contracts/repository.go` (`Repository[T]` with eight instantiations) |
| `init()` registration + registries | each of the 24 reports / 16 metrics / 8 exporters / 8 notifiers / 24 rules registers itself; `atelier/*/registry.go` sorts every listing because Go randomises map order; the 12 services hold no registration state and are built by `atelier/services.All()` |
| Blank import for side effects | `cmd/atelier/main.go` blank-imports `internal/audit`, whose `init()` registers the event sink |
| Internal package boundary | `internal/audit/` is importable only from `atelier.example/lane/...` |
| Build tags | `internal/audit/platform_darwin.go` (`//go:build darwin`) and `platform_other.go` (`//go:build !darwin`) both declare `platformLabel` |
| `go:generate` + committed generated file | `core/support/status.go` holds the directive, `status_labels_gen.go` is the output, `tools/statusgen/` is the generator |
| `go:embed` | `internal/audit/audit.go` embeds `banner.txt` into a package variable |
| Import path vs package name | `app/commands/export_report.go` imports `atelier.example/yamlish.v2` and calls `yamlish.Marshal` |
| Package shadowing the standard library | `app/http/` is itself named `http`, imports `net/http`, and declares its own `NewServeMux` (the application mux), which calls the standard library's `http.NewServeMux()`; callers alias the package (`apphttp`) |
| Same-name packages under different paths | `core/support` vs `atelier/support`, `core/contracts` vs `atelier/contracts`, `core/services` vs `atelier/services`; consumers alias one (`coresupport`) |
| Shadow pair (same type name) | `core/billing/formatter.go` vs `core/reporting/formatter.go`, aliased in `app/state.go` as `moneyfmt` / `statusfmt` |
| Function type implementing an interface | `app/http/router.go` `Handler` (the `http.HandlerFunc` pattern) and `core/contracts/invoicecalculator.go` `CalculatorFunc` |
| Closures, `defer`/`recover` | every HTTP handler is a closure over state; `app/jobs.go` `SafeRun` recovers a panic into a named return |
| Channels, goroutines, `select` | `app/jobs.go`: the callback / channel / goroutine trio, with a `select` timeout arm |
| Range-over-func iterator (Go 1.23) | `atelier/dataset/dataset.go` `Iterate() iter.Seq[*models.RepairOrder]`, driven by `atelier/services/backlog_service.go` |
| Error wrapping | `core/failure/errors.go`: two sentinels, two wrapping types with `Unwrap`, `errors.Is` / `errors.As` helpers |
| Type switch, anonymous struct | `core/support/pick.go`: `DescribeChoice` and `AnonymousSummary` |
| String-keyed dispatch | `atelier/services/order_volume_service.go` `By(scope)`, `core/policy/policy.go` `Allows(ability)`, `core/container/container.go` `Make(key)`, `atelier/exporters` by extension |
| Same name, command vs job | `app/commands.RecalculateInventory` (console line) vs `app.RecalculateInventory` (job) |
| Call through the container binding | `app/commands/quote_repair.go`: `quote <hours> <sku> <priority>` prices a draft order that is never stored, through whichever calculator is bound (`resolution-calculate-through-binding`); `tests/quote_test.go` runs it under both bindings |
| Package-boundary call edge | `app/commands/recalculate_inventory.go` subscribes `core/events.StockWatch` and dispatches one `stock.depleted` event per depleted part: the lane's one outgoing edge from `app/` into `core/events` |
| HTTP routes | `app/http/router.go`: `GET /report/{reference}`, `GET /api/orders`, `POST /api/orders/{id}/notes`, `GET /api/reports/{slug}`, `GET /health`; `RegisterDefault` also registers `/health` on the default mux |
| Parameter groups vs arity | `core/models/part.go` `NewPart` takes six parameters in four groups |
| Parse negatives | `fixtures/broken-syntax/` — two invalid files behind the `brokenfixtures` build tag, **DO NOT FIX** |
| Shared ids carried under the shared name | `parse-negative-unclosed-class` (Go has no classes; the task asks the same question, a type body left open, of `fixtures/broken-syntax/unclosed_struct.go`; it was the lane-local `parse-negative-unclosed-struct` until ruling R11 of issue #223) |
| Shared-id mapping: `def-async-function` | Go has no async functions; the nearest question is lane-local `def-channel-job`, a function whose result arrives on the receive-only channel it returns, received with `<-app.RunWithChannel(data)` where the other lanes `await` |
| Interface diamond | `core/workshop/handover.go`: `Courier` embeds `Giver` and `Taker`, and both embed `Party` (`resolution-diamond-mro`), driven by `tests/workshop_test.go` |
| Bench-ticket mechanisms | `core/workshop/ticket.go`: `Ticket` embeds `Intake` (which embeds `Labels`) before `Diagnosis`, and `t.Summary()` is Diagnosis's, the shallower (`def-promotion-depth-over-order`, `refs-promotion-depth-loser`); `sender.go`: `AuditedSender` embeds the `Sender` interface (`def-embedded-interface-method`, `impl-through-embedded-interface`); `stage.go` and `core/quoting/quoting.go`: two sealed interfaces with the same spelling (`impl-sealed-unexported-method`); `spool_linux.go` / `spool_darwin.go` (`def-goos-file-suffix`); `causes.go` (`def-anonymous-interface-case`); `card.go` (`def-struct-tag-embedded-flatten`); all driven by `tests/workshop_test.go` |
| Statement forms that declare | `app/jobs.go` `case result, open := <-results:` (`def-select-receive-ok`), `core/support/pick.go` `switch narrowed := choice.(type) {` (`def-type-switch-guard-binding`, `refs-type-switch-guard`), `core/money/money.go` `Parse`'s second `:=` redeclaring `err` (`def-short-var-redeclaration`, `refs-short-var-redeclaration`) |
| Toolchain directives | `core/support/status.go` `//go:generate` (`def-generate-directive-package`), `internal/audit/audit.go` `//go:embed` (`def-embed-directive-file`) |

## Consumption (runner)

```
cd go
go mod download                # the pinned framework modules of go.sum (go build fetches them too)
go build ./...
go test ./...
go run ./bench/verify          # 139 tasks, exit 0
go run ./bench/verify --lint   # build + broken-fixture guard (each file must fail to parse) + go vet + module specifiers + gofmt
go run ./cmd/atelier seed      # seeded: 3 customer(s), 4 order(s), 4 part(s), revenue 58325c, then one line per metric, the rule tally and one line per service row
go run ./cmd/atelier export-report cash-flow [json|csv|md|...]   # the shared command; json unless a format is named
go run ./cmd/atelier recalculate-inventory                       # the shared command: recalculate-inventory: 2 part(s) below reorder level, ...
```

The only network access is the module download: `go.mod` pins every framework module and `go.sum`
locks its hashes, so `go mod download` (or the first `go build`) fetches exactly those versions
from the module proxy and nothing else; the yamlish module is an in-tree `replace`.
`go generate ./core/support` must reproduce
`core/support/status_labels_gen.go` byte for byte; `tools/statusgen`'s test checks it.

`--lint` also resolves every module specifier written anywhere in the lane, whatever the build
constraint: import specs (broken fixtures and the darwin half of the build-tag pair included), the
package of each `//go:generate go run` directive, each `//go:embed` pattern, lane module paths and
doc links in comments, `go.mod`'s require and replace directives (single-line or in blocks; a
require resolves through `go list -m`, or, for a module the platform build never downloads, through
the `go.sum` line that locks its version's `go.mod`), and the package path of each
`resolution` key in `bench/tasks.json`.

## Ground truth

`bench/tasks.json` carries 139 needle-based tasks, twelve of them ids carried from the common candidates of the python, php, rust, typescript and javascript lanes (issue #223: `def-dunder-format`, `refs-trait-usage`, `def-cross-crate-trait`, `def-closure-field`, `def-generic-pinned-method`, `impl-abstract-report`, `def-typed-dict-key`, `def-match-class-pattern`, `refs-format-reference`, `resolution-diamond-mro`, `card-complete-hub`, `resolution-calculate-through-binding`; shared ids, in no one-lane count). `bench/verify` resolves every `file` + `needle`
pair to exactly one line, checks that each `repeated_sites` needle matches exactly its `lines`
lines, and prints one `<id>: OK (from <file>:<line> -> <n> expect needles resolved)` line per task;
its stdout contract is byte-identical to the other five lanes' verifiers, which
`node bench/check-matrix.mjs` proves against `bench/conformance/expected.txt` and
`bench/verify`'s own test checks in this lane's CI job.

Lane-only extras:

- `go run ./cmd/atelier seed` prints 16 `service <name>: <label> = <value>` rows (one or more per
  service, 12 services) after the rule tally; no other lane's seed command prints service rows.
- Console verbs beside the shared `export-report` and `recalculate-inventory`: `report <slug>`
  (the same operation as `export-report`, always markdown), `recalculate` (the same operation as
  `recalculate-inventory`; both verbs share one case clause in `cmd/atelier/main.go`), `export`
  (the run manifest through `atelier.example/yamlish.v2`) and `quote <hours> <sku> <priority>`
  (the price of a repair no order holds yet).
- `go run ./cmd/atelier jobs`: the application caller of the callback, channel and goroutine job
  shapes in `app/jobs.go` (the last under `SafeRun`): `job callback: 4 handled`,
  `job channel: 1 handled`, `job goroutines x3: 12 handled`.
- The five route modules under `frameworks/` (gorilla/mux, chi, gin, echo, fiber), each serving
  `GET /api/orders` and `GET /api/orders/{id}` over the seeded state; no other lane carries them.

Lane-only ids, three numbers (rulings R13, R14, R19 and R20 of issue #223):

- (a) one-lane ids in `bench/tasks.json` at the freeze: **61**, and 62 with the intake id below (64 at the wave-3 merge; two common candidates were then carried into typescript, and `def-method-value` took the shared id `def-first-class-callable`, see "After the cross-lane pass" and "Closing box B.1" below).
- (b) of those, on a construct only Go has (the from or the answer sits on it; not a duplicate,
  not a common candidate): **34**, listed below.
- (c) of those, also passing the R19 trace (a mechanism-blind resolver, receiver type then member
  by name and the nearest preceding binding, does not land on the answer, and no native sibling
  construct or earlier task asks the same hook from the same kind of line): **15**, the
  reviewer's list; none of the 15 ids added in bounce 1 (3 land, 12 are close calls).

| Sort | Ids | Count |
| --- | --- | --- |
| (b) and (c) | `def-build-tag-gated`, `def-named-result-deferred`, `def-struct-tag`, `resolution-embedded-field-name`, `resolution-arity-parameter-groups`, `resolution-init-ordering`, `parse-negative-bad-receiver`, `imp-internal-package`, `hierarchy-init-outgoing`, `def-embedded-promotion-four-levels`, `refs-promoted-method-call`, `card-embedded-promotion`, `hierarchy-promoted-callee`, `resolution-shadowed-stdlib-package`, `def-vendored-package-name` | 15 |
| (b), R19 lands | `def-select-receive-ok` (a select case declares), `def-type-switch-guard-binding`, `refs-type-switch-guard` (one guard declaration for every clause) | 3 |
| (b), R19 close call | `def-short-var-redeclaration` (`:=` that only assigns `err`; with javascript `var`), `refs-short-var-redeclaration`, `def-promotion-depth-over-order`, `refs-promotion-depth-loser` (the depth rule, not listing order), `def-embedded-interface-method`, `impl-through-embedded-interface` (an interface embedded in a struct), `impl-sealed-unexported-method` (a package-qualified unexported method), `def-goos-file-suffix` (the file name as build constraint), `def-struct-tag-embedded-flatten` (encoding/json flattens an embedded struct), `def-generate-directive-package`, `def-embed-directive-file`, `def-package-var-block` (a factored `var ( ... )` block), `imp-blank-import-side-effect` (`_ "path"`), `resolution-package-path-vs-name` (beside `def-vendored-package-name`) | 14 |
| (b), Go-only syntax in the expected string (R20, box D.2 on its own words) | `hover-receive-only-channel` (`<-chan`), `hover-struct-tag` (a struct tag) | 2 |
| not (b): a construct a sibling shares | `impl-structural-no-assertion` (typescript structural interfaces), `refs-func-type-handler` (a function type) | 2 |
| not (b): route variant (R14, definition row only) | `def-route-default-mux`, `def-route-gorilla-mux`, `def-route-chi`, `def-route-gin`, `def-route-echo`, `def-route-fiber` | 6 |
| not (b): common candidate (a sibling lane could ask it unchanged; for the follow-up lane) | `def-error-sentinel`, `def-method-value` (now `def-first-class-callable`), `def-method-expression`, `def-generic-two-params`, `def-generic-struct-method`, `def-generic-free-function-extra-param`, `def-generic-registry-instantiation`, `def-type-switch`, `def-anonymous-struct`, `dir-interface-embeds-interface`, `def-shadowing-promoted-method`, `resolution-same-name-package-support`, `def-channel-job`, `def-goroutine-select`, `def-defer-recover`, `def-init-registration`, `def-generic-constraint-union`, `def-embedded-asset`, `resolution-receiver-pointer-vs-value`, `def-func-type-implements-interface`, `def-generated-file`, `hover-generated-marker` | 22 |

(b) is 34, of which 3 are named in their notes as "in (b); a close call for (c)" (`def-package-var-block`,
`imp-blank-import-side-effect`, `resolution-package-path-vs-name`): 31 without them, above the floor
of 30, and 19 of the 22 common candidates stay one-lane (below), so the section D lane-only row and
box D.2 stay OPEN for this lane.

Added after the freeze, as an intake (issue #262, [`bench/README.md`](../bench/README.md)), and sorted in none of the
rows above: `def-defined-type-over-int`, the definition of `RepairStatus` (`type RepairStatus int`,
`core/support/status.go`) asked from a parameter type. Its construct was already in the lane. It opens
no box.

R14 split of the 34 ids of (b) plus the route variants: language-specific unaided (the Go
construct is on the from or the answer line) 19: `def-build-tag-gated`, `def-named-result-deferred`,
`def-struct-tag`, `resolution-embedded-field-name`, `resolution-arity-parameter-groups`,
`resolution-init-ordering`, `parse-negative-bad-receiver`, `imp-internal-package`,
`hierarchy-init-outgoing`, `def-select-receive-ok`, `def-type-switch-guard-binding`,
`refs-type-switch-guard`, `def-short-var-redeclaration`, `refs-short-var-redeclaration`,
`def-struct-tag-embedded-flatten`, `def-generate-directive-package`,
`def-embed-directive-file`, `def-package-var-block`, `imp-blank-import-side-effect`; language-specific
by a note sentence 15: `def-embedded-promotion-four-levels`, `refs-promoted-method-call`,
`card-embedded-promotion`, `hierarchy-promoted-callee`, `resolution-shadowed-stdlib-package`,
`def-vendored-package-name`, `def-promotion-depth-over-order`, `refs-promotion-depth-loser`,
`def-embedded-interface-method`, `impl-through-embedded-interface`, `impl-sealed-unexported-method`,
`def-goos-file-suffix`, `resolution-package-path-vs-name`, `hover-receive-only-channel`,
`hover-struct-tag`; route variant 6.

Lane-specific `kind` strings used in `expect` blocks: `structural`, `shadow_alias`, `same_name`,
`path_name_divergence`, `receiver`, `arity`, `init_order`, `embedded_field`, `lane_local`, `syntax_error`,
`parent_of`, `child_of`, `uses_self`, `one_of_two`, `dot_import`, `side_effect_only`,
`type_only`, `visibility_boundary`, `one_member`, `no_fanout`, `mro`.

Counting rules: the `notes` of `bench/tasks.json` state one rule per count and count-bearing field.
In short, `exact_count` on an implementation or cardinality list counts concrete, non-generic,
unconditionally compiled types that satisfy the contract directly or through embedding;
interfaces, the embeddable bases in `atelier/support/` and anything behind a build tag are
excluded, and an interface whose method set contains the contract's is an optional site. The one
exception is `card-rule-contract`, which states `48` with `nominal_count: 24` (structs asserting
`RuleContract`) and `structural_count: 24` (the `AdHocRule` values, which assert nothing),
matching the typescript, javascript and python lanes; `impl-structural-no-assertion` asks about
the same method set by type and counts 25. A references `exact_count` counts lines, not uses.

### After the cross-lane pass (issue #223)

One rule for all six lanes (operator decision of 2026-11-30): a common candidate is carried into a sibling lane only where that lane's code already has the construct, under the same id, keyed from that lane's tree; no application code is written to create one. What follows is this lane's state after that pass.

- **Column (a)**, one-lane ids in `bench/tasks.json`: **61** (64 before the pass, 62 after it; the rename of `def-method-value` took one more, see "Closing box B.1"). Columns (b) and (c) are unchanged: no id of theirs was touched.
- **Carried out of this lane** (2, now shared ids, in no one-lane count): `def-anonymous-struct` (typescript), `def-generic-struct-method` (typescript).
- **Carried into this lane** (9, keyed from this tree): `def-closure-field`, `def-cross-crate-trait`, `def-dunder-format`, `def-generic-pinned-method`, `def-match-class-pattern`, `def-typed-dict-key`, `impl-abstract-report`, `refs-format-reference`, `refs-trait-usage`.

**Common candidates that stay one-lane (19), each with the reason per sibling lane.** B2: the sibling's code lacks the construct though its language has it. B3: the sibling's language or framework lacks it. B4: the sibling asks it under a shared id. B5: the sibling asks the same question under its own one-lane id (no id is renamed in this pass). B6: a plain question (both the line asked from and the answer line are plain) that every sibling asks under shared ids. B2, B4, B5 and B6 keep box D.2 open; B3 does not. The class is the own-lines test ruled for this pass: a = the line asked from or the answer line is written in syntax or an API only this language or framework has, b = both lines are plain.

- `def-error-sentinel` (a). every sibling: B2. Each language can keep an error value in a module constant and compare by identity; none does (a module-level error instance or error constant = 0 lines in five lanes, controls matched). Their errors are classes or enum variants, asked under the shared `def-error-subclass`.
- `def-method-expression` (a). php: B5, same question under `def-callable-string` (a method named through its class with no receiver, `call_user_func('...BadgeCss::forPriority', ...)`); differs: the name is a string. python, javascript, typescript, rust: B2. A method reached through its type as a value (`Class.method`, `Class.prototype.method`, `Type::method`) assigned to a name = 0 lines each.
- `def-generic-two-params` (a). typescript: B2. One function with two or more type parameters, `logged<This, Args, Return>` (packages/bench/src/support/logged.ts:3), applied as a decorator and asked under the shared `def-decorator`; none is called. python: B2. PEP 695 lists on one function (`first_where[T]`, one parameter) and one Protocol class. rust: B2. A free fn with two type parameters = 0 lines. php: B2. Its `@template` tags are a construct of the lane (bench/S-PLUS-CHECKLIST.md, Freeze, point 8), but they stand on an interface and a class and no function carries one. javascript: B2. One function has two `@template` parameters, `sizeOf` (packages/core/src/contracts/repository.js:30), and nothing in the lane calls it.
- `def-generic-free-function-extra-param` (a). typescript, python, rust: B2. No free function takes a generic value of the lane and adds a type parameter (`Pair`, `swap`, `mapRight` twins = 0 lines). php: B2. No function carries a `@template` tag. javascript: B2. `sizeOf` (packages/core/src/contracts/repository.js:30) takes the lane's generic `Repository<Id, Rec>` and adds no parameter of its own.
- `def-generic-registry-instantiation` (a). rust: B5, same question under `def-route-axum-generic-handler` (crates/atelier-app/src/lib.rs:30 `get(export_rows::<CsvExporter>)`, a lane generic function instantiated by turbofish); differs: the instantiation is a route's handler. typescript: B2. Explicit type arguments appear on std and test-library generics only (`new Set<Kind>(`, `expectTypeOf<...>()`), 14 lines read. python: B2. `Name[Type](` = 0 lines. php: B2. No function carries a `@template` tag, and the one generic class is built without a type argument (app/Support/Edge/PartCollection.php:27). javascript: B2. Type arguments are written inside doc-comment types (the `Repository<number, ...>` of each repository), never where a generic function is called (packages/app/src/reportsIndex.js:28 leaves them to inference).
- `def-generic-constraint-union` (a). python: B4, asked under the shared id `def-generic-pep695` (a call of a generic free function to its declaration); differs: no constraint. typescript: B4 after this pass, asked under the carried shared id `def-generic-pep695` (`forwardsToSchedule<T extends object>`). rust: B5 under `def-hrtb-bound` (`apply_all<F>` with a where-clause bound). javascript: B5 under `def-jsdoc-template` (packages/app/src/reportsIndex.js:28 to core/src/support/pick.js:15); differs: the parameter exists only in a JSDoc comment. php: B2. The lane writes type parameters as docblock `@template` tags, so they are a construct of the lane (bench/S-PLUS-CHECKLIST.md, Freeze, point 8). It has two, on an interface and on a class; no function carries one.
- `def-type-switch` (b). every sibling: B6. A call resolving to its function is the shared `def-free-function`. No sibling function narrows an interface value by its dynamic type (`DescribeChoice` twins = 0 lines); python and rust match on field values and enum variants, asked under `def-match-class-pattern` and the shared `def-enum-variant`.
- `dir-interface-embeds-interface` (a). every sibling: B4, asked under the shared id `parents-contract-three`: the same from line (the CompositeContract declaration) and an answer that is one of its three parents.
- `def-shadowing-promoted-method` (a). every sibling: B3. No sibling language promotes the methods of an embedded struct; the rush calculator holds the standard one in a field (`this.inner.calculate(order)`), a plain member call. Seen from the other side, python and javascript ask for the method an override calls back under `def-super-cooperative` (which php carries) and `def-explicit-parent-method-call`, and python's README, in its sentence on pairs asked under a shared id, names this id as the place where this lane asks that question (B4 from go: `def-super-cooperative` is carried by two lanes); the bucket here is about embedding, which those languages lack.
- `resolution-same-name-package-support` (a). every sibling: B4, asked under the shared ids `resolution-shadow-type-billing` and `resolution-shadow-type-reporting` (two declarations of one name told apart by an import alias). Importing two same-named packages whole is Go's form; the siblings import names.
- `def-channel-job` (a). rust, python, javascript, typescript: B2. The standard library has a channel or queue (mpsc, queue.Queue, MessageChannel); the lane's job uses none (0 lines each). Seen from the other side, python's `def-future-style` and javascript's `def-promise-style` ask for the job's twin that returns a handle the caller waits on, and their lists name this id as the place where this lane asks that question; the bucket here is about channels, which those lanes do not use. php: B3. No channel type.
- `def-goroutine-select` (b). every sibling: B6. Shared `def-free-function`; the third job style of the siblings is an async function (the shared `def-async-function` in javascript, typescript, python and rust). Goroutines with `select` have no form there.
- `def-defer-recover` (b). every sibling: B6. Shared `def-free-function`; no sibling has a job wrapper that turns a failure into a value (`safeRun` twins = 0 lines), and none has defer or recover.
- `def-init-registration` (b). every sibling: B6. Shared `def-free-function`; the siblings list their reports in a registry table (the shared `refs-report-registry`, rust also `def-registry-entry`); none registers from a load-time hook (0 lines; python's one `.register(` is an ABC registration).
- `def-embedded-asset` (b). every sibling: B6. A read of a module-level name resolving to its declaration is the shared `def-module-const`; no sibling embeds a file at build or load time (`include_str!`, an asset import, a load-time read in application code = 0 lines).
- `resolution-receiver-pointer-vs-value` (b). every sibling: B6. A method call resolving to its method is the shared `def-enum-method`; value and pointer receivers have no form outside Go and Rust, and rust asks its receiver question under `resolution-by-value-receiver-trait` (lookup order, another question).
- `def-func-type-implements-interface` (a). typescript: B2. TypeScript has hybrid types (an interface with a call signature and members beside it), and the lane declares none (a call signature in an interface or type literal = 0 lines). javascript: B5, same question under `def-callable-module-property` (packages/bench/tests/interopForms.test.cjs:36 to packages/bench/src/interop/percentLabel.cjs:18): a function that carries a member of its own, here a module's exported function with `fromRatio` hung on it; differs: JavaScript has no function type that declares methods and no interface for it to satisfy, so the answer is the member, not a type. rust: B2. Rust can implement a trait for a function type (`impl<F: Fn(..)> Trait for F`, or for an `fn(..)` pointer); the lane has no such impl (0 lines, control matched). php, python: B3. No function type that carries methods of its own and so satisfies an interface.
- `def-generated-file` (b). every sibling: B6. Shared `def-enum-method`; no sibling commits a generated file (`Code generated`, `DO NOT EDIT`, `@generated` = 0 lines in five lanes). rust generates at build time, asked under its own `def-build-script-generated`.
- `hover-generated-marker` (hover). every sibling: B2. The string "DO NOT EDIT" is in no sibling lane; no generated file.

**Candidates that are carried, and why the remaining sibling lanes do not carry them (2).** The buckets are the ones above.

- `def-generic-struct-method` (carried by typescript). rust: B5, same question under `def-generic-impl-two-params` (crates/atelier-bench/src/support/pair_map.rs:46 to :12, a function of `impl<K, V> PairMap<K, V>`); differs: an associated function in an impl block apart from the struct. python: B2. The one generic class is a Protocol (atelier_core/contracts/repository.py:9); its methods are implemented by non-generic classes. php: the lane holds the form and does not carry the id. `PartCollection` (app/Support/Edge/PartCollection.php:14, `@template TKey`) declares `totalValueCents`, which tests/Feature/EdgeProbesTest.php:125 calls. The id is in two lanes, so box B.1 does not ask for it, and the freeze adds no carry for a box's sake; box D.2 stays open on it. javascript: B2. No class carries a `@template` tag: the tags stand on one typedef and four functions.
- `def-anonymous-struct` (carried by typescript). python, rust, php, javascript: B3. No anonymous record type: tuples in python and rust, named classes otherwise; a JSDoc or docblock shape is a comment.

**Which sibling lanes were searched.** All 22 candidates this lane had at the wave-3 merge were judged for all five sibling lanes: typescript, javascript, python, php, rust. Each entry above names every sibling lane that does not carry the id, or says every sibling. Judged means: the lane was searched for the construct, or the verdict is a statement about its language, given with what the language uses instead.

**The same question under two ids** (same surface, the same kind of answer line; no id is renamed or re-keyed in this pass, and which name survives is left to a later ruling): `def-method-expression` here and `def-callable-string` in php; `def-generic-registry-instantiation` here and `def-route-axum-generic-handler` in rust; `def-channel-job` here and `def-future-style` in python (differs: the handle is a receive-only channel read with `<-`; in python it is a `Future`); `def-channel-job` here and `def-promise-style` in javascript (differs: the handle is a receive-only channel read with `<-`; in javascript it is a Promise that is awaited); `def-func-type-implements-interface` here and `def-callable-module-property` in javascript. Pairs this list named before are not in it, because one of the two ids is carried by two or more lanes, so the question is asked under a shared id: each B4 from the lane of the one-lane id, B5 from the lane of the shared id (the letters are read from the source lane, ruling 2174; no id is renamed): `def-generic-constraint-union` here is asked in python under the shared `def-generic-pep695`; rust's `def-generic-impl-two-params` is asked here under the shared `def-generic-struct-method`; `def-shadowing-promoted-method` here is asked in python under the shared `def-super-cooperative`.

**Ids that three or more lanes carry and this lane does not (box B.1; before the cross-lane pass one id was open and mapped by the README (`def-async-function`)).** Each came into its third lane through the cross-lane pass or the sweep that followed it. A row that says the language lacks the construct is a statement about the language; the other rows say what this lane's code holds or lacks.

- `def-new-in-initializer`: Go lacks the construct: Go has no parameter defaults.
- `def-nullsafe-chain`: Go lacks the construct: Go has no null-safe member operator.
- `imp-relative-import`: Go lacks the construct: an import path is the full module path; module mode rejects a relative one.
- `def-name-mangling`: Go lacks the construct: Go has no class-private name: a field is hidden by the capitalisation of an ordinary name, and a lower-case field is visible to the whole package and not to one type alone.
- `def-readonly-promoted`: Go lacks the construct: Go has no self-type keyword: a method builds a value of its own type by naming the type in a composite literal.

Box B.1 for this lane: closed. Every id above is mapped, and no other id that three or more lanes carry is missing here.

**Closing box B.1** (issue #223, decision of 2026-12-02: for the open rows of this box a lane may write the construct with a real use and a test, take the shared id for its own id that asks the same question, or carry the id from another line). The four rows that were open here are closed:

- `def-first-class-callable`: renamed from the lane's own `def-method-value`; the key is unchanged.
- `resolution-diamond-mro`: written. `Courier` in core/workshop/handover.go embeds `Giver` and `Taker`, which both embed `Party`; tests/workshop_test.go carries a device through it. The diamond is one of interfaces: a method set is a union, so `Party` is one ancestor, while a struct that embeds a struct by two paths holds two copies.
- `card-complete-hub`: written. tests/lifecycle_test.go calls `Complete` from two functions, on an order it closes and on one it refuses. Neither calls `TransitionTo`, whose callers and references other tasks count.
- `resolution-calculate-through-binding`: written. `QuoteRepair` in app/commands/quote_repair.go calls `state.Container.InvoiceCalculator().Calculate(draft)`; the shared `def-trait-method-through-binding` keeps the other call, in core/models/repairorder.go. The count is 2, the two calculators a container is built with. `CalculatorFunc` (core/contracts/invoicecalculator.go) satisfies the interface as well, but nothing binds one, so it is counted under `impl-invoice-calculator` (3) and not here (notes rule 12).
- **How it is scored**: `bench/score` scores this key under `resolution/dispatch`, in this lane as in the other five: both calculators are the answer, and the default binding alone is incomplete (bench/score/README.md, "Counts beside a target").

**Box D.2 after the pass: OPEN.** 61 ids are one-lane; the box can be ticked as written only when none of them is a question a sibling lane could ask unchanged, and the candidates listed above under B2, B4, B5 or B6 are such questions. Every candidate of this lane was judged for all five sibling lanes, so the list of reasons is complete.

## Integrations (E.2)

The Go extractors the tools under test ship (`bench/TOOL-SURFACE.md`, ruling R2 of issue #223) are
the route parsers net/http, gorilla/mux, chi, gin, echo and fiber (scored as the route tasks
above) and the HTTP client resty. No ORM, schema or serialization integration is listed for Go,
so none is owed here; `def-struct-tag` scores instead what Go's own `encoding/json` reads, the
string-keyed link from a JSON wire name (`body["reference"]` in a test) to the struct field whose
`json:"reference"` tag carries it.

- resty: a deliberate gap. The lane makes no outgoing HTTP call, so no resty call site exists for
  a task to start from, and a client written only to be scored would be a construct with no real
  use.

## Known-hard resolution classes (E.3)

| Class | Task ids |
| --- | --- |
| Dynamic dispatch | `def-trait-method-through-binding` (an interface method call answered under the container binding), `impl-structural-no-assertion`, `resolution-structural-concern` (satisfaction with no `implements` and no assertion) |
| String-keyed lookup | `def-struct-tag` (a JSON wire name to the field whose tag carries it), `refs-string-event-name` (`"repair.completed"`), `impl-exporter-contract` (exporters reached only by extension), `refs-report-registry` (reports by slug) |
| Alias divergence | `def-shadow-alias-billing`, `def-shadow-alias-reporting`, `def-import-alias`, `resolution-shadow-type-billing`, `resolution-shadow-type-reporting`, `resolution-package-path-vs-name`, `def-vendored-package-name`, `resolution-shadowed-stdlib-package`, `resolution-embedded-field-name` |
| Re-export chain | absent from the language: a Go package exports only what it declares, an import never re-exports, and the nearest form, a type alias `type X = pkg.Y`, declares a new name in the aliasing package that a definition answers on its own line; so no task is added |
| Generated code | `def-generated-file`, `hover-generated-marker` |
| Conditional compilation | `def-build-tag-gated` (the `//go:build darwin` / `!darwin` pair), `def-goos-file-suffix` (the `_linux.go` / `_darwin.go` file names, with no build line) |

## Tasks skybox 0.9.0 gets wrong today (E.4)

The indexer under test is skybox 0.9.0. The evidence is the [`score-tools` run 46581783836](https://github.com/Skybox-Code-Repository-Knowledge-Graph/atelier-bench-corpus/actions/runs/46581783836) on main e9b6c32 (conclusion success): `skybox-go/skybox-go.report.json` holds each verdict and reason below, `skybox-go/skybox-go.json` what skybox returned. Paths are relative to this lane directory. Each task below has the verdict FAIL in that run, and in each skybox answered with a wrong location:

| Task | Construct | The key answers | Skybox returned | The report's reason |
| --- | --- | --- | --- | --- |
| `resolution-embedded-field-name` | the field `c.StandardInvoiceCalculator` that `RushInvoiceCalculator` declares by embedding the type, not the struct of the same spelling | `core/services/rush.go:19` | `core/services/standard.go:19`, the struct (`resolved to Struct:core/services/standard.go:StandardInvoiceCalculator`) | `target not returned: expected core/services/rush.go:19, got core/services/standard.go:19; excluded "core/services/standard.go#StandardInvoiceCalculator" returned` |
| `refs-promotion-depth-loser` | the references of `Labels.Summary`, the method that loses the depth contest on a `Ticket` | `core/workshop/ticket.go:61`, `tests/workshop_test.go:31` | `core/workshop/ticket.go:56` and `:61`; line 56 is `t.Summary()`, which Go resolves to another type's `Summary` | `1 of 2 site(s) not returned, first tests/workshop_test.go:31; 1 location(s) that are not listed sites, first core/workshop/ticket.go:56; excluded "return fmt.Sprintf(\"#%d %s\", t.Number, t.Summary())" returned` |
| `impl-sealed-unexported-method` | the implementors of `Stage`, whose unexported `sealed()` is qualified by its package | `core/workshop/stage.go:20`, `:28`, `:38` | those three and `core/quoting/quoting.go:22` and `:32` (`LabourLine`, `PartLine`: the same method spelling in another package, which do not satisfy `Stage`) | `2 location(s) that are not listed declarations, first core/quoting/quoting.go:22; excluded "core/quoting/" returned` |

Each key comes from the tree and was not changed for, or because of, the tool (C.7). These failures are a dated snapshot of that run: a later skybox release may pass them, and this section is then updated while the task stays.

## Language server (E.5)

The language server this lane's stack starts is **gopls v0.24.0**
(the binary used was built by `go install golang.org/x/tools/gopls@v0.24.0` with go1.27.5,
as `go version -m` on it reports). `bench/lspcheck` runs it over stdio, with
`GOOS=linux` (the CI platform), on every `hover`, `document_symbol`, `call_hierarchy` and
`implementation` task, and `bench/lsp-check.md` is its committed report:

```
cd go
go run ./bench/lspcheck -gopls "$(go env GOPATH)/bin/gopls" -out bench/lsp-check.md
```

Result: 23 tasks, 22 agree, 1 disagree, 0 no answer. The server is compared with each key and
never used to make one; how each difference reads against the tree:

- `impl-abstract-report` disagrees: asked for the implementations of a struct, gopls returns one
  location and none of the 24 keyed types, because embedding is not an implementation relation
  for the server. The key counts the struct types that embed `BaseReport`, the parent edge this
  lane counts (notes), and `tests/keyed_counts_test.go` recounts them from the syntax tree; the
  key stands.

- `implementation`: where the server returns more locations than the key lists implementors
  (`impl-report-contract` 25 for 24, `impl-repository-generic` 9 for 8,
  `impl-structural-no-assertion` 26 for 25), every extra location is one of that task's
  `optional_sites` interfaces (notes rule 2), so the key stands.
- `document_symbol`: gopls names a method `(*RepairOrder).TransitionTo`; the key names the
  identifier, `TransitionTo`. The check's first run reported six "missing" methods of
  `docsym-repair-order` for that reason alone; the checker now matches the method name after the
  receiver, and no key changed.
- `hover-generated-marker` was re-anchored in this wave, from the tree, not from the server: the
  task sat on the `// Code generated ... DO NOT EDIT.` header line with a null symbol, and a
  comment holds no identifier to hover. The generator now writes the marker into the doc comment
  of the generated `Label` method, and the task hovers `Label`. That doc comment is written for
  this question, so the task is sorted a common candidate in the lane-only table above.
- `hover-receive-only-channel` and `hover-struct-tag` are asked at a use (`app/jobs.go`'s
  `range RunWithChannel(data)`, the `Reference:` key of `app/http/report.go`'s composite
  literal), not at the declaration line that holds the `contains` string; the server's answer is
  the same.

`bench/lspcheck`'s own test covers its framing, position, path, verdict and report logic with
recorded reply shapes, so it runs in CI, where no gopls is installed.

## License

MIT. Corpus content is clean-room for bench use.
