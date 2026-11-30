"""Recount two keyed counts of bench/tasks.json from the tree (issue #223).

Both counts were made by hand, and nothing compared them with the code: one more class naming
the mixin, or one more report class, left the verifier and the suite green.

- refs-trait-usage: every line of the lane's .py files that names the mixin class as code, under
  the references rule of the notes (a load of the name, an attribute access, a name an import
  statement binds), the class statement asked from excepted. Read from the syntax tree, so a
  comment or a docstring is never a site.
- impl-abstract-report: every class of the lane that subclasses the report base. A class that
  can be instantiated is counted; one that leaves an abstract method open is an optional site.
  Read from the loaded classes.

Limits, by name: the first recount matches the name, not the binding, so another object of the
same name would count (the lane has one); a name inside a string annotation is not looked for
(no line writes this one in a string). The second sees only classes a module of the three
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


class KeyedCountsTest(unittest.TestCase):
    def test_refs_trait_usage_counts_every_line_that_names_the_mixin(self) -> None:
        task = TASKS["refs-trait-usage"]
        counted = lines_naming(task["from"]["symbol"]) - {line_of(task["from"])}

        self.assertEqual(sorted(counted), sorted(line_of(site) for site in task["expect"]["known_sites"]))
        self.assertEqual(len(counted), task["expect"]["exact_count"])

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
