# Results: skybox 0.12.1

Made by [`make.mjs`](make.mjs) from [run 51649269797](https://github.com/Skybox-Code-Repository-Knowledge-Graph/atelier-bench-corpus/actions/runs/51649269797) of the `score-tools` workflow, on corpus commit [`453fe52`](https://github.com/Skybox-Code-Repository-Knowledge-Graph/atelier-bench-corpus/tree/453fe5201c2fdfbd0e30646951421baff2af230a). `node bench/results/make.mjs --page bench/results/0.12.1.json` makes it again. Do not edit it by hand.

## What was asked

Tools that answer questions about source code were asked questions whose answers had been worked out by hand, such as: *line 40 of this file uses `total`; where is that `total` declared?* A name is often declared in many places, and one of them is right. The questions come in sets: six **lanes**, small applications written for this corpus around cases that are hard to resolve, and pinned **open-source repositories**.

| Column | What it is given | What it is |
| --- | --- | --- |
| skybox, by name | the name alone, for a declaration; the file and line too, for every other question | the tool this page is about |
| skybox, by place | the file, the line and the name; asked for declarations only | the same version through its `definition` tool |
| codebase-memory-mcp | the name alone | another code-graph tool |
| name matcher | the name alone | the floor: a text matcher that returns every line declaring the name |
| language server | the file, the line and the column | the reference: the server an editor runs for the language. It alone is given installed packages |

**By name and by place are two different questions.** A tool that is told only the name cannot know which of ten declarations is meant. So the tables below keep the two apart. By place, skybox may answer that it cannot decide and list candidates; that counts as *nothing*.

| What came back | Meaning |
| --- | --- |
| right | what the key asks for, and nothing it does not allow |
| right among others | the right place is there, with more than the key allows: the reader still has to choose |
| some of them | for a question whose answer is a list: part of the list |
| other place only | something came back, and the answer is not in it (a result without a file and line included) |
| nothing | an empty answer |
| not asked | the tool has no way to be asked this, or its adapter does not ask it |

Only *right* counts as passed. The exact definitions are in [the scorer's README](../score/README.md#outcomes). **Every number counts questions of one set.** Sets differ in language, size and difficulty, so nothing here is added up over sets, and neither should a quote from it be.

## Where is it declared?

The same questions in all four tables: surfaces `definition`, `resolution` and `import-precision`, rule class exact.

### Told the name only

**The lanes**

| Set | Questions | skybox, by name: right | among others | codebase-memory-mcp: right | among others | name matcher: right | among others |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| php | 89 | 36 | 18 | 20 | 23 | 38 | 16 |
| rust | 82 | 24 | 27 | 31 | 24 | 36 | 26 |
| typescript | 104 | 41 | 19 | 40 | 18 | 47 | 33 |
| javascript | 96 | 33 | 23 | 25 | 26 | 39 | 24 |
| python | 94 | 30 | 15 | 31 | 15 | 32 | 18 |
| go | 79 | 32 | 23 | 33 | 22 | 34 | 28 |

**The open-source repositories**

| Set | Questions | skybox, by name: right | among others | codebase-memory-mcp: right | among others | name matcher: right | among others |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| express | 18 | 7 | 4 | 6 | 1 | 4 | 3 |
| gin | 18 | 6 | 11 | 6 | 6 | 6 | 12 |
| django | 19 | 5 | 11 | 6 | 11 | 6 | 12 |
| laravel | 16 | 2 | 10 | 2 | 10 | 2 | 11 |
| nest | 18 | 6 | 7 | 6 | 9 | 7 | 10 |
| actix-web | 20 | 6 | 12 | 7 | 12 | 7 | 12 |
| laravel-rust-demo | 23 | 11 | 12 | 7 | 16 | 9 | 14 |
| koel | 53 | 5 | 7 | 9 | 9 | 11 | 9 |
| mybatis | 63 | 7 | 21 | 8 | 17 | 10 | 41 |
| petclinic | 16 | 8 | 2 | 5 | 2 | 8 | 2 |
| soybean-admin | 17 | 5 | 1 | 2 | 5 | 5 | 3 |

### Told the place

**The lanes**

| Set | Questions | skybox, by place: right | among others | language server: right | among others |
| --- | ---: | ---: | ---: | ---: | ---: |
| php | 89 | 18 | 0 | 40 | 0 |
| rust | 82 | 24 | 0 | 61 | 3 |
| typescript | 104 | 18 | 1 | 82 | 6 |
| javascript | 96 | 22 | 0 | 60 | 9 |
| python | 94 | 14 | 1 | 49 | 3 |
| go | 79 | 17 | 0 | 65 | 0 |

**The open-source repositories**

| Set | Questions | skybox, by place: right | among others | language server: right | among others |
| --- | ---: | ---: | ---: | ---: | ---: |
| express | 18 | 1 | 0 | 7 | 1 |
| gin | 18 | 13 | 0 | 18 | 0 |
| django | 19 | 3 | 0 | 13 | 0 |
| laravel | 16 | 5 | 0 | 9 | 0 |
| nest | 18 | 10 | 0 | 16 | 1 |
| actix-web | 20 | 9 | 0 | 20 | 0 |
| laravel-rust-demo | 23 | 8 | 0 | 23 | 0 |
| koel | 53 | 4 | 0 | 33 | 1 |
| mybatis | 63 | 2 | 0 | 54 | 0 |
| petclinic | 16 | 5 | 0 | 10 | 0 |
| soybean-admin | 17 | 0 | 0 | 9 | 0 |

### Every answer of skybox

By name:

**The lanes**

| Set | right | right among others | some of them | other place only | nothing | not asked | error |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| php | 36 | 18 | 0 | 10 | 19 | 6 | 0 |
| rust | 24 | 27 | 0 | 10 | 8 | 13 | 0 |
| typescript | 41 | 19 | 0 | 3 | 31 | 10 | 0 |
| javascript | 33 | 23 | 0 | 6 | 21 | 13 | 0 |
| python | 30 | 15 | 0 | 10 | 14 | 25 | 0 |
| go | 32 | 23 | 0 | 3 | 12 | 9 | 0 |

**The open-source repositories**

| Set | right | right among others | some of them | other place only | nothing | not asked | error |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| express | 7 | 4 | 0 | 3 | 4 | 0 | 0 |
| gin | 6 | 11 | 0 | 0 | 1 | 0 | 0 |
| django | 5 | 11 | 0 | 1 | 2 | 0 | 0 |
| laravel | 2 | 10 | 0 | 3 | 1 | 0 | 0 |
| nest | 6 | 7 | 0 | 5 | 0 | 0 | 0 |
| actix-web | 6 | 12 | 0 | 2 | 0 | 0 | 0 |
| laravel-rust-demo | 11 | 12 | 0 | 0 | 0 | 0 | 0 |
| koel | 5 | 7 | 0 | 12 | 28 | 1 | 0 |
| mybatis | 7 | 21 | 0 | 16 | 19 | 0 | 0 |
| petclinic | 8 | 2 | 0 | 0 | 0 | 6 | 0 |
| soybean-admin | 5 | 1 | 0 | 2 | 9 | 0 | 0 |

By place:

**The lanes**

| Set | right | right among others | some of them | other place only | nothing | not asked | error |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| php | 18 | 0 | 0 | 3 | 66 | 2 | 0 |
| rust | 24 | 0 | 0 | 9 | 45 | 4 | 0 |
| typescript | 18 | 1 | 1 | 3 | 80 | 1 | 0 |
| javascript | 22 | 0 | 0 | 3 | 68 | 3 | 0 |
| python | 14 | 1 | 0 | 3 | 55 | 21 | 0 |
| go | 17 | 0 | 0 | 5 | 56 | 1 | 0 |

**The open-source repositories**

| Set | right | right among others | some of them | other place only | nothing | not asked | error |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| express | 1 | 0 | 0 | 0 | 17 | 0 | 0 |
| gin | 13 | 0 | 0 | 0 | 5 | 0 | 0 |
| django | 3 | 0 | 0 | 0 | 16 | 0 | 0 |
| laravel | 5 | 0 | 0 | 1 | 10 | 0 | 0 |
| nest | 10 | 0 | 0 | 1 | 7 | 0 | 0 |
| actix-web | 9 | 0 | 0 | 0 | 11 | 0 | 0 |
| laravel-rust-demo | 8 | 0 | 0 | 0 | 15 | 0 | 0 |
| koel | 4 | 0 | 0 | 0 | 49 | 0 | 0 |
| mybatis | 2 | 0 | 0 | 2 | 59 | 0 | 0 |
| petclinic | 5 | 0 | 0 | 0 | 11 | 0 | 0 |
| soybean-admin | 0 | 0 | 0 | 0 | 17 | 0 | 0 |

## Where one is right and the other is not

The same declaration questions, one by one: how many the first is right on and the second is not. A question that one of the two was not asked counts as not right for it.

### skybox by name

The server is told the place here and skybox is not.

**The lanes**

| Set | skybox, not matcher | matcher, not skybox | skybox, not server | server, not skybox |
| --- | ---: | ---: | ---: | ---: |
| php | 0 | 2 | 12 | 16 |
| rust | 0 | 12 | 1 | 38 |
| typescript | 8 | 14 | 3 | 44 |
| javascript | 1 | 7 | 10 | 37 |
| python | 3 | 5 | 1 | 20 |
| go | 3 | 5 | 0 | 33 |

**The open-source repositories**

| Set | skybox, not matcher | matcher, not skybox | skybox, not server | server, not skybox |
| --- | ---: | ---: | ---: | ---: |
| express | 4 | 1 | 3 | 3 |
| gin | 1 | 1 | 0 | 12 |
| django | 0 | 1 | 2 | 10 |
| laravel | 0 | 0 | 1 | 8 |
| nest | 0 | 1 | 1 | 11 |
| actix-web | 0 | 1 | 0 | 14 |
| laravel-rust-demo | 2 | 0 | 0 | 12 |
| koel | 0 | 6 | 0 | 28 |
| mybatis | 1 | 4 | 4 | 51 |
| petclinic | 0 | 0 | 0 | 2 |
| soybean-admin | 1 | 1 | 0 | 4 |

### skybox by place

The matcher is told the name only here and skybox the place.

**The lanes**

| Set | skybox, not matcher | matcher, not skybox | skybox, not server | server, not skybox |
| --- | ---: | ---: | ---: | ---: |
| php | 6 | 26 | 1 | 23 |
| rust | 4 | 16 | 0 | 37 |
| typescript | 6 | 35 | 2 | 66 |
| javascript | 8 | 25 | 4 | 42 |
| python | 6 | 24 | 0 | 35 |
| go | 10 | 27 | 0 | 48 |

**The open-source repositories**

| Set | skybox, not matcher | matcher, not skybox | skybox, not server | server, not skybox |
| --- | ---: | ---: | ---: | ---: |
| express | 0 | 3 | 0 | 6 |
| gin | 9 | 2 | 0 | 5 |
| django | 2 | 5 | 0 | 10 |
| laravel | 4 | 1 | 0 | 4 |
| nest | 5 | 2 | 0 | 6 |
| actix-web | 4 | 2 | 0 | 11 |
| laravel-rust-demo | 4 | 5 | 0 | 15 |
| koel | 1 | 8 | 0 | 29 |
| mybatis | 2 | 10 | 0 | 52 |
| petclinic | 1 | 4 | 0 | 5 |
| soybean-admin | 0 | 5 | 0 | 9 |

## Who uses it, what implements it, who calls it, what does it say?

Asked of skybox and the language server, both told the place. The other tools are not asked these. *References* and *implementations* want the whole list and nothing else (rule class exact). *Calls* and *hover* are recall-only: they pass when what the key lists is there, whatever else came back, so a pass there means less.

Each cell: **skybox right / server right / questions**. A `-` stands for a tool that cannot be asked.

**The lanes**

| Set | References | Implementations | Calls | Hover |
| --- | ---: | ---: | ---: | ---: |
| php | 4 / 5 / 12 | 5 / 5 / 5 | 4 / - / 4 | 5 / 6 / 6 |
| rust | 3 / 9 / 14 | 0 / 5 / 5 | 2 / 4 / 4 | 3 / 4 / 4 |
| typescript | 3 / 11 / 12 | 1 / 2 / 6 | 2 / 3 / 4 | 0 / 4 / 4 |
| javascript | 3 / 6 / 10 | 0 / 0 / 6 | 2 / 2 / 4 | 0 / 6 / 6 |
| python | 3 / 10 / 13 | 3 / - / 6 | 4 / 4 / 4 | 0 / 4 / 4 |
| go | 3 / 15 / 15 | 3 / 8 / 9 | 3 / 6 / 6 | 5 / 6 / 6 |

**The open-source repositories**

| Set | References | Implementations | Calls | Hover |
| --- | ---: | ---: | ---: | ---: |
| express | 1 / 3 / 7 | 0 / 0 / 2 | 4 / 0 / 5 | 0 / 1 / 4 |
| gin | 1 / 6 / 6 | 2 / 3 / 4 | 4 / 4 / 4 | 3 / 4 / 4 |
| django | 1 / 5 / 7 | 2 / - / 4 | 5 / 4 / 5 | 0 / 2 / 4 |
| laravel | 1 / 1 / 5 | 4 / 4 / 4 | 3 / - / 4 | 4 / 2 / 4 |
| nest | 0 / 6 / 6 | 3 / 3 / 5 | 3 / 4 / 4 | 0 / 4 / 4 |
| actix-web | 1 / 2 / 5 | 0 / 3 / 4 | 4 / 5 / 5 | 2 / 4 / 4 |
| laravel-rust-demo | 0 / 3 / 6 | 0 / 1 / 2 | 5 / 5 / 5 | 2 / 4 / 4 |
| koel | 1 / 16 / 20 | 1 / 2 / 3 | 3 / 3 / 5 | 0 / 3 / 4 |
| mybatis | 2 / 11 / 12 | 5 / 10 / 11 | 3 / 5 / 5 | 0 / 4 / 4 |
| petclinic | 2 / 9 / 9 | 1 / 1 / 1 | 2 / 5 / 5 | 0 / 5 / 5 |
| soybean-admin | 0 / 7 / 14 | 0 / 0 / 2 | 3 / 1 / 4 | 0 / 3 / 3 |

Each cell: **skybox right and the server not / the server right and skybox not**. A question the server cannot be asked counts as not right for it.

**The lanes**

| Set | References | Implementations | Calls | Hover |
| --- | ---: | ---: | ---: | ---: |
| php | 1 / 2 | 0 / 0 | 4 / 0 | 0 / 1 |
| rust | 0 / 6 | 0 / 5 | 0 / 2 | 0 / 1 |
| typescript | 0 / 8 | 1 / 2 | 0 / 1 | 0 / 4 |
| javascript | 0 / 3 | 0 / 0 | 0 / 0 | 0 / 6 |
| python | 0 / 7 | 3 / 0 | 0 / 0 | 0 / 4 |
| go | 0 / 12 | 0 / 5 | 0 / 3 | 0 / 1 |

**The open-source repositories**

| Set | References | Implementations | Calls | Hover |
| --- | ---: | ---: | ---: | ---: |
| express | 0 / 2 | 0 / 0 | 4 / 0 | 0 / 1 |
| gin | 0 / 5 | 0 / 1 | 0 / 0 | 0 / 1 |
| django | 1 / 5 | 2 / 0 | 1 / 0 | 0 / 2 |
| laravel | 0 / 0 | 0 / 0 | 3 / 0 | 2 / 0 |
| nest | 0 / 6 | 0 / 0 | 0 / 1 | 0 / 4 |
| actix-web | 1 / 2 | 0 / 3 | 0 / 1 | 0 / 2 |
| laravel-rust-demo | 0 / 3 | 0 / 1 | 0 / 0 | 0 / 2 |
| koel | 0 / 15 | 1 / 2 | 1 / 1 | 0 / 3 |
| mybatis | 1 / 10 | 0 / 5 | 0 / 2 | 0 / 4 |
| petclinic | 0 / 7 | 0 / 0 | 0 / 3 | 0 / 5 |
| soybean-admin | 0 / 7 | 0 / 0 | 2 / 0 | 0 / 3 |

The lanes ask a few more kinds of question, too few per set for a table here. They are in the folded tables at the end.

## What each can be asked

`in part`: some questions of the kind, or not in every language. `cannot`: the tool offers no such question. `not put`: [its adapter](../adapters/README.md) does not ask it. `-`: no part of the run by place.

| Kind of question | skybox, by name | skybox, by place | codebase-memory-mcp | name matcher | language server |
| --- | --- | --- | --- | --- | --- |
| `definition` | in part | in part | in part | in part | in part |
| `resolution` | in part | in part | in part | in part | in part |
| `import-precision` | in part | yes | in part | yes | yes |
| `references` | yes | - | not put | cannot | yes |
| `implementation` | yes | - | not put | cannot | in part |
| `call_hierarchy` | yes | - | not put | cannot | in part |
| `hover` | yes | - | not put | cannot | yes |
| `multi-parent` | yes | - | not put | cannot | in part |
| `cardinality` | yes | - | not put | cannot | in part |
| `direction` | yes | - | not put | in part | in part |
| `document_symbol` | yes | - | yes | cannot | yes |
| `parse-negative` | cannot | - | yes | cannot | yes |
| `diagnostics` | cannot | - | yes | cannot | yes |

## What changed since 0.12.0

Against [run 51587125627](https://github.com/Skybox-Code-Repository-Knowledge-Graph/atelier-bench-corpus/actions/runs/51587125627) on corpus commit `24fae6a`, task by task, for skybox alone.

Nothing: every compared answer has the verdict and the outcome it had.

## The sets

*Held out*: there is no record that the repository was used in developing skybox up to 0.12.1 ([how that is known](../real/README.md#what-this-set-is-not)). The lanes are public and are not held out. codebase-memory-mcp is 0.12.1 in every set.

| Set | Language | Kind | Questions | No rule scores | Held out for 0.12.1 | Language server |
| --- | --- | --- | ---: | ---: | --- | --- |
| php | php | lane | 132 | 4 | no | phpactor 2026.11.22.0 |
| rust | rust | lane | 126 | 7 | no | rust-analyzer 1.96.0 |
| typescript | typescript | lane | 147 | 6 | no | typescript-language-server 6.1.0, typescript 5.9.3 |
| javascript | javascript | lane | 137 | 5 | no | typescript-language-server 6.1.0, typescript 5.7.3 |
| python | python | lane | 137 | 8 | no | pyright 1.1.414 |
| go | go | lane | 139 | 12 | no | gopls 0.24.0 |
| express | javascript | open source | 36 | 0 | no | typescript-language-server 6.1.0, typescript 5.7.3 |
| gin | go | open source | 36 | 0 | no | gopls 0.24.0 |
| django | python | open source | 39 | 0 | no | pyright 1.1.414 |
| laravel | php | open source | 35 | 0 | no | phpactor 2026.11.22.0 |
| nest | typescript | open source | 39 | 0 | no | typescript-language-server 6.1.0, typescript 5.9.3 |
| actix-web | rust | open source | 38 | 0 | no | rust-analyzer 1.96.0 |
| laravel-rust-demo | rust | open source | 40 | 0 | no | rust-analyzer 1.96.0 |
| koel | vue | open source | 85 | 0 | no | vue-language-server 3.4.4, typescript-language-server 6.1.0, @vue/typescript-plugin 3.4.4, typescript 5.8.3 |
| mybatis | java | open source | 96 | 0 | no | jdtls 1.64.0 |
| petclinic | java | open source | 37 | 0 | no | jdtls 1.64.0 |
| soybean-admin | vue | open source | 40 | 0 | no | vue-language-server 3.4.4, typescript-language-server 6.1.0, @vue/typescript-plugin 3.4.4, typescript 6.0.3-bridge.19.tsgo.7.0.2 |

**42 questions no rule scores.** Their key does not say which answer is right in a way a rule can read. They are in no number above; [the scorer's README](../score/README.md#key-shapes-no-rule-scores) gives the reasons.

**Keys under `vendor/`.** 6 questions of php have their answer inside an installed package, and the job of the name matcher does not install packages, so they are not scored for it. The other tools are scored on them, though only the language server is given the packages.

## Every set in full

A tool that was asked none of a kind has no row there. The verdict and the outcome of every question are in [`0.12.1.json`](0.12.1.json).

<details><summary>php</summary>

| Kind of question | Tool | Questions | right | right among others | some of them | other place only | nothing | not asked | error |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| declarations | skybox, by name | 89 | 36 | 18 | 0 | 10 | 19 | 6 | 0 |
| declarations | skybox, by place | 89 | 18 | 0 | 0 | 3 | 66 | 2 | 0 |
| declarations | codebase-memory-mcp | 89 | 20 | 23 | 0 | 12 | 28 | 6 | 0 |
| declarations | name matcher | 83 | 38 | 16 | 0 | 7 | 20 | 2 | 0 |
| declarations | language server | 89 | 40 | 0 | 0 | 7 | 40 | 2 | 0 |
| references | skybox | 12 | 4 | 0 | 1 | 2 | 5 | 0 | 0 |
| references | language server | 12 | 5 | 0 | 4 | 0 | 3 | 0 | 0 |
| implementation | skybox | 5 | 5 | 0 | 0 | 0 | 0 | 0 | 0 |
| implementation | language server | 5 | 5 | 0 | 0 | 0 | 0 | 0 | 0 |
| call_hierarchy (recall-only) | skybox | 4 | 4 | 0 | 0 | 0 | 0 | 0 | 0 |
| hover (recall-only) | skybox | 6 | 5 | 0 | 0 | 0 | 1 | 0 | 0 |
| hover (recall-only) | language server | 6 | 6 | 0 | 0 | 0 | 0 | 0 | 0 |
| multi-parent | skybox | 2 | 2 | 0 | 0 | 0 | 0 | 0 | 0 |
| cardinality | skybox | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| cardinality | language server | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| direction (recall-only) | skybox | 4 | 3 | 0 | 0 | 0 | 1 | 0 | 0 |
| document_symbol | skybox | 2 | 0 | 2 | 0 | 0 | 0 | 0 | 0 |
| document_symbol | codebase-memory-mcp | 2 | 0 | 0 | 2 | 0 | 0 | 0 | 0 |
| document_symbol | language server | 2 | 2 | 0 | 0 | 0 | 0 | 0 | 0 |
| parse-negative | codebase-memory-mcp | 2 | 2 | 0 | 0 | 0 | 0 | 0 | 0 |
| parse-negative | language server | 2 | 1 | 0 | 0 | 0 | 1 | 0 | 0 |
| diagnostics | codebase-memory-mcp | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| diagnostics | language server | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |

</details>

<details><summary>rust</summary>

| Kind of question | Tool | Questions | right | right among others | some of them | other place only | nothing | not asked | error |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| declarations | skybox, by name | 82 | 24 | 27 | 0 | 10 | 8 | 13 | 0 |
| declarations | skybox, by place | 82 | 24 | 0 | 0 | 9 | 45 | 4 | 0 |
| declarations | codebase-memory-mcp | 82 | 31 | 24 | 0 | 4 | 10 | 13 | 0 |
| declarations | name matcher | 82 | 36 | 26 | 0 | 10 | 6 | 4 | 0 |
| declarations | language server | 82 | 61 | 3 | 0 | 14 | 0 | 4 | 0 |
| references | skybox | 14 | 3 | 0 | 8 | 0 | 3 | 0 | 0 |
| references | language server | 14 | 9 | 0 | 2 | 0 | 3 | 0 | 0 |
| implementation | skybox | 5 | 0 | 0 | 0 | 4 | 1 | 0 | 0 |
| implementation | language server | 5 | 5 | 0 | 0 | 0 | 0 | 0 | 0 |
| call_hierarchy (recall-only) | skybox | 4 | 2 | 0 | 2 | 0 | 0 | 0 | 0 |
| call_hierarchy (recall-only) | language server | 4 | 4 | 0 | 0 | 0 | 0 | 0 | 0 |
| hover (recall-only) | skybox | 4 | 3 | 0 | 0 | 0 | 1 | 0 | 0 |
| hover (recall-only) | language server | 4 | 4 | 0 | 0 | 0 | 0 | 0 | 0 |
| multi-parent | skybox | 2 | 1 | 0 | 0 | 0 | 1 | 0 | 0 |
| cardinality | skybox | 1 | 0 | 0 | 0 | 1 | 0 | 0 | 0 |
| cardinality | language server | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| direction (recall-only) | skybox | 3 | 0 | 0 | 0 | 2 | 1 | 0 | 0 |
| document_symbol | skybox | 2 | 0 | 1 | 1 | 0 | 0 | 0 | 0 |
| document_symbol | codebase-memory-mcp | 2 | 0 | 0 | 2 | 0 | 0 | 0 | 0 |
| document_symbol | language server | 2 | 2 | 0 | 0 | 0 | 0 | 0 | 0 |
| parse-negative | codebase-memory-mcp | 2 | 2 | 0 | 0 | 0 | 0 | 0 | 0 |
| parse-negative | language server | 2 | 2 | 0 | 0 | 0 | 0 | 0 | 0 |

</details>

<details><summary>typescript</summary>

| Kind of question | Tool | Questions | right | right among others | some of them | other place only | nothing | not asked | error |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| declarations | skybox, by name | 104 | 41 | 19 | 0 | 3 | 31 | 10 | 0 |
| declarations | skybox, by place | 104 | 18 | 1 | 1 | 3 | 80 | 1 | 0 |
| declarations | codebase-memory-mcp | 104 | 40 | 18 | 1 | 10 | 25 | 10 | 0 |
| declarations | name matcher | 104 | 47 | 33 | 0 | 6 | 17 | 1 | 0 |
| declarations | language server | 104 | 82 | 6 | 0 | 7 | 8 | 1 | 0 |
| references | skybox | 12 | 3 | 0 | 4 | 0 | 5 | 0 | 0 |
| references | language server | 12 | 11 | 0 | 0 | 0 | 1 | 0 | 0 |
| implementation | skybox | 6 | 1 | 0 | 1 | 0 | 4 | 0 | 0 |
| implementation | language server | 6 | 2 | 3 | 0 | 0 | 1 | 0 | 0 |
| call_hierarchy (recall-only) | skybox | 4 | 2 | 0 | 1 | 1 | 0 | 0 | 0 |
| call_hierarchy (recall-only) | language server | 4 | 3 | 0 | 1 | 0 | 0 | 0 | 0 |
| hover (recall-only) | skybox | 4 | 0 | 0 | 0 | 0 | 4 | 0 | 0 |
| hover (recall-only) | language server | 4 | 4 | 0 | 0 | 0 | 0 | 0 | 0 |
| multi-parent | skybox | 2 | 1 | 0 | 0 | 0 | 1 | 0 | 0 |
| cardinality | skybox | 1 | 0 | 0 | 0 | 0 | 1 | 0 | 0 |
| cardinality | language server | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 0 |
| direction (recall-only) | skybox | 4 | 1 | 0 | 0 | 0 | 3 | 0 | 0 |
| direction | skybox | 1 | 0 | 0 | 1 | 0 | 0 | 0 | 0 |
| direction | name matcher | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| direction | language server | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| document_symbol | skybox | 1 | 0 | 0 | 1 | 0 | 0 | 0 | 0 |
| document_symbol | codebase-memory-mcp | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| document_symbol | language server | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| parse-negative | codebase-memory-mcp | 2 | 1 | 0 | 0 | 0 | 1 | 0 | 0 |
| parse-negative | language server | 2 | 2 | 0 | 0 | 0 | 0 | 0 | 0 |

</details>

<details><summary>javascript</summary>

| Kind of question | Tool | Questions | right | right among others | some of them | other place only | nothing | not asked | error |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| declarations | skybox, by name | 96 | 33 | 23 | 0 | 6 | 21 | 13 | 0 |
| declarations | skybox, by place | 96 | 22 | 0 | 0 | 3 | 68 | 3 | 0 |
| declarations | codebase-memory-mcp | 96 | 25 | 26 | 0 | 13 | 19 | 13 | 0 |
| declarations | name matcher | 96 | 39 | 24 | 0 | 7 | 23 | 3 | 0 |
| declarations | language server | 96 | 60 | 9 | 0 | 13 | 11 | 3 | 0 |
| references | skybox | 10 | 3 | 0 | 4 | 0 | 3 | 0 | 0 |
| references | language server | 10 | 6 | 0 | 3 | 1 | 0 | 0 | 0 |
| implementation | skybox | 6 | 0 | 0 | 0 | 1 | 5 | 0 | 0 |
| implementation | language server | 6 | 0 | 0 | 0 | 4 | 2 | 0 | 0 |
| call_hierarchy (recall-only) | skybox | 4 | 2 | 0 | 1 | 1 | 0 | 0 | 0 |
| call_hierarchy (recall-only) | language server | 4 | 2 | 0 | 1 | 0 | 1 | 0 | 0 |
| hover (recall-only) | skybox | 6 | 0 | 0 | 0 | 0 | 6 | 0 | 0 |
| hover (recall-only) | language server | 6 | 6 | 0 | 0 | 0 | 0 | 0 | 0 |
| multi-parent | skybox | 2 | 0 | 0 | 2 | 0 | 0 | 0 | 0 |
| cardinality | skybox | 1 | 0 | 0 | 0 | 0 | 1 | 0 | 0 |
| cardinality | language server | 1 | 0 | 0 | 0 | 1 | 0 | 0 | 0 |
| direction (recall-only) | skybox | 4 | 0 | 0 | 0 | 0 | 4 | 0 | 0 |
| parse-negative | codebase-memory-mcp | 3 | 2 | 0 | 0 | 0 | 1 | 0 | 0 |
| parse-negative | language server | 3 | 3 | 0 | 0 | 0 | 0 | 0 | 0 |

</details>

<details><summary>python</summary>

| Kind of question | Tool | Questions | right | right among others | some of them | other place only | nothing | not asked | error |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| declarations | skybox, by name | 94 | 30 | 15 | 0 | 10 | 14 | 25 | 0 |
| declarations | skybox, by place | 94 | 14 | 1 | 0 | 3 | 55 | 21 | 0 |
| declarations | codebase-memory-mcp | 94 | 31 | 15 | 0 | 10 | 13 | 25 | 0 |
| declarations | name matcher | 94 | 32 | 18 | 0 | 14 | 9 | 21 | 0 |
| declarations | language server | 94 | 49 | 3 | 0 | 15 | 6 | 21 | 0 |
| references | skybox | 13 | 3 | 0 | 2 | 0 | 8 | 0 | 0 |
| references | language server | 13 | 10 | 0 | 0 | 0 | 3 | 0 | 0 |
| implementation | skybox | 6 | 3 | 0 | 1 | 0 | 2 | 0 | 0 |
| call_hierarchy (recall-only) | skybox | 4 | 4 | 0 | 0 | 0 | 0 | 0 | 0 |
| call_hierarchy (recall-only) | language server | 4 | 4 | 0 | 0 | 0 | 0 | 0 | 0 |
| hover (recall-only) | skybox | 4 | 0 | 0 | 0 | 0 | 4 | 0 | 0 |
| hover (recall-only) | language server | 4 | 4 | 0 | 0 | 0 | 0 | 0 | 0 |
| multi-parent | skybox | 2 | 2 | 0 | 0 | 0 | 0 | 0 | 0 |
| cardinality | skybox | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| direction (recall-only) | skybox | 3 | 2 | 0 | 0 | 0 | 1 | 0 | 0 |
| parse-negative | codebase-memory-mcp | 2 | 1 | 0 | 0 | 0 | 1 | 0 | 0 |
| parse-negative | language server | 2 | 2 | 0 | 0 | 0 | 0 | 0 | 0 |

</details>

<details><summary>go</summary>

| Kind of question | Tool | Questions | right | right among others | some of them | other place only | nothing | not asked | error |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| declarations | skybox, by name | 79 | 32 | 23 | 0 | 3 | 12 | 9 | 0 |
| declarations | skybox, by place | 79 | 17 | 0 | 0 | 5 | 56 | 1 | 0 |
| declarations | codebase-memory-mcp | 79 | 33 | 22 | 1 | 8 | 6 | 9 | 0 |
| declarations | name matcher | 79 | 34 | 28 | 0 | 3 | 13 | 1 | 0 |
| declarations | language server | 79 | 65 | 0 | 0 | 10 | 3 | 1 | 0 |
| references | skybox | 15 | 3 | 0 | 7 | 0 | 5 | 0 | 0 |
| references | language server | 15 | 15 | 0 | 0 | 0 | 0 | 0 | 0 |
| implementation | skybox | 9 | 3 | 1 | 1 | 2 | 2 | 0 | 0 |
| implementation | language server | 9 | 8 | 0 | 0 | 1 | 0 | 0 | 0 |
| call_hierarchy (recall-only) | skybox | 6 | 3 | 1 | 1 | 0 | 1 | 0 | 0 |
| call_hierarchy (recall-only) | language server | 6 | 6 | 0 | 0 | 0 | 0 | 0 | 0 |
| hover (recall-only) | skybox | 6 | 5 | 0 | 0 | 0 | 1 | 0 | 0 |
| hover (recall-only) | language server | 6 | 6 | 0 | 0 | 0 | 0 | 0 | 0 |
| multi-parent | skybox | 2 | 1 | 0 | 1 | 0 | 0 | 0 | 0 |
| multi-parent | language server | 2 | 1 | 0 | 0 | 1 | 0 | 0 | 0 |
| cardinality | skybox | 1 | 0 | 0 | 0 | 1 | 0 | 0 | 0 |
| cardinality | language server | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| direction (recall-only) | skybox | 4 | 0 | 0 | 0 | 1 | 3 | 0 | 0 |
| direction (recall-only) | language server | 4 | 1 | 0 | 0 | 2 | 0 | 1 | 0 |
| document_symbol | skybox | 2 | 0 | 0 | 2 | 0 | 0 | 0 | 0 |
| document_symbol | codebase-memory-mcp | 2 | 1 | 0 | 1 | 0 | 0 | 0 | 0 |
| document_symbol | language server | 2 | 2 | 0 | 0 | 0 | 0 | 0 | 0 |
| parse-negative | codebase-memory-mcp | 2 | 2 | 0 | 0 | 0 | 0 | 0 | 0 |
| parse-negative | language server | 2 | 0 | 0 | 0 | 0 | 2 | 0 | 0 |
| diagnostics | codebase-memory-mcp | 1 | 0 | 0 | 0 | 0 | 1 | 0 | 0 |
| diagnostics | language server | 1 | 0 | 0 | 0 | 0 | 1 | 0 | 0 |

</details>

<details><summary>express</summary>

| Kind of question | Tool | Questions | right | right among others | some of them | other place only | nothing | not asked | error |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| declarations | skybox, by name | 18 | 7 | 4 | 0 | 3 | 4 | 0 | 0 |
| declarations | skybox, by place | 18 | 1 | 0 | 0 | 0 | 17 | 0 | 0 |
| declarations | codebase-memory-mcp | 18 | 6 | 1 | 0 | 4 | 7 | 0 | 0 |
| declarations | name matcher | 18 | 4 | 3 | 0 | 2 | 9 | 0 | 0 |
| declarations | language server | 18 | 7 | 1 | 0 | 0 | 10 | 0 | 0 |
| references | skybox | 7 | 1 | 0 | 3 | 0 | 3 | 0 | 0 |
| references | language server | 7 | 3 | 0 | 3 | 0 | 1 | 0 | 0 |
| implementation | skybox | 2 | 0 | 0 | 0 | 0 | 2 | 0 | 0 |
| implementation | language server | 2 | 0 | 0 | 0 | 0 | 2 | 0 | 0 |
| call_hierarchy (recall-only) | skybox | 5 | 4 | 0 | 0 | 1 | 0 | 0 | 0 |
| call_hierarchy (recall-only) | language server | 5 | 0 | 0 | 0 | 0 | 5 | 0 | 0 |
| hover (recall-only) | skybox | 4 | 0 | 0 | 0 | 0 | 4 | 0 | 0 |
| hover (recall-only) | language server | 4 | 1 | 0 | 0 | 3 | 0 | 0 | 0 |

</details>

<details><summary>gin</summary>

| Kind of question | Tool | Questions | right | right among others | some of them | other place only | nothing | not asked | error |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| declarations | skybox, by name | 18 | 6 | 11 | 0 | 0 | 1 | 0 | 0 |
| declarations | skybox, by place | 18 | 13 | 0 | 0 | 0 | 5 | 0 | 0 |
| declarations | codebase-memory-mcp | 18 | 6 | 6 | 0 | 6 | 0 | 0 | 0 |
| declarations | name matcher | 18 | 6 | 12 | 0 | 0 | 0 | 0 | 0 |
| declarations | language server | 18 | 18 | 0 | 0 | 0 | 0 | 0 | 0 |
| references | skybox | 6 | 1 | 0 | 3 | 0 | 2 | 0 | 0 |
| references | language server | 6 | 6 | 0 | 0 | 0 | 0 | 0 | 0 |
| implementation | skybox | 4 | 2 | 0 | 1 | 0 | 1 | 0 | 0 |
| implementation | language server | 4 | 3 | 1 | 0 | 0 | 0 | 0 | 0 |
| call_hierarchy (recall-only) | skybox | 4 | 4 | 0 | 0 | 0 | 0 | 0 | 0 |
| call_hierarchy (recall-only) | language server | 4 | 4 | 0 | 0 | 0 | 0 | 0 | 0 |
| hover (recall-only) | skybox | 4 | 3 | 0 | 0 | 1 | 0 | 0 | 0 |
| hover (recall-only) | language server | 4 | 4 | 0 | 0 | 0 | 0 | 0 | 0 |

</details>

<details><summary>django</summary>

| Kind of question | Tool | Questions | right | right among others | some of them | other place only | nothing | not asked | error |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| declarations | skybox, by name | 19 | 5 | 11 | 0 | 1 | 2 | 0 | 0 |
| declarations | skybox, by place | 19 | 3 | 0 | 0 | 0 | 16 | 0 | 0 |
| declarations | codebase-memory-mcp | 19 | 6 | 11 | 0 | 1 | 1 | 0 | 0 |
| declarations | name matcher | 19 | 6 | 12 | 0 | 0 | 1 | 0 | 0 |
| declarations | language server | 19 | 13 | 0 | 0 | 0 | 6 | 0 | 0 |
| references | skybox | 7 | 1 | 0 | 1 | 0 | 5 | 0 | 0 |
| references | language server | 7 | 5 | 0 | 2 | 0 | 0 | 0 | 0 |
| implementation | skybox | 4 | 2 | 0 | 1 | 0 | 1 | 0 | 0 |
| call_hierarchy (recall-only) | skybox | 5 | 5 | 0 | 0 | 0 | 0 | 0 | 0 |
| call_hierarchy (recall-only) | language server | 5 | 4 | 0 | 1 | 0 | 0 | 0 | 0 |
| hover (recall-only) | skybox | 4 | 0 | 0 | 0 | 0 | 4 | 0 | 0 |
| hover (recall-only) | language server | 4 | 2 | 0 | 0 | 2 | 0 | 0 | 0 |

</details>

<details><summary>laravel</summary>

| Kind of question | Tool | Questions | right | right among others | some of them | other place only | nothing | not asked | error |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| declarations | skybox, by name | 16 | 2 | 10 | 0 | 3 | 1 | 0 | 0 |
| declarations | skybox, by place | 16 | 5 | 0 | 0 | 1 | 10 | 0 | 0 |
| declarations | codebase-memory-mcp | 16 | 2 | 10 | 0 | 2 | 1 | 0 | 1 |
| declarations | name matcher | 16 | 2 | 11 | 0 | 2 | 1 | 0 | 0 |
| declarations | language server | 16 | 9 | 0 | 0 | 4 | 3 | 0 | 0 |
| references | skybox | 5 | 1 | 0 | 2 | 0 | 2 | 0 | 0 |
| references | language server | 5 | 1 | 1 | 3 | 0 | 0 | 0 | 0 |
| implementation | skybox | 4 | 4 | 0 | 0 | 0 | 0 | 0 | 0 |
| implementation | language server | 4 | 4 | 0 | 0 | 0 | 0 | 0 | 0 |
| call_hierarchy (recall-only) | skybox | 4 | 3 | 0 | 1 | 0 | 0 | 0 | 0 |
| hover (recall-only) | skybox | 4 | 4 | 0 | 0 | 0 | 0 | 0 | 0 |
| hover (recall-only) | language server | 4 | 2 | 0 | 0 | 2 | 0 | 0 | 0 |
| multi-parent | skybox | 2 | 2 | 0 | 0 | 0 | 0 | 0 | 0 |

</details>

<details><summary>nest</summary>

| Kind of question | Tool | Questions | right | right among others | some of them | other place only | nothing | not asked | error |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| declarations | skybox, by name | 18 | 6 | 7 | 0 | 5 | 0 | 0 | 0 |
| declarations | skybox, by place | 18 | 10 | 0 | 0 | 1 | 7 | 0 | 0 |
| declarations | codebase-memory-mcp | 18 | 6 | 9 | 0 | 2 | 1 | 0 | 0 |
| declarations | name matcher | 18 | 7 | 10 | 0 | 1 | 0 | 0 | 0 |
| declarations | language server | 18 | 16 | 1 | 0 | 0 | 1 | 0 | 0 |
| references | skybox | 6 | 0 | 0 | 6 | 0 | 0 | 0 | 0 |
| references | language server | 6 | 6 | 0 | 0 | 0 | 0 | 0 | 0 |
| implementation | skybox | 5 | 3 | 0 | 0 | 0 | 2 | 0 | 0 |
| implementation | language server | 5 | 3 | 0 | 0 | 0 | 2 | 0 | 0 |
| call_hierarchy (recall-only) | skybox | 4 | 3 | 0 | 0 | 1 | 0 | 0 | 0 |
| call_hierarchy (recall-only) | language server | 4 | 4 | 0 | 0 | 0 | 0 | 0 | 0 |
| hover (recall-only) | skybox | 4 | 0 | 0 | 0 | 0 | 4 | 0 | 0 |
| hover (recall-only) | language server | 4 | 4 | 0 | 0 | 0 | 0 | 0 | 0 |
| multi-parent | skybox | 2 | 2 | 0 | 0 | 0 | 0 | 0 | 0 |

</details>

<details><summary>actix-web</summary>

| Kind of question | Tool | Questions | right | right among others | some of them | other place only | nothing | not asked | error |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| declarations | skybox, by name | 20 | 6 | 12 | 0 | 2 | 0 | 0 | 0 |
| declarations | skybox, by place | 20 | 9 | 0 | 0 | 0 | 11 | 0 | 0 |
| declarations | codebase-memory-mcp | 20 | 7 | 12 | 0 | 1 | 0 | 0 | 0 |
| declarations | name matcher | 20 | 7 | 12 | 0 | 1 | 0 | 0 | 0 |
| declarations | language server | 20 | 20 | 0 | 0 | 0 | 0 | 0 | 0 |
| references | skybox | 5 | 1 | 0 | 3 | 1 | 0 | 0 | 0 |
| references | language server | 5 | 2 | 2 | 0 | 0 | 1 | 0 | 0 |
| implementation | skybox | 4 | 0 | 0 | 0 | 4 | 0 | 0 | 0 |
| implementation | language server | 4 | 3 | 0 | 1 | 0 | 0 | 0 | 0 |
| call_hierarchy (recall-only) | skybox | 5 | 4 | 0 | 0 | 0 | 1 | 0 | 0 |
| call_hierarchy (recall-only) | language server | 5 | 5 | 0 | 0 | 0 | 0 | 0 | 0 |
| hover (recall-only) | skybox | 4 | 2 | 0 | 0 | 1 | 1 | 0 | 0 |
| hover (recall-only) | language server | 4 | 4 | 0 | 0 | 0 | 0 | 0 | 0 |

</details>

<details><summary>laravel-rust-demo</summary>

| Kind of question | Tool | Questions | right | right among others | some of them | other place only | nothing | not asked | error |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| declarations | skybox, by name | 23 | 11 | 12 | 0 | 0 | 0 | 0 | 0 |
| declarations | skybox, by place | 23 | 8 | 0 | 0 | 0 | 15 | 0 | 0 |
| declarations | codebase-memory-mcp | 23 | 7 | 16 | 0 | 0 | 0 | 0 | 0 |
| declarations | name matcher | 23 | 9 | 14 | 0 | 0 | 0 | 0 | 0 |
| declarations | language server | 23 | 23 | 0 | 0 | 0 | 0 | 0 | 0 |
| references | skybox | 6 | 0 | 0 | 6 | 0 | 0 | 0 | 0 |
| references | language server | 6 | 3 | 3 | 0 | 0 | 0 | 0 | 0 |
| implementation | skybox | 2 | 0 | 0 | 0 | 0 | 2 | 0 | 0 |
| implementation | language server | 2 | 1 | 1 | 0 | 0 | 0 | 0 | 0 |
| call_hierarchy (recall-only) | skybox | 5 | 5 | 0 | 0 | 0 | 0 | 0 | 0 |
| call_hierarchy (recall-only) | language server | 5 | 5 | 0 | 0 | 0 | 0 | 0 | 0 |
| hover (recall-only) | skybox | 4 | 2 | 0 | 0 | 0 | 2 | 0 | 0 |
| hover (recall-only) | language server | 4 | 4 | 0 | 0 | 0 | 0 | 0 | 0 |

</details>

<details><summary>koel</summary>

| Kind of question | Tool | Questions | right | right among others | some of them | other place only | nothing | not asked | error |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| declarations | skybox, by name | 53 | 5 | 7 | 0 | 12 | 28 | 1 | 0 |
| declarations | skybox, by place | 53 | 4 | 0 | 0 | 0 | 49 | 0 | 0 |
| declarations | codebase-memory-mcp | 53 | 9 | 9 | 0 | 19 | 15 | 1 | 0 |
| declarations | name matcher | 53 | 11 | 9 | 0 | 17 | 16 | 0 | 0 |
| declarations | language server | 53 | 33 | 1 | 0 | 9 | 10 | 0 | 0 |
| references | skybox | 20 | 1 | 0 | 2 | 0 | 17 | 0 | 0 |
| references | language server | 20 | 16 | 0 | 2 | 0 | 2 | 0 | 0 |
| implementation | skybox | 3 | 1 | 0 | 0 | 0 | 2 | 0 | 0 |
| implementation | language server | 3 | 2 | 1 | 0 | 0 | 0 | 0 | 0 |
| call_hierarchy (recall-only) | skybox | 5 | 3 | 0 | 1 | 1 | 0 | 0 | 0 |
| call_hierarchy (recall-only) | language server | 5 | 3 | 0 | 1 | 0 | 1 | 0 | 0 |
| hover (recall-only) | skybox | 4 | 0 | 0 | 0 | 0 | 4 | 0 | 0 |
| hover (recall-only) | language server | 4 | 3 | 0 | 0 | 1 | 0 | 0 | 0 |

</details>

<details><summary>mybatis</summary>

| Kind of question | Tool | Questions | right | right among others | some of them | other place only | nothing | not asked | error |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| declarations | skybox, by name | 63 | 7 | 21 | 0 | 16 | 19 | 0 | 0 |
| declarations | skybox, by place | 63 | 2 | 0 | 0 | 2 | 59 | 0 | 0 |
| declarations | codebase-memory-mcp | 63 | 8 | 17 | 0 | 30 | 8 | 0 | 0 |
| declarations | name matcher | 63 | 10 | 41 | 0 | 5 | 7 | 0 | 0 |
| declarations | language server | 63 | 54 | 0 | 0 | 0 | 9 | 0 | 0 |
| references | skybox | 12 | 2 | 1 | 1 | 1 | 7 | 0 | 0 |
| references | language server | 12 | 11 | 1 | 0 | 0 | 0 | 0 | 0 |
| implementation | skybox | 11 | 5 | 0 | 2 | 0 | 4 | 0 | 0 |
| implementation | language server | 11 | 10 | 0 | 1 | 0 | 0 | 0 | 0 |
| call_hierarchy (recall-only) | skybox | 5 | 3 | 0 | 2 | 0 | 0 | 0 | 0 |
| call_hierarchy (recall-only) | language server | 5 | 5 | 0 | 0 | 0 | 0 | 0 | 0 |
| hover (recall-only) | skybox | 4 | 0 | 0 | 0 | 0 | 4 | 0 | 0 |
| hover (recall-only) | language server | 4 | 4 | 0 | 0 | 0 | 0 | 0 | 0 |
| multi-parent | skybox | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| multi-parent | language server | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |

</details>

<details><summary>petclinic</summary>

| Kind of question | Tool | Questions | right | right among others | some of them | other place only | nothing | not asked | error |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| declarations | skybox, by name | 16 | 8 | 2 | 0 | 0 | 0 | 6 | 0 |
| declarations | skybox, by place | 16 | 5 | 0 | 0 | 0 | 11 | 0 | 0 |
| declarations | codebase-memory-mcp | 16 | 5 | 2 | 0 | 3 | 0 | 6 | 0 |
| declarations | name matcher | 16 | 8 | 2 | 0 | 0 | 6 | 0 | 0 |
| declarations | language server | 16 | 10 | 0 | 0 | 0 | 6 | 0 | 0 |
| references | skybox | 9 | 2 | 0 | 2 | 2 | 3 | 0 | 0 |
| references | language server | 9 | 9 | 0 | 0 | 0 | 0 | 0 | 0 |
| implementation | skybox | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| implementation | language server | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| call_hierarchy (recall-only) | skybox | 5 | 2 | 0 | 3 | 0 | 0 | 0 | 0 |
| call_hierarchy (recall-only) | language server | 5 | 5 | 0 | 0 | 0 | 0 | 0 | 0 |
| hover (recall-only) | skybox | 5 | 0 | 0 | 0 | 0 | 5 | 0 | 0 |
| hover (recall-only) | language server | 5 | 5 | 0 | 0 | 0 | 0 | 0 | 0 |
| multi-parent | skybox | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| multi-parent | language server | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |

</details>

<details><summary>soybean-admin</summary>

| Kind of question | Tool | Questions | right | right among others | some of them | other place only | nothing | not asked | error |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| declarations | skybox, by name | 17 | 5 | 1 | 0 | 2 | 9 | 0 | 0 |
| declarations | skybox, by place | 17 | 0 | 0 | 0 | 0 | 17 | 0 | 0 |
| declarations | codebase-memory-mcp | 17 | 2 | 5 | 0 | 4 | 6 | 0 | 0 |
| declarations | name matcher | 17 | 5 | 3 | 0 | 2 | 7 | 0 | 0 |
| declarations | language server | 17 | 9 | 0 | 0 | 5 | 3 | 0 | 0 |
| references | skybox | 14 | 0 | 0 | 3 | 0 | 11 | 0 | 0 |
| references | language server | 14 | 7 | 0 | 6 | 0 | 1 | 0 | 0 |
| implementation | skybox | 2 | 0 | 0 | 0 | 0 | 2 | 0 | 0 |
| implementation | language server | 2 | 0 | 1 | 1 | 0 | 0 | 0 | 0 |
| call_hierarchy (recall-only) | skybox | 4 | 3 | 0 | 1 | 0 | 0 | 0 | 0 |
| call_hierarchy (recall-only) | language server | 4 | 1 | 0 | 2 | 0 | 1 | 0 | 0 |
| hover (recall-only) | skybox | 3 | 0 | 0 | 0 | 0 | 3 | 0 | 0 |
| hover (recall-only) | language server | 3 | 3 | 0 | 0 | 0 | 0 | 0 | 0 |

</details>
