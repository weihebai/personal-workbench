package handler

import (
	"crypto/rand"
	"encoding/hex"
	"net/http"
	"strconv"
	"strings"
	"unicode/utf8"

	"personal-workbench/internal/model"

	"github.com/gin-gonic/gin"
)

const contentKindLabelMax = 16

// 允许的调色板 key，前端按这个 key 取具体色值（Tailwind 不能动态拼类名）
var contentKindColors = map[string]bool{
	"rose": true, "sky": true, "brand": true, "violet": true,
	"emerald": true, "amber": true, "cyan": true, "slate": true,
}

type contentKindInput struct {
	Label    string `json:"label"`
	Color    string `json:"color"`
	Sort     *int   `json:"sort"`
	Archived *bool  `json:"archived"`
}

// contentKindExists 判断类型是否存在且未归档，创建内容时用它做校验
func (h *Handler) contentKindExists(key string) bool {
	var count int64
	if err := h.DB.Model(&model.ContentKind{}).
		Where("key = ? AND archived = ?", key, false).Count(&count).Error; err != nil {
		return false
	}
	return count > 0
}

// ListContentKinds 内容类型列表，按排序输出；带 archived=1 时连已归档的一起返回
func (h *Handler) ListContentKinds(c *gin.Context) {
	items := []model.ContentKind{}
	q := h.DB.Order("sort ASC, id ASC")
	if c.Query("archived") != "1" {
		q = q.Where("archived = ?", false)
	}
	if err := q.Find(&items).Error; err != nil {
		serverErr(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"items": items})
}

func (h *Handler) CreateContentKind(c *gin.Context) {
	limitJSONBody(c)
	var in contentKindInput
	if err := c.ShouldBindJSON(&in); err != nil {
		badRequest(c, "参数错误")
		return
	}
	label := strings.TrimSpace(in.Label)
	if label == "" {
		badRequest(c, "名称不能为空")
		return
	}
	if utf8.RuneCountInString(label) > contentKindLabelMax {
		badRequest(c, "名称不能超过 16 个字符")
		return
	}
	color := in.Color
	if color == "" {
		color = "slate"
	}
	if !contentKindColors[color] {
		badRequest(c, "无效的颜色")
		return
	}

	var count int64
	h.DB.Model(&model.ContentKind{}).Where("label = ?", label).Count(&count)
	if count > 0 {
		badRequest(c, "已有同名类型")
		return
	}

	var maxSort int
	h.DB.Model(&model.ContentKind{}).Select("COALESCE(MAX(sort), 0)").Scan(&maxSort)

	key, err := newContentKindKey()
	if err != nil {
		serverErr(c, err)
		return
	}
	kind := model.ContentKind{Key: key, Label: label, Color: color, Sort: maxSort + 10}
	if err := h.DB.Create(&kind).Error; err != nil {
		serverErr(c, err)
		return
	}
	c.JSON(http.StatusCreated, kind)
}

func (h *Handler) UpdateContentKind(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		badRequest(c, "参数错误")
		return
	}
	var kind model.ContentKind
	if err := h.DB.First(&kind, id).Error; err != nil {
		notFound(c, "类型不存在")
		return
	}

	limitJSONBody(c)
	var in contentKindInput
	if err := c.ShouldBindJSON(&in); err != nil {
		badRequest(c, "参数错误")
		return
	}

	updates := map[string]any{}
	if label := strings.TrimSpace(in.Label); label != "" {
		if utf8.RuneCountInString(label) > contentKindLabelMax {
			badRequest(c, "名称不能超过 16 个字符")
			return
		}
		var count int64
		h.DB.Model(&model.ContentKind{}).Where("label = ? AND id <> ?", label, kind.ID).Count(&count)
		if count > 0 {
			badRequest(c, "已有同名类型")
			return
		}
		updates["label"] = label
	}
	if in.Color != "" {
		if !contentKindColors[in.Color] {
			badRequest(c, "无效的颜色")
			return
		}
		updates["color"] = in.Color
	}
	if in.Sort != nil {
		updates["sort"] = *in.Sort
	}
	if in.Archived != nil {
		// 内置类型不允许归档，否则老数据会没有类型可选
		if *in.Archived && kind.Builtin {
			badRequest(c, "内置类型不能归档")
			return
		}
		updates["archived"] = *in.Archived
	}
	if len(updates) == 0 {
		badRequest(c, "没有需要更新的字段")
		return
	}
	if err := h.DB.Model(&kind).Updates(updates).Error; err != nil {
		serverErr(c, err)
		return
	}
	h.DB.First(&kind, kind.ID)
	c.JSON(http.StatusOK, kind)
}

func (h *Handler) DeleteContentKind(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		badRequest(c, "参数错误")
		return
	}
	var kind model.ContentKind
	if err := h.DB.First(&kind, id).Error; err != nil {
		notFound(c, "类型不存在")
		return
	}
	if kind.Builtin {
		badRequest(c, "内置类型不能删除，可以改名或改色")
		return
	}
	var used int64
	if err := h.DB.Model(&model.Content{}).Where("kind = ?", kind.Key).Count(&used).Error; err != nil {
		serverErr(c, err)
		return
	}
	if used > 0 {
		badRequest(c, "还有 "+strconv.FormatInt(used, 10)+" 条内容在用这个类型，先把它们改成其他类型")
		return
	}
	if err := h.DB.Delete(&model.ContentKind{}, kind.ID).Error; err != nil {
		serverErr(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"ok": true})
}

func newContentKindKey() (string, error) {
	b := make([]byte, 4)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return "k" + hex.EncodeToString(b), nil
}
