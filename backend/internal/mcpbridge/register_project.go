package mcpbridge

import (
	"context"
	"fmt"
	"net/http"

	"github.com/modelcontextprotocol/go-sdk/mcp"
)

func registerProjectTools(server *mcp.Server, wb *Client) {
	type listProjectsIn struct {
		Status string `json:"status,omitempty" jsonschema:"按状态过滤，多个用英文逗号分隔：negotiating 洽谈中 / active 进行中 / delivered 已交付 / paid 已结款 / paused 已暂停 / archived 已归档；留空：全部"`
		Kind   string `json:"kind,omitempty" jsonschema:"按类型过滤：company 公司项目 / outsource 外包私活 / personal 个人项目；留空：全部"`
		Q      string `json:"q,omitempty" jsonschema:"关键词，匹配项目名/简介/技术栈/网址"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "list_projects",
		Description: "列出工作台的项目（含合同额、已收、抽成、计费方式汇总）。想改项目先从这里拿 id。",
	}, func(ctx context.Context, req *mcp.CallToolRequest, in listProjectsIn) (*mcp.CallToolResult, any, error) {
		var page struct {
			Items []projectBrief `json:"items"`
			Total int            `json:"total"`
		}
		if err := wb.do(ctx, http.MethodGet,
			"/api/projects?size=200&status="+in.Status+"&kind="+in.Kind+"&q="+in.Q, nil, &page); err != nil {
			return fail(err)
		}
		return ok(page)
	})

	type getProjectIn struct {
		ID uint64 `json:"id" jsonschema:"项目 ID"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "get_project",
		Description: "查看项目详情：基本信息、收款记录、任务、里程碑、工时记录。",
	}, func(ctx context.Context, req *mcp.CallToolRequest, in getProjectIn) (*mcp.CallToolResult, any, error) {
		var detail map[string]any
		if err := wb.do(ctx, http.MethodGet, fmt.Sprintf("/api/projects/%d", in.ID), nil, &detail); err != nil {
			return fail(err)
		}
		return ok(detail)
	})

	type createProjectIn struct {
		Name           string   `json:"name" jsonschema:"项目名（必填）"`
		Kind           string   `json:"kind,omitempty" jsonschema:"类型：company 公司项目 / outsource 外包私活 / personal 个人项目，默认 outsource"`
		Status         string   `json:"status,omitempty" jsonschema:"negotiating 洽谈中 / active 进行中 / delivered 已交付 / paid 已结款 / paused 已暂停 / archived 已归档，默认 active"`
		Summary        string   `json:"summary,omitempty" jsonschema:"一句话简介"`
		Quote          float64  `json:"quote,omitempty" jsonschema:"合同/报价总额；按工时计费时忽略，由工时自动算"`
		Cost           float64  `json:"cost,omitempty" jsonschema:"成本（服务器/第三方等）"`
		BillingMode    string   `json:"billingMode,omitempty" jsonschema:"计费方式：fixed 固定总价（默认）/ hourly 按工时"`
		HourlyRate     float64  `json:"hourlyRate,omitempty" jsonschema:"时薪（元/小时），按工时计费时必填"`
		CommissionType string   `json:"commissionType,omitempty" jsonschema:"抽成方式：none 无 / pct 按比例 / fixed 固定金额"`
		CommissionRate float64  `json:"commissionRate,omitempty" jsonschema:"抽成数值：pct 时是百分比(20 表示 20%)，fixed 时是金额"`
		Broker         string   `json:"broker,omitempty" jsonschema:"中介/渠道名"`
		StartDate      string   `json:"startDate,omitempty" jsonschema:"开始日期，如 2026-10-25"`
		DueDate        string   `json:"dueDate,omitempty" jsonschema:"截止日期，如 2026-11-01"`
		TechStack      string   `json:"techStack,omitempty" jsonschema:"技术栈"`
		SourcePath     string   `json:"sourcePath,omitempty" jsonschema:"本地源码目录"`
		OnlineURL      string   `json:"onlineUrl,omitempty" jsonschema:"线上网址"`
		AdminURL       string   `json:"adminUrl,omitempty" jsonschema:"管理后台网址"`
		GitRepo        string   `json:"gitRepo,omitempty" jsonschema:"Git 仓库地址"`
		Tags           []string `json:"tags,omitempty" jsonschema:"标签"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "create_project",
		Description: "创建项目。",
	}, func(ctx context.Context, req *mcp.CallToolRequest, in createProjectIn) (*mcp.CallToolResult, any, error) {
		var created map[string]any
		if err := wb.do(ctx, http.MethodPost, "/api/projects", in, &created); err != nil {
			return fail(err)
		}
		return ok(created)
	})

	type updateProjectIn struct {
		ID             uint64   `json:"id" jsonschema:"项目 ID（必填，先用 list_projects 查）"`
		Name           *string  `json:"name,omitempty" jsonschema:"项目名"`
		Kind           *string  `json:"kind,omitempty" jsonschema:"类型：company / outsource / personal"`
		Status         *string  `json:"status,omitempty" jsonschema:"negotiating 洽谈中 / active 进行中 / delivered 已交付 / paid 已结款 / paused 已暂停 / archived 已归档"`
		Summary        *string  `json:"summary,omitempty" jsonschema:"一句话简介"`
		Quote          *float64 `json:"quote,omitempty" jsonschema:"合同/报价总额；按工时计费时忽略"`
		Cost           *float64 `json:"cost,omitempty" jsonschema:"成本"`
		BillingMode    *string  `json:"billingMode,omitempty" jsonschema:"计费方式：fixed 固定总价 / hourly 按工时"`
		HourlyRate     *float64 `json:"hourlyRate,omitempty" jsonschema:"时薪（元/小时）"`
		CommissionType *string  `json:"commissionType,omitempty" jsonschema:"抽成方式：none / pct / fixed"`
		CommissionRate *float64 `json:"commissionRate,omitempty" jsonschema:"抽成数值"`
		Broker         *string  `json:"broker,omitempty" jsonschema:"中介/渠道名"`
		StartDate      *string  `json:"startDate,omitempty" jsonschema:"开始日期；传空字符串清除"`
		DueDate        *string  `json:"dueDate,omitempty" jsonschema:"截止日期；传空字符串清除"`
		TechStack      *string  `json:"techStack,omitempty" jsonschema:"技术栈"`
		SourcePath     *string  `json:"sourcePath,omitempty" jsonschema:"本地源码目录"`
		OnlineURL      *string  `json:"onlineUrl,omitempty" jsonschema:"线上网址"`
		AdminURL       *string  `json:"adminUrl,omitempty" jsonschema:"管理后台网址"`
		GitRepo        *string  `json:"gitRepo,omitempty" jsonschema:"Git 仓库地址"`
		Tags           []string `json:"tags,omitempty" jsonschema:"标签（全量替换，注意带上要保留的）；不传则不动标签"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "update_project",
		Description: "编辑项目。只提交要改的字段，其他字段不受影响。",
	}, func(ctx context.Context, req *mcp.CallToolRequest, in updateProjectIn) (*mcp.CallToolResult, any, error) {
		body := map[string]any{}
		if in.Name != nil {
			body["name"] = *in.Name
		}
		if in.Kind != nil {
			body["kind"] = *in.Kind
		}
		if in.Status != nil {
			body["status"] = *in.Status
		}
		if in.Summary != nil {
			body["summary"] = *in.Summary
		}
		if in.Quote != nil {
			body["quote"] = *in.Quote
		}
		if in.Cost != nil {
			body["cost"] = *in.Cost
		}
		if in.BillingMode != nil {
			body["billingMode"] = *in.BillingMode
		}
		if in.HourlyRate != nil {
			body["hourlyRate"] = *in.HourlyRate
		}
		if in.CommissionType != nil {
			body["commissionType"] = *in.CommissionType
		}
		if in.CommissionRate != nil {
			body["commissionRate"] = *in.CommissionRate
		}
		if in.Broker != nil {
			body["broker"] = *in.Broker
		}
		if in.StartDate != nil {
			body["startDate"] = *in.StartDate
		}
		if in.DueDate != nil {
			body["dueDate"] = *in.DueDate
		}
		if in.TechStack != nil {
			body["techStack"] = *in.TechStack
		}
		if in.SourcePath != nil {
			body["sourcePath"] = *in.SourcePath
		}
		if in.OnlineURL != nil {
			body["onlineUrl"] = *in.OnlineURL
		}
		if in.AdminURL != nil {
			body["adminUrl"] = *in.AdminURL
		}
		if in.GitRepo != nil {
			body["gitRepo"] = *in.GitRepo
		}
		if in.Tags != nil {
			body["tags"] = in.Tags
		}
		if len(body) == 0 {
			return fail(fmt.Errorf("没有提供任何要修改的字段"))
		}
		var updated map[string]any
		if err := wb.do(ctx, http.MethodPut, fmt.Sprintf("/api/projects/%d", in.ID), body, &updated); err != nil {
			return fail(err)
		}
		return ok(updated)
	})

}
