# Real repositories

Open-source repositories, each pinned to a commit, with tasks keyed by hand from its own tree (issue
#242; issue #271 adds Vue and Java, which no lane covers, and issue #278 a second repository for each: a
Spring application and a Vue application with Pinia and a generated route table). The six lanes were
written for this corpus, around known-hard resolution problems. These repositories were not, so a tool that
does well on a lane and badly here has a gap the lanes do not show.

| Name | Language | Repository | Commit | Licence (SPDX) | Licence file | Held out for skybox |
| --- | --- | --- | --- | --- | --- | --- |
| `express` | javascript | [expressjs/express](https://github.com/expressjs/express) | `a3714473feb3d2908add734d340e7755fd85e0a3` | MIT | `LICENSE` | no |
| `gin` | go | [gin-gonic/gin](https://github.com/gin-gonic/gin) | `dcaa4296d111981ffb31ac3eba90bb63e1eb5ab9` | MIT | `LICENSE` | no |
| `django` | python | [django/django](https://github.com/django/django) | `1a001208b0b9d79b15b27ca04d94f31f3d55d5ea` | BSD-3-Clause | `LICENSE` | no |
| `laravel` | php | [laravel/framework](https://github.com/laravel/framework) | `a659f095965b7afc2608217f16d7cd213169a24f` | MIT | `LICENSE.md` | no |
| `nest` | typescript | [nestjs/nest](https://github.com/nestjs/nest) | `61b035108adfd216ac9e23c3a6689fa867b30aa6` | MIT | `LICENSE` | no |
| `actix-web` | rust | [actix/actix-web](https://github.com/actix/actix-web) | `1ab8d6ac32c7001f65da9f6ce7aea0a86c16b653` | MIT OR Apache-2.0 | `LICENSE-MIT`, `LICENSE-APACHE` | no |
| `laravel-rust-demo` | rust | [jonasvanderhaegen/laravel-rust-demo-app-with-spatie-crates](https://github.com/jonasvanderhaegen/laravel-rust-demo-app-with-spatie-crates) | `038046628667b8173a3fe71f1c0f2581ab76adb0` | MIT | `LICENSE.md` | no |
| `koel` | vue | [koel/koel](https://github.com/koel/koel) | `1cd9caa89911ddf6d781d5bed38111158c590b45` | MIT | `LICENSE.md` | up to 0.10.0 |
| `mybatis` | java | [mybatis/mybatis-3](https://github.com/mybatis/mybatis-3) | `73a0c5d4d403efe0875c824a18717037966309ad` | Apache-2.0 | `LICENSE` | up to 0.10.0 |
| `petclinic` | java | [spring-projects/spring-petclinic](https://github.com/spring-projects/spring-petclinic) | `3be767b4d6ebde5e331302c546d31a3e6884737c` | Apache-2.0 | `LICENSE.txt` | up to 0.12.0 |
| `soybean-admin` | vue | [soybeanjs/soybean-admin](https://github.com/soybeanjs/soybean-admin) | `af8c2d7a8474920a502bfd9a4aa481fb98790b61` | MIT | `LICENSE` | up to 0.12.0 |

`repos.json` holds the same table for the scripts. No source of these repositories is kept here: a
task file quotes the lines its needles need, and nothing more.

## What this set is not

- **Not a test of size.** Scale is measured in issue #244.
- **Not held out for skybox, unless the table says so.** `held_out_for_skybox` in `repos.json` states it per
  repository, and the job prints the label from there. It is `false` for the seven of issue #242. From the
  decision on that issue: "Every repository on the list was already indexed in an earlier skybox query-quality audit. skybox scores here are reported with that label. The stock language servers and codebase-memory-mcp are unaffected. Questions where skybox must be measured blind belong to #241."
- **Held out only up to a version.** Where the table names a version, there is no record of the repository's
  use in developing skybox up to that one, on the day `repos.json` gives as `checked`. From publication on the
  tasks are public, so a later version is not measured blind here. `held-out.mjs` compares the version a job
  scores with the one in the table.
- **Not a seventh lane.** The files are not in `bench/matrix.json`, and the lane checklist does not grade them.
  They have a profile and grade words of their own, in [`GRADING.md`](GRADING.md).

## Layout

| Path | What it is |
| --- | --- |
| `repos.json` | Name, language, URL, commit, licence and licence files of each repository |
| `<name>/bench/tasks.json` | The tasks, in the lanes' format. `notes` states the counting rules that file uses |
| `<name>/bench/coverage.json` | Which constructs of the language the tasks ask about |
| `constructs.json` | The constructs of a language that its sets should reach, from its documentation. Vue and Java so far |
| `GRADING.md` | How the sets of a language are graded |
| `KNOWN-LIMITS.md` | How named tasks fare with a language server. A grader does not open it before posting the grade |
| `fetch.mjs` | Fetches one repository at its commit and lays its task file over it |
| `check.mjs` | Checks every task file against its repository, and the coverage file where there is one |
| `reader-copy.mjs` | Makes the copy of a set that the second reader of a grade answers |
| `held-out.mjs` | Says whether a skybox version is measured blind on a repository |
| `test/` | Tests of the scripts, on a small git repository made on the spot. No network |

## Score a tool

```
node bench/real/fetch.mjs --name express --out /tmp/express
node bench/adapters/name-only/run.mjs --root /tmp/express --out express.answers.json
node bench/score/score.mjs --root /tmp/express --answers express.answers.json
```

`fetch.mjs` makes a lane-shaped directory, which every adapter and the scorer take as `--root`. It
refuses an `--out` that is not empty, and a repository that has a `bench/tasks.json` of its own. The
repository's dependencies are not installed. No key needs them: every answer lies in the repository.
What a language server is given all the same is stated [below](#the-language-servers).

The adapters and the scorer read the copy of the key inside that directory. After editing a key, fetch
again, or they ask and score the old one.

## Results

Each repository has its own column. A column is never added to another repository's or to a lane's,
and the exact and recall-only lines inside it stay apart, as in every score report. A skybox column
says whether the repository was held out for the version it scores.

The `real` job of the `score-tools` workflow (manual runs and the weekly schedule) runs `check.mjs`,
then scores skybox, codebase-memory-mcp, the name-only baseline and the stock language server of the
repository's language, where [the table below](#the-language-servers) has one, on each repository. Every
tool and repository has its own summary and its own artifact; those of the language servers are called
`real-lsp-stock-<name>`.

The `skybox-place` job of the same workflow asks skybox once more, by the place of each use
([`place`](../adapters/README.md#the-place-protocol)), and calls its artifacts `real-skybox-place-<name>`. It
skips a skybox version that has no tool for it and says so in its summary. 0.12.0 is the first that
has one, so a run by place is held out only on a repository whose version in the table is 0.12.0 or later.

### The language servers

Server, version, configuration and protocol are those of the lane jobs
([`position`](../adapters/README.md#the-position-protocol)). Both jobs install the server with
[`language-server`](../../.github/actions/language-server/action.yml), so its version cannot differ
between them.

A server gets the dependencies the repository's own lock file pins, installed without install scripts.
Where there is no lock file nothing is installed, since that would fetch other versions from one day to
the next. The job stops when an install has changed a tracked file. No lane covers Vue or Java, so the
servers of `koel`, `soybean-admin`, `mybatis` and `petclinic` run in this job alone.

| Repository | Server | Installed for it | Job |
| --- | --- | --- | --- |
| `express` | typescript-language-server | No lock file: no dependencies. It has no TypeScript either, and the server brings none, so it gets the javascript lane's, 5.7.3 | 1 min |
| `gin` | gopls | `go mod download` (`go.sum`), with Go 1.25.0, which its `go.mod` asks for | 2 min |
| `django` | pyright | No lock file: nothing | 2 min |
| `laravel` | phpactor | No lock file: nothing | 2 min |
| `nest` | typescript-language-server | `npm ci --legacy-peer-deps --ignore-scripts` (`package-lock.json`), the command its `CONTRIBUTING.md` gives, with its own TypeScript 5.9.3. The projects under `sample/` have their own manifests and are not installed | 5 min |
| `actix-web` | rust-analyzer | `cargo fetch --locked` (`Cargo.lock`), Rust 1.96.0 | 2 min |
| `laravel-rust-demo` | rust-analyzer | `cargo fetch --locked` (`Cargo.lock`), Rust 1.100.1, which its `rust-toolchain.toml` names. The server is still the 1.96.0 one | 2 min |
| `koel` | vue-language-server, [with typescript-language-server](../adapters/README.md#two-servers-for-vue) | `pnpm install --frozen-lockfile --ignore-scripts` (`pnpm-lock.yaml`), with the pnpm its `package.json` names and its own TypeScript 5.8.3. The front end only: no Composer packages | 3 min |
| `mybatis` | jdtls | Nothing by the job. The server imports `pom.xml` itself and downloads what that needs, on Java 25, which the server requires and the repository's own CI uses. It works on the adapter's copy, so the check for changed files above says nothing about it | 2 min |
| `petclinic` | jdtls | Nothing by the job. The server imports `build.gradle`, not `pom.xml` (below), on Java 25 and on the adapter's copy, as for `mybatis` | 2 min |
| `soybean-admin` | vue-language-server, [with typescript-language-server](../adapters/README.md#two-servers-for-vue) | `pnpm install --frozen-lockfile --ignore-scripts` (`pnpm-lock.yaml`) for the whole workspace, with the pnpm its `package.json` names. Its `.npmrc` names the registry `registry.npmmirror.com`. Its own TypeScript is a fork (below), `typescript-native-bridge` 6.0.3-bridge.19.tsgo.7.0.2 | 2 min |

- **What jdtls downloads for mybatis.** 191 jars in December 2026, all from Maven Central: the dependencies of
  `pom.xml`, and the build plugins the import resolves with theirs. The server is asked once it has sent
  `ServiceReady`, which it does when the import has ended, well or not. Two failures make every question an
  `error`: the server says `Error` (its start failed), or `ProjectStatus` `WARNING` (a project or its build
  file has an error marker when the import ends). An import that fails without such a marker is only in the
  server's own log and would not be seen here: the questions would be asked without the project.
- **petclinic is imported through Gradle.** It has a `pom.xml` and a `build.gradle`. jdtls tries its Gradle
  importer before its Maven one and stops at the first that takes the directory, and no setting here changes
  that. It downloads Gradle 9.9.3, which the wrapper names, from `services.gradle.org`, and from Maven
  Central and `plugins.gradle.org` 258 jars and 164 more with sources (December 2026). There is no lock file:
  the versions are those `build.gradle` and the Spring Boot release it names state. The import had ended
  before the first question: the server's log has the workspace initialized first, then `ProjectStatus` `OK`
  and `ServiceReady`. With Gradle switched off it imports `pom.xml`, and every verdict is the same.
- **The TypeScript of soybean-admin is a fork.** Its workspace puts `typescript-native-bridge` in the place of
  `typescript`: the interface of 6.0.3 with the type checker of TypeScript 7. With Microsoft's 6.0.3 instead
  every verdict is the same.
- **What soybean-admin's install leaves out without scripts.** Git hooks, which its `prepare` script sets up,
  and nothing else: its workspace file forbids the scripts of its dependencies in any install. The route
  table and the component types that its build plugins write are committed. With scripts every answer is
  byte-identical.
- **The missing dependencies change no verdict.** express, django and laravel were also asked with their
  dependencies installed, at the versions of that day (December 2026).
- **rust-analyzer loads the default features**, and runs build scripts and procedural macros, which
  `cargo fetch` does not.
- **typescript-language-server fetches type packages by itself** (`@types/node` for express), from the
  npm registry and at no version stated here.
- **Known limits.** How named tasks fare with a server is in [`KNOWN-LIMITS.md`](KNOWN-LIMITS.md), which
  whoever grades a set leaves closed until the grade is posted.
- **typescript-language-server may use 12 GB of memory.** Its own default runs out on nest once all 1,904
  files are open, and without the setting all 39 answers are `error`.
- **The servers were ready when asked.** The warm-up waits for 10 seconds of silence. With 90 seconds the
  answers of the first seven and of `soybean-admin` were byte-identical. `koel`, `mybatis` and `petclinic`
  were not asked that way: there no answer differed between the two passes.

## The keys

- The tree at the pinned commit is the only source of a key: files read, and text searched for whole
  words with every hit read. No code-navigation tool and no language server found or confirmed one.
- A reference count is complete for the files the `notes` name. The note of the task, or the pull
  request that added it, gives the search.
- Tests, examples, generated and vendored files: each `notes` says which of them count.

```
node bench/real/check.mjs                  # fetches all of them
node bench/real/check.mjs --trees /tmp/real # the same, and keeps the trees there for the next time
node bench/real/check.mjs --name express
node bench/real/check.mjs --name express --root /tmp/express
```

The key it reads is always `bench/real/<name>/bench/tasks.json`. `--root` gives the tree only, never the
copy of the key inside it, and is refused when it is not a git checkout at the pinned commit or when a
tracked file in it was changed.

For each file it checks that:

- every needle is on one line, and a repeated site on as many lines as it states;
- ids are unique, no tool is named, and every surface issue #242 names is asked about;
- every task can be scored: the answer built from the key passes, and an empty, partial or moved answer
  fails;
- an answer with one line too many fails, where the key states the whole answer. call_hierarchy and
  hover keys state a part of it: in a call_hierarchy answer an extra line fails only when
  `must_not_include` excludes it, and extra text in a hover answer cannot fail;
- no answer of a definition, resolution, references or call_hierarchy task is the line the question is
  asked from;
- a hover text has at least 20 characters, not counting spaces around it, stands in a source file of
  the repository, and is not on the line the question is asked from;
- everything in `must_not_include` stands in a source file of the repository, or is in a path;
- the coverage file, where the set has one, agrees with the key and with the list of its language
  ([`GRADING.md`](GRADING.md#the-coverage-file)).

For each language it checks that its sets cover the list together, and without `--name` that the directories here
and `repos.json` name the same sets. It prints the figures `GRADING.md` asks for: the largest share of the
tasks that one directory and one file have, and how many tasks exclude a look-alike.

The job `real-keys` of the `real` workflow checks all sets on every pull request that changes `bench/real`,
`bench/score` or the workflow, and passes at once on the others. It is the one to make a required check.
