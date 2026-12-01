package handler

import (
	"testing"

	"personal-workbench/internal/model"
)

// 灵感列表要带出已整理出的内容 id，卡片才能给出「查看内容」的反向入口
func TestDecorateIdeasFillsContentID(t *testing.T) {
	h, _ := newTestHandler(t)

	withContent := model.Idea{Title: "有产出", Status: "inbox"}
	without := model.Idea{Title: "没产出", Status: "inbox"}
	for _, it := range []*model.Idea{&withContent, &without} {
		if err := h.DB.Create(it).Error; err != nil {
			t.Fatalf("建灵感失败: %v", err)
		}
	}

	ideaID := withContent.ID
	content := model.Content{Title: "草稿", Kind: "article", Status: "draft", SourceIdeaID: &ideaID}
	if err := h.DB.Create(&content).Error; err != nil {
		t.Fatalf("建内容失败: %v", err)
	}

	items := []model.Idea{withContent, without}
	h.decorateIdeas(items)

	if items[0].ContentID != content.ID {
		t.Errorf("有产出应回填内容 id %d，得到 %d", content.ID, items[0].ContentID)
	}
	if items[1].ContentID != 0 {
		t.Errorf("没产出应为 0，得到 %d", items[1].ContentID)
	}
}

// 没有整理过内容时不能因为空 id 列表报错
func TestDecorateIdeasWithoutAnyContent(t *testing.T) {
	h, _ := newTestHandler(t)

	idea := model.Idea{Title: "孤立灵感", Status: "inbox"}
	if err := h.DB.Create(&idea).Error; err != nil {
		t.Fatalf("建灵感失败: %v", err)
	}

	items := []model.Idea{idea}
	h.decorateIdeas(items)
	if items[0].ContentID != 0 {
		t.Errorf("应为 0，得到 %d", items[0].ContentID)
	}
}
