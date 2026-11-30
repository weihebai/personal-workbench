package mcpbridge

import (
	"fmt"
	"strconv"
	"strings"
)

// ---------- API 返回的裁剪视图 ----------

type contentBrief struct {
	ID              uint64   `json:"id"`
	Title           string   `json:"title"`
	Kind            string   `json:"kind"`
	Status          string   `json:"status"`
	TagList         []string `json:"tagList"`
	Excerpt         string   `json:"excerpt"`
	ProjectID       *uint64  `json:"projectId,omitempty"`
	ProjectName     string   `json:"projectName,omitempty"`
	ClientID        *uint64  `json:"clientId,omitempty"`
	ClientName      string   `json:"clientName,omitempty"`
	AttachmentCount int      `json:"attachmentCount,omitempty"`
	UpdatedAt       string   `json:"updatedAt"`
}

type contentDetail struct {
	contentBrief
	Body            string `json:"body"`
	Tags            string `json:"tags"`
	SourceIdeaTitle string `json:"sourceIdeaTitle,omitempty"`
	CreatedAt       string `json:"createdAt"`
}

type projectBrief struct {
	ID            uint64   `json:"id"`
	Name          string   `json:"name"`
	Kind          string   `json:"kind"`
	Status        string   `json:"status"`
	Summary       string   `json:"summary,omitempty"`
	Quote         float64  `json:"quote"`
	NetQuote      float64  `json:"netQuote"`
	Received      float64  `json:"received"`
	BillingMode   string   `json:"billingMode,omitempty"`
	HourlyRate    float64  `json:"hourlyRate,omitempty"`
	ActualMinutes int      `json:"actualMinutes,omitempty"`
	StartDate     *string  `json:"startDate,omitempty"`
	DueDate       *string  `json:"dueDate,omitempty"`
	TechStack     string   `json:"techStack,omitempty"`
	Tags          []string `json:"tags,omitempty"`
}

type workLogBrief struct {
	ID        uint64 `json:"id"`
	ProjectID uint64 `json:"projectId"`
	WorkDate  string `json:"workDate"`
	Minutes   int    `json:"minutes"`
	Content   string `json:"content"`
}

type taskBrief struct {
	ID              uint64  `json:"id"`
	No              string  `json:"no,omitempty"`
	Title           string  `json:"title"`
	Desc            string  `json:"desc,omitempty"`
	AcceptCriteria  string  `json:"acceptCriteria,omitempty"`
	Status          string  `json:"status"`
	Priority        string  `json:"priority"`
	ProjectID       *uint64 `json:"projectId,omitempty"`
	ProjectName     string  `json:"projectName,omitempty"`
	DueDate         *string `json:"dueDate,omitempty"`
	DueState        string  `json:"dueState,omitempty"`
	EstimateMinutes int     `json:"estimateMinutes,omitempty"`
	ActualMinutes   int     `json:"actualMinutes,omitempty"`
	Note            string  `json:"note,omitempty"`
}

// ticketBrief 工单列表的裁剪视图（对应 /api/tickets 的返回）
type ticketBrief struct {
	ID           uint64 `json:"id"`
	No           string `json:"no"`
	ProjectID    uint64 `json:"projectId"`
	ProjectName  string `json:"projectName,omitempty"`
	ClientName   string `json:"clientName,omitempty"`
	Title        string `json:"title"`
	Status       string `json:"status"`
	Round        int    `json:"round"`
	Reporter     string `json:"reporter,omitempty"`
	Contact      string `json:"contact,omitempty"`
	PageURL      string `json:"pageUrl,omitempty"`
	AccessPath   string `json:"accessPath,omitempty"`
	MessageCount int    `json:"messageCount"`
	UpdatedAt    string `json:"updatedAt"`
}

// ticketRef 让 AI 既可以用 ID 也可以用「WT-000012」这种编号定位工单。
func ticketRef(id uint64, no string) (uint64, error) {
	if id > 0 {
		return id, nil
	}
	s := strings.ToUpper(strings.TrimSpace(no))
	s = strings.TrimPrefix(s, "WT-")
	s = strings.TrimPrefix(s, "#")
	if s == "" {
		return 0, fmt.Errorf("需要提供工单 id 或工单号（如 WT-000012）")
	}
	v, err := strconv.ParseUint(s, 10, 64)
	if err != nil || v == 0 {
		return 0, fmt.Errorf("工单号格式不对：%s", no)
	}
	return v, nil
}

// reminderBrief 提醒列表的裁剪视图（对应 /api/reminders 的返回）
type reminderBrief struct {
	ID          uint64  `json:"id"`
	Title       string  `json:"title"`
	Category    string  `json:"category"`
	ProjectID   *uint64 `json:"projectId,omitempty"`
	ProjectName string  `json:"projectName,omitempty"`
	Target      string  `json:"target,omitempty"`
	ExpireAt    string  `json:"expireAt"`
	RemindDays  int     `json:"remindDays"`
	Issuer      string  `json:"issuer,omitempty"`
	AutoRenew   bool    `json:"autoRenew"`
	Enabled     bool    `json:"enabled"`
	Note        string  `json:"note,omitempty"`
	State       string  `json:"state,omitempty"`
	DaysLeft    int     `json:"daysLeft"`
}

// attMeta 附件列表的裁剪视图（对应 /api/attachments 的返回）
type attMeta struct {
	ID     uint64 `json:"id"`
	Name   string `json:"name"`
	URL    string `json:"url"`
	Mime   string `json:"mime"`
	Width  int    `json:"width"`
	Height int    `json:"height"`
	Size   int64  `json:"size"`
}
