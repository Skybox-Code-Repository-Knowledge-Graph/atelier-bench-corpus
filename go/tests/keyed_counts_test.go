package tests

// Recounts references keys of bench/tasks.json from the syntax tree (issue #223): the counts were
// made by hand, and nothing compared them with the code, so one more embedding of the type, or
// one more call of the function, left the verifier and the tests green.
//
// For a task that starts on a package-level declaration, a type or a function, a line counts
// when an identifier on it names that declaration: a bare identifier inside the declaring
// package, or a selector on the name the file imports that package under. The declaration line
// itself, the key of a composite literal and a field selection through a value are not uses (the
// key and the selection name the embedded FIELD, which the embedding line declares), and
// comments and string literals are not code.
//
// Limits, by name: no type information is used, so a local variable that shadows the import
// name, or a second type of the same name in the declaring package's test package, would be
// counted wrongly (the lane has neither); a dot import of the declaring package is read as
// in-package.

import (
	"encoding/json"
	"fmt"
	"go/ast"
	"go/parser"
	"go/token"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"testing"
)

type keyedSite struct {
	File   string `json:"file"`
	Needle string `json:"needle"`
	Symbol string `json:"symbol"`
}

type keyedTask struct {
	ID     string    `json:"id"`
	From   keyedSite `json:"from"`
	Expect struct {
		ExactCount int         `json:"exact_count"`
		KnownSites []keyedSite `json:"known_sites"`
		Candidate  *keyedSite  `json:"candidate"`
	} `json:"expect"`
}

// typeReferenceTasks are the references tasks this file recounts: each starts on a type or a
// function that a package declares at top level.
var typeReferenceTasks = []string{"refs-trait-usage", "refs-format-reference"}

const laneRoot = ".."

func lineOfNeedle(t *testing.T, site keyedSite) string {
	t.Helper()
	source, err := os.ReadFile(filepath.Join(laneRoot, site.File))
	if err != nil {
		t.Fatal(err)
	}
	var hits []int
	for index, line := range strings.Split(string(source), "\n") {
		if strings.Contains(line, site.Needle) {
			hits = append(hits, index+1)
		}
	}
	if len(hits) != 1 {
		t.Fatalf("%s: needle %q resolves to %d lines", site.File, site.Needle, len(hits))
	}
	return fmt.Sprintf("%s:%d", site.File, hits[0])
}

func TestTypeReferenceCountsFollowTheTree(t *testing.T) {
	raw, err := os.ReadFile(filepath.Join(laneRoot, "bench", "tasks.json"))
	if err != nil {
		t.Fatal(err)
	}
	var manifest struct {
		Tasks []keyedTask `json:"tasks"`
	}
	if err := json.Unmarshal(raw, &manifest); err != nil {
		t.Fatal(err)
	}
	module, err := os.ReadFile(filepath.Join(laneRoot, "go.mod"))
	if err != nil {
		t.Fatal(err)
	}
	modulePath := strings.Fields(strings.SplitN(string(module), "\n", 2)[0])[1]

	for _, id := range typeReferenceTasks {
		var task *keyedTask
		for index := range manifest.Tasks {
			if manifest.Tasks[index].ID == id {
				task = &manifest.Tasks[index]
			}
		}
		if task == nil {
			t.Fatalf("%s is not in bench/tasks.json", id)
		}
		declared := lineOfNeedle(t, task.From)
		counted := typeReferenceLines(t, modulePath, filepath.ToSlash(filepath.Dir(task.From.File)), task.From.Symbol)
		delete(counted, declared)

		var got, keyed []string
		for at := range counted {
			got = append(got, at)
		}
		for _, site := range task.Expect.KnownSites {
			keyed = append(keyed, lineOfNeedle(t, site))
		}
		sort.Strings(got)
		sort.Strings(keyed)
		if strings.Join(got, "\n") != strings.Join(keyed, "\n") {
			t.Errorf("%s: the tree has\n%s\nthe key lists\n%s", id, strings.Join(got, "\n"), strings.Join(keyed, "\n"))
		}
		if len(got) != task.Expect.ExactCount {
			t.Errorf("%s: %d lines in the tree, exact_count %d", id, len(got), task.Expect.ExactCount)
		}
	}
}

// typeReferenceLines returns "file:line" for every line of the lane's Go files on which an
// identifier names the type `symbol` that the package in `declDir` declares.
func typeReferenceLines(t *testing.T, modulePath, declDir, symbol string) map[string]bool {
	t.Helper()
	lines := map[string]bool{}
	files := token.NewFileSet()
	err := filepath.WalkDir(laneRoot, func(path string, entry os.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if entry.IsDir() {
			if name := entry.Name(); name == "fixtures" || name == "vendor" || name == "testdata" || (strings.HasPrefix(name, ".") && name != "..") {
				return filepath.SkipDir
			}
			return nil
		}
		if !strings.HasSuffix(path, ".go") {
			return nil
		}
		file, err := parser.ParseFile(files, path, nil, parser.SkipObjectResolution)
		if err != nil {
			return err
		}
		relative := filepath.ToSlash(strings.TrimPrefix(path, laneRoot+string(filepath.Separator)))
		inPackage := filepath.ToSlash(filepath.Dir(relative)) == declDir
		qualifier := ""
		for _, spec := range file.Imports {
			if importPath, _ := strconv.Unquote(spec.Path.Value); importPath == modulePath+"/"+declDir {
				qualifier = declDir[strings.LastIndex(declDir, "/")+1:]
				if spec.Name != nil {
					qualifier = spec.Name.Name
				}
			}
		}
		if qualifier == "." {
			inPackage = true
		}
		var stack []ast.Node
		ast.Inspect(file, func(node ast.Node) bool {
			if node == nil {
				stack = stack[:len(stack)-1]
				return true
			}
			var parent ast.Node
			if len(stack) > 0 {
				parent = stack[len(stack)-1]
			}
			stack = append(stack, node)
			ident, isIdent := node.(*ast.Ident)
			if !isIdent || ident.Name != symbol {
				return true
			}
			use := false
			switch owner := parent.(type) {
			case *ast.SelectorExpr:
				if owner.Sel == ident {
					packageName, ok := owner.X.(*ast.Ident)
					use = ok && qualifier != "" && qualifier != "." && packageName.Name == qualifier
				} else {
					use = inPackage
				}
			case *ast.KeyValueExpr:
				use = inPackage && owner.Key != ident
			case *ast.TypeSpec:
				use = inPackage && owner.Name != ident
			case *ast.Field:
				use = inPackage
				for _, name := range owner.Names {
					if name == ident {
						use = false
					}
				}
			default:
				use = inPackage
			}
			if use {
				lines[fmt.Sprintf("%s:%d", relative, files.Position(ident.Pos()).Line)] = true
			}
			return true
		})
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	return lines
}

// TestDispatchCountFollowsTheTree recounts resolution-calculate-through-binding: every method of
// the asked name that a type of the lane declares. An interface lists the method without a body
// and declares no func, so it is not counted. Methods are told apart by name alone, so a method
// of that name on a type outside the contract would count (the lane has none).
func TestDispatchCountFollowsTheTree(t *testing.T) {
	raw, err := os.ReadFile(filepath.Join(laneRoot, "bench", "tasks.json"))
	if err != nil {
		t.Fatal(err)
	}
	var manifest struct {
		Tasks []keyedTask `json:"tasks"`
	}
	if err := json.Unmarshal(raw, &manifest); err != nil {
		t.Fatal(err)
	}
	var task *keyedTask
	for index := range manifest.Tasks {
		if manifest.Tasks[index].ID == "resolution-calculate-through-binding" {
			task = &manifest.Tasks[index]
		}
	}
	if task == nil || task.Expect.Candidate == nil {
		t.Fatal("resolution-calculate-through-binding with a candidate is not in bench/tasks.json")
	}

	var got []string
	files := token.NewFileSet()
	err = filepath.WalkDir(laneRoot, func(path string, entry os.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if entry.IsDir() {
			if name := entry.Name(); name == "fixtures" || name == "vendor" || name == "testdata" || (strings.HasPrefix(name, ".") && name != "..") {
				return filepath.SkipDir
			}
			return nil
		}
		if !strings.HasSuffix(path, ".go") {
			return nil
		}
		file, err := parser.ParseFile(files, path, nil, parser.SkipObjectResolution)
		if err != nil {
			return err
		}
		relative := filepath.ToSlash(strings.TrimPrefix(path, laneRoot+string(filepath.Separator)))
		for _, declaration := range file.Decls {
			if method, ok := declaration.(*ast.FuncDecl); ok && method.Recv != nil && method.Name.Name == task.From.Symbol {
				got = append(got, fmt.Sprintf("%s:%d", relative, files.Position(method.Pos()).Line))
			}
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	var keyed []string
	for _, site := range task.Expect.KnownSites {
		keyed = append(keyed, lineOfNeedle(t, site))
	}
	sort.Strings(got)
	sort.Strings(keyed)
	if strings.Join(got, "\n") != strings.Join(keyed, "\n") {
		t.Errorf("%s: the tree has\n%s\nthe key lists\n%s", task.ID, strings.Join(got, "\n"), strings.Join(keyed, "\n"))
	}
	if len(got) != task.Expect.ExactCount {
		t.Errorf("%s: %d methods in the tree, exact_count %d", task.ID, len(got), task.Expect.ExactCount)
	}
	if candidate := lineOfNeedle(t, *task.Expect.Candidate); !strings.Contains("\n"+strings.Join(got, "\n")+"\n", "\n"+candidate+"\n") {
		t.Errorf("%s: the candidate %s is not one of the methods", task.ID, candidate)
	}
}

// TestEmbeddingCountFollowsTheTree recounts impl-abstract-report: every struct type of the lane
// that embeds the base struct the task starts on, directly or through another struct. A type no
// other struct embeds is counted; one that is itself embedded is a base and an optional site.
// Types are told apart by name, so two structs of one name in different packages would be merged
// (none of the names under this base is declared twice).
func TestEmbeddingCountFollowsTheTree(t *testing.T) {
	raw, err := os.ReadFile(filepath.Join(laneRoot, "bench", "tasks.json"))
	if err != nil {
		t.Fatal(err)
	}
	var manifest struct {
		Tasks []struct {
			ID     string    `json:"id"`
			From   keyedSite `json:"from"`
			Expect struct {
				ExactCount      int         `json:"exact_count"`
				Implementations []keyedSite `json:"implementations"`
				OptionalSites   []keyedSite `json:"optional_sites"`
			} `json:"expect"`
		} `json:"tasks"`
	}
	if err := json.Unmarshal(raw, &manifest); err != nil {
		t.Fatal(err)
	}

	embeds := map[string][]string{}
	declared := map[string]string{}
	files := token.NewFileSet()
	err = filepath.WalkDir(laneRoot, func(path string, entry os.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if entry.IsDir() {
			if name := entry.Name(); name == "fixtures" || name == "vendor" || name == "testdata" || (strings.HasPrefix(name, ".") && name != "..") {
				return filepath.SkipDir
			}
			return nil
		}
		if !strings.HasSuffix(path, ".go") {
			return nil
		}
		file, err := parser.ParseFile(files, path, nil, parser.SkipObjectResolution)
		if err != nil {
			return err
		}
		relative := filepath.ToSlash(strings.TrimPrefix(path, laneRoot+string(filepath.Separator)))
		ast.Inspect(file, func(node ast.Node) bool {
			spec, ok := node.(*ast.TypeSpec)
			if !ok {
				return true
			}
			body, ok := spec.Type.(*ast.StructType)
			if !ok {
				return true
			}
			declared[spec.Name.Name] = fmt.Sprintf("%s:%d", relative, files.Position(spec.Pos()).Line)
			for _, field := range body.Fields.List {
				if len(field.Names) != 0 {
					continue
				}
				expr := field.Type
				if star, ok := expr.(*ast.StarExpr); ok {
					expr = star.X
				}
				switch embedded := expr.(type) {
				case *ast.Ident:
					embeds[spec.Name.Name] = append(embeds[spec.Name.Name], embedded.Name)
				case *ast.SelectorExpr:
					embeds[spec.Name.Name] = append(embeds[spec.Name.Name], embedded.Sel.Name)
				}
			}
			return true
		})
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}

	for _, task := range manifest.Tasks {
		if task.ID != "impl-abstract-report" {
			continue
		}
		var reaches func(name string) bool
		reaches = func(name string) bool {
			for _, parent := range embeds[name] {
				if parent == task.From.Symbol || reaches(parent) {
					return true
				}
			}
			return false
		}
		embedded := map[string]bool{}
		for _, parents := range embeds {
			for _, parent := range parents {
				embedded[parent] = true
			}
		}
		var concrete, bases, keyed, optional []string
		for name, at := range declared {
			if !reaches(name) {
				continue
			}
			if embedded[name] {
				bases = append(bases, at)
			} else {
				concrete = append(concrete, at)
			}
		}
		for _, site := range task.Expect.Implementations {
			keyed = append(keyed, lineOfNeedle(t, site))
		}
		for _, site := range task.Expect.OptionalSites {
			optional = append(optional, lineOfNeedle(t, site))
		}
		for _, list := range [][]string{concrete, bases, keyed, optional} {
			sort.Strings(list)
		}
		if strings.Join(concrete, "\n") != strings.Join(keyed, "\n") {
			t.Errorf("impl-abstract-report: the tree has\n%s\nthe key lists\n%s", strings.Join(concrete, "\n"), strings.Join(keyed, "\n"))
		}
		if len(concrete) != task.Expect.ExactCount {
			t.Errorf("impl-abstract-report: %d types in the tree, exact_count %d", len(concrete), task.Expect.ExactCount)
		}
		if strings.Join(bases, "\n") != strings.Join(optional, "\n") {
			t.Errorf("impl-abstract-report: base structs in the tree\n%s\noptional_sites\n%s", strings.Join(bases, "\n"), strings.Join(optional, "\n"))
		}
		return
	}
	t.Fatal("impl-abstract-report is not in bench/tasks.json")
}
