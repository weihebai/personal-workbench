package mcpbridge

import (
	"go/ast"
	"go/parser"
	"go/token"
	"reflect"
	"strconv"
	"testing"

	"github.com/modelcontextprotocol/go-sdk/mcp"
)

func TestRegisteredToolOrder(t *testing.T) {
	files, err := parser.ParseDir(token.NewFileSet(), ".", nil, 0)
	if err != nil {
		t.Fatal(err)
	}
	funcs := map[string]*ast.FuncDecl{}
	for _, file := range files["mcpbridge"].Files {
		for _, decl := range file.Decls {
			if fn, ok := decl.(*ast.FuncDecl); ok {
				funcs[fn.Name.Name] = fn
			}
		}
	}
	var got []string
	var visit func(string)
	visit = func(name string) {
		fn := funcs[name]
		if fn == nil {
			t.Fatalf("missing registration function %s", name)
		}
		for _, stmt := range fn.Body.List {
			expr, ok := stmt.(*ast.ExprStmt)
			if !ok {
				continue
			}
			call, ok := expr.X.(*ast.CallExpr)
			if !ok {
				continue
			}
			if ident, ok := call.Fun.(*ast.Ident); ok {
				visit(ident.Name)
				continue
			}
			selector, ok := call.Fun.(*ast.SelectorExpr)
			if !ok || selector.Sel.Name != "AddTool" {
				continue
			}
			literal := call.Args[1].(*ast.UnaryExpr).X.(*ast.CompositeLit)
			for _, elt := range literal.Elts {
				pair := elt.(*ast.KeyValueExpr)
				if pair.Key.(*ast.Ident).Name == "Name" {
					name, err := strconv.Unquote(pair.Value.(*ast.BasicLit).Value)
					if err != nil {
						t.Fatal(err)
					}
					got = append(got, name)
				}
			}
		}
	}
	visit("RegisterTools")
	want := []string{
		"list_projects", "get_project", "create_project", "update_project",
		"list_tasks", "create_task",
		"list_tickets", "get_ticket", "create_ticket", "update_ticket",
		"list_reminders", "create_reminder", "get_task_attachments", "update_task",
		"list_work_logs", "create_work_log", "update_work_log",
		"search_contents", "get_content", "update_content", "edit_content", "create_content",
	}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("registration order = %v; want %v", got, want)
	}
	server := mcp.NewServer(&mcp.Implementation{Name: "registration-test", Version: "1"}, nil)
	RegisterTools(server, NewClient("http://localhost", "", ""))
}
