package mcpbridge

import (
	"context"
	"fmt"
	"math"
	"net/http"
	"strings"

	"github.com/modelcontextprotocol/go-sdk/mcp"
)

func registerWorklogTools(server *mcp.Server, wb *Client) {
	type listWorkLogsIn struct {
		ProjectID uint64 `json:"projectId" jsonschema:"项目 ID（必填，先用 list_projects 查）"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "list_work_logs",
		Description: "列出某个项目的工时记录（日期、工时、工作内容），按日期倒序。",
	}, func(ctx context.Context, req *mcp.CallToolRequest, in listWorkLogsIn) (*mcp.CallToolResult, any, error) {
		var out struct {
			Items []workLogBrief `json:"items"`
			Total int            `json:"total"`
		}
		if err := wb.do(ctx, http.MethodGet,
			fmt.Sprintf("/api/projects/%d/worklogs", in.ProjectID), nil, &out); err != nil {
			return fail(err)
		}
		out.Total = len(out.Items)
		return ok(out)
	})

	type createWorkLogIn struct {
		ProjectID uint64  `json:"projectId" jsonschema:"项目 ID（必填，必须是按工时计费的项目）"`
		Hours     float64 `json:"hours" jsonschema:"本次工时（小时，支持小数，如 1.5）"`
		Content   string  `json:"content" jsonschema:"工作内容（必填），写清这次干了什么"`
		WorkDate  string  `json:"workDate,omitempty" jsonschema:"工作日期，如 2026-10-29；留空：今天"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name: "create_work_log",
		Description: "记录一次工时。按工时计费的项目会自动按「累计工时 × 时薪」更新应结金额。" +
			"AI 干完一段时间工作后用这个工具记一笔。",
	}, func(ctx context.Context, req *mcp.CallToolRequest, in createWorkLogIn) (*mcp.CallToolResult, any, error) {
		content := strings.TrimSpace(in.Content)
		if content == "" {
			return fail(fmt.Errorf("工作内容必填"))
		}
		if in.Hours <= 0 {
			return fail(fmt.Errorf("工时必须大于 0"))
		}
		body := map[string]any{
			"minutes": int(math.Round(in.Hours * 60)),
			"content": content,
		}
		if in.WorkDate != "" {
			body["workDate"] = in.WorkDate
		}
		var created map[string]any
		if err := wb.do(ctx, http.MethodPost,
			fmt.Sprintf("/api/projects/%d/worklogs", in.ProjectID), body, &created); err != nil {
			return fail(err)
		}
		return ok(created)
	})

	type updateWorkLogIn struct {
		ID       uint64   `json:"id" jsonschema:"工时记录 ID（必填，先用 list_work_logs 查）"`
		Hours    *float64 `json:"hours,omitempty" jsonschema:"改成多少小时"`
		Content  *string  `json:"content,omitempty" jsonschema:"修改工作内容"`
		WorkDate *string  `json:"workDate,omitempty" jsonschema:"修改日期，如 2026-10-29"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "update_work_log",
		Description: "修改一条工时记录。只提交要改的字段。",
	}, func(ctx context.Context, req *mcp.CallToolRequest, in updateWorkLogIn) (*mcp.CallToolResult, any, error) {
		body := map[string]any{}
		if in.Hours != nil {
			if *in.Hours <= 0 {
				return fail(fmt.Errorf("工时必须大于 0"))
			}
			body["minutes"] = int(math.Round(*in.Hours * 60))
		}
		if in.Content != nil {
			content := strings.TrimSpace(*in.Content)
			if content == "" {
				return fail(fmt.Errorf("工作内容必填"))
			}
			body["content"] = content
		}
		if in.WorkDate != nil {
			body["workDate"] = *in.WorkDate
		}
		if len(body) == 0 {
			return fail(fmt.Errorf("没有提供任何要修改的字段"))
		}
		var updated map[string]any
		if err := wb.do(ctx, http.MethodPut, fmt.Sprintf("/api/worklogs/%d", in.ID), body, &updated); err != nil {
			return fail(err)
		}
		return ok(updated)
	})

}
