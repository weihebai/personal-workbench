package handler

import (
	"encoding/json"
	"github.com/gin-gonic/gin"
	"net/http"
	"personal-workbench/internal/model"
	"testing"
	"time"
)

func TestCreateProjectRejectsMissingClientWithoutCreatingProject(t *testing.T) {
	h, _ := newTestHandler(t)
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.POST("/projects", h.CreateProject)
	w := requestJSON(t, r, http.MethodPost, "/projects", `{"name":"orphan","clientId":999}`)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d: %s", w.Code, w.Body.String())
	}
	var count int64
	h.DB.Model(&model.Project{}).Count(&count)
	if count != 0 {
		t.Fatalf("invalid client created %d projects", count)
	}
}

func TestCreateTaskRejectsInvalidEnumsAndReferences(t *testing.T) {
	h, _ := newTestHandler(t)
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.POST("/tasks", h.CreateTask)
	for _, body := range []string{`{"title":"new","status":"invalid"}`, `{"title":"new","priority":"invalid"}`, `{"title":"new","kind":"invalid"}`, `{"title":"new","projectId":999}`, `{"title":"new","clientId":999}`, `{"title":"new","bucket":"invalid"}`} {
		w := requestJSON(t, r, http.MethodPost, "/tasks", body)
		if w.Code != http.StatusBadRequest {
			t.Errorf("create %s returned %d", body, w.Code)
		}
	}
	var count int64
	h.DB.Model(&model.Task{}).Count(&count)
	if count != 0 {
		t.Fatalf("invalid requests created %d tasks", count)
	}
}

func TestUpdateTaskRejectsInvalidEnumsAndMissingReferences(t *testing.T) {
	h, _ := newTestHandler(t)
	task := model.Task{Title: "task", Status: "todo", Priority: "normal", Kind: "personal", Bucket: "next"}
	if err := h.DB.Create(&task).Error; err != nil {
		t.Fatal(err)
	}
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.PUT("/tasks/:id", h.UpdateTask)
	for _, body := range []string{`{"status":"unknown"}`, `{"priority":"unknown"}`, `{"kind":"unknown"}`, `{"projectId":999}`, `{"clientId":999}`, `{"bucket":null}`, `{"bucket":17}`, `{"title":" "}`} {
		w := requestJSON(t, r, http.MethodPut, "/tasks/"+itoa(int(task.ID)), body)
		if w.Code != http.StatusBadRequest {
			t.Errorf("%s: expected 400, got %d", body, w.Code)
		}
	}
	var got model.Task
	h.DB.First(&got, task.ID)
	if got.Status != "todo" || got.Priority != "normal" || got.Kind != "personal" {
		t.Fatalf("invalid update changed task: %+v", got)
	}
}

func TestListTasksOverdueUsesEndOfDueDate(t *testing.T) {
	h, _ := newTestHandler(t)
	n := time.Now()
	due := time.Date(n.Year(), n.Month(), n.Day(), 0, 0, 0, 0, n.Location())
	task := model.Task{Title: "due today", Status: "todo", Priority: "normal", Kind: "personal", DueDate: &due}
	if err := h.DB.Create(&task).Error; err != nil {
		t.Fatal(err)
	}
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.GET("/tasks", h.ListTasks)
	w := requestJSON(t, r, http.MethodGet, "/tasks?overdue=1", "")
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", w.Code)
	}
	var out map[string]any
	if err := json.Unmarshal(w.Body.Bytes(), &out); err != nil {
		t.Fatal(err)
	}
	if out["total"] != float64(0) {
		t.Fatalf("due today should not be overdue, got %v", out["total"])
	}
}

func TestDeleteProjectRefusesWhenTicketsExist(t *testing.T) {
	h, _ := newTestHandler(t)
	p := model.Project{Name: "project"}
	h.DB.Create(&p)
	ticket := model.Ticket{ProjectID: p.ID, Title: "ticket"}
	h.DB.Create(&ticket)
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.DELETE("/projects/:id", h.DeleteProject)
	w := requestJSON(t, r, http.MethodDelete, "/projects/"+itoa(int(p.ID)), "")
	if w.Code != http.StatusBadRequest {
		t.Fatalf("project with tickets must be protected: %d", w.Code)
	}
	var count int64
	h.DB.Model(&model.Project{}).Where("id = ?", p.ID).Count(&count)
	if count != 1 {
		t.Fatal("project deletion was not rolled back")
	}
}
func TestDeleteClientClearsAllSoftReferences(t *testing.T) {
	h, _ := newTestHandler(t)
	cl := model.Client{Name: "client"}
	h.DB.Create(&cl)
	p := model.Project{Name: "project", ClientID: &cl.ID}
	h.DB.Create(&p)
	task := model.Task{Title: "task", ClientID: &cl.ID}
	h.DB.Create(&task)
	ticket := model.Ticket{ProjectID: p.ID, ClientID: &cl.ID, Title: "ticket"}
	h.DB.Create(&ticket)
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.DELETE("/clients/:id", h.DeleteClient)
	w := requestJSON(t, r, http.MethodDelete, "/clients/"+itoa(int(cl.ID)), "")
	if w.Code != http.StatusOK {
		t.Fatalf("delete client: %d %s", w.Code, w.Body.String())
	}
	h.DB.First(&p, p.ID)
	h.DB.First(&task, task.ID)
	h.DB.First(&ticket, ticket.ID)
	if p.ClientID != nil || task.ClientID != nil || ticket.ClientID != nil {
		t.Fatalf("client references remain: project=%v task=%v ticket=%v", p.ClientID, task.ClientID, ticket.ClientID)
	}
}
func TestLifeTaskCreateAndUpdate(t *testing.T) {
	h, _ := newTestHandler(t)
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.POST("/tasks", h.CreateTask)
	r.PUT("/tasks/:id", h.UpdateTask)
	w := requestJSON(t, r, http.MethodPost, "/tasks", `{"title":"life","kind":"life"}`)
	if w.Code != 201 {
		t.Fatalf("life create: %d %s", w.Code, w.Body.String())
	}
	var task model.Task
	if err := json.Unmarshal(w.Body.Bytes(), &task); err != nil {
		t.Fatal(err)
	}
	w = requestJSON(t, r, http.MethodPut, "/tasks/"+itoa(int(task.ID)), `{"kind":"life"}`)
	if w.Code != 200 {
		t.Fatalf("life update: %d", w.Code)
	}
}
