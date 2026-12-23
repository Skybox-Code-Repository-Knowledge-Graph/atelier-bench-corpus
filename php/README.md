# atelier-bench-corpus / php lane

Accuracy-bench corpus for agent/tool evaluation over a real Laravel + Filament application graph.
Same repair-atelier domain as the `rust/` and `typescript/` lanes (customers, devices, repair
orders, parts, technicians), with deliberate **PHP / Laravel / Livewire / Filament** edges for
definition/reference/resolution tasks. The shared lane contract lives in [`../README.md`](../README.md).

Clean-room, **zero code copied** from any prior fixture (operator order 2026-07-16).

## Stack

| Piece | Pin / constraint |
| --- | --- |
| PHP | `^8.3` |
| Laravel | **13.20** (`laravel/framework` ^13.8; runtime verified 13.20.x) |
| Filament | **5.6** (`filament/filament` ^5.6) |
| Database | SQLite (`database/database.sqlite`; tests run on `:memory:`) |
| Seeder | Deterministic fixed rows in `DatabaseSeeder` — **no faker randomness** in the corpus seed path |
| First-party vendor breadth | 43 laravel/livewire/filament packages in the lock (operator order 2026-07-16): horizon, telescope*, sanctum, passport, cashier, scout, socialite, fortify, pennant, pulse*, reverb, octane, folio, slack-notification-channel, volt, flux, the three Filament spatie plugins, plus dev: dusk, breeze, envoy, sail. *Telescope/Pulse ship disabled via env (no migrations run); packages are present for vendor-resolution benchmarking, not wired into app behavior. |

Install from the **committed** `composer.lock` only (`composer install`). Do not freestyle
`composer update` on a bench machine if you need bit-stable ground truth.

## Layout

| Path | Role | .php files |
| --- | --- | --- |
| `app/` | Domain models, enums, concerns, services, events, policies, jobs, HTTP + Livewire + Filament surfaces | 283 |
| `app/Bench/` | Breadth subsystem: 11 contracts, 8 concerns, 7 abstract bases, 24 reports (+ `ReportRegistry` fan-in), 16 metrics, 8 exporters, 8 notifiers, 8 repositories, 12 services, 48 rules | 152 |
| `database/` | Migrations, factories, deterministic `DatabaseSeeder`, delegating `CanonicalSeeder` | 41 |
| `routes/` | `web.php`, `api.php`, `console.php` | 3 |
| `resources/views/` | Report view, Blade components, Livewire SFC, Filament pages | 12 |
| `tests/` | Feature + Unit suite (125 tests), Dusk scaffold | 30 |
| `bench/` | `tasks.json` + `verify_tasks.php` self-check; the needle check has **zero composer dependencies** (the `--lint` Blade fixture check needs `vendor/`); `lsp_check.php` and its report `lsp-check.md` (section E.5) | 2 |
| `fixtures/broken-syntax/` | Intentionally invalid PHP + Blade, **DO NOT FIX** | 2 |

## Coverage map

| Surface | Where |
| --- | --- |
| Enums with methods | `app/Enums` (`Priority`, `RepairStatus`) |
| Trait reuse | `app/Concerns/HasReference` used by Customer + RepairOrder models |
| Magic `__call` → `name_only` | `app/Concerns/ForwardsToSchedule` → `app/Support/Schedule`; live call sites in `DatabaseSeeder` (`nextSlot` / `bookSlot` on Technician) |
| Interface + 2 impls + container binding | `app/Contracts/InvoiceCalculator`, `app/Services/StandardInvoiceCalculator` + `RushInvoiceCalculator`, bind in `app/Providers/AppServiceProvider` |
| Same-name shadow pair (aliases) | `app/Billing/Formatter` vs `app/Reporting/Formatter` via aliases in `app/Http/Controllers/ReportController` |
| Custom cast | `app/Casts/Money` |
| Global fn + global const + class const | `app/Support/helpers.php` (`atelier_format_reference`, `ATELIER_REF_PREFIX`), `app/Support/Reference::PREFIX_SEPARATOR` |
| Events / listener / policy / job / command / middleware | `app/Events/RepairCompleted`, `app/Listeners/SendCompletionNotice`, `app/Policies/RepairOrderPolicy`, `app/Jobs/RecalculateInventory`, `app/Console/Commands/*`, `app/Http/Middleware/RecordReportVisit` |
| Laravel helper inventory (live HTTP path) | `app/Support/HelperInventory` via `ReportController` + `cache()->remember` |
| Filament resource / relation-manager / widget / custom page | `app/Filament/Resources/*`, relation managers under RepairOrders, `app/Filament/Widgets/RepairStats`, `app/Filament/Pages/InventoryReport` |
| Livewire `#[Computed]` | `app/Filament/Pages/InventoryReport` (`lowStockParts`) |
| Blade nav / report view | `resources/views/report/summary.blade.php` |
| Broken-syntax fixtures | `fixtures/broken-syntax`, **DO NOT FIX** (intentionally invalid for parser/indexer negative cases) |
| Livewire class components | `app/Livewire/{StatusBoard,PartsPicker,NoteComposer}`: `#[Url]`, `#[Locked]`, `#[On]` listeners + `dispatch()`, `#[Validate]`, DI in `mount()`, `WithPagination`, lifecycle hooks; full-page route `/board` |
| Livewire 4 single-file component | `resources/views/components/⚡order-tracker.blade.php` (anonymous class + `#[Computed]` inside a blade file); embedded via `<livewire:order-tracker>` in the report view |
| Livewire Form object | `app/Livewire/Forms/NoteForm` (`form.body` binding resolves through Form magic) |
| REST API + JsonResources + FormRequest | `routes/api.php`, `app/Http/Controllers/Api/OrderController`, `app/Http/Resources/{RepairOrderResource,PartResource}` (whenLoaded / whenPivotLoaded), `app/Http/Requests/StoreNoteRequest` |
| Localization | `lang/en/atelier.php` + `__('atelier.note_created')` in the API controller |
| Class-based Blade component | `app/View/Components/StatusBadge` + `<x-status-badge>` in the report view |
| Model factories + states | `database/factories/*Factory.php`, deterministic sequences; `RepairOrderFactory::rush()` / `::completed()` |
| Observer via attribute | `app/Observers/DeviceObserver` registered with `#[ObservedBy]` on Device |
| Feature tests (incl. Livewire::test) | `tests/`: 125 tests / 1234 assertions covering HTTP, lifecycle/events, all Livewire components, observer registration, the full relationship matrix, every package integration, the shared health, report-by-slug and export-report surfaces, and the guards below |
| COMPLETE Eloquent relationship matrix | BelongsTo, HasOne, HasMany, BelongsToMany+pivot, HasOneThrough (Device→invoice), HasManyThrough (Customer→statusLogs), HasOne/MorphOne `ofMany`, MorphTo, MorphOne (Signature), MorphMany (Note), MorphToMany/MorphedByMany first-party (Label/labelables) AND vendor (spatie tags on Part). Proven in `tests/Feature/RelationshipsTest.php` |
| First-party packages USED as intended (auth, billing, search, flags, broadcast) | sanctum guard on the API mutation + HasApiTokens · passport guard `api` · cashier Billable on User · scout Searchable on Part (database driver) · pennant `rush-surcharge` flag in RushInvoiceCalculator · reverb-ready ShouldBroadcast event + private channel · socialite login pair · fortify actions + TwoFactorAuthenticatable |
| First-party packages USED as intended (pages, UI, ops, plugins) | folio pages (incl. filename binding) · volt functional component at /rush-counter · flux badge + layout · horizon/octane/telescope/pulse configured (recorders env-gated) · slack notification (guarded) · spatie media/tags/settings via Filament plugins. Proven in `tests/Feature/IntegrationsTest.php` |
| Wide contract implementation | `app/Bench/`: 24 reports, 16 metrics, 8 exporters, 8 notifiers, 8 repositories, 12 services over 8 contracts, 8 concerns and 7 abstract bases |
| Cardinality (exact-count fan-in) | `app/Bench/Contracts/RuleContract` — 48 implementors under `app/Bench/Rules/`, fanned in through `RuleRegistry::RULES`; existing `ReportContract` (24 implementors) |
| Direction (edge orientation) | `dir-contract-parent`/`dir-implementor-child` on `ReportContract` → `CashFlowReport` → `AbstractPeriodicReport`; `dir-self-reference` on `app/Support/TreeNode` (USES, never inheritance) |
| Import-precision (one-of-many, const vs function) | `app/Support/Units.php` (global const + function) consumed one-at-a-time by `app/Support/Formatting/{UnitLabel,UnitFormatter}`; sibling pair `app/Support/Pair/{Left,Right}` with a Left-only consumer |
| Collision (lane-local resolution) | Names colliding with `rust/`/`typescript/` lanes — `Money`, `Customer`, `DatabaseSeeder` (the lane's `Dataset`), `ATELIER_REF_PREFIX`, `InvoiceCalculator::calculate`, `Formatter` — each resolved to this lane's declaration |
| Multi-parent declarations | `app/Bench/Contracts/CompositeContract` (three parent interfaces); `app/Bench/Reports/CashFlowReport` (one `extends` + two `implements`; the composite implementor is an existing report so `ReportContract` stays at 24) |
| Framework magic 1/2 (string-keyed edges) | facade static call (`Log::info` -> `Illuminate\Log\LogManager::info`), gate ability (`allows('update')` -> `RepairOrderPolicy::update`), query scope (`->open()` -> `scopeOpen`), `Attribute::get` accessor (`display_name` -> `displayName()`), container string key (`app('atelier.clock')` -> the `singleton` line) |
| Framework magic 2/2 (string-keyed edges) | middleware alias (`record.visit` -> `RecordReportVisit`), route -> controller method + `{repairOrder:reference}` binding, `config('atelier.labor_rate_cents')` -> `config/atelier.php`, `__('atelier.note_created')` -> `lang/en/atelier.php`; probes in `app/Support/Edge/StringKeyProbe.php` |
| Canonical shared ids: call sites | `app/Support/Canonical/CanonicalProbe` carries the global-function, class-const, static-factory, container-resolved-contract and error-throw call sites the shared ids point at |
| Canonical shared ids: resolution edges | `app/Support/Canonical/`: `Exports/barrel.php` aliasing `Ledger` (re-export with no declaration of its own), `TypeOnlyProbe` (docblock-only import), `DuckFormatter` (duck-typed `FormatterContract` satisfier) |
| Canonical shared ids: row fan-in | `app/Support/Canonical/Reporting/ReportRow::rowFromCents`, called once by each of the 8 `Reporting/Summaries/*` |
| Report fan-in registry | `app/Bench/Reports/ReportRegistry::REPORTS`, the 24 `ReportContract` implementors in one constant, mirroring `RuleRegistry::RULES` |
| Delegating seeder | `database/seeders/CanonicalSeeder` calls `DatabaseSeeder::class`, giving the frozen dataset an in-code reference instead of only an artisan string |
| Document-symbol + call-hierarchy | `app/Bench/Reports/ReportRegistry` (4 named symbols) for the symbol listing; `complete` → `transitionTo`, three callers of `transitionTo` (model, seeder, feature test), and `ReportController::show` → both aliased `Formatter` halves for the call graph |
| Wave-2 shared ids: language shapes | `app/Support/Canonical/Wave2/`: generator (`OrderStream::each`), brace group-use (`RepositoryGlob`), namespace-prefix import (`NamespaceOneMember`), namespace-level const (`constants.php`) |
| Wave-2 shared ids: name collisions | `App\Console\Commands\RecalculateInventory` against `App\Jobs\RecalculateInventory` (aliased import), and `PricingPolicy` resolving two traits' `rate()` with `insteadof` |
| PHP-only reaches (wave 3) | `app/Support/Mechanics/`: `RushBadge::make()` through `new static` / `: static` (`def-late-static-return`), `[BadgeCss::class, 'forKind']` and `'App\Support\Mechanics\BadgeCss::forPriority'` callables (`def-callable-array`, `def-callable-string`; `LegacyBadgeCss` declares the same two names as a look-alike), `use RendersBadge { render as protected renderBadge; }` (`def-trait-alias`); `static::creating` in `HasReference` (`def-static-creating`); all under `tests/Feature/PhpMechanicsTest` |
| Generic contract | `app/Bench/Contracts/RepositoryContract`, a `@template` docblock generic with the 8 repositories as implementors, each pinning it in its docblock (`@implements RepositoryContract<int>`) |
| Breadth (constructs that may be dropped) | `app/Support/Edge/`: enum-implements-interface, first-class callables, readonly promoted properties + readonly class, intersection types, `#[Attribute]` + reflection, `new` in initializer + `never` type, static closure + no-default `match`, named arguments, nullsafe chain, `@template`/`@extends` generics, trait with abstract method + static property, interface constant via implementor, a closure held in a property and called (`SlotFilter`), `__toString` run by interpolation (`SlotLabel`) |
| Laravel registries, Blade components, relations by name (wave 3) | `view('report.summary')` -> the template (`def-view-name`); `<x-status-badge>` class component and `<x-layouts.app>` anonymous component (`def-blade-component-tag`, `def-anonymous-component`); `load([... 'device' ...])` and `$order->parts` (`def-relation-name`, `def-relation-property`); `$this->call('atelier:export-report')` -> the command's `$signature` (`def-artisan-command-name`); `new PrivateChannel('orders')` -> `Broadcast::channel` (`def-broadcast-channel`); `Feature::active('rush-surcharge')` -> `Feature::define` (`def-pennant-flag`); `route('api.orders.show')` -> its handler through `routes/api.php` (`def-named-route-api`) |
| Guards no gate covers otherwise | `tests/Feature/SpecifierResolutionTest` (every module specifier written in the lane resolves: imports of every form, trait uses, qualified names in code, docblock types, Blade views compiled first), `tests/Feature/LaneFilesLoadTest` (every PHP file under `app/` `bootstrap/` `config/` `database/` `lang/` `routes/` loads, and every `app/Bench` component is called through each contract it implements), `tests/Feature/EdgeProbesTest` (each `app/Support/Edge` probe and the `Units` const/function pair is exercised), `tests/Feature/FilamentSurfacesTest` (the panel's discovered `RepairStats` widget and `InventoryReport` page render against the seed), `tests/Feature/SharedCommandNamesTest` (the shared command names run), `tests/Feature/LspCheckPlanTest` (`bench/lsp_check.php --plan` asks every language-server task at its symbol), `php bench/verify_tasks.php --lint` (each broken fixture must still refuse to parse) |

## Consumption (runner)

1. Check out the pinned SHA (see [`../README.md`](../README.md) for the `corpora.lock.json` contract).
2. `composer install` from the **committed** `composer.lock` (no unlock, no update).
3. No remote artifacts, no SSH private remotes, no secrets.

Local use:

```bash
composer install
cp .env.example .env   # if needed
php artisan key:generate
php artisan migrate --force
php artisan db:seed    # DatabaseSeeder — deterministic
php artisan test       # 125 tests, sqlite :memory:
```

Admin UI: `/admin` (Filament). Sample report path: `GET /report/{repairOrder:reference}` (see `ReportController`).

## Ground truth

| Artifact | Role |
| --- | --- |
| `bench/tasks.json` | 132 needle-based accuracy tasks (`from` → `expect` file/needle pairs): 9 ids carried from the common candidates of the python, typescript, javascript and rust lanes (issue #223: `def-closure-field`, `def-dunder-format`, `def-super-cooperative`, `def-string-key-exporter`, `resolution-diamond-mro`, `impl-abstract-report`, `refs-format-reference`, `resolution-calculate-through-binding`, `def-generic-pinned-method`; shared ids, in no one-lane count) + 30 of the 40 original (wave 3 of issue #223 retired ten, see Lane-local ids) + 29 for the cardinality/direction/import-precision/collision/multi-parent/breadth surfaces (issue #7) + 10 framework-magic string-keyed edges + 24 shared canonical ids carried by the other lanes + 3 document-symbol/call-hierarchy surfaces + 13 wave-2 ids (`def-module-const` through `parse-negative-unclosed-blade`; three of them, `resolution-trait-conflict-insteadof`, `dir-trait-user` and `parse-negative-unclosed-blade`, are php-only) + 14 wave-3 ids (`def-broadcast-channel` through `def-static-creating`, consecutive entries, all php-only). By surface: definition 70, resolution 14, references 12, import-precision 7, hover 6, implementation 6, call_hierarchy 4, direction 4, document_symbol 2, cardinality 2, multi-parent 2, parse-negative 2, diagnostics 1. The counting rule for every count the keys state is in the `notes` field |
| `bench/verify_tasks.php` | Self-check that every task needle still resolves to exactly one line |

```bash
php bench/verify_tasks.php          # resolve every file+needle pair (6 tasks read vendor/: vendor-scout-trait, vendor-sanctum-trait, def-cross-crate-trait, def-facade-static-call, def-static-creating, def-super-cooperative; run composer install first)
php bench/verify_tasks.php --lint   # php -l over app/ bench/ config/ database/ routes/, then each fixtures/broken-syntax/* must refuse to parse
```

The needle check has **no composer dependencies**, so it also runs on a machine that has never
installed the corpus dependency tree (the six tasks that read `vendor/` then report `file missing`
by design). The scorer treats them the same way: `def-cross-crate-trait` answers
`interface ShouldBroadcast` under `vendor/`, so without an install it is reported UNRESOLVED. `--lint` needs `vendor/` for one check: it compiles the broken Blade fixture with the
Blade compiler before asserting that `php -l` refuses the compiled PHP.

Task `file` paths are relative to this lane root (`php/`), not to the repository root.

**Regenerate discipline:** any edit under `app/`, `routes/`, `resources/views/`, seeders, or other
task-target paths must leave `php bench/verify_tasks.php` at **exit 0**. If needles move, update
`bench/tasks.json` in the same change (bench lane owns `bench/`; app lanes keep needles green).

Broken fixtures under `fixtures/broken-syntax/` are out of scope for "fix until green" — they are
negative cases on purpose.

## Lane-local ids (checklist D.2)

A lane-local id is one only this lane carries (rulings R10, R13). Each is sorted into one of three outcomes; `bench/matrix.json` lists which lanes carry each id.

- **Language- or framework-specific mechanism (38; 34 without the four route variants `lw-fullpage-route`, `int-folio-filename-binding`, `resolution-route-model-binding`, `def-named-route-api`).** Counts, in the three columns of ruling R20: (a) **56** one-lane ids in `bench/tasks.json` (63 before six common candidates were carried into sibling lanes and `vendor-shouldbroadcast-contract` took the shared id `def-cross-crate-trait`, see "After the cross-lane pass" and "Closing box B.1" below); (b) **38** of them on a construct unique to PHP or Laravel (common candidates and retired duplicates excluded; `def-attribute-class` and `refs-attribute-usage` included): 34 without the four route variants, which are shown separately (R14), so (b) reaches 30; (c) **28** of those also pass the R19 trace (a mechanism-blind resolver, receiver type then member by name, misses the expect line): `def-blade-model-method`, `def-livewire-computed`, `lw-sfc-computed`, `lw-wireclick-method`, `lw-form-object-magic`, `lw-embed-tag`, `int-volt-functional-prop`, `def-facade-static-call`, `def-policy-ability`, `def-query-scope`, `def-accessor-attribute`, `def-container-string-key`, `def-middleware-alias`, `def-config-key`, `def-lang-key`, `resolution-trait-conflict-insteadof`, `dir-trait-user`, `parse-negative-unclosed-blade`, `def-view-name`, `def-blade-component-tag`, `def-relation-name`, `def-artisan-command-name`, `def-broadcast-channel`, `def-pennant-flag`, `def-anonymous-component`, `def-relation-property`, `def-callable-string`, `def-trait-alias`. The other six of the 34: the close calls `imp-const-not-function` and `imp-function-not-const` (a grader may read them as a plain import lookup), `def-late-static-return` (python: a classmethod returning `cls()` typed `-> Self`) and `def-callable-array` (the same hook from the same kind of line as the shared `def-route-to-handler`); and `def-attribute-class` and `refs-attribute-usage`, where the R19 trace lands on the class itself but the ruling keeps the attribute construct PHP-only. **D.2: stays open after the cross-lane pass; the section "After the cross-lane pass" below gives the reason.** The ids of (b), each note naming its mechanism: `def-blade-model-method`, `def-livewire-computed`, `lw-sfc-computed`, `lw-wireclick-method`, `lw-form-object-magic`, `lw-embed-tag`, `int-volt-functional-prop`, `imp-const-not-function`, `imp-function-not-const`, `def-attribute-class`, `refs-attribute-usage`, `def-facade-static-call`, `def-policy-ability`, `def-query-scope`, `def-accessor-attribute`, `def-container-string-key`, `def-middleware-alias`, `def-config-key`, `def-lang-key`, `resolution-trait-conflict-insteadof`, `dir-trait-user`, `parse-negative-unclosed-blade`, `def-view-name`, `def-blade-component-tag`, `def-relation-name`, `def-artisan-command-name`, `def-broadcast-channel`, `def-pennant-flag`, `def-anonymous-component`, `def-relation-property`, `def-late-static-return`, `def-callable-array`, `def-callable-string`, `def-trait-alias`, and the four route variants above (section E.1), which count on their surface rows only.
- **Common candidates at the wave-3 merge (25; 6 are carried since, one took a shared id, 18 stay): the same question could be asked unchanged in a sibling lane; kept as they are, not counted as language-specific.** `refs-trait-usage` (rust, python), `hover-schedule-method`, `card-complete-hub` (every lane), `lw-di-in-mount`, `rel-hasonethrough`, `rel-hasmanythrough`, `rel-morphedbymany` (the scored question is a plain definition or references query: every lane), `lw-url-attribute`, `rel-ofmany-builder`, `int-pennant-flag` (a plain property or method is the answer line; the named mechanism sits only in the note or the body, ruling R18: every lane), `def-static-creating` (python: `cls` in a mixin classmethod binds the using class natively, so a close call under R19), `vendor-scout-trait`, `vendor-sanctum-trait`, `vendor-shouldbroadcast-contract`, now `def-cross-crate-trait` (a declaration in a dependency's source: every lane), `def-enum-implements` (python, rust), `def-first-class-callable` (typescript, javascript, python, go, rust), `def-readonly-promoted` (typescript, rust), `def-intersection-type` (typescript), `def-new-in-initializer` (typescript, javascript, python), `def-static-closure` (every lane), `def-named-args` (python), `def-nullsafe-chain` (typescript, javascript), `def-docblock-generic` (javascript, typescript), `impl-trait-abstract` (rust, python), `def-interface-const-via-impl` (rust, python).
- **Retired in wave 3: a renamed copy of a shared id this lane carries, or a duplicate of a question the lane already asks.** `impl-interface` (= `impl-invoice-calculator`), `def-global-function` (= `def-free-function`), `hover-global-function` (= `hover-free-function`), `def-class-const` (= `def-assoc-const`), `def-enum-case` (= `def-enum-variant`), `def-interface-through-binding` (= `def-trait-method-through-binding`), `def-global-const` (the from line of `lane-local-ref-prefix`), `card-magic-forward` (= `def-proxy-forwarded-method`), `lw-on-listener-edge` (= `refs-string-event-name`), `def-trait-method-scope` (= the lane's own `def-query-scope`, same answer line).

`def-nullsafe-chain` and `def-blade-model-method` both answer `Device::label`, from different mechanisms (a nullsafe chain in PHP; an expression in a Blade-compiled template), so neither duplicates the other.

### After the cross-lane pass (issue #223)

One rule for all six lanes (operator decision of 2026-11-30): a common candidate is carried into a sibling lane only where that lane's code already has the construct, under the same id, keyed from that lane's tree; no application code is written to create one. What follows is this lane's state after that pass.

- **Column (a)**, one-lane ids in `bench/tasks.json`: **56** (63 before the pass, 57 after it; the rename of `vendor-shouldbroadcast-contract` took one more, see "Closing box B.1"). Columns (b) and (c) are unchanged: no id of theirs was touched.
- **Carried out of this lane** (6, now shared ids, in no one-lane count): `card-complete-hub` (rust, typescript, javascript), `def-first-class-callable` (javascript, python), `def-new-in-initializer` (typescript, javascript), `def-nullsafe-chain` (typescript, javascript), `def-readonly-promoted` (rust, python), `refs-trait-usage` (rust, python, go).
- **Carried into this lane** (6, keyed from this tree): `def-string-key-exporter`, `def-super-cooperative`, `impl-abstract-report`, `refs-format-reference`, `resolution-calculate-through-binding`, `resolution-diamond-mro`.
- **One carried key is not scorable**: `resolution-calculate-through-binding` plans under no rule of `bench/score` (the scorer has no rule for a resolution key that states a candidate and a count without a kind; it marks the javascript original and the other keys of that id the same way). Every other key carried into this lane plans under the rule of its source-lane original.
- **Two ids of sibling lanes are NOT carried into this lane although it has the reads** (`refs-cached-property` of python, `refs-jsx-component-usage` of typescript): php has the reads, but its references rule counts a framework-magic read only as an optional site, so the key would be exact_count 0; no php form under php's counting rule. The reads are the Blade read of the Livewire `#[Computed]` method `lowStockParts` (resources/views/filament/pages/inventory-report.blade.php) and the Blade tag `<x-status-badge>` (resources/views/report/summary.blade.php); `def-livewire-computed` and `def-blade-component-tag` ask each of them in the definition direction.

**Common candidates that stay one-lane (18), each with the reason per sibling lane.** B2: the sibling's code lacks the construct though its language has it. B3: the sibling's language or framework lacks it. B4: the sibling asks it under a shared id. B5: the sibling asks the same question under its own one-lane id (no id is renamed in this pass). B6: a plain question (both the line asked from and the answer line are plain) that every sibling asks under shared ids. B2, B4, B5 and B6 keep box D.2 open; B3 does not. The class is the own-lines test ruled for this pass: a = the line asked from or the answer line is written in syntax or an API only this language or framework has, b = both lines are plain.

- `hover-schedule-method` (b). every sibling: B6. The string "Earliest free slot" is in no sibling lane (0 lines in five lanes, control matched), and no doc comment is written for a hover id (ruled for this pass). A hover on a declaration's doc comment is asked under the shared `hover-free-function`.
- `lw-di-in-mount` (b). every sibling: B6. A type name resolving to its declaration is asked under the shared `def-error-subclass` (and `def-container-binding` asks what the container hands out); injection into a Livewire `mount()` has no form outside Laravel.
- `rel-hasonethrough` (a). every sibling: B3. No sibling depends on Laravel; `hasOneThrough|hasManyThrough|morphedByMany|latestOfMany` = 0 lines. python's ORM relations (`relationship(back_populates=...)`, atelier_frameworks/orm.py:30) are asked by its own `resolution-sqlalchemy-foreign-key`.
- `rel-hasmanythrough` (a). every sibling: B3, as `rel-hasonethrough`.
- `rel-morphedbymany` (a). every sibling: B3, as `rel-hasonethrough`.
- `lw-url-attribute` (b). every sibling: B6. A hover on a declaration's doc comment is asked under the shared `hover-free-function`; the `#[Url]` attribute is Livewire's.
- `rel-ofmany-builder` (a). every sibling: B3, as `rel-hasonethrough`.
- `int-pennant-flag` (a). every sibling: B3. Pennant is a Laravel package; references of a string key are asked under the shared `refs-string-event-name`.
- `def-static-creating` (a). python: B2. A mixin classmethod calling through `cls` = 0 lines in the concerns packages (control matched). typescript, javascript: B2. A static method reads the class it was called on as `this`, so a mixin's static can call another static late-bound; none does (`this.constructor` = 0 lines; the one `new this(` in each lane, in benchSpot, builds the concrete class it is written in, and the other static methods name their class). go: B3. Go has no static method and no late-bound class reference. Instead such a hook is a package-level function called by name. rust: B2. A provided trait method can call `Self::f()`, an associated function that another trait or the implementing type supplies; none does (the lane's 73 `Self::name(...)` calls are `Self::new`, `Self::seeded` or `Self::bind_default`, and none sits in a file under concerns/ or contracts/, where the lane declares its traits).
- `vendor-scout-trait` (a). every sibling: B2. Every lane uses declarations of its dependencies, but none keys a line in a dependency's source: javascript and typescript verify without node_modules by lane rule, and the python, go and rust dependencies are not files of the lane tree.
- `vendor-sanctum-trait` (a). every sibling: B2, as `vendor-scout-trait`.
- `def-enum-implements` (a). python: B2. Seven Enum classes; three mix in `str`, none lists an interface of the lane. rust: B2. One trait impl on an enum, `impl fmt::Display for RepairStatus` (std's trait, crates/atelier-core/src/support/status.rs:65); none of a lane trait. typescript: B3. A TypeScript `enum` takes no `implements` clause and declares no methods (seven enums in the lane, one of them declared in two parts). Instead a labelled enumeration is a class with static instances, or an enum beside free functions. javascript: B3. JavaScript has no enum. Instead an enumeration is a frozen object of constants. go: B2. Go's enumeration is a named type with an `iota` constant block, and its methods can satisfy an interface; the lane has four (core/support/priority.go:14, core/support/status.go:10, atelier/contracts/metric.go:10, atelier/contracts/schedule.go:8), and none satisfies an interface of the lane (no lane interface declares `Label()` or `String()`; they satisfy the standard library's `fmt.Stringer`).
- `def-intersection-type` (a). typescript: B2. No function or method parameter typed by an intersection (0 lines, control matched); the lane asks an intersection alias under `def-type-alias-intersection`, another question. javascript: B2. JSDoc, the lane's type layer, can write `{A & B}`; no `@param` does (0 lines, control matched). python: B3. Python's type system has no intersection type. Instead a parameter that needs two protocols is typed by a named Protocol that inherits both (the lane has four Protocols, none of that kind). go: B2. Go can write an inline interface that embeds two interfaces as a parameter type (`interface{ A; B }`); no signature in the lane does (0 lines, control matched). rust: B5, same question under `def-route-axum-generic-handler` (crates/atelier-app/src/lib.rs:30 to crates/atelier-app/src/http/api.rs:100 `pub async fn export_rows<E: ExporterContract + Default>(`), the lane's one signature with a two-trait bound; differs: the intersection is a bound on a type parameter, and the use is a route registration that names the function with a turbofish, not a call.
- `def-static-closure` (a). every sibling: B3. No sibling language marks a closure as not binding its instance; a call of a returned closure would be a plain question.
- `def-named-args` (a). python: B2. Keyword-argument calls of a lane function with a written def = 0: the three hits in the lane packages are a TypeVar, a dataclass construction (`Command("report", slug=slug)`, the question `def-dataclass-field` asks) and a stdlib call. typescript, javascript: B3. No named arguments. Instead a function takes one options object and destructures it, and the call passes an object literal. go: B3. No named arguments and no parameter defaults. Instead a function takes an options struct or functional options. rust: B3. No named arguments and no parameter defaults. Instead a builder or a struct literal carries the named values.
- `def-docblock-generic` (b). javascript: B6. `@extends` / `@augments` = 0 lines; construction to class statement is the shared `def-error-subclass`; the lane's JSDoc generic is asked under `def-jsdoc-template`. typescript: B6. Generics are syntax here, not docblocks; same shared id. python: B6. Plain question: a construction resolving to the class statement, asked under the shared `def-error-subclass` (atelier_app/http/report.py:35 to atelier_core/errors.py:16). Generics are syntax in Python, not docblock tags. go: B6. Plain question: a use of a type resolving to its type statement, asked under the shared `def-error-subclass` (tests/errors_test.go:25 to core/failure/errors.go:18). Generics are syntax in Go. rust: B6. Plain question, asked under the shared `def-error-subclass` (crates/atelier-app/src/http/report.rs:36 to crates/atelier-core/src/errors.rs:11). Generics are syntax in Rust.
- `impl-trait-abstract` (a). rust: B5, same question under `def-async-trait-method` (crates/atelier-app/src/async_check.rs:10, a trait method, to its two impl methods; surface implementation); differs: that method is `async`. python: B2. `@abstractmethod` in the concerns and support packages = 1 line, in a contract (support/intake.py:55) whose implementations share one file and one def text, so no needle resolves to one line; no mixin declares an abstract method. typescript: B2. TypeScript can declare an abstract member in a mixin (an abstract class returned by a mixin function); the mixins in the lane's concerns directories declare none. Its abstract methods sit on five base classes that are extended, not mixed in (packages/bench/src/support/abstractExporter.ts:13, abstractMetric.ts:13, abstractNotifier.ts:13, abstractReport.ts:19, worker.ts:4). javascript: B3. JavaScript has no abstract member (`@abstract` = 0 lines). Instead a base method throws until a subclass overrides it (packages/bench/src/support/abstractReport.cjs:32), which is an ordinary method. go: B3. An embedded struct, Go's mixin, cannot require or call a method of the struct that embeds it. Instead a struct embeds an interface value and is handed an implementation (core/workshop/sender.go), which the lane asks under `impl-through-embedded-interface` and `def-embedded-interface-method`.
- `def-interface-const-via-impl` (a). rust: B2. A trait constant read through a named implementor (`<Type>::PREFIX`) = 0 lines; the two reads are `Self::PREFIX` inside the trait, which `resolution-assoc-const-override` asks. python: B2. `CACHE_TTL` on a class = 0 lines (the lane has a module constant, DEFAULT_CACHE_TTL_SECONDS). typescript: B2. An interface holds no value, but a `static readonly` member is inherited and can be read through a subclass; the lane reads each static through the class that declares it (packages/bench/src/support/abstractReport.ts:15 `AbstractReport.DEFAULT_DECIMALS`, the metrics' own `KEY`). javascript: B2. A `static` member is inherited and can be read through a subclass; the lane reads each static through the class that declares it (packages/bench/src/support/abstractReport.cjs:22 `AbstractReport.DEFAULT_DECIMALS`). go: B3. A Go interface declares methods only, and a type owns no constants. Instead a constant is a package-level name, read through its package.

**Candidates that are carried, and why the remaining sibling lanes do not carry them (6).** The buckets are the ones above.

- `refs-trait-usage` (carried by rust, python, go in the pass, and by typescript and javascript since box B.1 was closed). All six lanes ask it.
- `card-complete-hub` (carried by rust, typescript, javascript in the pass, and by python and go since box B.1 was closed). All six lanes ask it.
- `def-first-class-callable` (carried by javascript, python in the pass, and by rust, typescript and go since box B.1 was closed). All six lanes ask it.
- `def-readonly-promoted` (carried by rust, python in the pass, and by typescript and javascript since box B.1 was closed). The one lane without it (go) states its reason in the box B.1 list of its own README.
- `def-new-in-initializer` (carried by typescript, javascript in the pass, and by python since box B.1 was closed). Each lane without it (rust, go) states its reason in the box B.1 list of its own README.
- `def-nullsafe-chain` (carried by typescript, javascript). In three or more lanes, so each lane without it (python, go, rust) states its reason in the box B.1 list of its own README.

**Which sibling lanes were searched.** All 25 candidates this lane had at the wave-3 merge were judged for all five sibling lanes: typescript, javascript, python, go, rust. Each entry above names every sibling lane that does not carry the id, or says every sibling. Judged means: the lane was searched for the construct, or the verdict is a statement about its language, given with what the language uses instead.

**The same question under two ids** (same surface, the same kind of answer line; no id is renamed or re-keyed in this pass, and which name survives is left to a later ruling): `impl-trait-abstract` here and `def-async-trait-method` in rust; `def-callable-string` here and `def-method-expression` in go; `def-intersection-type` here and `def-route-axum-generic-handler` in rust; `def-blade-component-tag` here and `def-jsx-component` in typescript; `def-accessor-attribute` here and `def-getter-private-field` in javascript. Pairs this list named before are not in it, because one of the two ids is carried by two or more lanes, so the question is asked under a shared id: each B4 from the lane of the one-lane id, B5 from the lane of the shared id (the letters are read from the source lane, ruling 2174; no id is renamed): `def-accessor-attribute` here is asked in python under the shared `def-property`.

**Ids that three or more lanes carry and this lane does not (box B.1; before the cross-lane pass one id was open and mapped by the README (`def-async-function`)).** Each came into its third lane through the cross-lane pass or the sweep that followed it. A row that says the language lacks the construct is a statement about the language; the other rows say what this lane's code holds or lacks.

- `def-typed-dict-key`: PHP lacks the construct: no named record type is built by a literal. An object is built by `new`, `(object) [...]` gives an unnamed `stdClass`, and an array shape in a docblock is anonymous; naming one needs `@phpstan-type` or `@psalm-type`, tags of analysers this lane does not install and does not write. The lane declares no `Delivery`.
- `imp-relative-import`: PHP lacks the construct: a `use` statement always writes the full namespace path; PHP has no relative import.
- `def-name-mangling`: PHP lacks the construct: PHP has no class-private name: privacy is the `private` keyword on an ordinary property name (more than a hundred declarations in the lane), and a read is spelled `$this->name` like the read of any other property.
- `def-match-class-pattern`: PHP lacks the construct: a `match` arm is an expression compared with `===` (app/Enums/Priority.php matches enum cases and comparisons); PHP has no pattern that names a class, and a type is tested by `instanceof` in a condition.

**Types in doc comments.** A type written in a doc comment is a construct of a lane wherever the lane's source already writes that tag as a type; a row about it then describes the lane's code and cannot say the language lacks it. A tag the lane does not write, and that only a tool outside its lockfile reads, is not a construct of its language, and no lane adds such a tag or such a tool to carry an id.

Box B.1 for this lane: every id above is mapped, and `def-async-function`, which was open before the pass, is mapped under "Shared ids this lane does not carry" below.

**Closing box B.1** (issue #223, decision of 2026-12-02: for the open rows of this box a lane may write the construct with a real use and a test, take the shared id for its own id that asks the same question, or carry the id from another line). The three rows that were open here are closed, and a fourth id, which the list above used to map, is carried:

- `def-cross-crate-trait`: renamed from the lane's own `vendor-shouldbroadcast-contract`, key unchanged: an `implements` clause naming a contract that another package declares. The package is a dependency, so the answer sits under `vendor/`, and the scorer reports the task UNRESOLVED where the lane is not installed.
- `def-closure-field`: written. `SlotFilter` in app/Support/Edge/SlotFilter.php keeps a closure in a property and calls it as `($this->accepts)($slot)`.
- `def-dunder-format`: written. `SlotLabel::range` in app/Support/Edge/SlotLabel.php interpolates two labels, which runs their `__toString`. Both are exercised in tests/Feature/EdgeProbesTest.php.
- `def-generic-pinned-method`: carried from a line the lane already had, `(new CustomerRepository())->all()` in tests/Feature/Wave2SurfaceTest.php. `RepositoryContract` takes a `@template` parameter, and each of the eight repositories now pins it with `@implements RepositoryContract<int>`: `all()` returns integers in every one.

**Box D.2 after the pass: OPEN.** 56 ids are one-lane; the box can be ticked as written only when none of them is a question a sibling lane could ask unchanged, and the candidates listed above under B2, B4, B5 or B6 are such questions. Every candidate of this lane was judged for all five sibling lanes, so the list of reasons is complete.

## Indexer surfaces (checklist section E)

What the tools under test ship for PHP (ruling R2, `npm view @skylence-ai/skybox@0.9.0 readme`, column "Framework extractors", committed as `bench/TOOL-SURFACE.md`): Laravel routes, Eloquent, Guzzle, Inertia (PHP side), Blade.

### E.1 Route parsers

Laravel routes is the one route parser listed for PHP. It is scored by `def-route-to-handler` (shared: the `[ReportController::class, 'show']` action in `routes/web.php` -> `ReportController::show`) and by the lane-local `def-named-route-api` (`route('api.orders.show')` in `OrderLinks::apiUrl`, which `OrderController::storeNote` calls -> `OrderController::show`, through the `->name()` registration in `routes/api.php`), which also puts a task on `routes/api.php`. Two more lane-local tasks ask about a route registration in `routes/web.php`: `resolution-route-model-binding` (the `{repairOrder:reference}` binding) and `lw-fullpage-route` (a Livewire component as the route action). `def-middleware-alias` starts in the same file, on a route's `->middleware('record.visit')` call, but what it asks is which class the alias `record.visit` names, through the alias map in `bootstrap/app.php`: alias to middleware class, not route to handler. It does not score the route parser (ruling R16); it scores string-keyed lookup and is listed under E.3 below. Volt (`Volt::route`), Folio (file-based pages) and the Filament panel routes are not in the shipped list, so no route task is owed for them; the lane still scores those frameworks through `lw-fullpage-route`, `int-folio-filename-binding` and `int-volt-functional-prop`.

### E.2 ORM and the other listed extractors

| Listed | Scored by, or why not |
| --- | --- |
| Eloquent (ORM) | relations: `rel-hasonethrough`, `rel-hasmanythrough`, `rel-ofmany-builder`, `rel-morphedbymany`, `def-relation-name` (a relation named by a string in `load()`), `def-relation-property` (a relation read as a property through `__get`); local scope: `def-query-scope`; `Attribute` accessor: `def-accessor-attribute`; casts: `def-enum-method` (an enum attribute cast), `lane-local-money` and `refs-money-class` (the custom `Money` cast class) |
| Blade | expressions in templates: `def-blade-model-method`, `def-accessor-attribute`, `def-livewire-computed`; view name to template: `def-view-name`; components: `def-blade-component-tag` (class component), `def-anonymous-component` (anonymous component); Livewire and Volt inside Blade: `lw-embed-tag`, `lw-sfc-computed`, `lw-wireclick-method`, `lw-form-object-magic`, `int-volt-functional-prop`; Folio page templates: `int-folio-filename-binding`. A broken template, `parse-negative-unclosed-blade`, is a parse-negative task and scores no extractor |
| Guzzle | Deliberate gap: the lane's own code makes no outgoing HTTP call (no `Http::` client and no Guzzle client anywhere under `app/`, `routes/`, `config/` or `database/`); `guzzlehttp/guzzle` is in `composer.lock` only as a dependency of seven packages (`laravel/framework`, `laravel/socialite`, `laravel/slack-notification-channel`, `laravel/dusk`, `laravel/envoy`, `league/oauth1-client`, `pusher/pusher-php-server`), so there is no client call site to score. |
| Inertia (PHP side) | Deliberate gap: Inertia (PHP side) goes unscored because Inertia is not installed (`composer.lock` has no `inertiajs/inertia-laravel` package); the lane's UI is Blade, Livewire and Filament, so there is no Inertia response to score. |

### E.3 Known-hard resolution classes

| Class | Tasks |
| --- | --- |
| Dynamic dispatch | `def-proxy-forwarded-method`, `hover-proxy-forwarding` (`__call` forwarding to `Schedule`), `def-facade-static-call` (a facade's `__callStatic` to the manager), `def-relation-property` (Eloquent `__get`), `lw-form-object-magic` (Livewire Form object) |
| String-keyed lookup | `def-container-string-key`, `def-policy-ability`, `def-middleware-alias`, `def-config-key`, `def-lang-key`, `def-artisan-command-name`, `def-broadcast-channel`, `def-pennant-flag`, `def-named-route-api`, `def-view-name`, `def-relation-name`, `int-pennant-flag`, `refs-string-event-name` |
| Alias divergence | `def-import-alias`, `def-shadow-alias-billing`, `def-shadow-alias-reporting`, `resolution-shadow-type-billing`, `resolution-shadow-type-reporting`, `lane-local-formatter-billing`, `resolution-same-name-command-vs-job` |
| Re-export chain | `imp-barrel-no-fanout` (`app/Support/Canonical/Exports/barrel.php` aliases `Ledger` and declares nothing) |
| Generated code | Blade templates run only as the PHP Blade compiles them to: `def-blade-model-method`, `def-accessor-attribute`, `lw-sfc-computed`, `parse-negative-unclosed-blade` |
| Conditional compilation | PHP has none (no preprocessor and no build-time flags), so no task |

### E.4 Tasks skybox 0.9.0 gets wrong today

The indexer under test is skybox 0.9.0. The evidence is the [`score-tools` run 46581783836](https://github.com/Skybox-Code-Repository-Knowledge-Graph/atelier-bench-corpus/actions/runs/46581783836) on main e9b6c32 (conclusion success): `skybox-php/skybox-php.report.json` holds each verdict and reason below, `skybox-php/skybox-php.json` what skybox returned. Paths are relative to this lane directory. Each task below has the verdict FAIL in that run, and in each skybox answered with a wrong location:

| Task | Construct | The key answers | Skybox returned | The report's reason |
| --- | --- | --- | --- | --- |
| `def-query-scope` | the local query scope: `->open()` on a Builder resolves to `scopeOpen()` on the model through the scope prefix, and nothing named `open()` exists | `app/Models/RepairOrder.php:123` | no node of the model: `bench/lsp_check.php:373`, `public/js/filament/filament/app.js:1` and `public/js/filament/support/support.js:25` (listed twice: `ambiguous: 4 candidates`, 3 locations) | `target not returned: expected app/Models/RepairOrder.php:123, got bench/lsp_check.php:373 and 2 more` |
| `lw-fullpage-route` | the Livewire full-page route: the route action is a component class and its handler is `render()` | `app/Livewire/StatusBoard.php:55` | `app/Livewire/StatusBoard.php:19`, the class declaration, not the handler (`resolved to Class:app/Livewire/StatusBoard.php:StatusBoard`) | `target not returned: expected app/Livewire/StatusBoard.php:55, got app/Livewire/StatusBoard.php:19; a returned range covers the target line, but a declaration is matched by its exact line` |

Each key comes from the tree and was not changed for, or because of, the tool (C.7). These failures are a dated snapshot of that run: a later skybox release may pass them, and this section is then updated while the task stays.

### E.5 Language server

Pinned: **phpactor 2026.11.22.0**, the release phar (sha256 `1ae84e18348754a94ad28b14d3ec341aded0d2c082be61e155bc33fc42690659`). It answers `hover`, `document_symbol` and `implementation`. Neither installable server tried (phpactor 2026.11.22.0, intelephense 1.18.5 (npm)) answers `call_hierarchy`: both answer `textDocument/prepareCallHierarchy` with -32601 and neither advertises `callHierarchyProvider` in `initialize` (intelephense 1.18.5 advertises no `implementationProvider` either, and answers every implementation query with null). So the four `call_hierarchy` keys (`card-complete-hub`, `hierarchy-complete-chain`, `hierarchy-incoming-transition`, `hierarchy-cross-package`) have no server second opinion and rest on reading both bodies.

Install and run (no secret, nothing added to `composer.json`; the server indexes the lane's own `vendor/`):

```bash
composer install
curl -fsSL -o /tmp/phpactor.phar https://github.com/phpactor/phpactor/releases/download/2026.11.22.0/phpactor.phar
shasum -a 256 /tmp/phpactor.phar     # 1ae84e18348754a94ad28b14d3ec341aded0d2c082be61e155bc33fc42690659
php bench/lsp_check.php --server 'php /tmp/phpactor.phar language-server' --name phpactor --server-version 2026.11.22.0 --wait 45
# second server, appended to the same report:
(cd /tmp && npm pack intelephense@1.18.5 && tar xzf intelephense-1.18.5.tgz)
php bench/lsp_check.php --server 'node /tmp/package/lib/intelephense.js --stdio' --name intelephense --server-version 1.18.5 --wait 45 --append
php bench/lsp_check.php --plan       # no server: the request each task makes (tests/Feature/LspCheckPlanTest.php runs it)
```

The report is [`bench/lsp-check.md`](bench/lsp-check.md), one line per `hover`, `document_symbol`, `call_hierarchy` and `implementation` task (18). phpactor 2026.11.22.0: 14 agree, 4 have no answer (the `call_hierarchy` tasks), none disagrees. intelephense 1.18.5: 8 agree (the hover and document_symbol tasks), 10 have no answer. An earlier run disagreed on one key, `vendor-shouldbroadcast-contract` (now `def-cross-crate-trait`), which keyed the interface `ShouldBroadcast` (a definition answer) on the `implementation` surface; read against the tree the server was right, and the task now sits on the `definition` surface, so it is no longer asked here. No key was changed because of a server's reply.

## Deliberate differences from the other lanes

The shared set every lane carries is `GET /health`, `GET /report/{reference}`, `GET /api/orders`, `POST /api/orders/{key}/notes`, `GET /api/reports/{slug}`, the export-report and recalculate-inventory commands, and the recalculate-inventory job. This lane carries all of it. These differences are deliberate and stay:

- **Seed.** `DatabaseSeeder` is framework-native and does not use the shared seed numbers (customers, order totals). Nine tasks anchor needles there, so it is not reseeded.
- **Lane-only routes.** Order by reference (`GET /api/orders/{repairOrder:reference}`), `/board`, the two social-auth routes (`/auth/{provider}/redirect`, `/auth/{provider}/callback`) and the Volt route `/rush-counter`; Laravel's skeleton welcome page `GET /` (`routes/web.php:8`) and its `/up` health endpoint, which stays beside `/health`; the Folio pages `/about` and `/orders/{repairOrder:reference}` (`resources/views/pages/`); and the Filament panel under `/admin` (the customers, parts and repair-orders resources and the inventory-report page; `php artisan route:list` lists them), plus the routes the installed first-party packages register, which `route:list` lists too. Section E added no route module: Laravel routes is the only route parser listed for PHP, and its lane-local task (`def-named-route-api`) reuses the existing `GET /api/orders/{repairOrder:reference}` route, now named `api.orders.show`.
- **Commands.** The shared names `export-report` and `recalculate-inventory` are commands of their own (`routes/console.php`, `php artisan list` shows each as its own row); each hands its input to the lane's own spelling, and `tests/Feature/SharedCommandNamesTest.php` runs both. Lane-only commands: `atelier:export-report` and `atelier:recalculate-inventory` (the lane's original spellings of the shared pair, kept), `atelier:prune-delivered` (a prune command no other lane has) and Laravel's skeleton `inspire` (`routes/console.php:6`).
- **Route parameter names.** `GET /report/{repairOrder:reference}` is the shared `GET /report/{reference}`: Laravel names the parameter after the model it binds and looks it up by the `reference` column.
- **Notes bound by reference.** `POST /api/orders/{repairOrder:reference}/notes` binds the order by its `reference` key where the other lanes bind by id.
- **Report payload.** `GET /api/reports/{slug}` returns the report's own `generate()` array as `rows`, a title derived from `name()` and Laravel's standard 404 body, where the other lanes return a row list, a human title and `{error, key}`.

- **Shared ids this lane does not carry.** `def-async-function` (rust, typescript, javascript, python): PHP has no async function and no `await` (a Fiber is a runtime class, not a function modifier), so no lane-local id is an honest stand-in and the lane carries none.

Report slugs for `/api/reports/{slug}` and `atelier:export-report` are the kebab-cased class name without the `Report` suffix (`CashFlowReport` is `cash-flow`), resolved in `app/Support/ReportLookup.php`, not in `ReportRegistry`.

## License

MIT (Laravel skeleton lineage). Corpus content is clean-room for bench use.
