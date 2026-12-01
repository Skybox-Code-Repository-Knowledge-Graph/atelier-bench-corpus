# atelier-bench-corpus / javascript lane

Accuracy-bench corpus for agent/tool evaluation over a real JavaScript application graph.
Same repair-atelier domain as the `php/`, `rust/`, `typescript/`, `python/` and `go/` lanes (customers, devices,
repair orders, parts, technicians), with deliberate **JavaScript** edges for
definition/reference/resolution tasks.

This lane is **not** the typescript lane with the types deleted. Its value is the resolution
problem TypeScript hides: no declared types, CommonJS/ESM interop, prototype chains,
`module.exports` shapes, dynamic `require`, string-keyed events, and JSDoc as the only type
surface.

## Stack

| Piece | Pin / constraint |
| --- | --- |
| Node | `>= 22.12` (`require(esm)` must be available: the CommonJS bench package requires the ESM core); `bench/lsp-check.mjs` needs `>= 22.22.2`, the engines range of `typescript-language-server` 6.1.0 |
| Layout | npm workspaces, 4 packages + 1 dependency-free verifier |
| Dependencies | `express@5` (runtime, the main app); `packages/routes` exact-pins one framework per route parser: `hono` 4.13.22, `fastify` 5.12.8, `@nestjs/common` / `@nestjs/core` / `@nestjs/platform-express` 12.6.3 (+ `reflect-metadata` 0.2.2, `rxjs` 7.8.2), `@remix-run/node` 2.17.5, `@sveltejs/kit` 2.70.4 (+ its peers `vite`, `svelte`, `@sveltejs/vite-plugin-svelte`), `h3` 1.15.11 with `nitropack` 2.14.0 (Nuxt's server engine, which owns the `server/` file convention); dev: `supertest`, plus exact-pinned `typescript`, `@types/node`, `@types/express` for the checkJs gate (`typescript`'s parser also drives `bench/tests/specifiers.test.mjs`; no TypeScript sources, no `.d.ts`) and `typescript-language-server` for the E.5 run |
| Test runner | `node --test` (`node:test` + `node:assert/strict`), zero test-runner dependencies |
| Build step | none: everything runs from source with `node` |
| Dataset | `Dataset.seeded()` — fixed rows, **no randomness** in the corpus seed path |
| Language server | the TypeScript language service of the pinned `typescript` 5.7.3, started by the exact-pinned devDependency `typescript-language-server` 6.1.0; its project is `jsconfig.json`, which includes `packages/*/src` only, so tests are outside it. `node bench/lsp-check.mjs` runs it over every hover, document_symbol, call_hierarchy and implementation key and writes `bench/lsp-check.md` (see Language server, below) |
| ORM / schema / serialization | none: the tool surface lists no ORM, schema or serialization integration for JavaScript (`bench/TOOL-SURFACE.md`, ruling R2), and the lane has none, a deliberate gap (see Integrations, below) |

Install from the **committed** `package-lock.json` only (`npm ci`). Do not freestyle `npm update`
on a bench machine if you need bit-stable ground truth.

## Packages

| Package | Module system | Role | Files |
| --- | --- | --- | --- |
| `packages/core` | ESM (`"type": "module"`, `.js`) | Domain: models, prototypes, mixins, container bindings, money, errors, events | 37 |
| `packages/bench` | CommonJS (`.cjs`), plus one ES module, `src/interop/centsLabel.mjs`, reached through the exports map's `import` condition | Breadth subsystem: 10 contracts, 8 concerns, 8 bases, 124 implementors | 138 |
| `packages/app` | ESM, imports the CommonJS package | Application surface: express router, console commands, jobs | 12 |
| `packages/routes` | ESM | One route module per JavaScript route parser the tool surface lists, each in its framework's own convention (see Route parsers, below); lane-only | 13 |
| `bench/verify-tasks` | ESM (`.mjs`) | Ground-truth self-check; **zero third-party dependencies** | 1 |
| `bench/tests` | ESM (`.mjs`) | Lane-wide guard tests run by `npm test`: module specifiers, source loading, answer-key needles, the language-server report, JSDoc `@import` use | 5 |
| `bench/lsp-check.mjs` | ESM (`.mjs`) | Runs the pinned language server over the keys (E.5) | 1 |

## Coverage map

| JS-specific edge | Where |
| --- | --- |
| Mixed module systems | `packages/core` is ESM, `packages/bench` is CommonJS, `packages/app` is ESM importing the CJS package |
| Default-import interop (ESM ← CJS) | `packages/app/src/state.js`: `import bench from "@atelier/bench"`, destructured after the fact |
| `require(esm)` (CJS → ESM) | `packages/bench/src/dataset.cjs`: `require("@atelier/core")` |
| `createRequire` (two sites) | `packages/app/src/commands/exportReport.js`: exporter module picked by format at call time; `packages/app/src/reportsIndex.js` (below) |
| `module.exports = { ... }` object | `packages/bench/src/contracts/reportContract.cjs` |
| `exports.name =` assignments | `packages/bench/src/contracts/metricContract.cjs` |
| `module.exports = class` | all 24 `packages/bench/src/reports/<slug>.cjs` and 24 `packages/bench/src/rules/<key>.cjs` |
| `module.exports = require('./x')` re-export | `packages/bench/src/reportContract.cjs` |
| Prototype-based model | `packages/core/src/models/device.js`: `function Device(...)` + `Device.prototype.label = ...` |
| `Object.create` inheritance + parent `.call` | same file: `Laptop.prototype = Object.create(Device.prototype)`; `Device.call(this, ...)` as the parent constructor, `Device.prototype.label.call(this)` from the override, `Laptop.prototype.label` shadowing the parent, `isWarrantyEligible` inherited (`core/tests/prototype.test.js`) |
| Prototype property installed at run time | `packages/core/src/concerns/hasReference.js`: `withReference` assigns `Target.prototype.referencePrefix`, which no class or mixin declares |
| `Object.assign` source order | `packages/bench/src/support/abstractNotifier.cjs`: the third source restores the class's `validate` over the mixin's |
| `module.exports = class` / `module.exports.X =` | `packages/bench/src/reports/gross-profit.cjs` (bound by `require` in `index.cjs`); `packages/bench/src/rules/index.cjs` (`RuleRegistry`, read in `app/src/seed.js`) |
| CommonJS export forms | `packages/bench/src/interop/`: an exports map with `import` / `require` conditions (`centsLabel.mjs` / `centsLabel.cjs`), a later `module.exports =` dropping `exports.formatCents`, a top-level `this.toEuros =` export, an `Object.defineProperty(exports, ...)` getter, a callable module with a property, and transpiler output whose `__esModule` flag Node ignores; driven by `packages/bench/tests/interopForms.test.cjs` and `packages/app/tests/interopForms.test.js` |
| require(esm) | `packages/bench/src/dataset.cjs`: `require("@atelier/core")` from CommonJS; the reverse, an ESM named import of a CommonJS export (`MetricUnit`, found by Node in the `exports.X =` assignments), in `packages/app/tests/console.test.js` |
| Module picked by a runtime string | `packages/app/src/commands/exportReport.js`: `EXPORTER_MODULES[format]` through `createRequire`, the class read off `module.exports` by position |
| JSDoc-only declarations and edges | `@callback RecalculateCallback` (`app/src/jobs.js`), `@import { AppState }` (`app/src/commands/exportReport.js`), `@import { Formatter as BillingFormatter }` (`core/tests/shadowPair.test.js`), `@this {SlotBoard}` (`core/src/support/slotBoard.js`), the `AppState` `@typedef` referenced only from comments |
| Route modules, one per route parser | `packages/routes` (see Route parsers) |
| `Object.assign(Target.prototype, mixin)` | `packages/core/src/concerns/hasReference.js` — `reference()` has no declaration in `customer.js` or `repairOrder.js` |
| `Proxy` forwarding | `packages/core/src/concerns/forwardsToSchedule.js`: `technician.nextSlot()` is undeclared on the owner |
| `#private` fields, getters/setters, static blocks | `packages/core/src/money.js` (private field + `get cents`, static block builds `Money.ZERO`), `packages/core/src/support/schedule.js` (private `#booked`, `capacity` getter/setter) |
| `Symbol.iterator` + generator | `packages/bench/src/dataset.cjs`: `for (const order of data)`, plus the `ordersOf` generator |
| `EventEmitter` with string event names | `packages/core/src/events.js`: `dispatcher.on('repair.completed', ...)` — a name-only edge |
| One operation in three styles | `packages/app/src/jobs.js`: `recalculateInventory(cb)`, `recalculateInventoryPromise()`, `recalculateInventoryAsync()` |
| Dynamic registry | `packages/bench/src/index.cjs`: `require(\`./reports/${slug}.cjs\`)`, with the static `REPORTS` array kept alongside |
| JSDoc as the only type surface | everywhere: `@typedef`, `@template` (`core/src/support/pick.js`), `@param`, `@returns`, `@type {import('./x.js').Y}`; `jsconfig.json` sets `checkJs` and `--lint` enforces the allowlist |
| createRequire + dynamic import() | `app/src/reportsIndex.js`: synchronous `require` of the CJS bench package from ESM, and `await import("@atelier/core/reporting")` with a static specifier |
| `this` rebinding | `packages/bench/src/support/abstractNotifier.cjs`: arrow vs function declaration inside one method, `.call`, and `.bind` in `boundSender()` |
| Same-name shadow pair | `packages/core/src/billing/formatter.js` vs `packages/core/src/reporting/formatter.js`; aliased in ESM (`Formatter as MoneyFormatter`, `packages/app/src/state.js`) and in CJS (`const { Formatter: StatusFormatter } = require(...)`, `packages/bench/tests/interop.test.cjs`) |
| Barrel that declares nothing + subpath exports | `packages/core/src/index.js` and the `exports` map in `packages/core/package.json` |
| Sibling pair, one imported | `packages/core/src/support/pair.js` (`Left` / `Right`); `packages/app/src/http/api.js` imports `Left` only |
| Self-referential type | `packages/core/src/support/treeNode.js` (`children`, `parent`) |
| Three parents / one extends + two mixins | `packages/bench/src/contracts/compositeContract.cjs`, `packages/bench/src/support/abstractCompositeReport.cjs` |
| One contract, 48 implementors | `packages/bench/src/rules/`: 24 classes + 24 object literals in `structural.cjs`, registered in `RuleRegistry.RULES` |
| Wide contract implementation | 24 reports, 16 metrics, 8 exporters, 8 notifiers, 8 repositories, 12 services |
| Declarations with no method syntax | `packages/core/src/support/slotBoard.js`: a computed method key (`[BOARD_REFRESH]`), a class field holding an arrow (`describe`), and a prototype getter installed by `Object.defineProperty` (`load`) |
| Default export, symbol key, tagged template, glob re-export | `packages/core/src/support/slotWindow.js` (`export default`, `[Symbol.toPrimitive]`), `referenceTag.js` (`refTag\`...\``), `helpersGlob.js` (`export *`), all consumed by `boardSummary.js`, which also holds the lane's only `import * as` |
| Enum as a frozen object | `packages/core/src/support/status.js`, `packages/core/src/support/priority.js`: the members (`RepairStatus.Completed`, `Priority.Rush`) and the behaviour over them (`label`, `transitionsTo`, `surchargeBp`) are sibling properties of one `Object.freeze({ ... })` declaration |
| Contract with no `implements` keyword | `packages/core/src/contracts/invoiceCalculator.js`, `packages/bench/src/contracts/reportContract.cjs`, `packages/bench/src/contracts/notifierContract.cjs`: each contract is a JSDoc `@typedef` with no runtime declaration, so its 2 / 24 / 8 implementors satisfy it structurally through the prototype chain |
| Deterministic seed | `packages/bench/src/dataset.cjs`: revenue `58325`c, part cost `46300`c, gross profit `12025`c |
| Tests (incl. request-level) | 152 tests: domain lifecycle, prototypes, Proxy forwarding, shadow pair, breadth registry, rules, CJS/ESM interop, express routes, console commands, the three job styles, slot board and day summary; every exporter, notifier, repository and service against a hand-derived table (`packages/bench/tests/components.test.cjs`); every source module loaded and the CLI entry run (`bench/tests/load.test.mjs`); every module specifier resolved (`bench/tests/specifiers.test.mjs`); every answer-key needle resolved (`bench/tests/sites.test.mjs`); every route module driven (`packages/routes/tests`); the language-server report pinned (`bench/tests/lsp-check.test.mjs`); every JSDoc `@import` name used by a JSDoc type (`bench/tests/jsdoc-imports.test.mjs`) |
| Broken-syntax fixtures | `fixtures/broken-syntax`, **DO NOT FIX** (negative cases; nothing imports them): an unclosed class, an unbalanced CommonJS destructuring, and TypeScript-only syntax in a `.js` file |
| Document-symbol + call-hierarchy | `packages/core/src/models/repairOrder.js` (9 named symbols) and `packages/bench/src/index.cjs` (6) for the symbol listing; `complete` → `transitionTo`, three callers of `transitionTo`, and `@atelier/app` `recalculateInventory` → `@atelier/core` `SendCompletionNotice.subscribe` for the call graph |

## Consumption (runner)

1. Check out the pinned SHA.
2. `npm ci` in `javascript/` (no unlock, no update).
3. No remote artifacts beyond the npm registry, no SSH private remotes, no secrets.

Local use:

```bash
npm ci
npm test                             # node --test, 152 tests
npm run verify                       # 132 ground-truth tasks
npm run verify:lint                  # node --check over packages/ + broken-fixture guard + checkJs allowlist gate
npm run typecheck                    # the pinned tsc on jsconfig.json, raw output (exits 2: the 61 allowlisted diagnostics)
node packages/app/src/main.js serve 8080
node packages/app/src/main.js seed
node packages/app/src/main.js export-report gross-profit json
node packages/app/src/main.js recalculate-inventory
node packages/app/src/main.js report gross-profit
node packages/app/src/main.js recalculate
```

HTTP surface: `GET /report/:reference` (e.g. `AT-2026-000001`), `GET /api/orders`,
`GET /api/reports/:slug`, `POST /api/orders/:id/notes`, `GET /health`.

Console commands: `export-report [slug] [csv|json|md]` and `recalculate-inventory` are the
command names of the corpus-wide shared set. Lane-only extras: `report [slug]` (the same export,
csv only) and `recalculate` (the same job), this lane's original spellings, kept beside the shared
names; `serve [port]` and `seed`. All six are dispatched in `packages/app/src/main.js` and run by
`bench/tests/load.test.mjs`.

## The JSDoc typecheck is a hard gate with an allowlist

`jsconfig.json` sets `checkJs: true`; `verify.mjs --lint` runs `node_modules/.bin/tsc -p jsconfig.json`
(typescript, `@types/node` and `@types/express` are exact-pinned devDependencies, so `npm ci` always
provides it) and compares the diagnostics, normalised to `<file>: error TS<code>: <message>` (line and
column stripped), against `bench/checkjs-allowlist.txt`. The gate fails on any diagnostic that is not
allowlisted AND on any allowlisted diagnostic that no longer occurs; regenerate the file with
`node bench/verify-tasks/verify.mjs --lint --write-allowlist` and review the diff like code.

A fixed set of diagnostics is expected, because the edges this lane exists for — `Object.assign`
mixins, `Proxy` forwarding, prototype assignment, CJS `require` of ESM-typed files — are precisely
what `checkJs` cannot model: `order.reference()` reported as missing on `RepairOrder` is the lane
working as designed. At the pinned versions the allowlist holds **61 diagnostics** (TS1542/TS1479
CJS-imports-ESM-types, TS2339 on mixin-injected members, TS2769/TS2345/TS2322 on Proxy/generic
variance). What the gate catches is anything NEW: an earlier head shipped 8 extra `TS2307` from a real
gap — `@atelier/core/contracts/repository.js` was missing from the core `exports` map, so a specifier
used only inside JSDoc `import(...)` types was unresolvable while every test, `node --check` and the
needle verifier stayed green. `packages/bench/tests/interop.test.cjs` also resolves every `@atelier/*`
specifier in the lane, and `bench/tests/specifiers.test.mjs` resolves every module specifier of any
kind (relative, bare and `node:`, in code, type-only and docblock `import("...")` or `@import` tags alike, tests and
fixtures included), so that class of defect fails a test as well as the gate.

## Route parsers (E.1)

The tool surface lists eight JavaScript route parsers (`bench/TOOL-SURFACE.md`, ruling R2): Express, NestJS, Hono, Fastify, Remix, SvelteKit, Nuxt, Expo. Each has one route task, keyed the way `def-route-to-handler` is and shared by id with the typescript lane (ruling R12). Every module in `packages/routes` serves `GET /api/reports/:slug` from the seeded registry through `src/reportPayload.js`, and its test asserts the gross-profit cents (58325, 46300, 12025) and a 404 for an unknown slug. These route modules are lane-only extras: none of them is part of the shared route set, which `packages/app` serves.

| Parser | Task | Module (framework convention) | from line | Test drives it with |
| --- | --- | --- | --- | --- |
| Express | `def-route-to-handler` | `packages/app/src/index.js` (`app.get`) | registration | supertest |
| Express (variant) | `def-route-express-router` | `routes/src/express/reportsRouter.js` (a `Router` mounted at `/api/reports`) | registration | supertest |
| NestJS | `def-route-nestjs` | `routes/src/nestjs/reports.controller.js` (`Controller` / `Get` / `Param` applied as calls: Node has no decorator syntax, and NestJS documents decorators in JavaScript only through a Babel build) | the request-level test line | `NestFactory` + supertest |
| Hono | `def-route-hono` | `routes/src/hono/app.js` | registration | `app.request`, no listener |
| Fastify | `def-route-fastify` | `routes/src/fastify/server.js` | registration | `inject`, no listener |
| Remix | `def-route-remix` | `routes/src/remix/app/routes/api.reports.$slug.js` (`loader`) | `reports.latest.js`, a `redirect` to the URL | direct calls |
| SvelteKit | `def-route-sveltekit` | `routes/src/sveltekit/src/routes/api/reports/[slug]/+server.js` (`GET`) | `reports/[slug]/+page.js`, a `fetch` of the URL | direct calls |
| Nuxt | `def-route-nuxt` | `routes/src/nuxt/server/api/reports/[slug].get.js` (default `defineEventHandler`, from `h3`) | `server/routes/reports/latest.get.js`, a `sendRedirect` to the URL | Nitro's own `scanHandlers` over `server/`, served through h3, no listener |
| Expo Router | `def-route-expo` | `routes/src/expo/app/api/reports/[slug]+api.js` (`GET`) | `lib/reports.js`, a client `fetch` of the URL | direct calls |

Where code registers the route (Express, Hono, Fastify), the `from` is the registration line and its symbol the handler. Where nothing in code names the handler (NestJS, and the four file-convention frameworks), the task is a string-keyed link of kind `route_url`, the label the typescript lane uses for the same five ids: the `from` is a committed consumer that addresses the route by URL, `from.symbol` is the URL's path prefix as the line writes it (`/api/reports/`), and the framework's convention binds the path to the handler (lane notes). The two lanes share the kind label and the symbol convention and differ in the consumer line: here a redirect, a fetch or the request-level test in the framework's own files, in typescript one client module with a line per framework.

Two framework choices, stated plainly. SvelteKit is pinned at 2.70.4, the current 2.x, because 3.4.1 declares an optional `typescript ^6` peer that makes npm nest a second TypeScript beside the lane's pinned 5.7.3. **The Expo fixture is convention-only** (ruling R15, a declared deviation from "the framework is a pinned dependency"): the module follows the Expo Router `+api` convention with web-standard `Request` / `Response` and imports nothing, and no Expo package is installed. `expo-router` brings `expo` and `react-native`: `npm install --dry-run expo-router@58.0.33` into an empty project adds 522 packages, whose registry unpacked sizes sum to at least 575 MB (39 of them state no size), against the lane's ~300 MB install budget, of which the seven other route frameworks use about 176 MB (`node_modules` 33 MB before, 212 MB after, `nitropack` included, `typescript-language-server` about 3 MB of that), and `expo-server` 58.1.0, the only small Expo package for API routes, does not load under plain Node: `Error [ERR_MODULE_NOT_FOUND]: Cannot find module '.../node_modules/expo-server/build/mjs/runtime/api' imported from .../node_modules/expo-server/build/mjs/index.js` (its ESM build uses extensionless internal imports, for Metro).

## Integrations (E.2)

No ORM, schema or serialization integration is listed for JavaScript, and the lane carries none: a deliberate gap, there is nothing of that kind to score. No "other" extractor (an HTTP client, a template engine) is listed for JavaScript either (`bench/TOOL-SURFACE.md`).

## Known-hard resolution classes (E.3)

| Class | Tasks |
| --- | --- |
| Dynamic dispatch | `def-trait-method-through-binding`, `resolution-calculate-through-binding`, `def-proxy-forwarded-method`, `resolution-prototype-override`, `resolution-mixin-source-order` |
| String-keyed lookup | `refs-string-event-name`, `def-dynamic-require`, `def-string-key-require`, and the five URL-keyed route links (`def-route-nestjs`, `-remix`, `-sveltekit`, `-nuxt`, `-expo`) |
| Alias divergence | `resolution-shadow-alias-cjs`, `resolution-jsdoc-import-alias`, `resolution-shadow-type-billing`, `resolution-shadow-type-reporting`, `def-import-alias` |
| Re-export chain | `def-cjs-reexport`, `def-module-exports-member`, `imp-barrel-no-fanout`, `imp-glob-import` |
| Generated code | none: the lane has no build or code-generation step, so JavaScript here has no generated source to resolve into |
| Conditional compilation | none: JavaScript has no conditional compilation |

## Lane-local ids (D.2)

Sorted under rulings R10, R13, R14, R18, R19 and R20. Three columns, each a subset of the one before, counted from `bench/tasks.json` against `bench/matrix.json`:

| Column | Count |
|---|---|
| (a) ids that only this lane carries (one-lane ids in the canonical set), route variants excluded | 51 |
| (b) of (a), ids on a construct unique to javascript (CommonJS, prototype, JSDoc-typed, runtime-only; my sort, common candidates and duplicates excluded), route variants excluded | 38 |
| (c) of (b), ids that also pass the R19 trace (a mechanism-blind resolver does not land on the expect line, and no close call) | 22 |

The eight `def-route-*` variants are two-lane ids (typescript carries them under the same ids, ruling R12) and sit in none of the columns. Column (a) was 56 until five common candidates were carried into sibling lanes (three into typescript, two into python; below). Column (b) reaches the floor of 30 (38); column (c) does not (22). Under R20 the lane-only floor is no longer a merge gate and box D.2 is graded on its own words; D.2 stays open, for the reason the common-candidate paragraph below gives. Each (b) id's `note` ends in a "Language-specific mechanism" sentence.

The 22 in (c): `def-through-require`, `def-exports-assignment`, `def-cjs-reexport`, `def-prototype-method`, `dir-object-create-parent`, `def-jsdoc-typedef`, `def-cjs-from-esm-interop`, `def-dynamic-require`, `resolution-shadow-alias-cjs`, `def-module-exports-class`, `resolution-prototype-override`, `def-prototype-chain-inherited`, `def-installed-prototype-field`, `def-string-key-require`, `refs-jsdoc-typedef`, `parse-negative-ts-syntax-in-js`, `hover-prototype-method`, `def-cjs-named-import`, `hover-exports-assignment`, `def-exports-condition-import`, `def-module-exports-reassigned`, `def-module-this-export`.

In (b) but out of (c): six ids the R19 trace lands on (`def-parent-constructor-call`, `def-esmodule-flag-ignored`, `def-module-exports-object`, `def-jsdoc-template`, `def-module-exports-member`, `def-jsdoc-this-tag`) and ten close calls (`def-explicit-parent-method-call`, `resolution-mixin-source-order`, `def-jsdoc-callback`, `def-jsdoc-import-tag`, `resolution-jsdoc-import-alias`, `def-define-property-accessor`, `def-create-require`, `def-exports-condition-require`, `def-exports-define-property`, `def-callable-module-property`). All sixteen stay as tasks.

Common candidates (18 at the wave-3 merge, kept unchanged and not counted). The cross-lane pass of issue #223 applied one rule to all six lanes: an id is carried into a sibling lane only where that lane's code already has the construct, and no application code is written to create one. Against typescript the 18 sort as follows; the section "After the cross-lane pass" below gives the verdict for each of the other four lanes.

- Carried into typescript under the same id (3, out of column (a)): `resolution-calculate-through-binding`, `refs-format-reference`, `refs-with-reference`. `refs-format-reference` is now carried by all six lanes; `resolution-calculate-through-binding` by five, every lane but go, which asks that question under the shared `def-trait-method-through-binding`.
- Not carried because the typescript lane's CODE lacks the construct, though TypeScript has it (13; eleven of them are still one-lane and are the reason D.2 stays open for this lane, and `def-static-block-init` and `resolution-this-rebinding` are now carried by python): `def-static-block-init` (no static initialization block), `def-class-field-arrow` (no arrow function in a class field), `def-computed-method-name` (no computed method name), `def-generator-iterator` (no symbol-keyed method), `def-tagged-template` (no tagged template), `def-default-export` (no default-exported class or function), `def-event-emitter-subclass` (no `EventEmitter` subclass), `def-promise-style` (no `new Promise` twin of a callback job), `def-setter-accessor` and `hover-setter-clamp` (no setter, and the hover string is not in that lane), `def-dynamic-import` (its static-specifier `import()` calls load a module with five exports, or run for a side effect: no site with one answer line), `resolution-this-rebinding` (its one `.call(this` is on a decorator's parameter, not on a named inner function), `parse-negative-bad-destructure` (no such fixture).
- Not carried because typescript asks the question under a shared id (2, still one-lane; for D.2 they count with the ids a sibling can ask): `def-symbol-keyed-method` (typescript carries `def-dunder-format`, a conversion that runs a method no call site names; it declares no symbol-keyed method) and `def-getter-private-field` (typescript carries `def-property`, a read of its one getter; that getter reads no `#private` field).
- Not carried because the language lacks the construct: none.

### After the cross-lane pass (issue #223)

One rule for all six lanes (operator decision of 2026-11-30): a common candidate is carried into a sibling lane only where that lane's code already has the construct, under the same id, keyed from that lane's tree; no application code is written to create one. What follows is this lane's state after that pass.

- **Column (a)**, one-lane ids in `bench/tasks.json`: **51** (56 before the pass). Columns (b) and (c) are unchanged: no id of theirs was touched.
- **Carried out of this lane** (5, now shared ids, in no one-lane count): `def-static-block-init` (python), `refs-format-reference` (php, rust, typescript, python, go), `refs-with-reference` (typescript), `resolution-calculate-through-binding` (php, rust, typescript, python), `resolution-this-rebinding` (python).
- **Carried into this lane** (7, keyed from this tree): `card-complete-hub`, `def-first-class-callable`, `def-name-mangling`, `def-new-in-initializer`, `def-nullsafe-chain`, `imp-relative-import`, `impl-abstract-report`.

**Common candidates that stay one-lane (13), each with the reason per sibling lane.** B2: the sibling's code lacks the construct though its language has it. B3: the sibling's language or framework lacks it. B4: the sibling asks it under a shared id. B5: the sibling asks the same question under its own one-lane id (no id is renamed in this pass). B6: a plain question (both the line asked from and the answer line are plain) that every sibling asks under shared ids. B2, B4, B5 and B6 keep box D.2 open; B3 does not. The class is the own-lines test ruled for this pass: a = the line asked from or the answer line is written in syntax or an API only this language or framework has, b = both lines are plain.

- `def-class-field-arrow` (a). typescript: B2. No arrow function in a class field (0 lines). python, go, rust: B2. A function-valued field exists and is asked from its CALL under the carried `def-closure-field` (atelier_bench/rules/structural.py:20, atelier/rules/adhoc/adhoc.go:16, crates/atelier-bench/src/support/closure_predicate.rs), another question; no line reads such a field as a value (0 lines). php: B2. A PHP property can hold a closure, assigned in the constructor; no class of the lane assigns one (`$this->name = fn` or `= function` = 0 lines).
- `def-computed-method-name` (a). typescript: B2. No computed method name (0 lines). python: B3. A class body cannot declare a method under a computed name. Instead a name computed at run time is attached with `setattr` and reached with `getattr`, which the lane asks under `def-setattr-mixin` and `def-string-key-dispatch`. php: B3. A method name is always written out in its declaration. Instead a call can take its name from a variable (`->{$method}(`, the forwarding the shared `def-proxy-forwarded-method` asks). go, rust: B3. A method name is an identifier in its declaration and at every call; no member is declared or reached under a computed key.
- `def-symbol-keyed-method` (a). typescript: B4, asked under the shared `def-dunder-format` (packages/app/tests/views.test.ts:31 `String(...)` to packages/app/src/views/h.ts:11 `toString`): a conversion that runs a method no call site names. The lane declares no symbol-keyed method. python, go, rust: B4, asked under the shared `def-dunder-format` (python: an f-string field runs `__format__`; go: `fmt.Sprintf("%s %s", amount, ...)` runs `String()`; rust: `format!` runs `fmt`). php: B2. PHP has `__toString`, which string conversion and interpolation call without naming it; no class of the lane declares one (`function __toString(` = 0 lines, `Stringable` = 0 lines).
- `def-generator-iterator` (a). typescript: B2. No `[Symbol.iterator]` method (0 lines). python: B4, asked under the shared `def-generator-function`: atelier_bench/dataset.py:103 `for order in self:` to :96 `def __iter__(self) -> Iterator[RepairOrder]:`, the same hook on the same class. rust: B4, asked under the shared `def-generator-function`: crates/atelier-bench/src/dataset.rs:158 `for order in self.iter_open_orders() {` to :179 `fn next(&mut self)`, the method the loop drives without naming it. php: B2. PHP has the hook (`IteratorAggregate::getIterator`); no class of the lane implements it (`IteratorAggregate`, `getIterator`, `implements ... Iterator` = 0 lines). Its generator is reached through a named method, asked under the shared `def-generator-function`. go: B3. `range` calls no method of the value it ranges over. Instead iteration goes through a method that returns an `iter.Seq`, called by name (the shared `def-generator-function`).
- `def-tagged-template` (a). typescript: B2. No tagged template (0 lines). python, php, go, rust: B3. No tagged template: a formatting helper is an ordinary call with parentheses (Rust's `format!` is a macro invocation, asked under `def-macro-invocation` for the lane's own macro).
- `def-default-export` (a). typescript: B2. No default-exported class or function. python, php, go, rust: B3. No default export: a module exports names and an importer asks for one by name. Instead a rename is an alias on the import (`as`, or Go's package alias), asked under the shared `def-import-alias`.
- `def-event-emitter-subclass` (b). typescript: B2. No `EventEmitter` subclass. python: B6. Plain question: a construction resolving to the class statement, asked under the shared `def-error-subclass` (atelier_app/http/report.py:35 to atelier_core/errors.py:16, a class whose root is the built-in `Exception`). php: B6. Plain question, asked under the shared `def-error-subclass` (app/Support/Canonical/CanonicalProbe.php:48 to app/Support/Canonical/NotFoundError.php:8, a class whose root is the built-in `RuntimeException`). go: B6. Plain question: a use of a type resolving to its type statement, asked under the shared `def-error-subclass` (tests/errors_test.go:25 to core/failure/errors.go:18). Go has no class parent. rust: B6. Plain question, asked under the shared `def-error-subclass` (crates/atelier-app/src/http/report.rs:36 to crates/atelier-core/src/errors.rs:11). Rust has no class parent.
- `def-promise-style` (a). typescript: B2. No `new Promise` twin of the callback job (0 lines). python: B5, same question under `def-future-style` (atelier_app/jobs.py:53 to :43); differs: a concurrent.futures.Future, not a hand-built Promise. php: B2. PHP has no awaitable in the language, but the lane's framework ships promise handles (guzzlehttp/promises is in composer.lock); the lane's job has the callback form only (`Promise`, `->then(`, `->wait(`, `Fiber` = 0 lines). go: B5, same question under `def-channel-job` (tests/jobs_test.go:22 to app/jobs.go:26), the second of the job's three styles in that lane; differs: the handle is a receive-only channel read with `<-`. rust: B2. The lane's job has the callback form only (`def-callback-style`): no function of it returns `impl Future` or a `JoinHandle`.
- `def-setter-accessor` (a). typescript: B2. No setter (0 lines). python: B4-like listing. The lane asks from the twin write, with the same answer, under its own one-lane id `resolution-property-setter` (atelier_core/models/technician.py:24 `self.schedule.capacity = requested` to atelier_core/support/schedule.py:22), scored as a resolution with the getter excluded. A carry would be a second task on that line with that answer. php: B2. The framework has write hooks (an Eloquent `Attribute` with `set:`, a `set...Attribute` method) and PHP 8.4 has property hooks; the lane has none (0 lines; its three `function set...(` hits are test `setUp`). go, rust: B3. No accessor: an assignment writes a field. Instead a setter is an ordinary method called by name.
- `hover-setter-clamp` (hover). typescript: B2. No setter, and the string is not in the lane. python: B2. The string is not in the lane (0 lines). The lane has the setter (atelier_core/support/schedule.py:22), documented in other words; no doc comment is written or reworded for a hover id. php: B2. The string is not in the lane (0 lines), and the lane has no setter (see `def-setter-accessor`). go, rust: B3. The string is not in the lane (0 lines), and the language has no accessor to hover.
- `def-getter-private-field` (a). typescript: B4, asked under the two-lane `def-property` (carried into typescript from python): a read of the lane's one getter, `clientVisible` (packages/core/src/errors.ts:10). That getter reads no `#private` field. python: B4, asked under the two-lane `def-property` (atelier_core/models/technician.py:19 to atelier_core/support/schedule.py:18), which typescript carries too; differs: a `@property` decorator on a def, not `get` syntax over a #private field. php: B5, same question under `def-accessor-attribute` (resources/views/report/summary.blade.php:13 to app/Models/Customer.php:59); differs: Eloquent finds the accessor through `__get` and a name rule. go, rust: B3. No accessor: a selector without a call is a field. Instead a getter is an ordinary method called with `()`.
- `def-dynamic-import` (a). typescript: B2. Its static-specifier `import()` calls load a module with five exports, or run for a side effect: no site with one answer line. python: B2. Python's forms are an `importlib.import_module` call with a literal name (0 lines; the two calls in the lane take a built name and a table entry, `def-dynamic-import-module` and `def-string-key-exporter`) and an import statement inside a function. The lane has one of the latter, atelier_bench/__init__.py:89 `from . import rules`, inside the module `__getattr__` that `def-module-getattr` asks; it is followed by `getattr(rules, name)` with a run-time name, so no declaration answers a question from that line. php: B3. PHP has no import expression: `use` binds a name at compile time and the class file loads on first use. An explicit load is `require` of a path (in the lane only tests, with a variable path). go, rust: B3. Imports are resolved at build time; no expression loads a package or module at run time.
- `parse-negative-bad-destructure` (fixture). typescript: B2. No such fixture (the lane's broken fixtures are bad_generics.ts and unclosed_class.ts). python: B2. Python has unpacking with holes (atelier_core/money.py:92); the lane's broken fixtures are bad_indent.py and unclosed_class.py, none with a broken unpacking. php: B2. PHP has list destructuring; the lane's broken fixtures are Broken.php and partial.blade.php. rust: B2. Rust has destructuring patterns; the lane's broken fixtures are bad_generics.rs and unclosed_impl.rs. go: B3. Go has no destructuring pattern (several values come from a multi-value call). Its broken fixtures are bad_receiver.go and unclosed_struct.go.

**Candidates that are carried, and why the remaining sibling lanes do not carry them (4).** The buckets are the ones above.

- `resolution-calculate-through-binding` (carried by php, rust, typescript, python). In three or more lanes, so each lane without it (go) states its reason in the box B.1 list of its own README. go: B4, asked under the shared `def-trait-method-through-binding`, from the same line and with the same answer: core/models/repairorder.go:91 `return calculator.Calculate(o)` to core/services/standard.go:29, the method the default binding reaches, with the rush calculator's (core/services/rush.go:29) as a known site. A carry would be a second task on that line with that answer.
- `refs-with-reference` (carried by typescript). python: B4, asked under the two-lane `refs-decorator-usage`: the references of `with_reference` (atelier_core/concerns/has_reference.py:35), the same installer, written as a class decorator. The lane also carries `refs-trait-usage` for the mixin class. php, go, rust: B4, asked under the four-lane `refs-trait-usage`: the references of this lane's reference mixin, which is a trait (php, rust) or an embedded struct (go) named on the model, with no installer function to reference.
- `def-static-block-init` (carried by python). typescript: B2. No static initialization block (0 lines). php: B3. PHP has no static initialisation block, and a static property takes only a constant expression. Instead an object-valued static is built on first use inside a method. go: B2. Go's form is a package variable declared without a value and assigned in `init()`; no line in the body of the lane's 83 `init` functions assigns to a name, and `money.Zero` is declared with its value (core/money/money.go:16). rust: B3. Rust runs no code before `main`: a `const` or `static` carries its initialiser on its own line (crates/atelier-core/src/money.rs:15 `pub const ZERO: Money = Money(0);`), and a deferred one is a `Lazy` value, again on the item's line.
- `resolution-this-rebinding` (carried by python). typescript: B2. Its one `.call(this` is on a decorator's parameter, not on a named inner function. php: B2. PHP can rebind a closure's `$this` (`Closure::call`, `bindTo`); the lane does not (0 lines: its eight `->call(` hits are Artisan and Livewire test calls). go: B3. A Go func has no implicit receiver to rebind. Instead the receiver is an ordinary first argument, which a method expression makes explicit (asked under `def-method-expression`). rust: B3. A Rust function has no implicit receiver to rebind. Instead `self` is an ordinary first argument (`Trait::method(value)`, asked under `resolution-trait-path-call`).

**Which sibling lanes were searched.** All 18 candidates this lane had at the wave-3 merge were judged for all five sibling lanes: typescript, python, php, go, rust. Each entry above names every sibling lane that does not carry the id, or says every sibling. Judged means: the lane was searched for the construct, or the verdict is a statement about its language, given with what the language uses instead.

**The same question under two ids** (same surface, the same kind of answer line; no id is renamed or re-keyed in this pass, and which name survives is left to a later ruling): `def-dynamic-require` here and `def-dynamic-import-module` in python; `def-promise-style` here and `def-future-style` in python; `def-cjs-reexport` here and `def-reexport-two-levels` in rust; `refs-jsdoc-typedef` here and `refs-type-only-report-row` in typescript; `def-promise-style` here and `def-channel-job` in go; `def-callable-module-property` here and `def-func-type-implements-interface` in go; `def-getter-private-field` here and `def-accessor-attribute` in php. Pairs this list named before are not in it, because one of the two ids is carried by two or more lanes, so the question is asked under a shared id: each B4 from the lane of the one-lane id, B5 from the lane of the shared id (the letters are read from the source lane, ruling 2174; no id is renamed): `def-explicit-parent-method-call` here is asked in python under the shared `def-super-cooperative`; `def-string-key-require` here is asked in python under the shared `def-string-key-exporter`; `def-jsdoc-template` here is asked in python under the shared `def-generic-pep695`; `def-jsdoc-typedef` here is asked in rust under the shared `def-cross-crate-trait`.

**Ids that three or more lanes carry and this lane does not (box B.1; the list was empty before the cross-lane pass).** Each came into its third lane through the cross-lane pass or the sweep that followed it. A row that says the language lacks the construct is a statement about the language; the other rows say what this lane's code holds or lacks.

- `def-generic-pinned-method`: JavaScript lacks the construct: JavaScript has no generic interface to pin; JSDoc templates are comments (ruled on issue #223).
- `resolution-diamond-mro`: NOT covered by the box's clause (the language has the construct, this lane's code does not): the lane counts mixin objects as parents (kind `mixin_parents`), and no class mixes an object that one of its ancestors also mixes (the nine `Object.assign(X.prototype, ...)` sites read); a class's parents are asked under the shared `parents-class-one-plus-two`.
- `def-cross-crate-trait`: NOT covered by the box's clause (the language has the construct, and this lane asks the question under another id; no id is renamed in this pass): asked under the lane's own `def-jsdoc-typedef`: a repository's `@type` annotation names the contract typedef of the core package.
- `def-typed-dict-key`: NOT covered by the box's clause (the language has the construct, and this lane asks the question under another id; no id is renamed in this pass): the record is a JSDoc typedef (`Delivery`: named fields, no constructor, built by object literals such as the one `send` returns in emailNotifier.cjs), and a reference to a typedef of another module is what the lane's own `def-jsdoc-typedef` asks.
- `refs-trait-usage`: NOT covered by the box's clause (the language has the construct, and this lane asks the question under another id; no id is renamed in this pass): asked under the two-lane id `refs-with-reference`: the references of this lane's mixin, the `withReference` function.
- `def-closure-field`: NOT covered by the box's clause (the language has the construct, this lane's code does not): the lane has a function-valued class field (`describe` in slotBoard.js), which `def-class-field-arrow` asks as a value; no line calls such a field.
- `def-dunder-format`: NOT covered by the box's clause (the language has the construct, and this lane asks the question under another id; no id is renamed in this pass): asked under the lane's own `def-symbol-keyed-method`: interpolating a `SlotWindow` runs its `[Symbol.toPrimitive]` method, which no call site names.
- `def-match-class-pattern`: JavaScript lacks the construct: JavaScript has no pattern matching: a `switch` arm is an expression compared with `===`, and a type is tested by `instanceof` in a condition, which names no type in an arm.
- `def-readonly-promoted`: NOT covered by the box's clause (the language has the construct, this lane's code does not): a static method can build its own class with `new this(...)`, but the lane's static factories name their class (`new this(` and `this.constructor` = 0 lines).

Box B.1 for this lane: open on 7 ids (marked above); the others are mapped.

**Box D.2 after the pass: OPEN.** 51 ids are one-lane; the box can be ticked as written only when none of them is a question a sibling lane could ask unchanged, and the candidates listed above under B2, B4, B5 or B6 are such questions. Every candidate of this lane was judged for all five sibling lanes, so the list of reasons is complete.

## Tasks skybox 0.9.0 gets wrong today (E.4)

The indexer under test is skybox 0.9.0. The evidence is the [`score-tools` run 46581783836](https://github.com/Skybox-Code-Repository-Knowledge-Graph/atelier-bench-corpus/actions/runs/46581783836) on main e9b6c32 (conclusion success): `skybox-javascript/skybox-javascript.report.json` holds each verdict and reason below, `skybox-javascript/skybox-javascript.json` what skybox returned. Paths are relative to this lane directory. Each task below has the verdict FAIL in that run, and in each skybox answered with a wrong location:

| Task | Construct | The key answers | Skybox returned | The report's reason |
| --- | --- | --- | --- | --- |
| `def-exports-condition-require` | `centsLabel` required from CommonJS: the `"require"` condition of the package's `exports` map sends it to the `.cjs` file | `packages/bench/src/interop/centsLabel.cjs:11` | `packages/bench/src/interop/centsLabel.mjs:11`, the ES module twin (`resolved to Function:packages/bench/src/interop/centsLabel.mjs:centsLabel:1`) | `target not returned: expected packages/bench/src/interop/centsLabel.cjs:11, got packages/bench/src/interop/centsLabel.mjs:11; excluded "packages/bench/src/interop/centsLabel.mjs" returned` |
| `def-module-exports-reassigned` | `formatCents` after a later `module.exports =` replaces the exports object and drops the earlier `exports.formatCents` | `packages/bench/src/interop/exportsReset.cjs:19` | `packages/bench/src/contracts/formatterContract.cjs:23`, a method of the same name in another file | `target not returned: expected packages/bench/src/interop/exportsReset.cjs:19, got packages/bench/src/contracts/formatterContract.cjs:23` |
| `def-define-property-accessor` | `day.load`, an accessor installed on the prototype by `Object.defineProperty` outside any class body | `packages/core/src/support/slotBoard.js:66` | `packages/routes/src/sveltekit/src/routes/reports/[slug]/+page.js:10`, an unrelated function named `load` | `target not returned: expected packages/core/src/support/slotBoard.js:66, got packages/routes/src/sveltekit/src/routes/reports/[slug]/+page.js:10` |

Each key comes from the tree and was not changed for, or because of, the tool (C.7). These failures are a dated snapshot of that run: a later skybox release may pass them, and this section is then updated while the task stays.

## Language server (E.5)

`typescript-language-server` 6.1.0 (exact-pinned devDependency) starting the TypeScript language service of the pinned `typescript` 5.7.3 over `jsconfig.json`. `node bench/lsp-check.mjs` asks it every hover, document_symbol, call_hierarchy and implementation key and writes `bench/lsp-check.md`: 18 tasks, 8 agree, 7 disagree, 3 get no answer (asked twice: the first pass, before the project has loaded, answers three tasks differently, and the report lists them). Each disagreement is read against the tree there; no key was changed to match the server.

## Ground truth

| Artifact | Role |
| --- | --- |
| `bench/tasks.json` | 132 needle-based accuracy tasks (`from` → `expect` file/needle pairs), seven of them ids carried from the common candidates of the python, php and typescript lanes (issue #223: `imp-relative-import`, `def-name-mangling`, `card-complete-hub`, `def-first-class-callable`, `def-new-in-initializer`, `def-nullsafe-chain`, `impl-abstract-report`; shared ids, in no one-lane count). Surfaces: definition 71, resolution 16, references 10, import-precision 6, implementation 6, hover 6, direction 4, call_hierarchy 4, parse-negative 3, cardinality 2, multi-parent 2, document_symbol 2. Seven ids that three or more lanes carry are not carried here; the section "After the cross-lane pass" lists each with its state under box B.1 (one mapped, six open). |
| `bench/lsp-check.md` | One run of the pinned language server over the 16 hover, document_symbol, call_hierarchy and implementation keys, each disagreement read against the tree (regenerate with `node bench/lsp-check.mjs`) |
| `bench/checkjs-allowlist.txt` | The exact `tsc -p jsconfig.json` diagnostics the gate accepts (61 at the pinned versions); regenerate with `--lint --write-allowlist` |
| `bench/verify-tasks/verify.mjs` | Self-check that every task needle still resolves to exactly one line |
| `bench/tests/sites.test.mjs` | Resolves every `{file, needle}` in `tasks.json` under any key, including `optional_sites` (exactly one line) and `repeated_sites` (exactly `lines` lines), which the verifier does not read |

```bash
node bench/verify-tasks/verify.mjs           # resolve every file+needle pair
node bench/verify-tasks/verify.mjs --lint    # node --check + broken-fixture guard + checkJs allowlist gate
node bench/verify-tasks/verify.mjs --root .  # verify another lane-shaped directory
```

The verifier uses **node built-ins only**, so it also runs on a machine that has never installed
this lane's dependencies (verified against a copy of `bench/ packages/ fixtures/` with no
`node_modules` present).

Task `file` paths are relative to this lane root (`javascript/`), not to the repository root.
Task IDs shared with the other lanes (`card-*`, `dir-*`, `imp-*`, `lane-local-*`, `parents-*`) ask
the same question in every language, so a harness can line the lanes up.

**Regenerate discipline:** any edit under `packages/` or `fixtures/` must leave
`node bench/verify-tasks/verify.mjs` at **exit 0**. If needles move, update `bench/tasks.json` in
the same change.

## License

MIT. Corpus content is clean-room for bench use.
