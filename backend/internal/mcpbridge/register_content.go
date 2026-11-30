package mcpbridge

import (
	"context"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"

	"github.com/modelcontextprotocol/go-sdk/mcp"
)

func registerContentTools(server *mcp.Server, wb *Client) {
	type searchContentsIn struct {
		Q         string `json:"q,omitempty" jsonschema:"关键词，匹配标题、正文和标签；留空则按更新时间列最新内容"`
		Kind      string `json:"kind,omitempty" jsonschema:"类型：pitfall 经验避坑 / article 文章草稿 / client 客户素材 / note 笔记；留空：全部"`
		Status    string `json:"status,omitempty" jsonschema:"状态：draft 草稿 / ready 待发 / published 已发布 / archived 已归档；留空：全部"`
		ProjectID uint64 `json:"projectId,omitempty" jsonschema:"只查关联到该项目的内容"`
		ClientID  uint64 `json:"clientId,omitempty" jsonschema:"只查关联到该客户的内容"`
		Limit     int    `json:"limit,omitempty" jsonschema:"返回条数，默认 20，最多 50"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "search_contents",
		Description: "检索内容库（经验避坑、文章草稿、客户素材、笔记）。先按关键词搜索，拿到 id 再用 get_content 读全文。",
	}, func(ctx context.Context, req *mcp.CallToolRequest, in searchContentsIn) (*mcp.CallToolResult, any, error) {
		limit := in.Limit
		if limit <= 0 {
			limit = 20
		}
		if limit > 50 {
			limit = 50
		}
		params := url.Values{}
		params.Set("size", strconv.Itoa(limit))
		if in.Q != "" {
			params.Set("q", in.Q)
		}
		if in.Kind != "" {
			params.Set("kind", in.Kind)
		}
		if in.Status != "" {
			params.Set("status", in.Status)
		}
		if in.ProjectID > 0 {
			params.Set("projectId", strconv.FormatUint(in.ProjectID, 10))
		}
		if in.ClientID > 0 {
			params.Set("clientId", strconv.FormatUint(in.ClientID, 10))
		}
		var page struct {
			Items []contentBrief `json:"items"`
			Total int            `json:"total"`
		}
		if err := wb.do(ctx, http.MethodGet, "/api/contents?"+params.Encode(), nil, &page); err != nil {
			return fail(err)
		}
		if page.Items == nil {
			page.Items = []contentBrief{}
		}
		return ok(page)
	})

	type getContentIn struct {
		ID uint64 `json:"id" jsonschema:"内容 ID（先用 search_contents 查）"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "get_content",
		Description: "读取一篇内容的完整正文和元数据，用于总结、引用或继续整理。",
	}, func(ctx context.Context, req *mcp.CallToolRequest, in getContentIn) (*mcp.CallToolResult, any, error) {
		var detail contentDetail
		if err := wb.do(ctx, http.MethodGet, fmt.Sprintf("/api/contents/%d", in.ID), nil, &detail); err != nil {
			return fail(err)
		}
		return ok(detail)
	})

	type updateContentIn struct {
		ID        uint64   `json:"id" jsonschema:"内容 ID（必填，先用 search_contents 查）"`
		Title     *string  `json:"title,omitempty" jsonschema:"新标题；省略：不改"`
		Kind      *string  `json:"kind,omitempty" jsonschema:"新类型：pitfall 经验避坑 / article 文章草稿 / client 客户素材 / note 笔记；省略：不改"`
		Status    *string  `json:"status,omitempty" jsonschema:"新状态：draft 草稿 / ready 待发 / published 已发布 / archived 已归档；省略：不改"`
		Body      *string  `json:"body,omitempty" jsonschema:"新的完整 Markdown 正文，会整篇覆盖；省略：不改"`
		Tags      []string `json:"tags,omitempty" jsonschema:"新的标签列表；省略：不改，传空数组：清空"`
		ProjectID *uint64  `json:"projectId,omitempty" jsonschema:"关联项目 ID；省略：不改，0：取消关联"`
		ClientID  *uint64  `json:"clientId,omitempty" jsonschema:"关联客户 ID；省略：不改，0：取消关联"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name: "update_content",
		Description: "修改一篇内容，只提交要改的字段。" +
			"改正文前先 get_content 拿到全文，提交完整的新正文；这个工具没有版本历史，整篇覆盖后无法撤销。",
	}, func(ctx context.Context, req *mcp.CallToolRequest, in updateContentIn) (*mcp.CallToolResult, any, error) {
		var cur contentDetail
		if err := wb.do(ctx, http.MethodGet, fmt.Sprintf("/api/contents/%d", in.ID), nil, &cur); err != nil {
			return fail(err)
		}
		payload := map[string]any{
			"title": cur.Title, "kind": cur.Kind, "status": cur.Status,
			"body": cur.Body, "tags": cur.Tags,
			"projectId": cur.ProjectID, "clientId": cur.ClientID,
		}
		if in.Title != nil {
			title := strings.TrimSpace(*in.Title)
			if title == "" {
				return fail(fmt.Errorf("标题不能为空"))
			}
			payload["title"] = title
		}
		if in.Kind != nil {
			payload["kind"] = *in.Kind
		}
		if in.Status != nil {
			payload["status"] = *in.Status
		}
		if in.Body != nil {
			payload["body"] = *in.Body
		}
		if in.Tags != nil {
			payload["tags"] = strings.Join(in.Tags, ",")
		}
		if in.ProjectID != nil {
			if *in.ProjectID == 0 {
				payload["projectId"] = nil
			} else {
				payload["projectId"] = *in.ProjectID
			}
		}
		if in.ClientID != nil {
			if *in.ClientID == 0 {
				payload["clientId"] = nil
			} else {
				payload["clientId"] = *in.ClientID
			}
		}
		var updated contentDetail
		if err := wb.do(ctx, http.MethodPut, fmt.Sprintf("/api/contents/%d", in.ID), payload, &updated); err != nil {
			return fail(err)
		}
		return ok(updated)
	})

	type editContentIn struct {
		ID         uint64 `json:"id" jsonschema:"内容 ID（必填，先用 search_contents 查）"`
		OldText    string `json:"oldText" jsonschema:"要被替换的原文片段，必须从 get_content 的正文里逐字复制"`
		NewText    string `json:"newText" jsonschema:"替换后的新片段；传空字符串表示删除这段"`
		ReplaceAll bool   `json:"replaceAll,omitempty" jsonschema:"原文出现多处时是否全部替换，默认 false（只允许唯一匹配）"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name: "edit_content",
		Description: "按原文片段精确替换正文，只改局部，不用重写整篇。" +
			"oldText 必须从 get_content 的正文逐字复制；默认要求唯一匹配，匹配到多处会失败并提示，可补充上下文或传 replaceAll=true。" +
			"改标题、标签、状态用 update_content。",
	}, func(ctx context.Context, req *mcp.CallToolRequest, in editContentIn) (*mcp.CallToolResult, any, error) {
		if in.OldText == "" {
			return fail(fmt.Errorf("oldText 不能为空"))
		}
		var cur contentDetail
		if err := wb.do(ctx, http.MethodGet, fmt.Sprintf("/api/contents/%d", in.ID), nil, &cur); err != nil {
			return fail(err)
		}
		count := strings.Count(cur.Body, in.OldText)
		if count == 0 {
			return fail(fmt.Errorf("正文里找不到 oldText，先用 get_content 确认原文"))
		}
		if count > 1 && !in.ReplaceAll {
			return fail(fmt.Errorf("oldText 匹配到 %d 处，请补充上下文让它唯一，或传 replaceAll=true", count))
		}
		replacements := uint64(1)
		limit := 1
		if in.ReplaceAll {
			replacements = uint64(count)
			limit = -1
		}
		payload := map[string]any{
			"title": cur.Title, "kind": cur.Kind, "status": cur.Status,
			"body": strings.Replace(cur.Body, in.OldText, in.NewText, limit),
			"tags": cur.Tags, "projectId": cur.ProjectID, "clientId": cur.ClientID,
		}
		var updated contentDetail
		if err := wb.do(ctx, http.MethodPut, fmt.Sprintf("/api/contents/%d", in.ID), payload, &updated); err != nil {
			return fail(err)
		}
		return ok(map[string]any{
			"id": updated.ID, "replacements": replacements, "updatedAt": updated.UpdatedAt,
		})
	})

	type createContentIn struct {
		Title     string   `json:"title" jsonschema:"标题（必填）"`
		Body      string   `json:"body,omitempty" jsonschema:"Markdown 正文"`
		Kind      string   `json:"kind,omitempty" jsonschema:"类型：pitfall 经验避坑 / article 文章草稿 / client 客户素材 / note 笔记，默认 note"`
		Status    string   `json:"status,omitempty" jsonschema:"状态：draft 草稿 / ready 待发 / published 已发布 / archived 已归档，默认 draft"`
		Tags      []string `json:"tags,omitempty" jsonschema:"标签，最多 10 个"`
		ProjectID uint64   `json:"projectId,omitempty" jsonschema:"关联项目 ID；0：不关联"`
		ClientID  uint64   `json:"clientId,omitempty" jsonschema:"关联客户 ID；0：不关联"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "create_content",
		Description: "在内容库新建一篇内容，用于把整理好的结论或总结保存下来。",
	}, func(ctx context.Context, req *mcp.CallToolRequest, in createContentIn) (*mcp.CallToolResult, any, error) {
		payload := map[string]any{
			"title": in.Title,
			"body":  in.Body,
			"tags":  strings.Join(in.Tags, ","),
		}
		if in.Kind != "" {
			payload["kind"] = in.Kind
		}
		if in.Status != "" {
			payload["status"] = in.Status
		}
		if in.ProjectID > 0 {
			payload["projectId"] = in.ProjectID
		}
		if in.ClientID > 0 {
			payload["clientId"] = in.ClientID
		}
		var created contentDetail
		if err := wb.do(ctx, http.MethodPost, "/api/contents", payload, &created); err != nil {
			return fail(err)
		}
		return ok(created)
	})

}
