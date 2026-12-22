package tests

// Recounts the remaining keyed counts of bench/tasks.json from the type-checked tree (issue #223,
// B4). Every number, anchor and name is read from the manifest: this file names no counted symbol,
// and it resolves identifiers by object identity, so it could not add a site to a count even if
// it did (it imports none of the lane's packages).
//
// The tree is read with the standard library alone: every .go file the build selects (go/build's
// constraint matching: tags, GOOS and _test suffixes), tests included, and the never-compiled
// fixtures/broken-syntax left out, is parsed and type-checked by go/types; a package's own
// in-package test files are checked with it, an external _test package is checked beside it. The
// lane's packages import each other through a loader of this file; the standard library comes from
// the source importer; a package outside both (the web frameworks under frameworks/) is replaced
// by an empty stub, so an expression that needs one of its types is untyped (the lane's counted
// symbols appear in none).
//
//   - references (13 ids): the lines whose identifiers resolve, by Info.Uses, to the asked
//     object, under the notes' rule (6); the declaration line asked from is not counted. A type
//     switch guard has no object of its own, so the objects are the per-clause implicit ones.
//   - implementation / cardinality (9 ids): the concrete, non-generic, package-level named types
//     whose value or pointer method set satisfies the contract (go/types.Implements), a generic
//     contract under the instantiation the type's own method signatures fix; the interfaces whose
//     method set contains the contract's are the optional sites. The rule contract also counts the
//     struct values of the one type the key anchors on a literal line.
//   - card-embedded-promotion: the methods the struct's method set gains and it declares none of.
//   - parents (2 ids): the embedded fields of an interface or a struct; the extends parent is the
//     embedded type declared beside the asked type, the others are implements.
//   - arity: the parameters of the asked signature, not its groups.
//   - document_symbol (2 ids): the names the file declares under rule (10), held against the key's
//     `symbols`, the N the note states and min_symbols = floor(0.75 N).
//   - call_hierarchy: distinct FUNCTIONS whose body holds a call that resolves to the asked method.
//   - resolution through the binding (1 id): the methods of the types the container is built with.
//
// FLOORS, by direction: the caller floor ("at least") goes red when a listed caller stops calling
// or the tree falls below it, and stays green when a caller is added; the document-symbol lists
// are exact both ways.
//
// Limits, by name: only package-level named types are candidates for an implementation count;
// a generic contract is instantiated with one type argument (the lane has no contract with two);
// an external package is a stub, as above.

import (
	"encoding/json"
	"errors"
	"fmt"
	"go/ast"
	"go/build"
	"go/importer"
	"go/parser"
	"go/token"
	"go/types"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"sync"
	"testing"
)

type recountSite struct {
	File       string `json:"file"`
	Needle     string `json:"needle"`
	Symbol     string `json:"symbol"`
	Occurrence int    `json:"occurrence"`
	Lines      int    `json:"lines"`
}

type recountTask struct {
	ID     string      `json:"id"`
	From   recountSite `json:"from"`
	Note   string      `json:"note"`
	Expect struct {
		ExactCount       *int            `json:"exact_count"`
		NominalCount     *int            `json:"nominal_count"`
		StructuralCount  *int            `json:"structural_count"`
		ExtendsCount     *int            `json:"extends_count"`
		ImplementsCount  *int            `json:"implements_count"`
		MinIncoming      *int            `json:"min_incoming"`
		MinSymbols       *int            `json:"min_symbols"`
		KnownSites       []recountSite   `json:"known_sites"`
		RepeatedSites    []recountSite   `json:"repeated_sites"`
		Implementations  []recountSite   `json:"implementations"`
		OptionalSites    []recountSite   `json:"optional_sites"`
		IncomingIncludes []recountSite   `json:"incoming_includes"`
		Symbols          []string        `json:"symbols"`
		MustInclude      json.RawMessage `json:"must_include"`
	} `json:"expect"`
}

// recountMustInclude reads the names a must_include list holds (the field is a list of names, or a
// string on a task of another kind).
func recountMustInclude(task recountTask) []string {
	var names []string
	if err := json.Unmarshal(task.Expect.MustInclude, &names); err != nil {
		return nil
	}
	return names
}

func recountManifestTask(t *testing.T, id string) recountTask {
	t.Helper()
	raw, err := os.ReadFile(filepath.Join(laneRoot, "bench", "tasks.json"))
	if err != nil {
		t.Fatal(err)
	}
	var manifest struct {
		Tasks []recountTask `json:"tasks"`
	}
	if err := json.Unmarshal(raw, &manifest); err != nil {
		t.Fatal(err)
	}
	for _, task := range manifest.Tasks {
		if task.ID == id {
			return task
		}
	}
	t.Fatalf("%s is not in bench/tasks.json", id)
	return recountTask{}
}

type recountPackage struct {
	path  string
	files []*ast.File
	pkg   *types.Package
	errs  []error
}

type recountLane struct {
	fset     *token.FileSet
	info     *types.Info
	pkgs     map[string]*recountPackage
	ordered  []*recountPackage
	files    map[string]*ast.File
	stubbed  map[string]bool
	external types.Importer
}

var (
	recountOnce sync.Once
	recountTree *recountLane
	recountErr  error
)

func recountLoaded(t *testing.T) *recountLane {
	t.Helper()
	recountOnce.Do(func() { recountTree, recountErr = recountLoad() })
	if recountErr != nil {
		t.Fatal(recountErr)
	}
	return recountTree
}

// Import makes the lane its own importer.
func (l *recountLane) Import(path string) (*types.Package, error) {
	if p, ok := l.pkgs[path]; ok {
		return l.check(p), nil
	}
	if pkg, err := l.external.Import(path); err == nil {
		return pkg, nil
	}
	stub := types.NewPackage(path, filepath.Base(path))
	stub.MarkComplete()
	l.stubbed[path] = true
	return stub, nil
}

func (l *recountLane) check(p *recountPackage) *types.Package {
	if p.pkg != nil {
		return p.pkg
	}
	p.pkg = types.NewPackage(p.path, p.files[0].Name.Name)
	config := types.Config{Importer: l, FakeImportC: true, Error: func(err error) { p.errs = append(p.errs, err) }}
	checked, _ := config.Check(p.path, l.fset, p.files, l.info)
	if checked != nil {
		p.pkg = checked
	}
	return p.pkg
}

func recountLoad() (*recountLane, error) {
	module, err := os.ReadFile(filepath.Join(laneRoot, "go.mod"))
	if err != nil {
		return nil, err
	}
	modulePath := strings.Fields(strings.SplitN(string(module), "\n", 2)[0])[1]
	replaced := map[string]string{}
	for _, found := range regexp.MustCompile(`(?m)^replace\s+(\S+)\s+=>\s+\./(\S+)`).FindAllStringSubmatch(string(module), -1) {
		replaced[found[2]] = found[1]
	}

	fset := token.NewFileSet()
	lane := &recountLane{
		fset: fset,
		info: &types.Info{
			Types:      map[ast.Expr]types.TypeAndValue{},
			Defs:       map[*ast.Ident]types.Object{},
			Uses:       map[*ast.Ident]types.Object{},
			Implicits:  map[ast.Node]types.Object{},
			Selections: map[*ast.SelectorExpr]*types.Selection{},
		},
		pkgs:     map[string]*recountPackage{},
		stubbed:  map[string]bool{},
		files:    map[string]*ast.File{},
		external: importer.ForCompiler(fset, "source", nil),
	}

	// the build the notes define: CI's linux/amd64, whatever machine runs this test. The source
	// importer reads build.Default for the standard library (a _linux.go file of the lane takes
	// syscall names only linux has), so it is switched for the load and put back after it: the
	// other tests of the package read the host's.
	host := build.Default
	defer func() { build.Default = host }()
	build.Default.GOOS, build.Default.GOARCH, build.Default.CgoEnabled = "linux", "amd64", false
	compiled := build.Default

	err = filepath.WalkDir(laneRoot, func(path string, entry os.DirEntry, walkErr error) error {
		if walkErr != nil || !entry.IsDir() {
			return walkErr
		}
		if name := entry.Name(); name == "fixtures" || name == "vendor" || name == "testdata" || (strings.HasPrefix(name, ".") && name != "..") {
			return filepath.SkipDir
		}
		rel, err := filepath.Rel(laneRoot, path)
		if err != nil {
			return err
		}
		rel = filepath.ToSlash(rel)
		importPath := modulePath
		if rel != "." {
			importPath = modulePath + "/" + rel
			for dir, replacement := range replaced {
				if rel == dir || strings.HasPrefix(rel, dir+"/") {
					importPath = replacement + strings.TrimPrefix(rel, dir)
				}
			}
		}
		listing, err := os.ReadDir(path)
		if err != nil {
			return err
		}
		for _, item := range listing {
			if item.IsDir() || !strings.HasSuffix(item.Name(), ".go") {
				continue
			}
			if ok, matchErr := compiled.MatchFile(path, item.Name()); matchErr != nil || !ok {
				continue
			}
			file, err := parser.ParseFile(fset, filepath.Join(path, item.Name()), nil, parser.SkipObjectResolution)
			if err != nil {
				return err
			}
			key := importPath
			if strings.HasSuffix(item.Name(), "_test.go") && strings.HasSuffix(file.Name.Name, "_test") {
				key += "_test"
			}
			if lane.pkgs[key] == nil {
				lane.pkgs[key] = &recountPackage{path: key}
				lane.ordered = append(lane.ordered, lane.pkgs[key])
			}
			lane.pkgs[key].files = append(lane.pkgs[key].files, file)
			lane.files[filepath.ToSlash(filepath.Join(rel, item.Name()))] = file
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	for _, p := range lane.ordered {
		lane.check(p)
	}
	if errs := lane.laneTypeErrors(); len(errs) > 0 {
		return nil, fmt.Errorf("the lane does not type-check, so a use could be missing from a count:\n%s", strings.Join(errs, "\n"))
	}
	return lane, nil
}

// laneTypeErrors lists the type errors of the lane, except one kind: a file that imports a package
// this test could not resolve (a framework: its stub declares nothing) is let off the errors
// "undefined: <stub>.X", the names it takes from the stub, and only those. Any other error of the
// same file or package (a wrong type, an unresolved name of the lane) is still a lane that does
// not type-check.
func (l *recountLane) laneTypeErrors() []string {
	var found []string
	for _, p := range l.ordered {
		stubs := map[string][]string{} // file name -> the identifiers its stubbed imports are spelled with
		for _, file := range p.files {
			filename := l.fset.Position(file.Pos()).Filename
			for _, spec := range file.Imports {
				path, err := strconv.Unquote(spec.Path.Value)
				if err != nil || !l.stubbed[path] {
					continue
				}
				ident := filepath.Base(path)
				if spec.Name != nil {
					ident = spec.Name.Name
				}
				stubs[filename] = append(stubs[filename], ident)
			}
		}
		for _, err := range p.errs {
			var typed types.Error
			if errors.As(err, &typed) && undefinedInStub(typed.Msg, stubs[l.fset.Position(typed.Pos).Filename]) {
				continue
			}
			found = append(found, p.path+": "+err.Error())
		}
	}
	return found
}

func undefinedInStub(message string, idents []string) bool {
	for _, ident := range idents {
		if regexp.MustCompile(`^undefined: ` + regexp.QuoteMeta(ident) + `\.\w+$`).MatchString(message) {
			return true
		}
	}
	return false
}

// at is "file:line" of a position, the file relative to the lane root.
func (l *recountLane) at(pos token.Pos) string {
	position := l.fset.Position(pos)
	rel, err := filepath.Rel(laneRoot, position.Filename)
	if err != nil {
		rel = position.Filename
	}
	return fmt.Sprintf("%s:%d", filepath.ToSlash(rel), position.Line)
}

func recountNeedleLines(t *testing.T, site recountSite) []string {
	t.Helper()
	source, err := os.ReadFile(filepath.Join(laneRoot, site.File))
	if err != nil {
		t.Fatal(err)
	}
	var lines []string
	for index, line := range strings.Split(string(source), "\n") {
		if strings.Contains(line, site.Needle) {
			lines = append(lines, fmt.Sprintf("%s:%d", site.File, index+1))
		}
	}
	return lines
}

func recountOneLine(t *testing.T, site recountSite) string {
	t.Helper()
	lines := recountNeedleLines(t, site)
	if len(lines) != 1 {
		t.Fatalf("%s: needle %q resolves to %d lines", site.File, site.Needle, len(lines))
	}
	return lines[0]
}

func recountLines(t *testing.T, sites []recountSite) []string {
	t.Helper()
	var lines []string
	for _, site := range sites {
		lines = append(lines, recountOneLine(t, site))
	}
	return lines
}

// recountKeyed lists the lines of a references key: known_sites plus every line of repeated_sites.
func recountKeyed(t *testing.T, task recountTask) []string {
	t.Helper()
	keyed := recountLines(t, task.Expect.KnownSites)
	for _, site := range task.Expect.RepeatedSites {
		lines := recountNeedleLines(t, site)
		if len(lines) != site.Lines {
			t.Fatalf("%s: repeated needle %q matches %d lines, the key says %d", site.File, site.Needle, len(lines), site.Lines)
		}
		keyed = append(keyed, lines...)
	}
	return keyed
}

func recountSame(t *testing.T, label string, got, want []string) {
	t.Helper()
	got = append([]string(nil), got...)
	want = append([]string(nil), want...)
	sort.Strings(got)
	sort.Strings(want)
	if strings.Join(got, "\n") != strings.Join(want, "\n") {
		t.Errorf("%s: the tree has\n%s\nthe key lists\n%s", label, strings.Join(got, "\n"), strings.Join(want, "\n"))
	}
}

func recountCount(t *testing.T, label string, got int, want *int) {
	t.Helper()
	if want == nil {
		t.Fatalf("%s: the key states no count", label)
	}
	if got != *want {
		t.Errorf("%s: %d in the tree, the key says %d", label, got, *want)
	}
}

func recountOrigin(obj types.Object) types.Object {
	switch o := obj.(type) {
	case *types.Func:
		return o.Origin()
	case *types.Var:
		return o.Origin()
	}
	return obj
}

// asked returns the objects the identifier the task starts on denotes: its definition, the
// object it uses, or, for a type switch guard, the implicit object of every clause.
func (l *recountLane) asked(t *testing.T, from recountSite) []types.Object {
	t.Helper()
	declared := recountOneLine(t, from)
	file := l.files[from.File]
	if file == nil {
		t.Fatalf("%s is not a file of the type-checked tree", from.File)
	}
	var idents []*ast.Ident
	ast.Inspect(file, func(node ast.Node) bool {
		if id, ok := node.(*ast.Ident); ok && id.Name == from.Symbol && l.at(id.Pos()) == declared {
			idents = append(idents, id)
		}
		return true
	})
	index := 0
	if from.Occurrence > 0 {
		index = from.Occurrence - 1
	}
	if index >= len(idents) {
		t.Fatalf("%s: %d identifiers named %s on %s", from.File, len(idents), from.Symbol, declared)
	}
	id := idents[index]
	if obj := l.info.Defs[id]; obj != nil {
		return []types.Object{recountOrigin(obj)}
	}
	if obj := l.info.Uses[id]; obj != nil {
		return []types.Object{recountOrigin(obj)}
	}
	var guards []types.Object
	ast.Inspect(file, func(node ast.Node) bool {
		if sw, ok := node.(*ast.TypeSwitchStmt); ok {
			if assign, ok := sw.Assign.(*ast.AssignStmt); ok && len(assign.Lhs) == 1 && assign.Lhs[0] == ast.Expr(id) {
				for _, clause := range sw.Body.List {
					if implicit := l.info.Implicits[clause]; implicit != nil {
						guards = append(guards, implicit)
					}
				}
			}
		}
		return true
	})
	if len(guards) == 0 {
		t.Fatalf("%s: %s on %s denotes no object", from.File, from.Symbol, declared)
	}
	return guards
}

func (l *recountLane) usesOf(objects []types.Object) map[string]bool {
	asked := map[types.Object]bool{}
	for _, obj := range objects {
		asked[obj] = true
	}
	lines := map[string]bool{}
	for id, obj := range l.info.Uses {
		if asked[recountOrigin(obj)] {
			lines[l.at(id.Pos())] = true
		}
	}
	return lines
}

func TestReferenceCountsFollowTheTypeCheckedTree(t *testing.T) {
	ids := []string{
		"refs-consumed-quantity", "refs-transition-to", "refs-dataset-seeded", "refs-row-from-cents",
		"refs-report-registry", "refs-rule-registry", "refs-string-event-name", "refs-promoted-method-call",
		"refs-func-type-handler", "refs-money-class", "refs-short-var-redeclaration",
		"refs-promotion-depth-loser", "refs-type-switch-guard",
	}
	lane := recountLoaded(t)
	for _, id := range ids {
		t.Run(id, func(t *testing.T) {
			task := recountManifestTask(t, id)
			counted := lane.usesOf(lane.asked(t, task.From))
			delete(counted, recountOneLine(t, task.From))
			var got []string
			for at := range counted {
				got = append(got, at)
			}
			recountSame(t, id+": sites", got, recountKeyed(t, task))
			recountCount(t, id+": exact_count", len(got), task.Expect.ExactCount)
		})
	}
}

// ---------------------------------------------------------------- implementors

func (l *recountLane) namedTypes() []*types.TypeName {
	var found []*types.TypeName
	for _, p := range l.ordered {
		if p.pkg == nil {
			continue
		}
		scope := p.pkg.Scope()
		for _, name := range scope.Names() {
			if obj, ok := scope.Lookup(name).(*types.TypeName); ok && !obj.IsAlias() {
				found = append(found, obj)
			}
		}
	}
	return found
}

func recountSignatureTypes(candidate types.Type) []types.Type {
	var found []types.Type
	add := func(typ types.Type) {
		for _, seen := range found {
			if types.Identical(seen, typ) {
				return
			}
		}
		found = append(found, typ)
	}
	set := types.NewMethodSet(types.NewPointer(candidate))
	for index := 0; index < set.Len(); index++ {
		if sig, ok := set.At(index).Type().(*types.Signature); ok {
			for position := 0; position < sig.Params().Len(); position++ {
				add(sig.Params().At(position).Type())
			}
			for position := 0; position < sig.Results().Len(); position++ {
				add(sig.Results().At(position).Type())
			}
		}
	}
	return found
}

// satisfies: the value or pointer method set of candidate holds the contract's methods; a
// generic contract is instantiated with each type its method signatures mention.
func recountSatisfies(candidate types.Type, contract *types.Named) bool {
	holds := func(iface *types.Interface) bool {
		return types.Implements(candidate, iface) || types.Implements(types.NewPointer(candidate), iface)
	}
	if contract.TypeParams().Len() == 0 {
		iface, ok := contract.Underlying().(*types.Interface)
		return ok && holds(iface)
	}
	for _, arg := range recountSignatureTypes(candidate) {
		instance, err := types.Instantiate(nil, contract, []types.Type{arg}, false)
		if err != nil {
			continue
		}
		if iface, ok := instance.Underlying().(*types.Interface); ok && holds(iface) {
			return true
		}
	}
	return false
}

func (l *recountLane) contract(t *testing.T, from recountSite) *types.Named {
	t.Helper()
	objects := l.asked(t, from)
	named, ok := objects[0].Type().(*types.Named)
	if !ok || named.TypeParams().Len() > 1 {
		t.Fatalf("%s: the asked declaration is not a named type with at most one type parameter", from.Symbol)
	}
	if _, isInterface := named.Underlying().(*types.Interface); !isInterface {
		t.Fatalf("%s: the asked declaration is not an interface", from.Symbol)
	}
	return named
}

// implementors are the concrete types that satisfy the contract, interfaces the optional ones.
func (l *recountLane) implementors(contract *types.Named) (concrete, interfaces []*types.TypeName) {
	for _, obj := range l.namedTypes() {
		named, ok := obj.Type().(*types.Named)
		if !ok || named == contract.Origin() || named.TypeParams().Len() > 0 && !recountIsInterface(named) {
			continue
		}
		if recountIsInterface(named) {
			if recountInterfaceHolds(named, contract) {
				interfaces = append(interfaces, obj)
			}
			continue
		}
		if recountSatisfies(named, contract) {
			concrete = append(concrete, obj)
		}
	}
	return concrete, interfaces
}

func recountIsInterface(named *types.Named) bool {
	_, ok := named.Underlying().(*types.Interface)
	return ok
}

// recountInterfaceHolds: the method set of the interface contains the contract's.
func recountInterfaceHolds(other *types.Named, contract *types.Named) bool {
	var wanted *types.Interface
	if contract.TypeParams().Len() == 0 {
		wanted, _ = contract.Underlying().(*types.Interface)
	} else {
		if other.TypeParams().Len() == 0 {
			return false
		}
		instance, err := types.Instantiate(nil, contract, []types.Type{other.TypeParams().At(0)}, false)
		if err != nil {
			return false
		}
		wanted, _ = instance.Underlying().(*types.Interface)
	}
	return wanted != nil && types.Implements(other, wanted)
}

func (l *recountLane) declared(objects []*types.TypeName) []string {
	var lines []string
	for _, obj := range objects {
		lines = append(lines, l.at(obj.Pos()))
	}
	return lines
}

func TestImplementorCountsFollowTheTypeCheckedTree(t *testing.T) {
	ids := []string{
		"impl-report-contract", "impl-notifier-contract", "impl-invoice-calculator", "impl-repository-generic",
		"impl-structural-no-assertion", "impl-exporter-contract", "impl-through-embedded-interface",
		"impl-sealed-unexported-method", "card-report-contract",
	}
	lane := recountLoaded(t)
	for _, id := range ids {
		t.Run(id, func(t *testing.T) {
			task := recountManifestTask(t, id)
			concrete, interfaces := lane.implementors(lane.contract(t, task.From))
			recountSame(t, id+": implementations", lane.declared(concrete), recountLines(t, task.Expect.Implementations))
			recountCount(t, id+": exact_count", len(concrete), task.Expect.ExactCount)
			recountSame(t, id+": optional_sites", lane.declared(interfaces), recountLines(t, task.Expect.OptionalSites))
		})
	}
}

func TestRuleContractCountsNominalAndStructuralValues(t *testing.T) {
	task := recountManifestTask(t, "card-rule-contract")
	lane := recountLoaded(t)
	contract := lane.contract(t, task.From)
	concrete, interfaces := lane.implementors(contract)

	// The key anchors the structural half on literal lines: the type of the literal found on the
	// first anchor that is not a type declaration is the one whose values are counted.
	declaredAt := map[string]bool{}
	for _, obj := range concrete {
		declaredAt[lane.at(obj.Pos())] = true
	}
	var literalAnchors []string
	for _, at := range recountLines(t, task.Expect.Implementations) {
		if !declaredAt[at] {
			literalAnchors = append(literalAnchors, at)
		}
	}
	if len(literalAnchors) == 0 {
		t.Fatal("every anchor of the key is a type declaration: no structural half to recount")
	}
	var valueType types.Type
	valueLines := map[string]bool{}
	var literals []*ast.CompositeLit
	for _, p := range lane.ordered {
		for _, file := range p.files {
			ast.Inspect(file, func(node ast.Node) bool {
				if lit, ok := node.(*ast.CompositeLit); ok {
					literals = append(literals, lit)
				}
				return true
			})
		}
	}
	for _, lit := range literals {
		if lane.at(lit.Pos()) == literalAnchors[0] {
			valueType = lane.info.Types[lit].Type
		}
	}
	if valueType == nil {
		t.Fatalf("no composite literal starts on %s", literalAnchors[0])
	}
	for _, lit := range literals {
		if types.Identical(lane.info.Types[lit].Type, valueType) {
			valueLines[lane.at(lit.Pos())] = true
		}
	}

	var nominal, structural []string
	for _, obj := range concrete {
		if !types.Identical(obj.Type(), valueType) {
			nominal = append(nominal, lane.at(obj.Pos()))
		}
	}
	for at := range valueLines {
		structural = append(structural, at)
	}
	recountCount(t, "nominal_count", len(nominal), task.Expect.NominalCount)
	recountCount(t, "structural_count", len(structural), task.Expect.StructuralCount)
	recountCount(t, "exact_count", len(nominal)+len(structural), task.Expect.ExactCount)
	recountSame(t, "implementations", append(append([]string(nil), nominal...), structural...), recountLines(t, task.Expect.Implementations))
	recountSame(t, "optional_sites", lane.declared(interfaces), recountLines(t, task.Expect.OptionalSites))
}

func TestPromotedMethodCountFollowsTheTypeCheckedTree(t *testing.T) {
	task := recountManifestTask(t, "card-embedded-promotion")
	lane := recountLoaded(t)
	named, ok := lane.asked(t, task.From)[0].Type().(*types.Named)
	if !ok {
		t.Fatal("the asked declaration is not a named type")
	}
	if named.NumMethods() != 0 {
		t.Fatalf("the asked struct declares %d methods itself; the key counts the promoted ones", named.NumMethods())
	}
	var promoted []string
	var names []string
	set := types.NewMethodSet(types.NewPointer(named))
	for index := 0; index < set.Len(); index++ {
		method := set.At(index).Obj()
		promoted = append(promoted, lane.at(method.Pos()))
		names = append(names, method.Name())
	}
	recountSame(t, "implementations", promoted, recountLines(t, task.Expect.Implementations))
	recountCount(t, "exact_count", len(promoted), task.Expect.ExactCount)
	sort.Strings(names)
	for _, wanted := range recountMustInclude(task) {
		if sort.SearchStrings(names, wanted) == len(names) || names[sort.SearchStrings(names, wanted)] != wanted {
			t.Errorf("must_include %s: the method set holds %v", wanted, names)
		}
	}
}

func TestParentsFollowTheEmbeddedFields(t *testing.T) {
	for _, id := range []string{"parents-contract-three", "parents-class-one-plus-two"} {
		t.Run(id, func(t *testing.T) {
			task := recountManifestTask(t, id)
			lane := recountLoaded(t)
			asked := lane.asked(t, task.From)[0].(*types.TypeName)
			var parents []*types.TypeName
			switch underlying := asked.Type().Underlying().(type) {
			case *types.Interface:
				for index := 0; index < underlying.NumEmbeddeds(); index++ {
					if named, ok := underlying.EmbeddedType(index).(*types.Named); ok {
						parents = append(parents, named.Obj())
					}
				}
			case *types.Struct:
				for index := 0; index < underlying.NumFields(); index++ {
					if field := underlying.Field(index); field.Embedded() {
						typ := field.Type()
						if pointer, ok := typ.(*types.Pointer); ok {
							typ = pointer.Elem()
						}
						if named, ok := typ.(*types.Named); ok {
							parents = append(parents, named.Obj())
						}
					}
				}
			default:
				t.Fatalf("%s is neither an interface nor a struct", id)
			}
			recountSame(t, id+": parents", lane.declared(parents), recountLines(t, task.Expect.Implementations))
			recountCount(t, id+": exact_count", len(parents), task.Expect.ExactCount)
			if task.Expect.ExtendsCount != nil {
				// The extends parent is the embedded type declared beside the asked type.
				extends := 0
				for _, parent := range parents {
					if parent.Pkg() == asked.Pkg() {
						extends++
					}
				}
				recountCount(t, id+": extends_count", extends, task.Expect.ExtendsCount)
				recountCount(t, id+": implements_count", len(parents)-extends, task.Expect.ImplementsCount)
			}
		})
	}
}

func TestArityCountsParametersNotGroups(t *testing.T) {
	task := recountManifestTask(t, "resolution-arity-parameter-groups")
	lane := recountLoaded(t)
	function, ok := lane.asked(t, task.From)[0].(*types.Func)
	if !ok {
		t.Fatal("the asked declaration is not a function")
	}
	recountCount(t, "exact_count", function.Type().(*types.Signature).Params().Len(), task.Expect.ExactCount)
	for _, site := range task.Expect.KnownSites {
		recountOneLine(t, site)
	}
}

// ---------------------------------------------------------------- document symbols, callers

func recountTypeName(expr ast.Expr) string {
	switch e := expr.(type) {
	case *ast.Ident:
		return e.Name
	case *ast.StarExpr:
		return recountTypeName(e.X)
	case *ast.SelectorExpr:
		return e.Sel.Name
	case *ast.IndexExpr:
		return recountTypeName(e.X)
	case *ast.IndexListExpr:
		return recountTypeName(e.X)
	}
	return ""
}

// recountDeclaredNames follows the notes' rule (10): package-level types, consts, vars and
// functions, methods, struct fields (an embedded field under its type name) and interface methods.
func recountDeclaredNames(file *ast.File) []string {
	var names []string
	fieldNames := func(list *ast.FieldList) {
		for _, field := range list.List {
			if len(field.Names) == 0 {
				names = append(names, recountTypeName(field.Type))
			}
			for _, name := range field.Names {
				names = append(names, name.Name)
			}
		}
	}
	for _, decl := range file.Decls {
		switch d := decl.(type) {
		case *ast.FuncDecl:
			names = append(names, d.Name.Name)
		case *ast.GenDecl:
			for _, spec := range d.Specs {
				switch s := spec.(type) {
				case *ast.TypeSpec:
					names = append(names, s.Name.Name)
					switch body := s.Type.(type) {
					case *ast.StructType:
						fieldNames(body.Fields)
					case *ast.InterfaceType:
						fieldNames(body.Methods)
					}
				case *ast.ValueSpec:
					for _, name := range s.Names {
						if name.Name != "_" {
							names = append(names, name.Name)
						}
					}
				}
			}
		}
	}
	return names
}

func TestDocumentSymbolsFollowTheDeclarations(t *testing.T) {
	for _, id := range []string{"docsym-repair-order", "docsym-report-registry"} {
		t.Run(id, func(t *testing.T) {
			task := recountManifestTask(t, id)
			lane := recountLoaded(t)
			file := lane.files[task.From.File]
			if file == nil {
				t.Fatalf("%s is not a file of the tree", task.From.File)
			}
			declared := recountDeclaredNames(file)
			recountSame(t, id+": symbols", declared, task.Expect.Symbols)
			stated := regexp.MustCompile(`N = (\d+)`).FindStringSubmatch(task.Note)
			if stated == nil {
				t.Fatalf("%s: the note states no N", id)
			}
			var n int
			fmt.Sscanf(stated[1], "%d", &n)
			if len(declared) != n {
				t.Errorf("%s: %d symbols declared, the note states N = %d", id, len(declared), n)
			}
			recountCount(t, id+": min_symbols", n*3/4, task.Expect.MinSymbols)
			for _, name := range recountMustInclude(task) {
				found := false
				for _, declaredName := range declared {
					found = found || declaredName == name
				}
				if !found {
					t.Errorf("%s: must_include %s is not declared", id, name)
				}
			}
		})
	}
}

// TestBindingDispatchFollowsTheContainer recounts the declarations a call through the container can
// reach (notes rule 11). The asked line calls a method on what an accessor returns; the accessor
// returns a field; one function sets that field, from a parameter. The types passed for that
// parameter are the bound ones, and each one's method of the asked name is a site. A field set
// anywhere else, or by assignment, is outside this reading and fails the test.
func TestBindingDispatchFollowsTheContainer(t *testing.T) {
	task := recountManifestTask(t, "resolution-calculate-through-binding")
	lane := recountLoaded(t)
	asked := recountOneLine(t, task.From)

	var accessor types.Object
	lane.eachFunc(func(fn *ast.FuncDecl) {
		ast.Inspect(fn.Body, func(node ast.Node) bool {
			method, ok := node.(*ast.SelectorExpr)
			if !ok || method.Sel.Name != task.From.Symbol || lane.at(method.Sel.Pos()) != asked {
				return true
			}
			if receiver, ok := method.X.(*ast.CallExpr); ok {
				if from, ok := receiver.Fun.(*ast.SelectorExpr); ok {
					accessor = lane.info.Uses[from.Sel]
				}
			}
			return true
		})
	})
	if accessor == nil {
		t.Fatalf("%s does not call %s on what an accessor returns", asked, task.From.Symbol)
	}

	var field types.Object
	lane.eachFunc(func(fn *ast.FuncDecl) {
		if lane.info.Defs[fn.Name] != accessor || len(fn.Body.List) != 1 {
			return
		}
		if result, ok := fn.Body.List[0].(*ast.ReturnStmt); ok && len(result.Results) == 1 {
			if read, ok := result.Results[0].(*ast.SelectorExpr); ok {
				field = lane.info.Uses[read.Sel]
			}
		}
	})
	if field == nil {
		t.Fatalf("%s does not return a field", accessor.Name())
	}

	// The function that sets the field, and which of its parameters it sets it from.
	var setter types.Object
	index := -1
	lane.eachFunc(func(fn *ast.FuncDecl) {
		ast.Inspect(fn.Body, func(node ast.Node) bool {
			switch set := node.(type) {
			case *ast.AssignStmt:
				for _, left := range set.Lhs {
					if target, ok := left.(*ast.SelectorExpr); ok && lane.info.Uses[target.Sel] == field {
						t.Errorf("%s assigns the bound field", lane.at(set.Pos()))
					}
				}
			case *ast.KeyValueExpr:
				key, ok := set.Key.(*ast.Ident)
				if !ok || lane.info.Uses[key] != field {
					return true
				}
				if setter != nil {
					t.Errorf("%s sets the bound field a second time", lane.at(set.Pos()))
				}
				setter = lane.info.Defs[fn.Name]
				if value, ok := set.Value.(*ast.Ident); ok {
					parameters := setter.Type().(*types.Signature).Params()
					for i := 0; i < parameters.Len(); i++ {
						if parameters.At(i) == lane.info.Uses[value] {
							index = i
						}
					}
				}
			}
			return true
		})
	})
	if setter == nil || index < 0 {
		t.Fatalf("no function sets %s from a parameter", field.Name())
	}

	reached := map[string]bool{}
	lane.eachFunc(func(fn *ast.FuncDecl) {
		ast.Inspect(fn.Body, func(node ast.Node) bool {
			call, ok := node.(*ast.CallExpr)
			if !ok {
				return true
			}
			if callee, ok := call.Fun.(*ast.Ident); !ok || lane.info.Uses[callee] != setter {
				return true
			}
			bound := lane.info.TypeOf(call.Args[index])
			method, _, _ := types.LookupFieldOrMethod(bound, true, setter.Pkg(), task.From.Symbol)
			if method == nil || types.IsInterface(bound) {
				t.Errorf("%s binds %s, which names no concrete type", lane.at(call.Pos()), bound)
				return true
			}
			reached[lane.at(method.Pos())] = true
			return true
		})
	})
	var got []string
	for line := range reached {
		got = append(got, line)
	}
	recountSame(t, task.ID, got, recountLines(t, task.Expect.KnownSites))
	recountCount(t, task.ID, len(got), task.Expect.ExactCount)
}

// eachFunc visits every function and method of the lane that has a body.
func (l *recountLane) eachFunc(visit func(fn *ast.FuncDecl)) {
	for _, p := range l.ordered {
		for _, file := range p.files {
			for _, decl := range file.Decls {
				if fn, ok := decl.(*ast.FuncDecl); ok && fn.Body != nil {
					visit(fn)
				}
			}
		}
	}
}

func TestIncomingCallersAreDistinctFunctions(t *testing.T) {
	for _, id := range []string{"hierarchy-incoming-transition", "card-complete-hub"} {
		t.Run(id, func(t *testing.T) { recountIncomingCallers(t, id) })
	}
}

func recountIncomingCallers(t *testing.T, id string) {
	t.Helper()
	task := recountManifestTask(t, id)
	lane := recountLoaded(t)
	asked := map[types.Object]bool{}
	for _, obj := range lane.asked(t, task.From) {
		asked[obj] = true
	}
	callers := map[string][]string{}
	for _, p := range lane.ordered {
		for _, file := range p.files {
			for _, decl := range file.Decls {
				fn, ok := decl.(*ast.FuncDecl)
				if !ok || fn.Body == nil {
					continue
				}
				ast.Inspect(fn.Body, func(node ast.Node) bool {
					call, ok := node.(*ast.CallExpr)
					if !ok {
						return true
					}
					var id *ast.Ident
					switch callee := call.Fun.(type) {
					case *ast.Ident:
						id = callee
					case *ast.SelectorExpr:
						id = callee.Sel
					}
					if id != nil && asked[recountOrigin(lane.info.Uses[id])] {
						callers[lane.at(fn.Pos())] = append(callers[lane.at(fn.Pos())], lane.at(id.Pos()))
					}
					return true
				})
			}
		}
	}

	// Each listed call line sits in a different calling function; the tree holds at least the floor.
	holders := map[string]bool{}
	for _, listed := range recountLines(t, task.Expect.IncomingIncludes) {
		found := ""
		for caller, lines := range callers {
			for _, line := range lines {
				if line == listed {
					found = caller
				}
			}
		}
		if found == "" {
			t.Errorf("%s is no call of the asked method", listed)
		}
		holders[found] = true
	}
	if len(holders) != len(task.Expect.IncomingIncludes) {
		t.Errorf("the listed call lines sit in %d calling functions, want %d", len(holders), len(task.Expect.IncomingIncludes))
	}
	if task.Expect.MinIncoming == nil {
		t.Fatal("the key states no min_incoming")
	}
	if len(callers) < *task.Expect.MinIncoming {
		t.Errorf("%d calling functions, floor %d", len(callers), *task.Expect.MinIncoming)
	}
}
