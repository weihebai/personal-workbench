package handler

import (
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"net/http"
	"personal-workbench/internal/model"
	"strings"
)

// ---------- 客户 ----------

func (h *Handler) ListClients(c *gin.Context) {
	q := h.DB.Model(&model.Client{})
	if s := c.Query("q"); s != "" {
		like := "%" + s + "%"
		q = q.Where("name LIKE ? OR contact LIKE ? OR phone LIKE ?", like, like, like)
	}
	var items []model.Client
	if err := q.Order("created_at DESC").Find(&items).Error; err != nil {
		serverErr(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"items": items})
}

func (h *Handler) CreateClient(c *gin.Context) {
	var in model.Client
	if err := c.ShouldBindJSON(&in); err != nil {
		badRequest(c, "参数错误")
		return
	}
	if strings.TrimSpace(in.Name) == "" {
		badRequest(c, "客户名称必填")
		return
	}
	if err := h.DB.Create(&in).Error; err != nil {
		serverErr(c, err)
		return
	}
	c.JSON(http.StatusCreated, in)
}

func (h *Handler) UpdateClient(c *gin.Context) {
	id, ok := paramUint(c, "id")
	if !ok {
		return
	}
	var cur model.Client
	if err := h.DB.First(&cur, id).Error; err != nil {
		notFound(c, "客户不存在")
		return
	}
	var in model.Client
	if err := c.ShouldBindJSON(&in); err != nil {
		badRequest(c, "参数错误")
		return
	}
	in.ID = cur.ID
	in.CreatedAt = cur.CreatedAt
	if err := h.DB.Model(&cur).Select("name", "contact", "phone", "wechat", "source", "note").Updates(&in).Error; err != nil {
		serverErr(c, err)
		return
	}
	c.JSON(http.StatusOK, in)
}

func (h *Handler) DeleteClient(c *gin.Context) {
	id, ok := paramUint(c, "id")
	if !ok {
		return
	}
	err := h.DB.Transaction(func(tx *gorm.DB) error {
		if err := tx.Delete(&model.Client{}, id).Error; err != nil {
			return err
		}
		// 客户删除后保留业务记录，只清空引用。
		for _, m := range []any{&model.Project{}, &model.Task{}, &model.Ticket{}, &model.Content{}} {
			if err := tx.Model(m).Where("client_id = ?", id).Update("client_id", nil).Error; err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		serverErr(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"ok": true})
}
