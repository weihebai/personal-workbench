package handler

import (
	"github.com/gin-gonic/gin"
	"net/http"
	"personal-workbench/internal/model"
	"strconv"
	"strings"
	"time"
)

// ---------- 收款 ----------

// defaultCreditDays 收款账期：确认收货后多少天没到账就算逾期（可在设置里调）
const defaultCreditDays = 7

func (h *Handler) paymentCreditDays() int {
	var s model.Setting
	if h.DB.Where("`key` = ?", "paymentCreditDays").First(&s).Error == nil {
		if n, err := strconv.Atoi(strings.TrimSpace(s.Value)); err == nil && n > 0 {
			return n
		}
	}
	return defaultCreditDays
}

// 派生收款状态：到期日已过且还没到账 → 逾期。
// 到期日取「约定收款日」；没填约定日但记了确认收货日的，按确认收货 + 账期推算。
// 「中介说下个月结」这类口头约定，到点没到账必须能一眼看出来，
// 否则只能靠人记性，这正是这个功能存在的意义。
func decoratePayments(items []model.Payment, creditDays int) {
	today := time.Now()
	today = time.Date(today.Year(), today.Month(), today.Day(), 0, 0, 0, 0, today.Location())
	for i := range items {
		p := &items[i]
		due := p.PlanDate
		if due == nil && p.ConfirmDate != nil {
			d := p.ConfirmDate.AddDate(0, 0, creditDays)
			due = &d
		}
		// 归一化到当天 00:00，约定日带时分秒时也不会因为「今天 00:00 < 现在」误判
		if due != nil {
			d := time.Date(due.Year(), due.Month(), due.Day(), 0, 0, 0, 0, due.Location())
			p.DueDate = &d
		}
		if p.Status == "received" || p.DueDate == nil {
			continue
		}
		if p.DueDate.Before(today) {
			p.Overdue = true
			p.DaysLate = int(today.Sub(*p.DueDate).Hours() / 24)
		}
	}
}

// 给收款记录补上项目名，列表页不用再单独查项目
func (h *Handler) fillPaymentProjectNames(items []model.Payment) {
	ids := make([]uint, 0, len(items))
	seen := map[uint]bool{}
	for _, p := range items {
		if !seen[p.ProjectID] {
			seen[p.ProjectID] = true
			ids = append(ids, p.ProjectID)
		}
	}
	if len(ids) == 0 {
		return
	}
	var projects []model.Project
	h.DB.Select("id", "name").Where("id IN ?", ids).Find(&projects)
	names := make(map[uint]string, len(projects))
	for _, pr := range projects {
		names[pr.ID] = pr.Name
	}
	for i := range items {
		items[i].ProjectName = names[items[i].ProjectID]
	}
}

func (h *Handler) ListPayments(c *gin.Context) {
	page, size := paginate(c)
	q := h.DB.Model(&model.Payment{})
	if id := queryUint(c, "projectId"); id != nil {
		q = q.Where("project_id = ?", *id)
	}
	if s := c.Query("status"); s != "" {
		q = q.Where("status = ?", s)
	}
	var total int64
	q.Count(&total)
	var items []model.Payment
	if err := q.Order("plan_date ASC, id DESC").Offset((page - 1) * size).Limit(size).Find(&items).Error; err != nil {
		serverErr(c, err)
		return
	}
	decoratePayments(items, h.paymentCreditDays())
	h.fillPaymentProjectNames(items)
	c.JSON(http.StatusOK, paginated(items, total, page, size))
}

type paymentInput struct {
	ProjectID   uint    `json:"projectId"`
	Title       string  `json:"title"`
	Amount      float64 `json:"amount"`
	Status      string  `json:"status"`
	ConfirmDate string  `json:"confirmDate"`
	PlanDate    string  `json:"planDate"`
	PaidDate    string  `json:"paidDate"`
	Note        string  `json:"note"`
}

func (h *Handler) CreatePayment(c *gin.Context) {
	var in paymentInput
	if err := c.ShouldBindJSON(&in); err != nil {
		badRequest(c, "参数错误")
		return
	}
	if in.ProjectID == 0 {
		badRequest(c, "必须指定项目")
		return
	}
	var cnt int64
	h.DB.Model(&model.Project{}).Where("id = ?", in.ProjectID).Count(&cnt)
	if cnt == 0 {
		badRequest(c, "项目不存在")
		return
	}
	p := model.Payment{
		ProjectID: in.ProjectID, Title: in.Title, Amount: in.Amount,
		Status: in.Status, ConfirmDate: mustParseDate(in.ConfirmDate),
		PlanDate: mustParseDate(in.PlanDate),
		PaidDate: mustParseDate(in.PaidDate), Note: in.Note,
	}
	if p.Status == "" {
		p.Status = "pending"
	}
	if p.Status == "received" && p.PaidDate == nil {
		now := time.Now()
		p.PaidDate = &now
	}
	if err := h.DB.Create(&p).Error; err != nil {
		serverErr(c, err)
		return
	}
	c.JSON(http.StatusCreated, p)
}

func (h *Handler) UpdatePayment(c *gin.Context) {
	id, ok := paramUint(c, "id")
	if !ok {
		return
	}
	var cur model.Payment
	if err := h.DB.First(&cur, id).Error; err != nil {
		notFound(c, "收款记录不存在")
		return
	}
	var in paymentInput
	if err := c.ShouldBindJSON(&in); err != nil {
		badRequest(c, "参数错误")
		return
	}
	updates := map[string]any{
		"title": in.Title, "amount": in.Amount, "status": in.Status,
		"confirm_date": mustParseDate(in.ConfirmDate),
		"plan_date":    mustParseDate(in.PlanDate), "paid_date": mustParseDate(in.PaidDate),
		"note": in.Note,
	}
	if in.Status == "received" && cur.PaidDate == nil && in.PaidDate == "" {
		now := time.Now()
		updates["paid_date"] = &now
	}
	if err := h.DB.Model(&cur).Updates(updates).Error; err != nil {
		serverErr(c, err)
		return
	}
	h.DB.First(&cur, id)
	c.JSON(http.StatusOK, cur)
}

func (h *Handler) DeletePayment(c *gin.Context) {
	id, ok := paramUint(c, "id")
	if !ok {
		return
	}
	if err := h.DB.Delete(&model.Payment{}, id).Error; err != nil {
		serverErr(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"ok": true})
}
