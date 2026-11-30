package handler

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"

	"personal-workbench/internal/model"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// GTD 归类桶：与看板 status 是两个维度，取值固定，写入前统一校验。
var taskBuckets = map[string]bool{"inbox": true, "next": true, "waiting": true, "someday": true}

func normalizeBucket(b string) string {
	if taskBuckets[b] {
		return b
	}
	return "next"
}

func validBucket(b string) bool { return taskBuckets[b] }

// 日期字段按其日历日期比较，不让 SQLite 的时区转换改变截止日。
func taskToday() string { return time.Now().Format("2006-01-02") }

// 截止状态：normal 正常 / soon 临近 / overdue 已逾期
func dueState(t *time.Time, remindDays int) string {
	if t == nil {
		return ""
	}
	now := time.Now()
	if t.Format("2006-01-02") < now.Format("2006-01-02") {
		return "overdue"
	}
	if t.Format("2006-01-02") <= now.AddDate(0, 0, remindDays).Format("2006-01-02") {
		return "soon"
	}
	return "normal"
}

type taskView struct {
	model.Task
	DueState    string `json:"dueState"`
	ProjectName string `json:"projectName"`
	ClientName  string `json:"clientName"`
}

func (h *Handler) ListTasks(c *gin.Context) {
	page, size := paginate(c)
	q := h.DB.Model(&model.Task{})
	if s := strings.TrimSpace(c.Query("q")); s != "" {
		like := "%" + s + "%"
		q = q.Where("title LIKE ? OR desc LIKE ? OR note LIKE ?", like, like, like)
	}
	for _, k := range []string{"status", "priority", "kind", "bucket"} {
		if v := c.Query(k); v != "" {
			q = q.Where(k+" = ?", v)
		}
	}
	if v := strings.TrimSpace(c.Query("excludeKind")); v != "" {
		q = q.Where("kind NOT IN ?", strings.Split(v, ","))
	}
	if v := strings.TrimSpace(c.Query("excludeStatus")); v != "" {
		q = q.Where("status NOT IN ?", strings.Split(v, ","))
	}
	if id := queryUint(c, "projectId"); id != nil {
		q = q.Where("project_id = ?", *id)
	}
	if c.Query("overdue") == "1" {
		q = q.Where("due_date IS NOT NULL AND substr(due_date, 1, 10) < ? AND status NOT IN ?", taskToday(), []string{"done", "canceled", "archived"})
	}

	var total int64
	q.Count(&total)
	var items []model.Task
	order := "created_at DESC"
	if c.Query("sort") == "due" {
		order = "due_date IS NULL, due_date ASC"
	}
	if err := q.Order(order).Offset((page - 1) * size).Limit(size).Find(&items).Error; err != nil {
		serverErr(c, err)
		return
	}

	// 关联项目名 / 客户名
	projIDs := []uint{}
	for _, t := range items {
		if t.ProjectID != nil {
			projIDs = append(projIDs, *t.ProjectID)
		}
	}
	projName := map[uint]string{}
	if len(projIDs) > 0 {
		var ps []model.Project
		h.DB.Select("id, name").Where("id IN ?", projIDs).Find(&ps)
		for _, p := range ps {
			projName[p.ID] = p.Name
		}
	}
	cliIDs := []uint{}
	for _, t := range items {
		if t.ClientID != nil {
			cliIDs = append(cliIDs, *t.ClientID)
		}
	}
	cliName := map[uint]string{}
	if len(cliIDs) > 0 {
		var cs []model.Client
		h.DB.Select("id, name").Where("id IN ?", cliIDs).Find(&cs)
		for _, cl := range cs {
			cliName[cl.ID] = cl.Name
		}
	}

	views := make([]taskView, 0, len(items))
	for _, t := range items {
		v := taskView{Task: t, DueState: dueState(t.DueDate, t.RemindDays)}
		v.No = taskNo(t.ID)
		if t.ProjectID != nil {
			v.ProjectName = projName[*t.ProjectID]
		}
		if t.ClientID != nil {
			v.ClientName = cliName[*t.ClientID]
		}
		views = append(views, v)
	}
	// 子任务进度（2/4 那种徽标）。
	// withSubtasks=1 时连清单一起带回，供卡片直接展开勾选。
	flat := make([]model.Task, len(views))
	for i := range views {
		flat[i] = views[i].Task
	}
	h.fillSubtaskProgress(flat, c.Query("withSubtasks") == "1")
	for i := range views {
		views[i].SubtaskTotal = flat[i].SubtaskTotal
		views[i].SubtaskDone = flat[i].SubtaskDone
		views[i].Subtasks = flat[i].Subtasks
		if strings.TrimSpace(views[i].AcceptanceJSON) != "" {
			var acceptance []map[string]any
			if json.Unmarshal([]byte(views[i].AcceptanceJSON), &acceptance) == nil {
				views[i].Acceptance = acceptance
			}
		} else if strings.TrimSpace(views[i].AcceptCriteria) != "" {
			for index, line := range strings.Split(views[i].AcceptCriteria, "\n") {
				if text := strings.TrimSpace(line); text != "" {
					views[i].Acceptance = append(views[i].Acceptance, map[string]any{"id": fmt.Sprintf("ac-%d", index), "text": text, "checked": false})
				}
			}
		}
	}
	c.JSON(http.StatusOK, paginated(views, total, page, size))
}

type taskInput struct {
	Title           string  `json:"title"`
	Desc            string  `json:"desc"`
	AcceptCriteria  string  `json:"acceptCriteria"`
	ProjectID       *uint   `json:"projectId"`
	ClientID        *uint   `json:"clientId"`
	Status          string  `json:"status"`
	Priority        string  `json:"priority"`
	Kind            string  `json:"kind"`
	Bucket          string  `json:"bucket"`
	WaitingFor      string  `json:"waitingFor"`
	FollowUpAt      string  `json:"followUpAt"`
	DueDate         string  `json:"dueDate"`
	RemindAt        string  `json:"remindAt"`
	RemindDays      int     `json:"remindDays"`
	EstimateMinutes int     `json:"estimateMinutes"`
	ActualMinutes   int     `json:"actualMinutes"`
	Budget          float64 `json:"budget"`
	Note            string  `json:"note"`
}

func (h *Handler) CreateTask(c *gin.Context) {
	var in taskInput
	if err := c.ShouldBindJSON(&in); err != nil {
		badRequest(c, "参数错误")
		return
	}
	if strings.TrimSpace(in.Title) == "" {
		badRequest(c, "任务标题必填")
		return
	}
	t := model.Task{
		Title: in.Title, Desc: in.Desc, AcceptCriteria: in.AcceptCriteria,
		ProjectID: in.ProjectID, ClientID: in.ClientID,
		Status: in.Status, Priority: in.Priority, Kind: in.Kind,
		Bucket: normalizeBucket(in.Bucket), WaitingFor: in.WaitingFor,
		FollowUpAt: mustParseDate(in.FollowUpAt),
		DueDate:    mustParseDate(in.DueDate), RemindAt: mustParseLocal(in.RemindAt), RemindDays: in.RemindDays,
		EstimateMinutes: in.EstimateMinutes, ActualMinutes: in.ActualMinutes,
		Budget: in.Budget, Note: in.Note,
	}
	if t.Status == "" {
		t.Status = "todo"
	}
	if t.Priority == "" {
		t.Priority = "normal"
	}
	if t.Kind == "" {
		t.Kind = "freelance"
	}
	if in.Bucket != "" && !validBucket(in.Bucket) {
		badRequest(c, "归类桶不合法")
		return
	}
	if !validTaskEnum("status", t.Status) || !validTaskEnum("priority", t.Priority) || !validTaskEnum("kind", t.Kind) {
		badRequest(c, "任务状态、优先级或类型无效")
		return
	}
	if t.ProjectID != nil && !referenceExists(h.DB, &model.Project{}, *t.ProjectID) {
		badRequest(c, "关联项目不存在")
		return
	}
	if t.ClientID != nil && !referenceExists(h.DB, &model.Client{}, *t.ClientID) {
		badRequest(c, "关联客户不存在")
		return
	}
	if err := h.DB.Create(&t).Error; err != nil {
		serverErr(c, err)
		return
	}
	t.No = taskNo(t.ID)
	c.JSON(http.StatusCreated, t)
}

func validTaskEnum(field, value string) bool {
	allowed := map[string]map[string]bool{
		"status":   {"todo": true, "doing": true, "review": true, "done": true, "canceled": true, "archived": true},
		"priority": {"low": true, "normal": true, "high": true, "urgent": true},
		"kind":     {"company": true, "personal": true, "freelance": true, "life": true},
	}
	return allowed[field][value]
}

func referenceExists(db *gorm.DB, value any, id uint) bool {
	var count int64
	return db.Model(value).Where("id = ?", id).Count(&count).Error == nil && count > 0
}

func (h *Handler) UpdateTask(c *gin.Context) {
	id, ok := paramUint(c, "id")
	if !ok {
		return
	}
	var cur model.Task
	if err := h.DB.First(&cur, id).Error; err != nil {
		notFound(c, "任务不存在")
		return
	}

	// 支持部分字段更新（用于看板拖拽、勾选完成）
	var raw map[string]any
	if err := c.ShouldBindJSON(&raw); err != nil {
		badRequest(c, "参数错误")
		return
	}
	updates := map[string]any{}
	for _, key := range []string{"status", "priority", "kind"} {
		if rawValue, exists := raw[key]; exists {
			value, ok := rawValue.(string)
			if !ok || !validTaskEnum(key, value) {
				badRequest(c, "无效的 "+key)
				return
			}
		}
	}
	strFields := map[string]string{"title": "title", "desc": "desc", "status": "status", "priority": "priority", "kind": "kind", "note": "note", "acceptCriteria": "accept_criteria", "executor": "executor", "sessionId": "session_id", "runState": "run_state", "repoPath": "repo_path",
		"bucket": "bucket", "waitingFor": "waiting_for"}
	for js, col := range strFields {
		if v, ok := raw[js]; ok {
			value, ok := v.(string)
			if !ok {
				badRequest(c, "无效的 "+js)
				return
			}
			updates[col] = value
		}
	}
	if title, exists := updates["title"]; exists && strings.TrimSpace(title.(string)) == "" {
		badRequest(c, "任务标题必填")
		return
	}
	if bucket, exists := updates["bucket"]; exists && !validBucket(bucket.(string)) {
		badRequest(c, "归类桶不合法")
		return
	}
	if v, ok := raw["followUpAt"]; ok {
		s, _ := v.(string)
		updates["follow_up_at"] = mustParseDate(s)
	}
	for _, ref := range []struct {
		key, column string
		model       any
	}{
		{"projectId", "project_id", &model.Project{}},
		{"clientId", "client_id", &model.Client{}},
	} {
		if value, exists := raw[ref.key]; exists {
			if value == nil {
				updates[ref.column] = nil
				continue
			}
			n, ok := value.(float64)
			if !ok || n <= 0 || n != float64(uint(n)) {
				badRequest(c, "无效的 "+ref.key)
				return
			}
			if !referenceExists(h.DB, ref.model, uint(n)) {
				badRequest(c, "关联记录不存在")
				return
			}
			updates[ref.column] = uint(n)
		}
	}
	if v, ok := raw["dueDate"]; ok {
		s, _ := v.(string)
		updates["due_date"] = mustParseDate(s)
	}
	if v, ok := raw["remindAt"]; ok {
		s, _ := v.(string)
		updates["remind_at"] = mustParseLocal(s)
		// 时间改了要重新提醒一次
		updates["notified_at"] = nil
	}
	for _, f := range []string{"remindDays", "estimateMinutes", "actualMinutes", "budget"} {
		if v, ok := raw[f]; ok {
			updates[colName(f)] = v
		}
	}
	// 完成时记录完成时间；归档保留原完成时间，恢复时也不重算
	if s, ok := updates["status"].(string); ok {
		switch {
		case s == "done":
			if cur.DoneAt == nil {
				now := time.Now()
				updates["done_at"] = &now
			}
		case s == "doing", s == "review":
			// 领取或提交时刷新最近运行时间，供插件显示「多久前处理」。
			now := time.Now()
			updates["last_run_at"] = &now
		case s == "archived":
		case cur.Status == "done":
			updates["done_at"] = nil
		}
	}
	if len(updates) > 0 {
		if err := h.DB.Model(&cur).Updates(updates).Error; err != nil {
			serverErr(c, err)
			return
		}
	}
	h.DB.First(&cur, id)
	cur.No = taskNo(cur.ID)
	c.JSON(http.StatusOK, cur)
}

func colName(camel string) string {
	switch camel {
	case "remindDays":
		return "remind_days"
	case "estimateMinutes":
		return "estimate_minutes"
	case "actualMinutes":
		return "actual_minutes"
	case "budget":
		return "budget"
	}
	return camel
}

func (h *Handler) DeleteTask(c *gin.Context) {
	id, ok := paramUint(c, "id")
	if !ok {
		return
	}
	// 子任务是任务的附属数据，任务删了它们就没有归属了，一起清掉
	h.DB.Where("task_id = ?", id).Delete(&model.Subtask{})
	// 图片同理：不留指向已删任务的记录，磁盘文件也一并清
	h.dropAttachmentsBy("task_id", id)
	if err := h.DB.Delete(&model.Task{}, id).Error; err != nil {
		serverErr(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"ok": true})
}
