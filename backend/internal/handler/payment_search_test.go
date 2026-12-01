package handler

import (
	"encoding/json"
	"net/http"
	"testing"

	"personal-workbench/internal/model"
)

// 全局搜索要能搜到收款，并带出所属项目名供前端跳转
func TestSearchIncludesPayments(t *testing.T) {
	h, _ := newTestHandler(t)
	r := newContentAdminRouter(h)

	project := model.Project{Name: "Landing Page", Kind: "outsource", Status: "active"}
	if err := h.DB.Create(&project).Error; err != nil {
		t.Fatalf("建项目失败: %v", err)
	}
	hit := model.Payment{ProjectID: project.ID, Title: "deposit", Amount: 3000, Status: "pending", Note: "contract signed"}
	if err := h.DB.Create(&hit).Error; err != nil {
		t.Fatalf("建收款失败: %v", err)
	}
	if err := h.DB.Create(&model.Payment{ProjectID: project.ID, Title: "final", Amount: 2000, Status: "pending"}).Error; err != nil {
		t.Fatalf("建收款失败: %v", err)
	}

	w := contentReq(t, r, http.MethodGet, "/search?q=deposit", nil)
	if w.Code != http.StatusOK {
		t.Fatalf("搜索失败: %d %s", w.Code, w.Body.String())
	}
	var out struct {
		Payments []model.Payment `json:"payments"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &out); err != nil {
		t.Fatalf("解析失败: %v", err)
	}
	if len(out.Payments) != 1 {
		t.Fatalf("应搜到 1 笔收款，得到 %d", len(out.Payments))
	}
	if out.Payments[0].ProjectName != "Landing Page" {
		t.Errorf("应回填项目名，得到 %q", out.Payments[0].ProjectName)
	}
	if out.Payments[0].ProjectID != project.ID {
		t.Errorf("项目 id 不对，得到 %d", out.Payments[0].ProjectID)
	}

	// 空查询也要返回空数组，前端不能拿到 null
	empty := contentReq(t, r, http.MethodGet, "/search?q=", nil)
	var raw map[string]any
	json.Unmarshal(empty.Body.Bytes(), &raw)
	if v, ok := raw["payments"].([]any); !ok || len(v) != 0 {
		t.Errorf("空查询 payments 应为空数组，得到 %#v", raw["payments"])
	}
}
