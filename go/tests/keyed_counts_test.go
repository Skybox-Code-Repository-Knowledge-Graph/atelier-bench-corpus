package tests

// Recounts a references key of bench/tasks.json from the syntax tree (issue #223): the count was
// made by hand, and nothing compared it with the code, so one more embedding of the type left
// the verifier and the tests green.
//
// For a task that starts on a type declaration, a line counts when an identifier on it names
// that type: a bare identifier inside the declaring package, or a selector on the name the file
// imports that package under. The declaration line itself, the key of a composite literal and a
// field selection through a value are not uses of the type (the key and the selection name the
// embedded FIELD, which the embedding line declares), and comments are not code.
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
	} `json:"expect"`
}

// typeReferenceTasks are the references tasks this file recounts: each starts on a type.
var typeReferenceTasks = []string{"refs-trait-usage"}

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
