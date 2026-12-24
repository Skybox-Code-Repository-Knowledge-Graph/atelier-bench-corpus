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
