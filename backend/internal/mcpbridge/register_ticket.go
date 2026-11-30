package mcpbridge

import (
	"context"
	"fmt"
	"net/http"

	"github.com/modelcontextprotocol/go-sdk/mcp"
)

func registerTicketTools(server *mcp.Server, wb *Client) {
	type listTicketsIn struct {
		Status    string  `json:"status,omitempty" jsonschema:"pending 待处理 / doing 处理中 / waiting 待客户确认 / closed 已关闭；留空：全部"`
		ProjectID *uint64 `json:"projectId,omitempty" jsonschema:"只看某个项目下的工单"`
		Q         string  `json:"q,omitempty" jsonschema:"关键词，匹配标题/描述/反馈人；也可以直接填工单号，如 WT-000012"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "list_tickets",
		Description: "列出客户工单（含工单号、所属项目、当前阶段、打回轮次）。想知道有哪些工单待处理先调它。",
	}, func(ctx context.Context, req *mcp.CallToolRequest, in listTicketsIn) (*mcp.CallToolResult, any, error) {
		url := "/api/tickets?size=200&status=" + in.Status + "&q=" + in.Q
		if in.ProjectID != nil {
			url += fmt.Sprintf("&projectId=%d", *in.ProjectID)
		}
		var page struct {
			Items []ticketBrief `json:"items"`
			Total int           `json:"total"`
		}
		if err := wb.do(ctx, http.MethodGet, url, nil, &page); err != nil {
			return fail(err)
		}
		return ok(page)
	})

	type getTicketIn struct {
		ID uint64 `json:"id,omitempty" jsonschema:"工单 ID"`
		No string `json:"no,omitempty" jsonschema:"工单号，如 WT-000012；不知道 ID 时用它"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "get_ticket",
		Description: "查看工单详情：问题描述、期望效果、页面地址、全部沟通记录和截图。",
	}, func(ctx context.Context, req *mcp.CallToolRequest, in getTicketIn) (*mcp.CallToolResult, any, error) {
		id, err := ticketRef(in.ID, in.No)
		if err != nil {
			return fail(err)
		}
		var detail map[string]any
		if err := wb.do(ctx, http.MethodGet, fmt.Sprintf("/api/tickets/%d", id), nil, &detail); err != nil {
			return fail(err)
		}
		return ok(detail)
	})

	type createTicketIn struct {
		ProjectID uint64 `json:"projectId" jsonschema:"所属项目 ID（必填，先用 list_projects 查）"`
		Title     string `json:"title" jsonschema:"问题标题（必填）"`
		Desc      string `json:"desc,omitempty" jsonschema:"客户原话：遇到什么问题、在什么操作下出现"`
		Expect    string `json:"expect,omitempty" jsonschema:"期望效果：客户认为做到什么程度算解决"`
		PageURL   string `json:"pageUrl,omitempty" jsonschema:"出问题的具体页面地址"`
		Reporter  string `json:"reporter,omitempty" jsonschema:"反馈人姓名"`
		Contact   string `json:"contact,omitempty" jsonschema:"联系方式（手机/微信/邮箱）"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "create_ticket",
		Description: "代客户录入工单。客户通过微信/邮件私下反馈问题时用：把客户原话整理成 title/desc/expect，并尽量补上 reporter 和 contact。",
	}, func(ctx context.Context, req *mcp.CallToolRequest, in createTicketIn) (*mcp.CallToolResult, any, error) {
		var created map[string]any
		if err := wb.do(ctx, http.MethodPost, "/api/tickets", in, &created); err != nil {
			return fail(err)
		}
		return ok(created)
	})

	type updateTicketIn struct {
		ID         uint64  `json:"id,omitempty" jsonschema:"工单 ID"`
		No         string  `json:"no,omitempty" jsonschema:"工单号，如 WT-000012"`
		Status     *string `json:"status,omitempty" jsonschema:"推进阶段：pending 待处理 / doing 处理中 / waiting 待客户确认。不能设为 closed，结案由人工或客户确认"`
		Message    string  `json:"message,omitempty" jsonschema:"要追加的一条沟通记录"`
		Visibility *string `json:"visibility,omitempty" jsonschema:"public 客户可见 / internal 仅内部备注，默认 internal"`
		CloseNote  string  `json:"closeNote,omitempty" jsonschema:"结案说明（仅在页面上结案时填写）"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "update_ticket",
		Description: "推进工单：改阶段、追加沟通记录。AI 最多推进到 waiting（待客户确认）；closed 只能由人工在页面结案或客户自己确认。",
	}, func(ctx context.Context, req *mcp.CallToolRequest, in updateTicketIn) (*mcp.CallToolResult, any, error) {
		id, err := ticketRef(in.ID, in.No)
		if err != nil {
			return fail(err)
		}
		body := map[string]any{}
		if in.Status != nil {
			if *in.Status == "closed" {
				return fail(fmt.Errorf("AI 不能直接结案：请把状态改为 waiting 交给客户确认，或由人工在工单页面结案"))
			}
			body["status"] = *in.Status
		}
		if in.Message != "" {
			body["message"] = in.Message
			vis := "internal"
			if in.Visibility != nil && *in.Visibility == "public" {
				vis = "public"
			}
			body["visibility"] = vis
		}
		if in.CloseNote != "" {
			body["closeNote"] = in.CloseNote
		}
		if len(body) == 0 {
			return fail(fmt.Errorf("没有提供任何要修改的字段"))
		}
		var updated map[string]any
		if err := wb.do(ctx, http.MethodPut, fmt.Sprintf("/api/tickets/%d", id), body, &updated); err != nil {
			return fail(err)
		}
		return ok(updated)
	})

}
