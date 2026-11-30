package mcpbridge

import (
	"context"
	"fmt"
	"io"
	"net/http"

	"github.com/modelcontextprotocol/go-sdk/mcp"
)

func registerTaskCoreTools(server *mcp.Server, wb *Client) {
	type listTasksIn struct {
		ProjectID *uint64 `json:"projectId,omitempty" jsonschema:"只看某个项目下的任务"`
		Status    string  `json:"status,omitempty" jsonschema:"todo 待办 / doing 进行中 / review 待验收 / done 已完成 / canceled 已取消 / archived 已归档；留空：全部"`
		Priority  string  `json:"priority,omitempty" jsonschema:"low 低 / normal 普通 / high 高 / urgent 紧急；留空：全部"`
		Q         string  `json:"q,omitempty" jsonschema:"关键词，匹配标题/描述/备注"`
		Overdue   bool    `json:"overdue,omitempty" jsonschema:"传 true 时只看已逾期未完成的任务"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "list_tasks",
		Description: "列出任务（含所属项目名、截止日、工时）。",
	}, func(ctx context.Context, req *mcp.CallToolRequest, in listTasksIn) (*mcp.CallToolResult, any, error) {
		var page struct {
			Items []taskBrief `json:"items"`
			Total int         `json:"total"`
		}
		pid := ""
		if in.ProjectID != nil {
			pid = fmt.Sprintf("%d", *in.ProjectID)
		}
		overdue := ""
		if in.Overdue {
			overdue = "1"
		}
		url := "/api/tasks?size=200&sort=due&status=" + in.Status + "&priority=" + in.Priority +
			"&q=" + in.Q + "&projectId=" + pid + "&overdue=" + overdue
		if err := wb.do(ctx, http.MethodGet, url, nil, &page); err != nil {
			return fail(err)
		}
		return ok(page)
	})

	type createTaskIn struct {
		Title          string   `json:"title" jsonschema:"任务标题（必填）"`
		Desc           string   `json:"desc,omitempty" jsonschema:"任务描述"`
		AcceptCriteria string   `json:"acceptCriteria,omitempty" jsonschema:"验收标准，一行一条，是任务完成的判定依据；做完了要人工对着逐条验收"`
		ProjectID      *uint64  `json:"projectId,omitempty" jsonschema:"关联项目 ID"`
		Status         string   `json:"status,omitempty" jsonschema:"todo 待办 / doing 进行中 / review 待验收 / done 已完成 / canceled 已取消，默认 todo"`
		Priority       string   `json:"priority,omitempty" jsonschema:"low 低 / normal 普通 / high 高 / urgent 紧急，默认 normal"`
		Kind           string   `json:"kind,omitempty" jsonschema:"company 公司 / personal 个人 / freelance 私活，默认 freelance"`
		DueDate        string   `json:"dueDate,omitempty" jsonschema:"截止日期，如 2026-10-30"`
		Budget         *float64 `json:"budget,omitempty" jsonschema:"预算"`
		Note           string   `json:"note,omitempty" jsonschema:"备注"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "create_task",
		Description: "创建任务。建议写清 acceptCriteria（验收标准），完成后由人工逐条验收。",
	}, func(ctx context.Context, req *mcp.CallToolRequest, in createTaskIn) (*mcp.CallToolResult, any, error) {
		var created map[string]any
		if err := wb.do(ctx, http.MethodPost, "/api/tasks", in, &created); err != nil {
			return fail(err)
		}
		return ok(created)
	})

}

func registerTaskAttachmentAndUpdateTools(server *mcp.Server, wb *Client) {
	// get_task_attachments：把任务上的截图以图片内容返回给 AI（多模态模型可直接看图）。
	// 打回验收流程里，人工常会贴截图说明问题——AI 处理打回时靠这个工具看图修活。
	const (
		maxAttachmentsPerCall = 8       // 最多返回几张图，防止单次调用撑爆上下文
		maxAttachmentBytes    = 5 << 20 // 单张超过 5MB 跳过并说明
	)

	type getTaskAttachmentsIn struct {
		TaskID uint64 `json:"taskId" jsonschema:"任务 ID（必填）"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "get_task_attachments",
		Description: "读取任务上的截图/图片，以图片形式返回，能直接看图。处理打回、验收前先看现场截图时用。",
	}, func(ctx context.Context, req *mcp.CallToolRequest, in getTaskAttachmentsIn) (*mcp.CallToolResult, any, error) {
		var list struct {
			Items []attMeta `json:"items"`
		}
		if err := wb.do(ctx, http.MethodGet,
			fmt.Sprintf("/api/attachments?taskId=%d&size=50", in.TaskID), nil, &list); err != nil {
			return fail(err)
		}
		if len(list.Items) == 0 {
			return ok("该任务没有图片附件")
		}
		res := &mcp.CallToolResult{}
		summary := fmt.Sprintf("共 %d 张图片", len(list.Items))
		for i, a := range list.Items {
			if i >= maxAttachmentsPerCall {
				summary += fmt.Sprintf("；其余 %d 张超出单次上限，请按附件 ID 分批获取", len(list.Items)-maxAttachmentsPerCall)
				break
			}
			req, err := http.NewRequestWithContext(ctx, http.MethodGet, wb.base+a.URL, nil)
			if err != nil {
				return fail(err)
			}
			resp, err := wb.http.Do(req)
			if err != nil {
				return fail(fmt.Errorf("拉取附件 %s 失败: %w", a.Name, err))
			}
			b, err := io.ReadAll(resp.Body)
			resp.Body.Close()
			if err != nil {
				return fail(fmt.Errorf("读取附件 %s 失败: %w", a.Name, err))
			}
			if resp.StatusCode >= 300 {
				summary += fmt.Sprintf("；%s 拉取失败(HTTP %d)", a.Name, resp.StatusCode)
				continue
			}
			if len(b) > maxAttachmentBytes {
				summary += fmt.Sprintf("；%s 超过 5MB 已跳过", a.Name)
				continue
			}
			res.Content = append(res.Content, &mcp.ImageContent{
				Data:     b, // SDK 序列化时自动 base64
				MIMEType: a.Mime,
			})
		}
		res.Content = append([]mcp.Content{&mcp.TextContent{Text: summary}}, res.Content...)
		return res, nil, nil
	})

	type updateTaskIn struct {
		ID             uint64   `json:"id" jsonschema:"任务 ID（必填，先用 list_tasks 查）"`
		Title          *string  `json:"title,omitempty" jsonschema:"任务标题"`
		Desc           *string  `json:"desc,omitempty" jsonschema:"任务描述"`
		AcceptCriteria *string  `json:"acceptCriteria,omitempty" jsonschema:"验收标准，一行一条"`
		Status         *string  `json:"status,omitempty" jsonschema:"todo 待办 / doing 进行中 / review 待验收；done、canceled、archived 由人工在网页设置，本工具不接受"`
		Priority       *string  `json:"priority,omitempty" jsonschema:"low / normal / high / urgent"`
		ProjectID      *uint64  `json:"projectId,omitempty" jsonschema:"改关联的项目"`
		DueDate        *string  `json:"dueDate,omitempty" jsonschema:"截止日期；传空字符串清除"`
		Budget         *float64 `json:"budget,omitempty" jsonschema:"预算"`
		Note           *string  `json:"note,omitempty" jsonschema:"备注"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name: "update_task",
		Description: "编辑任务。AI 完成工作后：把状态流转到 review（待验收），并在 note 里逐条写明" +
			"验收标准的自检结果，等人工在网页上实测验收；done / canceled / archived 一律由人工设置，本工具不接受。",
	}, func(ctx context.Context, req *mcp.CallToolRequest, in updateTaskIn) (*mcp.CallToolResult, any, error) {
		body := map[string]any{}
		if in.Title != nil {
			body["title"] = *in.Title
		}
		if in.Desc != nil {
			body["desc"] = *in.Desc
		}
		if in.AcceptCriteria != nil {
			body["acceptCriteria"] = *in.AcceptCriteria
		}
		if in.Status != nil {
			// 硬约束：AI 不能宣布任务完成。done/canceled/archived 是人工验收和整理动作，
			// 只能人在网页上点，避免 AI 自检通过就直接抹掉「待验收」环节。
			if *in.Status == "done" || *in.Status == "canceled" || *in.Status == "archived" {
				return fail(fmt.Errorf(
					"任务状态不能由 AI 设为 %s：请把工作成果留好，状态流转到 review（待验收），并在 note 里逐条写明验收标准的自检结果，由人工验收后设置", *in.Status))
			}
			body["status"] = *in.Status
		}
		if in.Priority != nil {
			body["priority"] = *in.Priority
		}
		if in.ProjectID != nil {
			body["projectId"] = *in.ProjectID
		}
		if in.DueDate != nil {
			body["dueDate"] = *in.DueDate
		}
		if in.Budget != nil {
			body["budget"] = *in.Budget
		}
		if in.Note != nil {
			body["note"] = *in.Note
		}
		if len(body) == 0 {
			return fail(fmt.Errorf("没有提供任何要修改的字段"))
		}
		var updated map[string]any
		if err := wb.do(ctx, http.MethodPut, fmt.Sprintf("/api/tasks/%d", in.ID), body, &updated); err != nil {
			return fail(err)
		}
		return ok(updated)
	})

}
