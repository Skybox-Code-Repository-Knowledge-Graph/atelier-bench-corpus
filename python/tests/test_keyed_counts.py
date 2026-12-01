"""Recount keyed counts of bench/tasks.json from the tree (issue #223).

The counts were made by hand, and nothing compared them with the code: one more line naming a
counted symbol, or one more report class, left the verifier and the suite green.

- nine references keys, refs-trait-usage among them: every line of the lane's .py files that
  names the symbol as code, under the references rule of the notes (a load of the name, an
  attribute access, a name an import statement binds), the line asked from excepted. Read from
  the syntax tree, so a comment or a docstring is never a site.
- refs-string-event-name: every line that holds the string literal, the line asked from excepted.
- impl-abstract-report: every class of the lane that subclasses the report base. A class that
  can be instantiated is counted; one that leaves an abstract method open is an optional site.
  Read from the loaded classes.
- resolution-calculate-through-binding: every method of the asked name that a class of the lane
  declares with a body. A def whose whole body is `...` is a Protocol stub and answers no call.

Limits, by name: the references recount matches the name, not the binding, so another object
of the same name would count, and it does not look inside string annotations. Three references
keys are therefore NOT recounted here: refs-money-class (13 of its sites are string forward
annotations), refs-dunder-call and refs-init-subclass-hook (their sites never spell the name). The second sees only classes a module of the three
packages defines at import time, and places a class on the first line of its source, which
for a decorated class would be the decorator (no report class carries one).
"""

from __future__ import annotations

import ast
import importlib
import inspect
import json
import pkgutil
import unittest
from pathlib import Path
from typing import Any

LANE = Path(__file__).resolve().parent.parent
ROOTS = ("atelier_core", "atelier_bench", "atelier_app", "atelier_frameworks", "tests", "bench")
TASKS = {task["id"]: task for task in json.loads((LANE / "bench" / "tasks.json").read_text(encoding="utf-8"))["tasks"]}


def line_of(site: dict[str, str]) -> str:
    """`file:line` of a file+needle pair; the needle must sit on exactly one line."""
    hits = [number for number, text in enumerate((LANE / site["file"]).read_text(encoding="utf-8").split("\n"), start=1) if site["needle"] in text]
    if len(hits) != 1:
        raise AssertionError(f"{site['file']}: needle {site['needle']!r} resolves to {len(hits)} lines")
    return f"{site['file']}:{hits[0]}"


def lines_naming(symbol: str) -> set[str]:
    """Every `file:line` of the lane on which code names `symbol`."""
    found: set[str] = set()
    for root in ROOTS:
        for path in sorted((LANE / root).rglob("*.py")):
            relative = path.relative_to(LANE).as_posix()
            for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"), filename=relative)):
                named = (
                    (isinstance(node, ast.Name) and node.id == symbol)
                    or (isinstance(node, ast.Attribute) and node.attr == symbol)
                    or (isinstance(node, ast.alias) and symbol in (node.name, node.asname))
                    or (isinstance(node, ast.ClassDef) and node.name == symbol)
                )
                if named:
                    found.add(f"{relative}:{node.lineno}")
    return found


NAME_REFERENCES = (
    "refs-trait-usage",
    "refs-decorator-usage",
    "refs-transition-to",
    "refs-consumed-quantity",
    "refs-dataset-seeded",
    "refs-row-from-cents",
    "refs-report-registry",
    "refs-cached-property",
    "refs-format-reference",
)


def is_stub(function: ast.FunctionDef) -> bool:
    """A def whose whole body is `...`: a Protocol or overload stub, which no call can run."""
    only = function.body[0] if len(function.body) == 1 else None
    return isinstance(only, ast.Expr) and isinstance(only.value, ast.Constant) and only.value.value is Ellipsis


def keyed_lines(expect: dict[str, Any]) -> list[str]:
    """The lines a references key lists: each known site once, each repeated site `lines` times."""
    keyed = [line_of(site) for site in expect.get("known_sites", [])]
    for group in expect.get("repeated_sites", []):
        source = (LANE / group["file"]).read_text(encoding="utf-8").splitlines()
        hits = [number for number, text in enumerate(source, start=1) if group["needle"] in text]
        if len(hits) != group["lines"]:
            raise AssertionError(f"{group['file']}: needle {group['needle']!r} sits on {len(hits)} lines, the key says {group['lines']}")
        keyed.extend(f"{group['file']}:{number}" for number in hits)
    return keyed


class KeyedCountsTest(unittest.TestCase):
    def test_references_count_every_line_that_names_the_symbol(self) -> None:
        for task_id in NAME_REFERENCES:
            with self.subTest(task=task_id):
                task = TASKS[task_id]
                counted = lines_naming(task["from"]["symbol"]) - {line_of(task["from"])}

                self.assertEqual(sorted(counted), sorted(keyed_lines(task["expect"])))
                self.assertEqual(len(counted), task["expect"]["exact_count"])

    def test_refs_string_event_name_counts_every_line_that_holds_the_literal(self) -> None:
        task = TASKS["refs-string-event-name"]
        literal = task["from"]["symbol"]
        counted: set[str] = set()
        for root in ROOTS:
            for path in sorted((LANE / root).rglob("*.py")):
                relative = path.relative_to(LANE).as_posix()
                for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"), filename=relative)):
                    if isinstance(node, ast.Constant) and node.value == literal:
                        counted.add(f"{relative}:{node.lineno}")
        counted -= {line_of(task["from"])}

        self.assertEqual(sorted(counted), sorted(keyed_lines(task["expect"])))
        self.assertEqual(len(counted), task["expect"]["exact_count"])

    def test_dispatch_count_lists_every_method_that_can_answer_the_call(self) -> None:
        task = TASKS["resolution-calculate-through-binding"]
        name = task["from"]["symbol"]
        counted: set[str] = set()
        for root in ROOTS:
            for path in sorted((LANE / root).rglob("*.py")):
                relative = path.relative_to(LANE).as_posix()
                for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"), filename=relative)):
                    if not isinstance(node, ast.ClassDef):
                        continue
                    for member in node.body:
                        if isinstance(member, ast.FunctionDef) and member.name == name and not is_stub(member):
                            counted.add(f"{relative}:{member.lineno}")

        self.assertEqual(sorted(counted), sorted(line_of(site) for site in task["expect"]["known_sites"]))
        self.assertEqual(len(counted), task["expect"]["exact_count"])
        self.assertIn(line_of(task["expect"]["candidate"]), counted)

    def test_impl_abstract_report_counts_every_concrete_subclass(self) -> None:
        task = TASKS["impl-abstract-report"]
        for package in ("atelier_core", "atelier_bench", "atelier_app"):
            for module in pkgutil.walk_packages([str(LANE / package)], prefix=f"{package}."):
                importlib.import_module(module.name)
        base_module = importlib.import_module(task["from"]["file"].removesuffix(".py").replace("/", "."))
        base = getattr(base_module, task["from"]["symbol"])

        concrete: list[str] = []
        abstract: list[str] = []
        pending = list(base.__subclasses__())
        seen: set[type] = set()
        while pending:
            cls = pending.pop()
            if cls in seen:
                continue
            seen.add(cls)
            pending.extend(cls.__subclasses__())
            file = Path(inspect.getsourcefile(cls) or "").resolve().relative_to(LANE).as_posix()
            at = f"{file}:{inspect.getsourcelines(cls)[1]}"
            (abstract if inspect.isabstract(cls) else concrete).append(at)

        self.assertEqual(sorted(concrete), sorted(line_of(site) for site in task["expect"]["implementations"]))
        self.assertEqual(len(concrete), task["expect"]["exact_count"])
        self.assertEqual(sorted(abstract), sorted(line_of(site) for site in task["expect"]["optional_sites"]))


if __name__ == "__main__":
    unittest.main()
