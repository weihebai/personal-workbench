package handler

import (
	"encoding/json"
	"net/http"
	"testing"

	"personal-workbench/internal/model"

	"github.com/gin-gonic/gin"
)

func kindsOf(t *testing.T, r *gin.Engine) []model.ContentKind {
	t.Helper()
	w := contentReq(t, r, http.MethodGet, "/content-kinds", nil)
	if w.Code != http.StatusOK {
		t.Fatalf("列表失败: %d %s", w.Code, w.Body.String())
	}
	var out struct {
		Items []model.ContentKind `json:"items"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &out); err != nil {
		t.Fatalf("解析失败: %v", err)
	}
	return out.Items
}

// 类型可编辑：新增、改名改色、被引用时不能删、内置不能删
func TestContentKindCRUD(t *testing.T) {
	h, _ := newTestHandler(t)
	r := newContentRouter(h)

	items := kindsOf(t, r)
	if len(items) != 4 {
		t.Fatalf("应播种 4 个内置类型，得到 %d", len(items))
	}
	if !items[0].Builtin {
		t.Errorf("内置标记丢失: %+v", items[0])
	}

	// 内置类型不能删
	dw := contentReq(t, r, http.MethodDelete, "/content-kinds/"+itoa(int(items[0].ID)), nil)
	if dw.Code != http.StatusBadRequest {
		t.Errorf("内置类型删除应返回 400，得到 %d", dw.Code)
	}

	// 新增自定义类型
	cw := contentReq(t, r, http.MethodPost, "/content-kinds", map[string]any{"label": "运营素材", "color": "emerald"})
	if cw.Code != http.StatusCreated {
		t.Fatalf("新增失败: %d %s", cw.Code, cw.Body.String())
	}
	created := decodeBody[model.ContentKind](t, cw)
	if created.Key == "" || created.Builtin || created.Label != "运营素材" {
		t.Errorf("新增结果不对: %+v", created)
	}

	// 用这个类型建内容
	ctw := contentReq(t, r, http.MethodPost, "/contents", map[string]any{"title": "运营笔记", "kind": created.Key})
	if ctw.Code != http.StatusCreated {
		t.Fatalf("用自定义类型建内容失败: %d %s", ctw.Code, ctw.Body.String())
	}
	content := decodeBody[model.Content](t, ctw)

	// 有内容在用，不能删
	usedDel := contentReq(t, r, http.MethodDelete, "/content-kinds/"+itoa(int(created.ID)), nil)
	if usedDel.Code != http.StatusBadRequest {
		t.Errorf("被引用的类型删除应返回 400，得到 %d", usedDel.Code)
	}

	// 改名改色
	uw := contentReq(t, r, http.MethodPut, "/content-kinds/"+itoa(int(created.ID)), map[string]any{"label": "运营资料", "color": "amber"})
	if uw.Code != http.StatusOK {
		t.Fatalf("更新失败: %d %s", uw.Code, uw.Body.String())
	}
	updated := decodeBody[model.ContentKind](t, uw)
	if updated.Label != "运营资料" || updated.Color != "amber" {
		t.Errorf("更新结果不对: %+v", updated)
	}

	// 把内容换成别的类型后就能删了
	contentReq(t, r, http.MethodPut, "/contents/"+itoa(int(content.ID)), map[string]any{"title": "运营笔记", "kind": "note"})
	okDel := contentReq(t, r, http.MethodDelete, "/content-kinds/"+itoa(int(created.ID)), nil)
	if okDel.Code != http.StatusOK {
		t.Errorf("无引用后删除应成功，得到 %d %s", okDel.Code, okDel.Body.String())
	}
}

// 内容类型必须存在，随便传一个不存在的要被拒
func TestCreateContentRejectsUnknownKind(t *testing.T) {
	h, _ := newTestHandler(t)
	r := newContentRouter(h)

	w := contentReq(t, r, http.MethodPost, "/contents", map[string]any{"title": "标题", "kind": "nope"})
	if w.Code != http.StatusBadRequest {
		t.Fatalf("无效类型应返回 400，得到 %d %s", w.Code, w.Body.String())
	}
}

// 统计接口要包含自定义类型，内置类型即使没内容也要补 0
func TestContentStatsIncludesCustomKind(t *testing.T) {
	h, _ := newTestHandler(t)
	r := newContentRouter(h)

	cw := contentReq(t, r, http.MethodPost, "/content-kinds", map[string]any{"label": "运营素材", "color": "cyan"})
	kind := decodeBody[model.ContentKind](t, cw)
	contentReq(t, r, http.MethodPost, "/contents", map[string]any{"title": "运营笔记", "kind": kind.Key})

	w := contentReq(t, r, http.MethodGet, "/contents/stats", nil)
	if w.Code != http.StatusOK {
		t.Fatalf("统计失败: %d %s", w.Code, w.Body.String())
	}
	var out struct {
		ByKind map[string]int64 `json:"byKind"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &out); err != nil {
		t.Fatalf("解析失败: %v", err)
	}
	if out.ByKind[kind.Key] != 1 {
		t.Errorf("自定义类型计数应为 1，得到 %d", out.ByKind[kind.Key])
	}
	if _, ok := out.ByKind["pitfall"]; !ok {
		t.Error("内置类型即使没内容也应补 0")
	}
}

// 内置类型不允许归档，归档后不能再建该类型的内容
func TestContentKindArchive(t *testing.T) {
	h, _ := newTestHandler(t)
	r := newContentRouter(h)

	items := kindsOf(t, r)
	var custom model.ContentKind
	cw := contentReq(t, r, http.MethodPost, "/content-kinds", map[string]any{"label": "临时类型", "color": "slate"})
	custom = decodeBody[model.ContentKind](t, cw)

	aw := contentReq(t, r, http.MethodPut, "/content-kinds/"+itoa(int(custom.ID)), map[string]any{"archived": true})
	if aw.Code != http.StatusOK {
		t.Fatalf("归档失败: %d %s", aw.Code, aw.Body.String())
	}
	// 归档后列表默认看不到
	for _, k := range kindsOf(t, r) {
		if k.ID == custom.ID {
			t.Error("归档的类型不应出现在默认列表里")
		}
	}
	// 归档后不能再用它建内容
	bad := contentReq(t, r, http.MethodPost, "/contents", map[string]any{"title": "t", "kind": custom.Key})
	if bad.Code != http.StatusBadRequest {
		t.Errorf("归档类型建内容应返回 400，得到 %d", bad.Code)
	}
	// 内置类型不能归档
	builtinArchive := contentReq(t, r, http.MethodPut, "/content-kinds/"+itoa(int(items[0].ID)), map[string]any{"archived": true})
	if builtinArchive.Code != http.StatusBadRequest {
		t.Errorf("内置类型归档应返回 400，得到 %d", builtinArchive.Code)
	}
}
