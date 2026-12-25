# Results: skybox 0.12.2

Made by [`make.mjs`](make.mjs) from [run 51804024733](https://github.com/Skybox-Code-Repository-Knowledge-Graph/atelier-bench-corpus/actions/runs/51804024733) of the `score-tools` workflow, on corpus commit [`5f523a8`](https://github.com/Skybox-Code-Repository-Knowledge-Graph/atelier-bench-corpus/tree/5f523a807a8598e082658a4d6f47cbafba05a538). `node bench/results/make.mjs --page bench/results/0.12.2.json` makes it again. Do not edit it by hand.

## What was asked

Tools that answer questions about source code were asked questions whose answers had been worked out by hand, such as: *line 40 of this file uses `total`; where is that `total` declared?* A name is often declared in many places, and one of them is right. The questions come in sets: six **lanes**, small applications written for this corpus around cases that are hard to resolve, and pinned **open-source repositories**.

| Column | What it is given | What it is |
| --- | --- | --- |
| skybox, by name | the name alone, for a declaration; the file and line too, for every other question | the tool this page is about |
| skybox, by place | the file, the line and the name; asked for declarations only | the same version through its `definition` tool |
| codebase-memory-mcp | the name alone | another code-graph tool |
| name matcher | the name alone | the floor: a text matcher that returns every line declaring the name |
| language server | the file, the line and the column | the reference: the server an editor runs for the language. It alone is given installed packages |

**By name and by place are two different questions.** A tool that is told only the name cannot know which of ten declarations is meant. So the tables below keep the two apart. By place, skybox may also answer that it cannot decide and list candidates.

| What came back | Meaning |
| --- | --- |
| right | what the key asks for, and nothing it does not allow |
| right among others | the right place is there, with more than the key allows: the reader still has to choose |
| some of them | for a question whose answer is a list: part of the list |
| other place only | something came back, and the answer is not in it (a result without a file and line included) |
| candidates only | skybox by place alone: it said that it could not decide, and listed candidates. Whether the right place is among them is not judged; the scorer counts it as `nothing` |
| nothing | an empty answer |
| not asked | the tool has no way to be asked this, or its adapter does not ask it |

Only *right* counts as passed. The exact definitions are in [the scorer's README](../score/README.md#outcomes). **Every number counts questions of one set.** Sets differ in language, size and difficulty, so nothing here is added up over sets, and neither should a quote from it be.

## How to read this page

Start with the first two pairs of tables. *Told the name only* sets skybox and another code-graph tool beside the matcher, the floor. *Told the place* sets skybox beside the language server, the reference. Read along a row, not down a column. Where a tool was asked fewer questions than the set has, *asked* says how many, and its counts are out of those. Next to *right* stands *among others*: answers that had the place and did not single it out. The section after that takes the same questions one by one, since two tools with the same count can be right on different questions.

[`0.12.2.md`](0.12.2.md) has every tool on every kind of question, set by set.

## Where is it declared?

The same questions in all four tables: surfaces `definition`, `resolution` and `import-precision`, rule class exact.

### Told the name only

**The lanes**

| Set | Questions | skybox, by name: asked | right | among others | codebase-memory-mcp: asked | right | among others | name matcher: asked | right | among others |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| php | 89 | 83 | 36 | 18 | 83 | 20 | 23 | 81 | 38 | 16 |
| rust | 82 | 69 | 24 | 27 | 69 | 31 | 24 | 78 | 36 | 26 |
| typescript | 104 | 94 | 41 | 19 | 94 | 40 | 18 | 103 | 47 | 33 |
| javascript | 96 | 83 | 33 | 23 | 83 | 25 | 26 | 93 | 39 | 24 |
| python | 94 | 69 | 30 | 15 | 69 | 31 | 15 | 73 | 32 | 18 |
| go | 79 | 70 | 32 | 23 | 70 | 33 | 22 | 78 | 34 | 28 |

The name matcher is scored on 83 of the 89 questions of php, and *asked* counts among those. The other 6 have their answer inside an installed package, which its job does not have.

**The open-source repositories**

| Set | Questions | skybox, by name: asked | right | among others | codebase-memory-mcp: asked | right | among others | name matcher: right | among others |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| express | 18 | 18 | 7 | 4 | 18 | 6 | 1 | 4 | 3 |
| gin | 18 | 18 | 6 | 11 | 18 | 6 | 6 | 6 | 12 |
| django | 19 | 19 | 5 | 11 | 19 | 6 | 11 | 6 | 12 |
| laravel | 16 | 16 | 2 | 10 | 16 | 2 | 10 | 2 | 11 |
| nest | 18 | 18 | 6 | 7 | 18 | 6 | 9 | 7 | 10 |
| actix-web | 20 | 20 | 6 | 12 | 20 | 7 | 12 | 7 | 12 |
| laravel-rust-demo | 23 | 23 | 11 | 12 | 23 | 7 | 16 | 9 | 14 |
| koel | 53 | 52 | 5 | 7 | 52 | 9 | 9 | 11 | 9 |
| mybatis | 63 | 63 | 7 | 21 | 63 | 8 | 17 | 10 | 41 |
| petclinic | 16 | 10 | 8 | 2 | 10 | 5 | 2 | 8 | 2 |
| soybean-admin | 17 | 17 | 5 | 1 | 17 | 2 | 5 | 5 | 3 |

### Told the place

**The lanes**

| Set | Questions | skybox, by place: asked | right | among others | language server: asked | right | among others |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| php | 89 | 87 | 18 | 0 | 87 | 40 | 0 |
| rust | 82 | 78 | 24 | 0 | 78 | 61 | 3 |
| typescript | 104 | 103 | 18 | 1 | 103 | 82 | 6 |
| javascript | 96 | 93 | 22 | 0 | 93 | 60 | 9 |
| python | 94 | 73 | 14 | 1 | 73 | 49 | 3 |
| go | 79 | 78 | 17 | 0 | 78 | 65 | 0 |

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

| Set | right | right among others | other place only | nothing | not asked |
| --- | ---: | ---: | ---: | ---: | ---: |
| php | 36 | 18 | 10 | 19 | 6 |
| rust | 24 | 27 | 10 | 8 | 13 |
| typescript | 41 | 19 | 3 | 31 | 10 |
| javascript | 33 | 23 | 6 | 21 | 13 |
| python | 30 | 15 | 10 | 14 | 25 |
| go | 32 | 23 | 3 | 12 | 9 |

0 in every set: *some of them*, *candidates only*, *error*.

**The open-source repositories**

| Set | right | right among others | other place only | nothing | not asked |
| --- | ---: | ---: | ---: | ---: | ---: |
| express | 7 | 4 | 3 | 4 | 0 |
| gin | 6 | 11 | 0 | 1 | 0 |
| django | 5 | 11 | 1 | 2 | 0 |
| laravel | 2 | 10 | 3 | 1 | 0 |
| nest | 6 | 7 | 5 | 0 | 0 |
| actix-web | 6 | 12 | 2 | 0 | 0 |
| laravel-rust-demo | 11 | 12 | 0 | 0 | 0 |
| koel | 5 | 7 | 12 | 28 | 1 |
| mybatis | 7 | 21 | 16 | 19 | 0 |
| petclinic | 8 | 2 | 0 | 0 | 6 |
| soybean-admin | 5 | 1 | 2 | 9 | 0 |

0 in every set: *some of them*, *candidates only*, *error*.

By place:

**The lanes**

| Set | right | right among others | some of them | other place only | candidates only | nothing | not asked |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| php | 18 | 0 | 0 | 3 | 10 | 56 | 2 |
| rust | 24 | 0 | 0 | 9 | 12 | 33 | 4 |
| typescript | 18 | 1 | 1 | 3 | 13 | 67 | 1 |
| javascript | 22 | 0 | 0 | 3 | 13 | 55 | 3 |
| python | 14 | 1 | 0 | 3 | 13 | 42 | 21 |
| go | 17 | 0 | 0 | 5 | 10 | 46 | 1 |

0 in every set: *error*.

**The open-source repositories**

| Set | right | other place only | candidates only | nothing |
| --- | ---: | ---: | ---: | ---: |
| express | 1 | 0 | 9 | 8 |
| gin | 13 | 0 | 2 | 3 |
| django | 3 | 0 | 10 | 6 |
| laravel | 5 | 1 | 1 | 9 |
| nest | 10 | 1 | 4 | 3 |
| actix-web | 9 | 0 | 8 | 3 |
| laravel-rust-demo | 8 | 0 | 4 | 11 |
| koel | 4 | 0 | 6 | 43 |
| mybatis | 2 | 2 | 16 | 43 |
| petclinic | 5 | 0 | 0 | 11 |
| soybean-admin | 0 | 0 | 4 | 13 |

0 in every set: *right among others*, *some of them*, *not asked*, *error*.

## Where one is right and the other is not

The same declaration questions, one by one: how many the first is right on and the second is not. A question that one of the two was not asked counts as not right for it.

### skybox by name

All three are told the name only.

**The lanes**

| Set | skybox, not matcher | matcher, not skybox | skybox, not codebase-memory-mcp | codebase-memory-mcp, not skybox |
| --- | ---: | ---: | ---: | ---: |
| php | 0 | 2 | 16 | 0 |
| rust | 0 | 12 | 3 | 10 |
| typescript | 8 | 14 | 13 | 12 |
| javascript | 1 | 7 | 14 | 6 |
| python | 3 | 5 | 4 | 5 |
| go | 3 | 5 | 2 | 3 |

php: the pair with the matcher is over 83 of the 89 questions, those that the matcher is scored on.

**The open-source repositories**

| Set | skybox, not matcher | matcher, not skybox | skybox, not codebase-memory-mcp | codebase-memory-mcp, not skybox |
| --- | ---: | ---: | ---: | ---: |
| express | 4 | 1 | 3 | 2 |
| gin | 1 | 1 | 2 | 2 |
| django | 0 | 1 | 0 | 1 |
| laravel | 0 | 0 | 0 | 0 |
| nest | 0 | 1 | 1 | 1 |
| actix-web | 0 | 1 | 0 | 1 |
| laravel-rust-demo | 2 | 0 | 5 | 1 |
| koel | 0 | 6 | 0 | 4 |
| mybatis | 1 | 4 | 2 | 3 |
| petclinic | 0 | 0 | 3 | 0 |
| soybean-admin | 1 | 1 | 3 | 0 |

### skybox by place

The server is told the place as well. The matcher is told less than skybox here, the name only, so a question that it is right on and skybox is not weighs more.

**The lanes**

| Set | skybox, not server | server, not skybox | skybox, not matcher | matcher, not skybox |
| --- | ---: | ---: | ---: | ---: |
| php | 1 | 23 | 6 | 26 |
| rust | 0 | 37 | 4 | 16 |
| typescript | 2 | 66 | 6 | 35 |
| javascript | 4 | 42 | 8 | 25 |
| python | 0 | 35 | 6 | 24 |
| go | 0 | 48 | 10 | 27 |

php: the pair with the matcher is over 83 of the 89 questions, those that the matcher is scored on.

**The open-source repositories**

| Set | skybox, not server | server, not skybox | skybox, not matcher | matcher, not skybox |
| --- | ---: | ---: | ---: | ---: |
| express | 0 | 6 | 0 | 3 |
| gin | 0 | 5 | 9 | 2 |
| django | 0 | 10 | 2 | 5 |
| laravel | 0 | 4 | 4 | 1 |
| nest | 0 | 6 | 5 | 2 |
| actix-web | 0 | 11 | 4 | 2 |
| laravel-rust-demo | 0 | 15 | 4 | 5 |
| koel | 0 | 29 | 1 | 8 |
| mybatis | 0 | 52 | 2 | 10 |
| petclinic | 0 | 5 | 1 | 4 |
| soybean-admin | 0 | 9 | 0 | 5 |

## Who uses it, what implements it, who calls it, what does it say?

Asked of skybox and the language server, both told the place. The other tools are not asked these. *References* and *implementations* want the whole list and nothing else (rule class exact). *Calls* and *hover* are recall-only: they pass when what the key lists is there, whatever else came back, so a pass there means less.

Each cell: **skybox right / server right / questions**. A `-` stands for a tool that cannot be asked, or has no report in this run.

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

The lanes ask a few more kinds of question, too few per set for a table here. They are only in [`0.12.2.md`](0.12.2.md).

## What each can be asked

`in part`: some questions of the kind, or not in every language. `cannot`: the tool offers no such question. `not put`: [its adapter](../adapters/README.md) does not ask it. `-`: no part of the run by place, or no report.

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

## What changed since 0.12.1

Against [run 51649269797](https://github.com/Skybox-Code-Repository-Knowledge-Graph/atelier-bench-corpus/actions/runs/51649269797) on corpus commit `453fe52`, task by task, for skybox alone.

Nothing: every compared answer has the outcome it had.

## The sets

*Held out*: there is no record that the repository was used in developing skybox up to 0.12.2 ([how that is known](../real/README.md#what-this-set-is-not)). The lanes are public and are not held out. codebase-memory-mcp is 0.12.1 in every set.

| Set | Language | Kind | Questions | No rule scores | Held out for 0.12.2 | Language server |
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

*No rule scores*: questions whose key does not say which answer is right in a way a rule can read. The column *Questions* counts them, no other table does; [the scorer's README](../score/README.md#key-shapes-no-rule-scores) gives the reasons.

**Keys under `vendor/`.** 6 questions of php have their answer inside an installed package, and the job of the name matcher does not install packages, so they are not scored for it. The other tools are scored on them, though only the language server is given the packages.
