# Known limits of the language servers

How named tasks of the real sets fare with a server. Which servers are asked, and what is installed for them,
is in [`README.md`](README.md#the-language-servers). Whoever grades a set does not open this file before the
grade is posted (box 4.3 of [`GRADING.md`](GRADING.md)).

- **express, django and laravel asked with their dependencies installed.** Every answer was the same but
  one: a django callee list gained a line inside `asgiref`, and still passed.
- **rust-analyzer loads the default features.** Code behind any other feature is not analysed: `refs-normalize-path-function`
  in actix-web asks about a module of `experimental-introspection` and gets no answer.
- **typescript-language-server fetches type packages by itself.** `def-view-resolve-variable` fails for the place in
  `@types/node` that the server returns beside the right one, so its verdict hangs on that download.
- **Known limit: a place in a dependency counts against an exact answer**, as in the lanes. With the
  dependencies installed a server may return true implementations from them. `impl-render` in gin fails
  for one type in `gin-contrib/sse`, `impl-http-middleware` in laravel-rust-demo for 23 places in the
  framework's crates. A tool that is given the repository alone never sees those.
- **Known limit: rust-analyzer returns lines that say `Self`.** The notes of both Rust task files do not count
  them, since a site names the asked symbol. Five reference tasks fail for that alone:
  `refs-app-init-service-state` and `refs-app-routing` in actix-web, `refs-avatar-error`,
  `refs-post-abilities` and `refs-post-summary` in laravel-rust-demo.
- **Known limit: jdtls counts a call of an override as a reference to the interface method**, and leaves
  anonymous classes out of an implementation list. That is `refs-executor-create-cache-key` and
  `impl-sql-session` in mybatis. It also returns nothing for the method reference
  `configuration::isNullableOnForEach`.
- **Known limit: names a Vue application registers by string.** koel declares no types for its global
  components and directives, and the server returns nothing for `Icon` and `v-koel-tooltip`. Calls through a
  template ref are missing from its call hierarchy (`callers-of-exposed-method`,
  `calls-from-apply-selection`).
- **petclinic's failures are strings.** One view name (`def-view-name-owners-list`) and five routes
  (`def-route-in-annotation`, `def-route-get-not-post`, `def-route-with-class-prefix`, `def-route-with-value`,
  `def-route-in-redirect`), for which jdtls returns nothing. The entity name inside a query string
  (`def-entity-in-query-string`) it does resolve.
- **Known limit: a value handed out by a returned object.** Pinia's setup stores and soybean-admin's hooks
  declare a value and return it in an object. From a use, the server goes to the line of that object, and to
  the declaration as well only when the value is a function that is called. From the declaration, it finds the
  uses up to that line and none in other files. Three definition tasks (`def-store-getter`,
  `def-store-state-from-hook`, `def-store-state-under-another-name`), four references tasks
  (`refs-store-state`, `refs-store-action`, `refs-injected-context-value`,
  `refs-function-called-in-templates`) and three call hierarchies (`callers-of-clear-tabs`,
  `callers-of-reset-route-cache`, `calls-from-login`) fail for that.
- **Known limit: the rest of soybean-admin.** Strings are not resolved: i18n keys, a route name, a view
  (`def-i18n-key`, `refs-i18n-key`, `def-route-by-name`, `def-route-view`). A listener in a template leads to
  itself and is missing from the references of its event (`def-event-kebab-case`, `refs-emitted-event`), the
  uses of a prop inside its own component are missing (`refs-prop-kebab-case`), and a slot leads to its type
  and not to its `<slot>` (`def-slot-typed-by-define-slots`). An implementation list holds values of the
  interface's type beside the interfaces that extend it, and leaves out the one in another package of the
  workspace (`impl-service-config`, `impl-request-instance`).
- **soybean-admin's TypeScript fails five questions once.** The fork answers `def-store-action-destructured`,
  `def-store-used-by-store`, `def-store-imported-function`, `def-injected-context-function` and
  `resolution-same-action-in-three-stores` with an internal error in the first pass, also after 90 seconds of
  silence, and with their places from then on. The second pass is the one that counts. Microsoft's 6.0.3 has no
  such error, and lays two hover texts out differently.
