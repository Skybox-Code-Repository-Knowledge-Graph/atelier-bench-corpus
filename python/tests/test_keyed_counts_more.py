"""Recount the keyed counts that test_keyed_counts.py does not reach (issue #223, B4).

Every symbol, name and literal below is read from bench/tasks.json: this directory is part of what
the references recounts walk, and a name written here would be a site.

- refs-money-class: the lines naming the symbol as code, string forward annotations included (a
  string annotation is parsed and read as the expression it holds), optional sites excepted.
- refs-init-subclass-hook: the class statements whose bases reach the class that declares the
  hook; no site spells the hook's name, so the base chain is what is read.
- implementation and cardinality tasks on an ABC contract: every class of the lane that has the
  contract in its MRO, a concrete one counted, an abstract one an optional site. A class of the
  importable packages (atelier_core, atelier_bench, atelier_app) is read with the runtime (MRO,
  issubclass, abstractness); a class of tests/, bench/ and atelier_frameworks/ is read from its class
  statement: its bases by the name the file's imports give them (an alias is read back to the name it
  imports), a base outside the lane resolved through builtins or the file's own imports, read with
  dir() and counted under a contract its own MRO has (an alias another module re-exports under a
  different name), and a base that resolves to neither FAILS the test, naming the class and the base.
  card-rule-contract adds the values a dataclass constructor call builds (one per call); the virtual
  subclass of impl-intake-contract is read with issubclass; a Protocol contract is satisfied by shape,
  read as every concrete class of the lane that has each member the Protocol declares.
- multi-parent: the bases of the asked class statement.
- def-overload (the @overload stubs), def-string-key-dispatch (the methods whose name the string
  builds), def-dynamic-import-module (the modules the string can select), dir-mro-linearization
  (the bases in declaration order), imp-glob-import (the names __all__ lists).
- document_symbol: the names the file binds under the notes' rule, held against the key's own
  `symbols` list, the N its note states and min_symbols = floor(0.75 * N).
- call_hierarchy floors: the callers of the asked name. The notes call min_incoming a floor on
  callers set to the number listed, the tree may hold more: so a floor goes red when a listed caller
  stops calling and stays green when a caller is added.

NOT recounted here, by name: refs-dunder-call, whose three sites call an instance and so never
spell the name: they are counted by hand in the pull request body.

Limits, by name: names are matched as written, not by the symbol they bind, so a second class of the
same name would be told apart only by the assertion against the keyed lines.
"""

from __future__ import annotations

import ast
import builtins
import functools
import importlib
import inspect
import json
import pkgutil
import re
import sys
import unittest
from pathlib import Path
from typing import Any

LANE = Path(__file__).resolve().parent.parent
ROOTS = ("atelier_core", "atelier_bench", "atelier_app", "atelier_frameworks", "tests", "bench")
MANIFEST = json.loads((LANE / "bench" / "tasks.json").read_text(encoding="utf-8"))
TASKS = {task["id"]: task for task in MANIFEST["tasks"]}


def source_files(roots: tuple[str, ...] = ROOTS) -> list[Path]:
    return [path for root in roots for path in sorted((LANE / root).rglob("*.py"))]


TREES = {path.relative_to(LANE).as_posix(): ast.parse(path.read_text(encoding="utf-8")) for path in source_files()}


def line_of(site: dict[str, str]) -> str:
    """`file:line` of a file+needle pair; the needle must sit on exactly one line."""
    hits = [number for number, text in enumerate((LANE / site["file"]).read_text(encoding="utf-8").split("\n"), start=1) if site["needle"] in text]
    if len(hits) != 1:
        raise AssertionError(f"{site['file']}: needle {site['needle']!r} resolves to {len(hits)} lines")
    return f"{site['file']}:{hits[0]}"


def keyed_lines(expect: dict[str, Any]) -> list[str]:
    keyed = [line_of(site) for site in expect.get("known_sites", [])]
    for group in expect.get("repeated_sites", []):
        source = (LANE / group["file"]).read_text(encoding="utf-8").splitlines()
        hits = [number for number, text in enumerate(source, start=1) if group["needle"] in text]
        if len(hits) != group["lines"]:
            raise AssertionError(f"{group['file']}: needle {group['needle']!r} sits on {len(hits)} lines, the key says {group['lines']}")
        keyed.extend(f"{group['file']}:{number}" for number in hits)
    return keyed


def names_in(node: ast.AST, symbol: str) -> bool:
    return (
        (isinstance(node, ast.Name) and node.id == symbol)
        or (isinstance(node, ast.Attribute) and node.attr == symbol)
        or (isinstance(node, ast.alias) and symbol in (node.name, node.asname))
        or (isinstance(node, ast.ClassDef) and node.name == symbol)
    )


def annotation_strings(tree: ast.AST) -> list[ast.Constant]:
    """The string constants written in an annotation position: forward references."""
    found: list[ast.Constant] = []
    for node in ast.walk(tree):
        annotations: list[ast.expr | None] = []
        if isinstance(node, ast.arg):
            annotations.append(node.annotation)
        elif isinstance(node, ast.AnnAssign):
            annotations.append(node.annotation)
        elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            annotations.append(node.returns)
        for annotation in annotations:
            if annotation is not None:
                found.extend(part for part in ast.walk(annotation) if isinstance(part, ast.Constant) and isinstance(part.value, str))
    return found


def lines_naming_with_strings(symbol: str) -> set[str]:
    found: set[str] = set()
    for relative, tree in TREES.items():
        for node in ast.walk(tree):
            if names_in(node, symbol):
                found.add(f"{relative}:{node.lineno}")
        for constant in annotation_strings(tree):
            try:
                inner = ast.parse(constant.value, mode="eval")
            except SyntaxError:
                continue
            if any(names_in(part, symbol) for part in ast.walk(inner)):
                found.add(f"{relative}:{constant.lineno}")
    return found


MISSING: Any = object()


@functools.cache
def load_lane_classes() -> list[type]:
    """The classes of the packages that import without a framework: used for what only the runtime knows (abstractness, register())."""
    for package in ("atelier_core", "atelier_bench", "atelier_app"):
        for module in pkgutil.walk_packages([str(LANE / package)], prefix=f"{package}."):
            importlib.import_module(module.name)
    classes: list[type] = []
    for name, module in list(sys.modules.items()):
        if name.split(".")[0] in ("atelier_core", "atelier_bench", "atelier_app"):
            classes.extend(cls for _, cls in inspect.getmembers(module, inspect.isclass) if cls.__module__ == name)
    return sorted(set(classes), key=lambda cls: (cls.__module__, cls.__qualname__))


def lane_class_nodes() -> list[tuple[str, ast.ClassDef]]:
    """Every class statement of every file of the lane (ROOTS: tests/, bench/ and atelier_frameworks included), read from its tree."""
    return [(relative, node) for relative, tree in TREES.items() for node in ast.walk(tree) if isinstance(node, ast.ClassDef)]


@functools.cache
def lane_names() -> frozenset[str]:
    return frozenset(node.name for _, node in lane_class_nodes())


@functools.cache
def import_bindings(relative: str) -> dict[str, tuple[str, str | None]]:
    """The names the imports of a file bind, each with the module it comes from and the name it takes there (None for `import module`)."""
    found: dict[str, tuple[str, str | None]] = {}
    for node in ast.walk(TREES[relative]):
        if isinstance(node, ast.ImportFrom):
            module = "." * node.level + (node.module or "")
            found.update({(alias.asname or alias.name): (module, alias.name) for alias in node.names})
        elif isinstance(node, ast.Import):
            for alias in node.names:
                found[alias.asname or alias.name.split(".")[0]] = (alias.name if alias.asname else alias.name.split(".")[0], None)
    return found


def base_refs(relative: str, node: ast.ClassDef) -> list[tuple[str, ast.expr]]:
    """Each base of a class statement with the name it has where it is defined: the name an import alias takes, the attribute of a dotted base."""
    refs: list[tuple[str, ast.expr]] = []
    for base in node.bases:
        target = base.value if isinstance(base, ast.Subscript) else base
        if isinstance(target, ast.Name):
            bound = import_bindings(relative).get(target.id)
            refs.append((bound[1] if bound and bound[1] else target.id, target))
        elif isinstance(target, ast.Attribute):
            refs.append((target.attr, target))
        else:
            refs.append((ast.unparse(target), target))
    return refs


def base_names(relative: str, node: ast.ClassDef) -> list[str]:
    return [name for name, _ in base_refs(relative, node)]


def outside_base(relative: str, base: ast.expr) -> Any:
    """The object a base names through builtins or the imports of its file; MISSING where neither gives one."""
    chain: list[str] = []
    while isinstance(base, ast.Attribute):
        chain.append(base.attr)
        base = base.value
    if not isinstance(base, ast.Name):
        return MISSING
    bound = import_bindings(relative).get(base.id)
    try:
        if bound is None:
            found = getattr(builtins, base.id)
        elif bound[1] is None:
            found = importlib.import_module(bound[0])
        else:
            module = importlib.import_module(bound[0])
            found = getattr(module, bound[1]) if hasattr(module, bound[1]) else importlib.import_module(f"{bound[0]}.{bound[1]}")
        for part in reversed(chain):
            found = getattr(found, part)
    except Exception:
        return MISSING
    return found


def outside_bases(relative: str, node: ast.ClassDef) -> list[Any]:
    """The objects of the bases of a class statement that no lane class bears the name of. A base that resolves to none FAILS, naming
    the class and the base: a miss here would be a class counted by a base nobody read."""
    found: list[Any] = []
    for name, base in base_refs(relative, node):
        if name in lane_names():
            continue
        resolved = outside_base(relative, base)
        if resolved is MISSING:
            raise AssertionError(
                f"{relative}:{node.lineno}: class {node.name} has the base {ast.unparse(base)}, "
                "which is no lane class and resolves through neither builtins nor the imports of its file"
            )
        found.append(resolved)
    return found


@functools.cache
def lane_classes() -> list[tuple[str, ast.ClassDef, type | None]]:
    """Every class statement of the lane with the runtime class where the importable packages hold it: the runtime is the answer for
    what it can see (the MRO, however a base is imported; `hasattr`; `register()`), the class statements for what it cannot (tests/,
    bench/ and atelier_frameworks/, which are read, not imported: their bases are read through the file's import aliases, and every
    base outside the lane is resolved or fails)."""
    runtime = {at: cls for cls in load_lane_classes() if (at := class_at(cls)) is not None}
    entries = [(relative, node, runtime.get(f"{relative}:{node.lineno}")) for relative, node in lane_class_nodes()]
    for relative, node, cls in entries:
        if cls is None:
            outside_bases(relative, node)
    return entries


def classes_below(base: type) -> list[tuple[str, ast.ClassDef, type | None]]:
    """The classes that have `base` above them: by the MRO for a class the runtime holds, by base names through the lane's own classes
    otherwise; a base of a class statement that resolves outside the lane counts as `base` when its own MRO has `base` (an alias
    another module re-exports under a different name)."""
    parents: dict[str, set[str]] = {}
    for relative, node in lane_class_nodes():
        parents.setdefault(node.name, set()).update(base_names(relative, node))
    for relative, node, cls in lane_classes():
        if cls is None and any(isinstance(resolved, type) and base in resolved.__mro__ for resolved in outside_bases(relative, node)):
            parents[node.name].add(base.__name__)

    def reaches(name: str, seen: frozenset[str] = frozenset()) -> bool:
        return any(parent == base.__name__ or (parent not in seen and reaches(parent, seen | {name})) for parent in parents.get(name, ()))

    return [
        (relative, node, cls)
        for relative, node, cls in lane_classes()
        if (cls is not base and base in cls.__mro__ if cls is not None else node.name != base.__name__ and reaches(node.name))
    ]


def members_of(relative: str, node: ast.ClassDef, seen: frozenset[str] = frozenset()) -> set[str]:
    """The names the class statement binds in its body, those of every lane class it names as a base, and `dir()` of every base outside the lane."""
    found: set[str] = set()
    for item in node.body:
        if isinstance(item, (ast.FunctionDef, ast.AsyncFunctionDef)):
            found.add(item.name)
        elif isinstance(item, ast.Assign):
            found.update(target.id for target in item.targets if isinstance(target, ast.Name))
        elif isinstance(item, ast.AnnAssign) and isinstance(item.target, ast.Name):
            found.add(item.target.id)
    for name in base_names(relative, node):
        if name not in seen:
            for parent_file, parent in lane_class_nodes():
                if parent.name == name:
                    found |= members_of(parent_file, parent, seen | {node.name})
    for resolved in outside_bases(relative, node):
        found |= set(dir(resolved))
    return found


def is_abstract_method(item: ast.stmt) -> bool:
    return isinstance(item, (ast.FunctionDef, ast.AsyncFunctionDef)) and any(
        (isinstance(mark, ast.Name) and mark.id == "abstractmethod") or (isinstance(mark, ast.Attribute) and mark.attr == "abstractmethod")
        for mark in item.decorator_list
    )


def ast_abstract(relative: str, node: ast.ClassDef) -> bool:
    """Whether a class statement leaves an abstract method open: one declared abstract in it or in a lane class it names as a base, bound nowhere else."""
    declared: set[str] = set()
    defined: set[str] = set()
    seen: set[int] = set()

    def visit(file: str, current: ast.ClassDef) -> None:
        if id(current) in seen:
            return
        seen.add(id(current))
        for item in current.body:
            if isinstance(item, (ast.FunctionDef, ast.AsyncFunctionDef)):
                (declared if is_abstract_method(item) else defined).add(item.name)
        for name in base_names(file, current):
            for parent_file, parent in lane_class_nodes():
                if parent.name == name:
                    visit(parent_file, parent)

    visit(relative, node)
    return bool(declared - defined)


def abstract_at(relative: str, node: ast.ClassDef, cls: type | None) -> bool:
    """The runtime's answer where the class is importable here; otherwise the class statement's."""
    return inspect.isabstract(cls) if cls is not None else ast_abstract(relative, node)


def called_name(call: ast.Call) -> str | None:
    if isinstance(call.func, ast.Name):
        return call.func.id
    return call.func.attr if isinstance(call.func, ast.Attribute) else None


def class_at(cls: type) -> str | None:
    """The `file:line` of the class statement that declares the class, None for a class built without one (namedtuple, functional Enum, make_dataclass)."""
    file = Path(inspect.getsourcefile(cls) or "").resolve().relative_to(LANE).as_posix()
    line = next((node.lineno for node in ast.walk(TREES[file]) if isinstance(node, ast.ClassDef) and node.name == cls.__name__), None)
    return None if line is None else f"{file}:{line}"


def sites(expect: dict[str, Any], key: str) -> list[str]:
    return sorted(line_of(site) for site in expect.get(key, []))


def enclosing(tree: ast.AST) -> dict[int, ast.AST]:
    """Map each node id to the innermost function or lambda around it (the tree's root when none)."""
    holders: dict[int, ast.AST] = {}

    def walk(node: ast.AST, holder: ast.AST) -> None:
        for child in ast.iter_child_nodes(node):
            holders[id(child)] = holder
            walk(child, child if isinstance(child, (ast.FunctionDef, ast.AsyncFunctionDef, ast.Lambda)) else holder)

    walk(tree, tree)
    return holders


def bound_names(tree: ast.Module) -> list[str]:
    """The names the notes count: class and def statements at any depth; assignments and annotations at module scope or directly in a class body."""
    found: list[str] = []

    def targets(node: ast.stmt) -> list[str]:
        if isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name):
            return [node.target.id]
        if isinstance(node, ast.Assign):
            return [target.id for target in node.targets if isinstance(target, ast.Name)]
        return []

    def walk(body: list[ast.stmt], binds_values: bool) -> None:
        for node in body:
            if isinstance(node, ast.ClassDef):
                found.append(node.name)
                walk(node.body, True)
            elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                found.append(node.name)
                walk(node.body, False)
            elif binds_values:
                found.extend(targets(node))
            for field in ("body", "orelse", "finalbody", "handlers"):
                inner = getattr(node, field, None)
                if inner and not isinstance(node, (ast.ClassDef, ast.FunctionDef, ast.AsyncFunctionDef)):
                    walk([part for part in inner if isinstance(part, ast.stmt)], binds_values)

    walk(tree.body, True)
    return found


class KeyedCountsMoreTest(unittest.TestCase):
    def test_refs_money_class_counts_every_line_that_names_the_symbol(self) -> None:
        task = TASKS["refs-money-class"]
        counted = lines_naming_with_strings(task["from"]["symbol"]) - {line_of(task["from"])} - set(sites(task["expect"], "optional_sites"))

        self.assertEqual(sorted(counted), sorted(keyed_lines(task["expect"])))
        self.assertEqual(len(counted), task["expect"]["exact_count"])

    def test_refs_init_subclass_hook_counts_the_class_statements_under_the_base(self) -> None:
        task = TASKS["refs-init-subclass-hook"]
        declaring = next(
            node.name
            for node in ast.walk(TREES[task["from"]["file"]])
            if isinstance(node, ast.ClassDef) and node.lineno <= int(line_of(task["from"]).rsplit(":", 1)[1]) <= node.end_lineno
        )
        classes = [
            (relative, node)
            for relative, tree in TREES.items()
            for node in ast.walk(tree)
            if isinstance(node, ast.ClassDef)
        ]
        bases = {node.name: [base.id for base in node.bases if isinstance(base, ast.Name)] for _, node in classes}

        def reaches(name: str, seen: frozenset[str] = frozenset()) -> bool:
            return any(parent == declaring or (parent not in seen and reaches(parent, seen | {name})) for parent in bases.get(name, []))

        counted = sorted(f"{relative}:{node.lineno}" for relative, node in classes if reaches(node.name))

        self.assertEqual(counted, sorted(keyed_lines(task["expect"])))
        self.assertEqual(len(counted), task["expect"]["exact_count"])

    def test_abc_contracts_count_every_class_that_has_them_in_the_mro(self) -> None:
        for task_id in ("impl-report-contract", "impl-notifier-contract", "card-report-contract", "card-rule-contract"):
            with self.subTest(task=task_id):
                task = TASKS[task_id]
                module = importlib.import_module(task["from"]["file"].removesuffix(".py").replace("/", "."))
                under = classes_below(getattr(module, task["from"]["symbol"]))
                concrete = sorted(f"{relative}:{node.lineno}" for relative, node, cls in under if not abstract_at(relative, node, cls))
                abstract = sorted(f"{relative}:{node.lineno}" for relative, node, cls in under if abstract_at(relative, node, cls))
                expect = task["expect"]
                values: list[str] = []
                if "structural_count" in expect:
                    # the structural values: constructor calls of the dataclass the key's value lines name, in every file of the lane
                    value_sites = [site for site in expect["implementations"] if not re.match(r"\s*class\s", site["needle"])]
                    constructor = re.match(r"\s*(\w+)\(", value_sites[0]["needle"]).group(1)
                    for relative, tree in TREES.items():
                        values.extend(
                            f"{relative}:{node.lineno}"
                            for node in ast.walk(tree)
                            if isinstance(node, ast.Call) and called_name(node) == constructor
                        )

                self.assertEqual(sorted(concrete + values), sites(expect, "implementations"))
                self.assertEqual(len(concrete) + len(values), expect["exact_count"])
                if "nominal_count" in expect:
                    self.assertEqual(len(concrete), expect["nominal_count"])
                    self.assertEqual(len(values), expect["structural_count"])
                self.assertEqual(abstract, sites(expect, "optional_sites"))

    def test_the_virtual_subclass_is_counted_with_the_nominal_ones(self) -> None:
        task = TASKS["impl-intake-contract"]
        module = importlib.import_module(task["from"]["file"].removesuffix(".py").replace("/", "."))
        base = getattr(module, task["from"]["symbol"])
        registered = {f"{relative}:{node.lineno}" for relative, node, cls in lane_classes() if cls is not None and cls is not base and issubclass(cls, base)}
        counted = sorted(registered | {f"{relative}:{node.lineno}" for relative, node, _ in classes_below(base)})

        self.assertEqual(counted, sites(task["expect"], "implementations"))
        self.assertEqual(len(counted), task["expect"]["exact_count"])
        keyed_lines(task["expect"])

    def test_protocol_contracts_count_every_concrete_class_with_the_members(self) -> None:
        for task_id in ("impl-invoice-calculator", "impl-repository-generic"):
            with self.subTest(task=task_id):
                task = TASKS[task_id]
                protocol_name = task["from"]["symbol"]
                protocol = next(node for _, node in lane_class_nodes() if node.name == protocol_name)
                members = {
                    item.name
                    for item in protocol.body
                    if isinstance(item, (ast.FunctionDef, ast.AsyncFunctionDef)) and not item.name.startswith("_")
                }
                # a class the runtime holds is asked with hasattr (members come from any base, in the lane or not); a class only
                # a class statement describes (tests/, bench/, atelier_frameworks/) has the members its own bases in the lane bind
                counted = sorted(
                    f"{relative}:{node.lineno}"
                    for relative, node, cls in lane_classes()
                    if node.name != protocol_name
                    and "Protocol" not in base_names(relative, node)
                    and not (cls is not None and getattr(cls, "_is_protocol", False))
                    and not abstract_at(relative, node, cls)
                    and (all(hasattr(cls, name) for name in members) if cls is not None else members <= members_of(relative, node))
                )

                self.assertEqual(counted, sites(task["expect"], "implementations"))
                self.assertEqual(len(counted), task["expect"]["exact_count"])

    def test_multi_parent_counts_the_bases_of_the_class_statement(self) -> None:
        for task_id in ("parents-contract-three", "parents-class-one-plus-two"):
            with self.subTest(task=task_id):
                task = TASKS[task_id]
                node = next(
                    candidate
                    for candidate in ast.walk(TREES[task["from"]["file"]])
                    if isinstance(candidate, ast.ClassDef) and candidate.name == task["from"]["symbol"]
                )
                bases = [base.id for base in node.bases if isinstance(base, ast.Name)]
                keyed = [re.match(r"\s*class\s+(\w+)", site["needle"]).group(1) for site in task["expect"]["implementations"]]
                for site in task["expect"]["implementations"]:
                    line_of(site)

                self.assertEqual(sorted(bases), sorted(keyed))
                self.assertEqual(len(bases), task["expect"]["exact_count"])
                if "extends_count" in task["expect"]:
                    self.assertEqual(1, task["expect"]["extends_count"])
                    self.assertEqual(len(bases) - 1, task["expect"]["implements_count"])

    def test_definition_lists_follow_the_tree(self) -> None:
        overload = TASKS["def-overload"]
        stubs = sorted(
            f"{relative}:{node.lineno}"
            for relative, tree in TREES.items()
            for node in ast.walk(tree)
            if isinstance(node, ast.FunctionDef)
            and node.name == overload["from"]["symbol"]
            and any((isinstance(d, ast.Name) and d.id == "overload") or (isinstance(d, ast.Attribute) and d.attr == "overload") for d in node.decorator_list)
        )
        self.assertEqual(stubs, sorted(keyed_lines(overload["expect"])))
        self.assertEqual(len(stubs), overload["expect"]["exact_count"])

        dispatch = TASKS["def-string-key-dispatch"]
        prefix = re.search(r'f"(\w+)\{', dispatch["from"]["needle"]).group(1)
        file = dispatch["from"]["file"]
        at = int(line_of(dispatch["from"]).rsplit(":", 1)[1])
        owner = next(node for node in ast.walk(TREES[file]) if isinstance(node, ast.ClassDef) and node.lineno <= at <= node.end_lineno)
        methods = sorted(f"{file}:{node.lineno}" for node in owner.body if isinstance(node, ast.FunctionDef) and node.name.startswith(prefix))
        self.assertEqual(methods, sorted(keyed_lines(dispatch["expect"])))
        self.assertEqual(len(methods), dispatch["expect"]["exact_count"])

        modules = TASKS["def-dynamic-import-module"]
        package = re.search(r'f"([\w.]+)\.\{', modules["from"]["needle"]).group(1).replace(".", "/")
        selected = sorted(path.relative_to(LANE).as_posix() for path in (LANE / package).glob("*.py") if path.name != "__init__.py")
        self.assertEqual(selected, sorted(site["file"] for site in modules["expect"]["known_sites"]))
        self.assertEqual(len(selected), modules["expect"]["exact_count"])
        keyed_lines(modules["expect"])

    def test_the_mro_key_lists_the_bases_in_declaration_order(self) -> None:
        task = TASKS["dir-mro-linearization"]
        node = next(node for node in ast.walk(TREES[task["from"]["file"]]) if isinstance(node, ast.ClassDef) and node.name == task["from"]["symbol"])
        bases = [base.id for base in node.bases if isinstance(base, ast.Name)]
        keyed = [re.match(r"\s*class\s+(\w+)", site["needle"]).group(1) for site in task["expect"]["known_sites"]]
        keyed_lines(task["expect"])

        self.assertEqual(bases, keyed)
        self.assertEqual(len(bases), task["expect"]["exact_count"])

    def test_the_glob_import_binds_the_names_all_lists(self) -> None:
        task = TASKS["imp-glob-import"]
        target = importlib.import_module("atelier_bench." + task["from"]["symbol"])

        self.assertEqual(len(target.__all__), task["expect"]["exact_count"])
        for site in task["expect"]["known_sites"]:
            line_of(site)
        for name in task["expect"]["must_include"]:
            self.assertTrue(hasattr(target, name), name)

    def test_document_symbols_follow_the_file(self) -> None:
        for task in (task for task in MANIFEST["tasks"] if task["surface"] == "document_symbol"):
            with self.subTest(task=task["id"]):
                names = bound_names(TREES[task["from"]["file"]])
                stated = int(re.search(r"N = (\d+)", task["note"]).group(1))

                self.assertEqual(sorted(names), sorted(task["expect"]["symbols"]))
                self.assertEqual(len(names), stated)
                self.assertEqual(task["expect"]["min_symbols"], stated * 3 // 4)
                for name in task["expect"]["must_include"]:
                    self.assertIn(name, names)

    def test_call_hierarchy_floors_follow_the_callers(self) -> None:
        for task in (task for task in MANIFEST["tasks"] if task["surface"] == "call_hierarchy" and "min_incoming" in task["expect"]):
            with self.subTest(task=task["id"]):
                symbol = task["from"]["symbol"]
                callers: set[tuple[str, int]] = set()
                call_lines: dict[str, tuple[str, int]] = {}
                for relative, tree in TREES.items():
                    holders = enclosing(tree)
                    for node in ast.walk(tree):
                        if isinstance(node, ast.Call) and ((isinstance(node.func, ast.Attribute) and node.func.attr == symbol) or (isinstance(node.func, ast.Name) and node.func.id == symbol)):
                            holder = holders.get(id(node), tree)
                            caller = (relative, getattr(holder, "lineno", 0))
                            callers.add(caller)
                            call_lines[f"{relative}:{node.lineno}"] = caller

                listed = [line_of(site) for site in task["expect"]["incoming_includes"]]
                self.assertEqual(task["expect"]["min_incoming"], len(listed))
                for at in listed:
                    self.assertIn(at, call_lines)
                self.assertEqual(len({call_lines[at] for at in listed}), len(listed))
                self.assertGreaterEqual(len(callers), task["expect"]["min_incoming"])


if __name__ == "__main__":
    unittest.main()
