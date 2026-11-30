// Package mcpbridge 把工作台的 HTTP API 包装成 MCP 工具，供 MCP 服务器挂载。
//
// 不直连数据库，只走 API——被 cmd/mcp（stdio 本地模式）和 cmd/server
// （/mcp 路由，线上远程模式）共用。鉴权用账号密码登录换 JWT，token 过期自动重登。
package mcpbridge

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/modelcontextprotocol/go-sdk/mcp"
)

// Client 工作台 API 的 HTTP 客户端
type Client struct {
	base    string
	user    string
	pass    string
	tokenFn func(context.Context) (string, error)
	http    *http.Client
	mu      sync.Mutex
	token   string
}

func NewClient(base, user, pass string) *Client {
	return &Client{
		base: strings.TrimRight(base, "/"),
		user: user,
		pass: pass,
		http: &http.Client{Timeout: 15 * time.Second},
	}
}

// NewClientWithToken 用内部令牌提供者鉴权，不再保存管理员密码。
// 进程内挂载 /mcp 时用它：入口已用 MCP 令牌鉴权，桥接没必要再走一次
// 账号密码登录，否则密码一改（数据库为准）桥接就会 401。
func NewClientWithToken(base string, tokenFn func(context.Context) (string, error)) *Client {
	return &Client{
		base:    strings.TrimRight(base, "/"),
		tokenFn: tokenFn,
		http:    &http.Client{Timeout: 15 * time.Second},
	}
}

func (c *Client) Login(ctx context.Context) error {
	var out struct {
		Token string `json:"token"`
	}
	err := c.raw(ctx, http.MethodPost, "/api/auth/login",
		map[string]string{"username": c.user, "password": c.pass}, &out, false)
	if err != nil {
		return err
	}
	c.mu.Lock()
	c.token = out.Token
	c.mu.Unlock()
	return nil
}

// refreshToken 换一个可用 token：内部模式走令牌提供者，本地 stdio 模式走密码登录。
func (c *Client) refreshToken(ctx context.Context) error {
	if c.tokenFn == nil {
		return c.Login(ctx)
	}
	tok, err := c.tokenFn(ctx)
	if err != nil {
		return fmt.Errorf("签发工作台访问令牌失败: %w", err)
	}
	c.mu.Lock()
	c.token = tok
	c.mu.Unlock()
	return nil
}

// do 发带鉴权的请求；401 时换一次 token 再试（JWT 默认 7 天过期）
func (c *Client) do(ctx context.Context, method, path string, body, out any) error {
	c.mu.Lock()
	t := c.token
	c.mu.Unlock()
	if t == "" {
		if err := c.refreshToken(ctx); err != nil {
			return fmt.Errorf("登录工作台失败: %w", err)
		}
	}
	err := c.raw(ctx, method, path, body, out, true)
	if err != nil && strings.Contains(err.Error(), "HTTP 401") {
		if rerr := c.refreshToken(ctx); rerr != nil {
			return fmt.Errorf("登录工作台失败: %w", rerr)
		}
		return c.raw(ctx, method, path, body, out, true)
	}
	return err
}

func (c *Client) raw(ctx context.Context, method, path string, body, out any, auth bool) error {
	var rd io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			return err
		}
		rd = bytes.NewReader(b)
	}
	req, err := http.NewRequestWithContext(ctx, method, c.base+path, rd)
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	if auth {
		c.mu.Lock()
		t := c.token
		c.mu.Unlock()
		req.Header.Set("Authorization", "Bearer "+t)
	}
	resp, err := c.http.Do(req)
	if err != nil {
		return fmt.Errorf("请求工作台失败（WORKBENCH_URL=%s）: %w", c.base, err)
	}
	defer resp.Body.Close()
	b, _ := io.ReadAll(resp.Body)
	if resp.StatusCode >= 300 {
		return fmt.Errorf("%s %s: HTTP %d: %s", method, path, resp.StatusCode, strings.TrimSpace(string(b)))
	}
	if out != nil {
		return json.Unmarshal(b, out)
	}
	return nil
}

// ok 把结果序列化成 JSON 文本返回给 AI
func ok(v any) (*mcp.CallToolResult, any, error) {
	b, err := json.MarshalIndent(v, "", "  ")
	if err != nil {
		return nil, nil, err
	}
	return &mcp.CallToolResult{Content: []mcp.Content{&mcp.TextContent{Text: string(b)}}}, nil, nil
}

// fail 作为「工具执行错误」返回（而不是协议错误），AI 能读到消息并自行调整
func fail(err error) (*mcp.CallToolResult, any, error) {
	return &mcp.CallToolResult{IsError: true, Content: []mcp.Content{&mcp.TextContent{Text: err.Error()}}}, nil, nil
}

// ---------- 工具定义 ----------

// RegisterTools 在 MCP 服务器上注册全部工具
func RegisterTools(server *mcp.Server, wb *Client) {
	registerProjectTools(server, wb)
	registerTaskCoreTools(server, wb)
	registerTicketTools(server, wb)
	registerReminderTools(server, wb)
	registerTaskAttachmentAndUpdateTools(server, wb)
	registerWorklogTools(server, wb)
	registerContentTools(server, wb)
}
