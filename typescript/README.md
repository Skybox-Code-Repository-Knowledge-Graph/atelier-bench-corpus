# atelier-bench-corpus / typescript lane

Accuracy-bench corpus for agent/tool evaluation over a real TypeScript application graph.
Same repair-atelier domain as the `php/` and `rust/` lanes (customers, devices, repair orders,
parts, technicians), with deliberate **TypeScript** language edges for definition/reference/resolution
tasks.

## Stack

| Piece | Pin / constraint |
| --- | --- |
| Node | `>=22` (`package.json` `engines`) |
| TypeScript | `^5.7.2`, `strict`, `verbatimModuleSyntax` + `isolatedModules` on, `moduleResolution: bundler` |
| Modules | ESM everywhere (`"type": "module"`), relative imports without extensions |
| Layout | npm workspaces: 4 packages + 1 dependency-free verifier |
| Tests | vitest `^2.1.8` (`npm test`), request-level tests through supertest |
| Language server | typescript-language-server `6.1.0` (exact devDependency, pinned in `package-lock.json`) over the lane's own TypeScript 5.9.3; `bench/lsp-check.mjs` starts it as `node node_modules/typescript-language-server/lib/cli.mjs --stdio` with `initializationOptions.tsserver.path` = `node_modules/typescript/lib/tsserver.js` |
| Dataset | `Dataset.seeded()` — fixed rows, **no randomness** in the corpus seed path |
| Vendor breadth | express 5, zod, date-fns, uuid, supertest — real dependencies the app, services and tests import, typed from `node_modules`; no task asks for a definition inside `node_modules` (the one task that names it, `def-ambient-module-declaration`, excludes it) |

Install from the **committed** `package-lock.json` only (`npm ci`). Do not freestyle `npm update`
on a bench machine if you need bit-stable ground truth.

## Packages

| Package | Role | .ts/.tsx files |
| --- | --- | --- |
| `packages/core` (`@atelier/core`) | Domain: models, enum/namespace merges, mixin + Proxy concerns, contracts, container binding, money, errors, events, policy, sibling pair, self-referential tree, type guard/assertion function, an import type | 35 src + 10 test |
| `packages/bench` (`@atelier/bench`) | Breadth subsystem: 8 contracts, 8 concerns, 7 abstract bases, 76 implementors, 48 RuleContract implementors (cardinality), a three-parent contract, 30 language-breadth fixtures, module augmentation, frozen dataset | 181 src + 11 test |
| `packages/app` (`@atelier/app`) | Application surface: express router (plus a mounted order Router), console commands, jobs, shadow-pair aliases, TSX views, ambient declarations | 22 src + 8 test |
| `packages/routes` (`@atelier/routes`) | Lane-only route fixtures: one route module per framework route parser (NestJS, Hono, Fastify, Remix, SvelteKit, Nuxt, Expo), each in its framework's own convention, and a client that addresses them by URL | 12 src + 2 test |
| `bench/verify-tasks` | Ground-truth self-check; **zero third-party dependencies** (Node built-ins only) | 1 `.mjs` |

## Coverage map

| Surface | Where |
| --- | --- |
| Enum + namespace declaration merge | `packages/core/src/support/{status,priority}.ts` — `RepairStatus.label(...)` is a namespace function, `RepairStatus.Completed` an enum member |
| Class + namespace declaration merge | `packages/core/src/money.ts` — `Money.ZERO` is the namespace const, `new Money(1)` the class |
| Free function with overloads | `packages/core/src/support/helpers.ts` (`atelierFormatReference`: two overload signatures + one implementation) |
| Module const + static class const | `helpers.ts` `ATELIER_REF_PREFIX`; `support/reference.ts` `Reference.PREFIX_SEPARATOR` |
| Mixin ("trait") method | `packages/core/src/concerns/hasReference.ts` — `withReference(Base)`; `Customer` and `RepairOrder` extend the returned class, so `reference()` has no declaration in either model file |
| Proxy method forwarding | `packages/core/src/concerns/forwardsToSchedule.ts` — `technician.nextSlot()` has no declaration on `Technician`; it resolves into `support/schedule.ts` |
| Type alias over an intersection | `packages/core/src/models/technician.ts` (`Technician = TechnicianBase & ScheduleForwarded`) |
| Function-typed field called, method taken as a value, `new this(` | `packages/core/src/support/slotFilter.ts` (`accepts`, `keeper()`), `support/benchSpot.ts` (`BenchSpot.at`, readonly constructor parameters) |
| Interface + 2 impls + container binding | `contracts/invoiceCalculator.ts`, `services/{standard,rush}InvoiceCalculator.ts`, `container.ts` |
| Same-name shadow pair (aliases) | `billing/formatter.ts` vs `reporting/formatter.ts`, reached through the `@atelier/core/billing` and `@atelier/core/reporting` subpath exports, aliased in `packages/app/src/state.ts`, called in `http/report.ts` |
| Barrel re-export | `packages/core/src/index.ts` declares nothing; a definition must land on the declaring module |
| Subpath `exports` map | `packages/core/package.json` `./billing`, `./reporting` |
| Module augmentation | `packages/bench/src/augmentations.ts` — `debugLabel()` added to `@atelier/core/billing` `Formatter` via `declare module` |
| Inferred type from a value | `packages/app/src/http/api.ts` — `StoreNote = z.infer<typeof storeNoteSchema>` |
| Discriminated union narrowing | `packages/core/src/events.ts` (`DomainEvent`, `event.kind === "repair_completed"`), `policy.ts` (`Actor`), `packages/app/src/commands/index.ts` (`Command`) |
| Structural concern (no `implements`) | `packages/bench/src/concerns/hasFormatting.ts` — `formatting` satisfies `HasFormatting` structurally |
| Type-only import | `import type { Container }` in `packages/core/src/models/repairOrder.ts` — no runtime edge |
| Generic interface pinned per implementor | `packages/core/src/contracts/repository.ts` (`Repository<Id, Rec>`), 8 implementors in `packages/bench/src/repositories/` |
| Abstract base fan-out | `packages/bench/src/support/abstractReport.ts` — 21 direct subclasses + `AbstractPeriodicReport` + 3 through it = 24 concrete reports |
| Trait-object registry fan-in | `packages/bench/src/index.ts` `REPORTS` (24 entries) / `METRICS` (16) |
| Error hierarchy | `packages/core/src/errors.ts` (`AtelierError` → `NotFoundError`, `IllegalTransitionError`, `ValidationError`); HTTP mapping in `packages/app/src/http/errors.ts` |
| Events / listener / observer / policy / job | `events.ts`, `observers.ts`, `policy.ts`, `packages/app/src/jobs.ts` |
| HTTP surface (express 5) | `packages/app/src/index.ts` router; handlers in `http/{report,api}.ts` |
| Wide contract implementation | 24 reports, 16 metrics, 8 exporters, 8 notifiers, 8 repositories, 12 services |
| Deterministic seed | `packages/bench/src/dataset.ts` `Dataset.seeded()` — revenue `58325`c, part cost `46300`c, gross profit `12025`c |
| Tests (incl. request-level) | 167 vitest tests in 31 files: lifecycle, money, shadow pair, Proxy forwarding, breadth registry and every breadth component (exporters, notifiers, repositories, services, concerns), augmentation, express routes, every framework route fixture, console commands and the `main.ts` entrypoint, TSX views, async loaders, ambient declarations (type-checked), issue-#9 surfaces and a use of every lane-only fixture; plus the key and graph guards below |
| TSX + JSX factory | `packages/app/src/views/{h.ts,reportCard.tsx,reportPage.tsx}`: `jsxFactory: "h"` (no framework), component + intrinsic elements + fragment |
| Ambient declarations | `packages/app/src/types/jsx.d.ts` (global `JSX` namespace), `packages/app/src/types/legacy-formatting.d.ts` (`declare module "atelier-legacy-formatting"`, type-only consumer in `http/legacy.ts`) |
| `paths` alias | `tsconfig.base.json` maps `@app/*` → `packages/app/src/*`; type-only import in `http/reportLoader.ts` |
| async / generators | `http/reportLoader.ts`: `async function`, `function*`, `async function*`, `for await` |
| Broken-syntax fixtures | `fixtures/broken-syntax`, **DO NOT FIX** (negative cases; excluded by `tsconfig.json`, so `tsc` never sees them) |
| Cardinality (nominal/structural split) | `packages/bench/src/contracts/ruleContract.ts` + `rules/` — 48 implementors: 24 nominal classes (`implements`), 24 structural object literals (16 typed `: RuleContract`, 8 via `satisfies RuleContract`) |
| Direction (parent/child/self/merge) | `dir-contract-parent`, `dir-implementor-child` over `ReportContract`/`AbstractReport`/`CashFlowReport`; `dir-self-reference` — new `packages/core/src/support/treeNode.ts`; `dir-declaration-merge-not-inheritance` — the existing `RepairStatus` enum/namespace merge, framed as a non-inheritance edge |
| Import precision | `packages/core/src/support/pair.ts` (`Left`/`Right`, one imported); type-only vs value import of `Container`; namespace import `import * as Rules from "./rules"`; barrel no-fanout on `Customer` |
| Collision (lane-local) | 6 tasks pinning `Money`, `Customer`, `Dataset`, `ATELIER_REF_PREFIX`, `InvoiceCalculator.calculate`, the billing `Formatter` as this lane's own declarations |
| Multi-parent | `packages/bench/src/contracts/compositeContract.ts` (`CompositeContract extends` 3 interfaces); `packages/bench/src/reports/dailyRevenueReport.ts` (1 `extends` + 2 `implements` on an existing report, so `ReportContract` stays at 24 implementors) |
| Breadth (language-feature fixtures) | `packages/bench/src/support/{unwrap,flags,slug,rulesConfig,logged,arrayAugmentation,uniqueKey,severity,adhoc,keyedLookup,worker}.ts`, `packages/core/src/support/orderGuards.ts`, an overloaded `Money.plus`, and `export * as Rules from "./rules"` — conditional/mapped/template-literal types, `satisfies`, a standard TC39 decorator, global augmentation, type guard + assertion function, `unique symbol`, `const enum`, class expression, `keyof typeof`, class method overload, class/interface declaration merging, `export * as` |
| TypeScript-only fixtures (wave 3, issue #223 D.2) | `packages/bench/src/support/{priceRule,thisParameter,orderFields,loadedOrder,workshopHours,elementOf,partLabel,thisTypeMarker,traceHeaders,rushTicket,eventFilters,partCode,intakeStage,benchEvents,lazyFields}.ts`, `packages/core/src/support/calculatorRef.ts`, `packages/app/src/{lane.ts,types/lane.d.ts}` and `RushOrder` in `core/src/support/orderGuards.ts` — a class implementing a type alias, a `this` parameter, indexed access / `Partial` / `keyof`-argument lookups, `ReturnType` + `Awaited`, an import-equals namespace alias, an `infer` variable, interface merging, an import type, a global `declare const` the build defines, an interface extending a class, assertion narrowing; after bounce 1: `ThisType`, a template literal index signature, a `this is` method predicate, `Extract` over a union, function + namespace and enum + enum merging, an event map indexed by a generic key, a `typeof import(...)` member (the one-lane sort under rulings R18 and R19 is in PR #237); used by `bench/tests/typescriptOnly.test.ts`, `core/tests/{calculatorRef,orderGuards}.test.ts`, `app/tests/lane.test.ts` |
| Route parsers (lane-only extras, checklist E.1) | Express: `packages/app/src/http/orderRouter.ts` (a Router mounted at `/api/orders`). `packages/routes/src/`: `hono/app.ts`, `fastify/app.ts`, `nest/orders.controller.ts` (decorators; `nest/tsconfig.json` turns on legacy decorators), `remix/app/routes/api.remix.orders.$reference.ts`, `sveltekit/src/routes/api/sveltekit/orders/[reference]/+server.ts`, `nuxt/server/api/nuxt/orders/[reference].get.ts`, `expo/app/api/expo/orders/[reference]+api.ts`; `client.ts` addresses the convention routes by URL. Pinned in `package-lock.json`: hono 4.13, fastify 5.12, @nestjs/common + core + platform-fastify 12.6 (+ reflect-metadata, rxjs), @remix-run/node 2.17, @sveltejs/kit 2.70.4 (kit 3 peers TypeScript 6) with svelte 5 and @sveltejs/vite-plugin-svelte 4 (for the vite 5 vitest brings), nitropack 2.14.0 exact (Nitro, the server engine Nuxt runs on, which owns the `server/` file convention: the Nuxt test builds its routes with Nitro's own `createNitro` + `scanHandlers` over `nuxt/server/` and serves them on h3 1.15, the version nitropack depends on; the `nuxt` package itself, with Vue and its build, is not installed). Expo is convention-only, a declared deviation (ruling R15): measured here, `expo-server` 58.1.0 (760K) installs but does not load under Node 22.23: `import("expo-server")` fails with `ERR_MODULE_NOT_FOUND`, "Cannot find module .../expo-server/build/mjs/runtime/api" (an extensionless import in its ESM build); `expo-router` 58.0.33 lists react-native, react-native-screens, react-native-reanimated and expo among its peer dependencies (`npm view expo-router peerDependencies`), so it was not installed (the javascript lane, PR #234, reports the same). The API route uses web Request / Response and no Expo package is installed. Installing the others took `node_modules` from 89M to 161M, nitropack from 163M to 232M (`du -sh node_modules`). Tests: `packages/routes/tests/{routes,nest}.test.ts`, `packages/app/tests/http.test.ts` |
| Document-symbol + call-hierarchy | `packages/core/src/models/repairOrder.ts` (27 named symbols) and `packages/bench/src/index.ts` (4) for the symbol listing; `complete` → `transitionTo`, three callers of `transitionTo`, and `@atelier/app` `recalculateInventory` → `@atelier/core` `Dispatcher.register` for the call graph |
| String-keyed events (name-only resolution) | `packages/core/src/events.ts`: `StringBus` plus the `REPAIR_COMPLETED` / `STATUS_CHANGED` / `STOCK_DEPLETED` literals, subscribed in `SendCompletionNotice.subscribe` and exercised by `packages/core/tests/events.test.ts`; nothing declares the string as a symbol |
| Same name in two modules | `packages/app/src/jobs.ts` (callback job) and `packages/app/src/commands/recalculateInventory.ts` (console command) both export `recalculateInventory`; `main.ts` picks the command by module path |

## Consumption (runner)

1. Check out the pinned SHA.
2. `npm ci` (no unlock, no update): it installs every framework the route fixtures use, from the committed lockfile alone.
3. No remote artifacts beyond the npm registry, no SSH private remotes, no secrets.

Local use:

```bash
npm run typecheck               # tsc over tsconfig.json, then over packages/routes/src/nest/tsconfig.json (legacy decorators)
npm test                        # 167 tests in 31 files
node bench/lsp-check.mjs        # rewrites bench/lsp-check.md (language-server check, E.5)
```

The console entrypoint is `packages/app/src/main.ts` (`serve [port]`, `seed`, `export-report [slug]`,
`recalculate-inventory`); `packages/app/tests/entrypoint.test.ts` imports it under vitest with each
command but `serve`, and the request-level tests in `packages/app/tests/http.test.ts` drive the router,
so no runtime loader is pinned. `export-report` and `recalculate-inventory` are the command names the
lanes share; the lane-only extras `report [slug]` and `recalculate` are this lane's earlier spellings of
the same two commands, kept as aliases (`packages/app/src/commands/index.ts`), and both spellings are
run by `entrypoint.test.ts`.

HTTP surface: `GET /report/:reference` (e.g. `AT-2026-000001`), `GET /api/orders`,
`GET /api/orders/:reference` (the mounted order Router, a lane-only extra), `GET /api/reports/:slug`,
`POST /api/orders/:id/notes`, `GET /health`. The shared set writes the
notes route as `POST /api/orders/{key}/notes`; this lane binds the order by its numeric id, in
express `:id` syntax, as the rust, javascript, python and go lanes do (php binds by reference).

## Ground truth

| Artifact | Role |
| --- | --- |
| `bench/tasks.json` | 147 needle-based accuracy tasks (`from` → `expect` file/needle pairs): 44 original + 34 failure-mode surfaces (issue #9) + 9 TSX/ambient/paths/async edges + 5 document-symbol/call-hierarchy surfaces + 7 shared-id parity and depth-floor tasks + 13 TypeScript-only one-lane tasks and 8 route tasks (issue #223, wave 3) + 8 TypeScript-only one-lane tasks (bounce 1, rulings R18 and R19) + 3 ids carried from the javascript lane's common candidates (issue #223: `resolution-calculate-through-binding`, `refs-format-reference`, `refs-with-reference`, now `refs-trait-usage`; shared ids, in no one-lane count) + 13 ids carried from the common candidates of the python, php, go and rust lanes (issue #223: `def-generic-pep695`, `def-property`, `def-typed-dict-key`, `imp-relative-import`, `resolution-diamond-mro`, `card-complete-hub`, `def-new-in-initializer`, `def-nullsafe-chain`, `def-generic-struct-method`, `def-anonymous-struct`, `def-cross-crate-trait`, `def-name-mangling`, `def-dunder-format`; shared ids, in no one-lane count) + 3 shared ids carried when box B.1 was closed (`def-closure-field`, `def-first-class-callable`, `def-readonly-promoted`) |
| `bench/verify-tasks/verify.mjs` | Self-check that every task needle still resolves to exactly one line |

**One-lane ids (checklist D, ruling R20).** (a) 51 ids in `bench/tasks.json` (53 before `def-generic-pinned-method` and `impl-abstract-report` were carried into sibling lanes) are carried by this lane
alone in `bench/matrix.json` (the 8 R12 route ids are two-lane since javascript's PR #234 merged). (b) 42 of them sit on a construct only TypeScript has (type-level and
declaration-level syntax: conditional, mapped, template-literal and indexed-access types, `infer`,
`keyof` / `typeof` in type positions, type predicates, `satisfies`, `ThisType`, pattern index
signatures, declaration merging, ambient declarations, `paths`, import types); the 11 common
candidates are left out, and no id duplicates another. Two of the 42 are close: `def-type-guard`
and `def-this-predicate-method`, whose type predicates Python's TypeGuard / TypeIs imitate natively.
(c) 31 of the 42 also pass the R19 trace (a resolver that ignores the mechanism does not land on the
expect line); 26 when the close calls under R19's second clause are left out. Two ids fail the
trace and are "(b), trace failed": `resolution-enum-merge` (from `intakeStage.ts:12` the nearest
binding of `IntakeStage` is `:8`, and member `Received` is on that line) and
`resolution-interface-merge` (from `partLabel.ts:23` the nearest binding of `PartLabel` is `:17`
and member `bin` by name is `:18`, the scored target). The PR body lists every id per number.

**Common candidates after the cross-lane pass (issue #223).** One rule for all six lanes: an id is
carried into a sibling lane only where that lane's code already has the construct, and no
application code is written to create one. D.2 stays open for this lane. Of the 11, against
javascript (the section "After the cross-lane pass" below gives the verdict for every other lane):

- not carried because the javascript lane's CODE lacks the construct, though JavaScript has it (3,
  the reason D.2 stays open): `def-async-generator` (no async generator), `def-class-expression`
  (no class expression bound to a name), `def-export-star-as` (no `export * as`);
- not carried because javascript asks it under the shared id `def-import-alias` (same from line,
  same answer: its key for that id is the `@atelier/core/billing` import line): `def-subpath-export`.
  For D.2 this id counts with the ones a sibling can ask;
- not carried because the LANGUAGE lacks the construct: `def-jsx-component`, `def-jsx-factory`,
  `refs-jsx-component-usage` (no JSX in JavaScript as Node runs it) and, for javascript,
  `def-generic-pinned-method` (no generic interface to pin);
- the four that name lanes other than javascript, in the section "After the cross-lane pass" below:
  `def-generic-pinned-method` and `impl-abstract-report` are carried (rust, go; javascript, php, python, go);
  `def-method-overload` and `refs-type-only-report-row` stay one-lane.

Carried INTO this lane from javascript's common candidates:
`resolution-calculate-through-binding`, `refs-format-reference`, `refs-with-reference` (since renamed to `refs-trait-usage`).
Carried INTO this lane from the other lanes' common candidates, each keyed from this tree: from python
`def-generic-pep695` (a generic function; the id keeps python's name), `def-property` (a get accessor),
`def-typed-dict-key` (an interface as a record type), `imp-relative-import`, `resolution-diamond-mro`
(an interface reached by two paths, on `DailyRevenueReport`), `def-name-mangling` (a `#private` field
read inside its class; the id keeps python's name) and `def-dunder-format` (`String(...)` running a
`toString` that no call site names); from php `card-complete-hub`,
`def-new-in-initializer`, `def-nullsafe-chain`; from go `def-generic-struct-method` and
`def-anonymous-struct`; from rust `def-cross-crate-trait`. Two of them take their use from a test
line, `packages/core/tests/errors.test.ts`: nothing else in the lane reads `clientVisible` or calls
`atelierParseReference`. `def-dunder-format` is asked from a test line the lane already had
(`packages/app/tests/views.test.ts`).

**Route ids shared with javascript (ruling R12).** The five URL-keyed ids (`def-route-nestjs`,
`def-route-remix`, `def-route-sveltekit`, `def-route-nuxt`, `def-route-expo`) carry `expect.kind`
`route_url` and a `from.symbol` that is the URL's path prefix as the line writes it, in both lanes.
The lanes differ in the consumer line: here `packages/routes/src/client.ts`, one line per
framework; in javascript a redirect, a fetch or a request-level test in the framework's own files.

```bash
npm run verify                              # resolve every file+needle pair
npm run verify:lint                         # tsc over the lane + broken-fixture guard
node bench/verify-tasks/verify.mjs          # same as npm run verify; needs no node_modules
node bench/verify-tasks/verify.mjs --root <dir>   # verify another lane-shaped directory
```

The verifier uses **Node built-ins only** (`node:fs`, `node:path`, `node:url`, `node:child_process`,
`node:process`), so it also runs on a machine that has never run `npm ci`. Only `--lint` needs
`node_modules` (it shells out to `npx tsc`).

Task `file` paths are relative to this lane root (`typescript/`), not to the repository root.

**Regenerate discipline:** any edit under `packages/` or `fixtures/` must leave
`npm run verify` at **exit 0** and `npm test` green. If needles move, update `bench/tasks.json` in
the same change; if a reference site or a document symbol is added or removed, update the key's
count and list in the same change.

**Dispatch counts (run by `npm test`):** `packages/bench/tests/dispatchCounts.test.ts` recounts
every `resolution` task that states an `exact_count` and no `kind`: the methods of the asked name
in the classes that implement the contract the candidate's class implements.
`packages/bench/tests/implementationCounts.test.ts` recounts every `implementation`, `cardinality`
and `multi-parent` task: the concrete classes that satisfy the asked contract directly or through
a class they extend (the typed and `satisfies`-checked constants too on `card-rule-contract`), and
the parents a type names in its own `extends` and `implements` clauses.

**Key and graph guards (run by `npm test`):** `packages/bench/tests/referenceCounts.test.ts`
recounts every `references` task and `packages/bench/tests/documentSymbols.test.ts` every
`document_symbol` task under the counting rules in the `notes` of `bench/tasks.json`;
`packages/bench/tests/moduleSpecifiers.test.ts` resolves every module specifier written in the lane
(type-only, type-level, docblock `{@link import(...)}` ones and quoted `./` or `../` paths written in
comments included) and fails when a file under `packages/*/src` is reached by no test, or holds runtime
code and is reached only through `import type` edges.

**Language server (checklist E.5):** the server this lane's stack starts is typescript-language-server
6.1.0 over TypeScript 5.9.3 (Stack table). `node bench/lsp-check.mjs` (after `npm ci`) asks it every
`hover`, `document_symbol`, `call_hierarchy` and `implementation` task and writes
`bench/lsp-check.md`: one line per task, agrees / disagrees / server has no answer, with what it
returned and, where it disagrees, what the tree shows. Document symbols are compared as a multiset
of names, with every line the server gives, so a name listed twice is an extra even when the key
holds it once. Each tree reading in the script records the exact difference it was written for, and
the script exits 1 when the server's answer differs from it. At the committed run it agrees on 8 of
15 and no key was wrong: the 7 others are server-side (an anonymous callback, a local or an
object-literal key listed as a symbol; a registry array, a type alias or a typed array returned as
an implementor; a caller or implementor in another package missed). A key is never changed to match
the server.

A language server used as a second opinion on these keys should run against the root
`tsconfig.json`, or have the consuming package's files opened first (the script opens every file
under `packages/*/src` and `packages/*/tests`): each `packages/*/tsconfig.json` includes only its own
package, so a server that answers from the core project misses every site in `bench` and `app` (for
example 6 of the 57 `refs-money-class` lines, all in `bench/src/dataset.ts`). Opening the files fixes
references; it does not fix implementation or incoming calls across packages (`impl-repository-generic`,
`hierarchy-incoming-transition` in the report).

### After the cross-lane pass (issue #223)

One rule for all six lanes (operator decision of 2026-11-30): a common candidate is carried into a sibling lane only where that lane's code already has the construct, under the same id, keyed from that lane's tree; no application code is written to create one. What follows is this lane's state after that pass.

- **Column (a)**, one-lane ids in `bench/tasks.json`: **51** (53 before the pass). Columns (b) and (c) are unchanged: no id of theirs was touched.
- **Carried out of this lane** (2, now shared ids, in no one-lane count): `def-generic-pinned-method` (rust, go), `impl-abstract-report` (php, javascript, python, go).
- **Carried into this lane** (16, keyed from this tree): `card-complete-hub`, `def-anonymous-struct`, `def-cross-crate-trait`, `def-dunder-format`, `def-generic-pep695`, `def-generic-struct-method`, `def-name-mangling`, `def-new-in-initializer`, `def-nullsafe-chain`, `def-property`, `def-typed-dict-key`, `imp-relative-import`, `refs-format-reference`, `refs-with-reference` (since renamed to `refs-trait-usage`), `resolution-calculate-through-binding`, `resolution-diamond-mro`.
- **One carried key is not scorable**: `resolution-calculate-through-binding` plans under no rule of `bench/score` (the scorer marks it unscorable, as it marks the javascript original it was carried from). Every other key carried into this lane plans under the rule of its source-lane original.

**Common candidates that stay one-lane (9), each with the reason per sibling lane.** B2: the sibling's code lacks the construct though its language has it. B3: the sibling's language or framework lacks it. B4: the sibling asks it under a shared id. B5: the sibling asks the same question under its own one-lane id (no id is renamed in this pass). B6: a plain question (both the line asked from and the answer line are plain) that every sibling asks under shared ids. B2, B4, B5 and B6 keep box D.2 open; B3 does not. The class is the own-lines test ruled for this pass: a = the line asked from or the answer line is written in syntax or an API only this language or framework has, b = both lines are plain.

- `def-method-overload` (a). python: B2. `@overload` appears twice (atelier_core/support/helpers.py:26, :30), on a free function, which the two-lane `def-overload` asks; no overloaded method. javascript: B2. JSDoc, the lane's type layer, can declare overloads with `@overload` tags; no method or function of the lane does (0 lines, control matched). php: B3. A PHP method has one signature. Instead variants are a union-typed parameter or default arguments. go: B3. A Go method has one signature and one name. Instead each variant has its own name (`Plus`, `Times` on core/money/money.go). rust: B3. A Rust method has one signature. Instead a choice by argument type is several impls of one generic trait (crates/atelier-app/src/http/errors.rs:40 and :46, two `From` impls), which the lane asks on the resolution surface under `resolution-question-mark-from`; there are no overload signatures to answer with.
- `refs-type-only-report-row` (a). python: B2. ReportRow is a NamedTuple constructed at run time (75 lines name it), so its references are not type-only; the lane has type-only declarations (Protocols) but not this one. php, go: B3. No declaration that exists only for the type checker; ReportRow is a class and a struct. javascript: B5, same question under `refs-jsdoc-typedef` (packages/app/src/state.js:20 `@typedef {object} AppState` to the 14 lines that name it, all JSDoc types); differs: the declaration is a JSDoc typedef in a comment, and its uses are tags. rust: B3. `ReportRow` is a struct built at run time, and Rust has no declaration that is imported for the checker alone (`import type`); every type also exists in the compiled program's layout.
- `def-async-generator` (a). javascript: B2. No async generator (0 lines). python: B2. Python has async generators and `async for`; the lane has neither (`async for`, `AsyncIterator`, `AsyncGenerator` = 0 lines, control matched). Its generator is synchronous, asked under the shared `def-generator-function`. php: B3. PHP has no async function, so no async generator. Its synchronous generator (app/Support/Canonical/Wave2/OrderStream.php:17) is asked under the shared `def-generator-function`. go: B3. Go has no async function, so no async generator. Its synchronous generator (an `iter.Seq` function, atelier/dataset/dataset.go:106) is asked under the shared `def-generator-function`; a concurrent producer is a goroutine filling a channel that `range` drains (app/jobs.go:94), asked under `def-channel-job`. rust: B3. Stable Rust has no generator syntax, async or not. Instead an async sequence is a type that implements a library crate's `Stream` (0 lines in the lane); the lane's hand-written iterator is asked under the shared `def-generator-function`.
- `def-class-expression` (a). javascript: B2. No class expression bound to a name; the lane's class expressions are assigned to `module.exports`, which `def-module-exports-class` asks. python: B2. Python can bind a class made by a call (`type(...)`, a functional `NamedTuple(...)` or `Enum(...)`); the lane writes every class as a statement (0 lines, control matched). php: B3. A PHP class is not a value. Instead an anonymous class is instantiated where it is written (`new class extends Migration` in the migrations, and a Livewire component) and cannot be built again through a name. go: B3. A Go type is a declaration, never a value. Instead an unnamed type is a struct literal type, asked under the two-lane `def-anonymous-struct`. rust: B3. A Rust type is a declaration, never a value.
- `def-export-star-as` (a). javascript: B2. No `export * as` (0 lines). python: B2. A package can re-export a module under a name (`from . import rules as Rules`); the lane's `__init__` files re-export names, asked under the two-lane `def-through-barrel`. The one module import, atelier_frameworks/django_site/__init__.py:12 `from . import settings`, is used in that file. php: B3. PHP cannot re-export: `use ... as` binds a name for one file. go: B3. A Go package cannot re-export another package. Instead a name is re-declared by a type alias or a wrapper (the lane's one dot-import, tests/dotimport_test.go:6, is an import, not an export). rust: B2. Rust can re-export a module (`pub use crate::rules as Rules;`); the lane's `pub use` lines name items, asked under `def-reexport-two-levels` (a re-export under another name = 0 lines, control matched).
- `def-jsx-component` (a). javascript: B3. JSX is not JavaScript as Node runs it, and the lane has no build step. php: B5, same question under `def-blade-component-tag` (resources/views/report/summary.blade.php:27 `<x-status-badge :status="$order->status" />` to app/View/Components/StatusBadge.php:13); differs: the element is a Blade tag in a template file, mapped to the class by a naming rule, not JSX in the language. python: B2. Jinja2 is a pinned dependency of the lane (requirements.txt, behind Flask), and a Jinja template can call a macro or include a template by name; the lane renders no template (`jinja`, `render_template`, `TemplateResponse`, `{% include` = 0 lines, control matched). go: B2. Go's standard library has html/template, where `{{template "name"}}` names a template defined elsewhere; the lane imports no template package (`html/template`, `text/template` = 0 lines). rust: B3. Rust has no markup syntax, and the lane uses no template or markup-macro crate (`askama`, `maud`, `tera`, `html!` = 0 lines as whole words).
- `def-jsx-factory` (a). javascript: B3. No JSX (see `def-jsx-component`). php: B3. Blade compiles a tag into PHP that renders a view or a component class; no configured factory function is called per element. python, go: B3. The template engines these lanes could use (Jinja2, Go's html/template) compile a template into render code and call no configured factory function per element; neither lane renders a template (see `def-jsx-component`). rust: B3. No markup syntax and no template crate in the lane (see `def-jsx-component`).
- `refs-jsx-component-usage` (a). javascript: B3. No JSX (see `def-jsx-component`). php: B2. php has the reads, but its references rule counts a framework-magic read only as an optional site, so the key would be exact_count 0; no php form under php's counting rule. The one use of the class at app/View/Components/StatusBadge.php:13 is the Blade tag at resources/views/report/summary.blade.php:27, which reaches the class through Blade's naming rule and does not hold its name; `def-blade-component-tag` asks from the tag to the class. python, go: B2. A template engine is at hand (Jinja2 pinned in python's requirements, html/template in Go's standard library), and neither lane renders a template (see `def-jsx-component`). rust: B3. No markup syntax and no template crate in the lane (see `def-jsx-component`).
- `def-subpath-export` (b). javascript: B4, asked under the shared `def-import-alias` (packages/app/src/state.js:12, the same from line and the same answer). python: B4, asked under the shared `def-import-alias`: atelier_app/state.py:12 `from atelier_core.billing.formatter import Formatter as MoneyFormatter` to atelier_core/billing/formatter.py:13, the twin of the from line and the same answer. A dotted path is the file path here; no manifest maps a subpath. php: B4, asked under the shared `def-import-alias`: app/Http/Controllers/ReportController.php:5 `use App\Billing\Formatter as BillingFormatter;` to app/Billing/Formatter.php:12, the same aliased import of the billing formatter. Composer's PSR-4 map covers a namespace prefix, not one subpath. go: B4, asked under the shared `def-import-alias`: app/state.go:28 `moneyfmt.NewFormatter("EUR")` to core/billing/formatter.go:18, the aliased import of the billing package in the twin file. go.mod maps the module root only. rust: B4, asked under the shared `def-import-alias`: crates/atelier-app/src/state.rs:8 `use atelier_core::billing::Formatter as MoneyFormatter;` to crates/atelier-core/src/billing/formatter.rs:10, the twin of the from line and the same answer. Cargo.toml maps a crate; modules follow files.

**Candidates that are carried, and why the remaining sibling lanes do not carry them (2).** The buckets are the ones above.

- `def-generic-pinned-method` (carried by rust, go in the pass, and by python since box B.1 was closed). Each lane without it (php, javascript) states its reason in the box B.1 list of its own README.
- `impl-abstract-report` (carried by php, javascript, python, go). In three or more lanes, so each lane without it (rust) states its reason in the box B.1 list of its own README.

**Which sibling lanes were searched.** All 11 candidates this lane had at the wave-3 merge were judged for all five sibling lanes: javascript, python, php, go, rust. Each entry above names every sibling lane that does not carry the id, or says every sibling. Judged means: the lane was searched for the construct, or the verdict is a statement about its language, given with what the language uses instead.

**The same question under two ids** (same surface, the same kind of answer line; no id is renamed or re-keyed in this pass, and which name survives is left to a later ruling): `refs-type-only-report-row` here and `refs-jsdoc-typedef` in javascript; `def-jsx-component` here and `def-blade-component-tag` in php.

**Ids that three or more lanes carry and this lane does not (box B.1; the list was empty before the cross-lane pass).** Each came into its third lane through the cross-lane pass or the sweep that followed it. A row that says the language lacks the construct is a statement about the language; the other rows say what this lane's code holds or lacks.

- `def-match-class-pattern`: TypeScript lacks the construct: TypeScript has no pattern matching: a `switch` arm is an expression compared with `===`, and a type is tested by `instanceof` or a discriminant in a condition, which names no type in an arm.

Box B.1 for this lane: closed. The one id above is mapped, and no other id that three or more lanes carry is missing here.

**Closing box B.1** (issue #223, decision of 2026-12-02: for the open rows of this box a lane may write the construct with a real use and a test, take the shared id for its own id that asks the same question, or carry the id from another line). The four rows that were open here are closed:

- `refs-trait-usage`: renamed from `refs-with-reference`, key unchanged: the references of this lane's mixin installer, the function `withReference`, as in javascript; php, rust, go and python count the references of the mixin type itself. javascript renamed its twin with it, so the old id is in no lane.
- `def-closure-field`: written. `SlotFilter` in packages/core/src/support/slotFilter.ts holds its rule in a field of function type and calls it as `this.accepts(slot)`.
- `def-first-class-callable`: written. `SlotFilter.keeper` hands out `this.keep.bind(this)`.
- `def-readonly-promoted`: written. `BenchSpot.at` in packages/core/src/support/benchSpot.ts returns `new this(row, seat)`, and the constructor's parameters are `readonly`. All three are run by packages/core/tests/slotFilter.test.ts.

**Box D.2 after the pass: OPEN.** 51 ids are one-lane; the box can be ticked as written only when none of them is a question a sibling lane could ask unchanged, and the candidates listed above under B2, B4, B5 or B6 are such questions. Every candidate of this lane was judged for all five sibling lanes, so the list of reasons is complete.

## Indexer surfaces (checklist section E)

The list of what the tools under test ship for TypeScript is `bench/TOOL-SURFACE.md` (ruling R2 of
issue #223: the published skybox 0.9.0 README, "Framework extractors"): Express, NestJS, Hono,
Fastify, Remix, SvelteKit, Nuxt, Expo. All eight are route parsers.

### ORM, schema and serialization integrations (E.2)

No ORM, schema or serialization integration is listed for TypeScript, and no other extractor is:
every TypeScript entry of the list is a route parser (E.1 below). So no deliberate gap is owed here.
zod is a vendor dependency of the app, not a listed integration: `def-inferred-type` scores it as a
TypeScript question (a type inferred through `typeof` from the schema value in `http/api.ts`), not as
the output of a schema extractor.

### Known-hard resolution classes (E.3)

| Class | Tasks |
| --- | --- |
| Dynamic dispatch | `lane-local-calculate`, `def-trait-method-through-binding` (the container binding), `def-proxy-forwarded-method` (a Proxy) |
| String-keyed lookup | `refs-string-event-name`, `resolution-indexed-access-type`, `resolution-keyof-argument`, and the five `route_url` route tasks (a URL string to its handler) |
| Alias divergence | `def-shadow-alias-billing`, `def-shadow-alias-reporting`, `resolution-shadow-type-billing`, `resolution-shadow-type-reporting`, `def-import-equals-alias` |
| Re-export chain | `def-through-barrel`, `imp-barrel-no-fanout`, `imp-glob-import`, `def-export-star-as` |
| Generated code | Not a class TypeScript has: the language generates no code of its own. Framework build steps do (SvelteKit's `./$types`), and the SvelteKit fixture imports its types from the package instead so that it loads without that step. |
| Conditional compilation | Not a class TypeScript has: there is no `#if` or `cfg`; `declare` and `.d.ts` files describe code, they do not select it. |
| TypeScript's own | declaration merging (`resolution-class-interface-merge`, `resolution-namespace-vs-enum`, `resolution-interface-merge`, `dir-declaration-merge-not-inheritance`), structural typing (`resolution-structural-concern`, `card-rule-contract`), control-flow narrowing (`resolution-discriminated-union`, `resolution-assertion-narrowing`), computed types (`resolution-utility-return-type`, `resolution-mapped-utility-member`) |

### E.4 Tasks skybox 0.9.0 gets wrong today

The indexer under test is skybox 0.9.0. The evidence is the [`score-tools` run 46581783836](https://github.com/Skybox-Code-Repository-Knowledge-Graph/atelier-bench-corpus/actions/runs/46581783836) on main e9b6c32 (conclusion success): `skybox-typescript/skybox-typescript.report.json` holds each verdict and reason below, `skybox-typescript/skybox-typescript.json` what skybox returned. Paths are relative to this lane directory. Each task below has the verdict FAIL in that run, and in each skybox answered with a wrong or incomplete location:

| Task | Construct | The key answers | Skybox returned | The report's reason |
| --- | --- | --- | --- | --- |
| `resolution-assertion-narrowing` | after `assertRush(order)` (`asserts order is RushOrder`), `order.priority` is the member the `RushOrder` interface re-declares, not the class's property | `packages/core/src/support/orderGuards.ts:11` | `packages/core/src/models/repairOrder.ts:28`, the class's property (`resolved to Property:packages/core/src/models/repairOrder.ts:priority`) | `target not returned: expected packages/core/src/support/orderGuards.ts:11, got packages/core/src/models/repairOrder.ts:28` |
| `dir-declaration-merge-not-inheritance` | `enum RepairStatus` and `namespace RepairStatus` merge into one name, and the merge is not an inheritance edge | `packages/core/src/support/status.ts:4` and `:19`, the two declarations | `packages/core/src/support/status.ts:4` only, the enum (`resolved to Enum:packages/core/src/support/status.ts:RepairStatus`) | `1 of 2 declaration(s) not returned, first packages/core/src/support/status.ts:19` |

Each key comes from the tree and was not changed for, or because of, the tool (C.7). These failures are a dated snapshot of that run: a later skybox release may pass them, and this section is then updated while the task stays.

## License

MIT. Corpus content is clean-room for bench use.
