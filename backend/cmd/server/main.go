package main

import (
	"context"
	"crypto/rand"
	"crypto/subtle"
	"encoding/hex"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"path"
	"path/filepath"
	"strings"
	"syscall"
	"time"

	"personal-workbench/internal/auth"
	"personal-workbench/internal/config"
	"personal-workbench/internal/database"
	"personal-workbench/internal/handler"
	"personal-workbench/internal/mcpbridge"
	"personal-workbench/internal/model"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"github.com/modelcontextprotocol/go-sdk/mcp"
)

func main() {
	cfg := config.Load()

	// JWT 密钥：未配置时自动生成并持久化，避免重启后全员登出
	if cfg.JWTSecret == "" {
		dataDir := filepath.Dir(cfg.DBPath)
		secretFile := filepath.Join(dataDir, ".jwt_secret")
		if b, err := os.ReadFile(secretFile); err == nil && len(b) >= 32 {
			cfg.JWTSecret = string(b)
		} else {
			buf := make([]byte, 32)
			if _, err := rand.Read(buf); err != nil {
				log.Fatalf("generate jwt secret: %v", err)
			}
			cfg.JWTSecret = hex.EncodeToString(buf)
			if dataDir != "" && dataDir != "." {
				_ = os.MkdirAll(dataDir, 0o755)
			}
			if err := os.WriteFile(secretFile, []byte(cfg.JWTSecret), 0o600); err != nil {
				log.Printf("警告: JWT 密钥无法持久化(%v)，本次运行有效，重启后需重新登录", err)
			} else {
				log.Printf("已自动生成 JWT 密钥并保存到 %s", secretFile)
			}
		}
	}

	db, err := database.Open(cfg.DBPath)
	if err != nil {
		log.Fatalf("open database: %v", err)
	}

	created, err := handler.EnsureAdmin(db, cfg.AdminUser, cfg.AdminPass)
	if err != nil {
		log.Fatalf("init admin: %v", err)
	}
	if created {
		log.Printf("已创建初始账号: %s / %s （请尽快修改密码）", cfg.AdminUser, cfg.AdminPass)
	}

	mgr := auth.New(cfg.JWTSecret, cfg.TokenTTL)
	h := handler.New(db, cfg)

	// 上传目录提前建好，免得第一次传图才报错
	if err := os.MkdirAll(cfg.UploadDir, 0o755); err != nil {
		log.Fatalf("create upload dir %s: %v", cfg.UploadDir, err)
	}
	ah := handler.NewAuthHandler(h, mgr)

	gin.SetMode(gin.ReleaseMode)
	r := gin.New()
	// 访问日志脱敏：分享 Token 是「知道就能看」的凭据，
	// 不能原样落进日志文件或被转发到日志平台。
	r.Use(gin.LoggerWithFormatter(func(p gin.LogFormatterParams) string {
		pth := p.Path
		if strings.HasPrefix(pth, "/api/public/contents/") {
			pth = "/api/public/contents/[redacted]"
		}
		if strings.HasPrefix(pth, "/share/") {
			pth = "/share/[redacted]"
		}
		if strings.HasPrefix(pth, "/api/public/feedback/") {
			pth = "/api/public/feedback/[redacted]"
		}
		if strings.HasPrefix(pth, "/api/public/tickets/") {
			pth = "/api/public/tickets/[redacted]"
		}
		if strings.HasPrefix(pth, "/feedback/") {
			pth = "/feedback/[redacted]"
		}
		if strings.HasPrefix(pth, "/t/") {
			pth = "/t/[redacted]"
		}
		return fmt.Sprintf("[GIN] %v | %3d | %13v | %15s | %-7s %s\n",
			p.TimeStamp.Format("2006/01/02 - 15:04:05"),
			p.StatusCode, p.Latency, p.ClientIP, p.Method, pth)
	}), gin.Recovery())

	// CORS：开发环境前端 5173 独立访问
	corsCfg := cors.DefaultConfig()
	if cfg.CORSOrigin == "*" {
		corsCfg.AllowAllOrigins = true
	} else {
		corsCfg.AllowOrigins = []string{cfg.CORSOrigin}
	}
	corsCfg.AllowHeaders = []string{"Origin", "Content-Type", "Authorization"}
	corsCfg.AllowMethods = []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"}
	r.Use(cors.New(corsCfg))

	// 健康检查
	r.GET("/api/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"ok": true, "time": time.Now()})
	})

	api := r.Group("/api")
	{
		api.POST("/auth/login", ah.Login)

		// 图片读取必须放在鉴权组外面：<img src> 是浏览器自己发起的请求，
		// 带不上 Authorization 头，放进 authed 组会一律 401。
		// 安全性靠哈希本身——它是 256 位内容哈希，猜不出来，
		// 等同于一条不可枚举的直达链接（和对象存储的预签名 URL 一个道理）。
		api.GET("/attachments/:hash/raw", h.ServeAttachment)

		// 公开分享读取：外部客户没有账号，不能放在鉴权组里。
		// 安全性靠 256 位随机 Token，且所有失败统一 404。
		api.GET("/public/contents/:token", h.GetPublicContent)

		// 客户提报页与工单进度页：客户没有账号，走独立的 256 位 Token。
		// 项目 Token 只能提交工单，工单 Token 只能看自己那一张，两者不能混用。
		api.GET("/public/feedback/:token", h.GetPublicFeedback)
		api.POST("/public/feedback/:token/tickets", h.SubmitPublicTicket)
		api.GET("/public/tickets/:token", h.GetPublicTicket)
		api.POST("/public/tickets/:token/messages", h.PostPublicTicketMessage)
		api.POST("/public/tickets/:token/confirm", h.ConfirmPublicTicket)
		api.POST("/public/tickets/:token/attachments", h.UploadPublicTicketAttachment)

		authed := api.Group("")
		authed.Use(mgr.Middleware(ah.TokenValid))
		{
			authed.GET("/auth/me", ah.Me)
			authed.POST("/auth/password", ah.ChangePassword)
			authed.POST("/auth/logout", ah.Logout)

			authed.GET("/dashboard", h.Dashboard)
			authed.GET("/review", h.Review)
			authed.GET("/search", h.Search)

			authed.GET("/projects", h.ListProjects)
			authed.POST("/projects", h.CreateProject)
			authed.GET("/projects/:id", h.GetProject)
			authed.PUT("/projects/:id", h.UpdateProject)
			authed.DELETE("/projects/:id", h.DeleteProject)

			// 工时记录（按工时计费的项目）
			authed.GET("/projects/:id/worklogs", h.ListWorkLogs)
			authed.POST("/projects/:id/worklogs", h.CreateWorkLog)
			authed.PUT("/worklogs/:id", h.UpdateWorkLog)
			authed.DELETE("/worklogs/:id", h.DeleteWorkLog)

			authed.GET("/clients", h.ListClients)
			authed.POST("/clients", h.CreateClient)
			authed.PUT("/clients/:id", h.UpdateClient)
			authed.DELETE("/clients/:id", h.DeleteClient)

			authed.GET("/payments", h.ListPayments)
			authed.POST("/payments", h.CreatePayment)
			authed.PUT("/payments/:id", h.UpdatePayment)
			authed.DELETE("/payments/:id", h.DeletePayment)

			authed.GET("/settings", h.GetSettings)
			authed.PUT("/settings", h.UpdateSettings)

			authed.GET("/tasks", h.ListTasks)
			authed.POST("/tasks", h.CreateTask)
			authed.PUT("/tasks/:id", h.UpdateTask)
			authed.DELETE("/tasks/:id", h.DeleteTask)
			authed.POST("/tasks/:id/executions", h.StartTaskExecution)
			authed.PATCH("/tasks/:id/executions/:executionId", h.UpdateTaskExecution)
			authed.POST("/tasks/:id/executions/:executionId/handoff", h.HandoffTaskExecution)
			authed.GET("/tasks/:id/executions", h.ListTaskExecutions)
			authed.POST("/tasks/:id/reject", h.RejectTaskExecution)
			authed.PUT("/tasks/:id/acceptance", h.UpdateTaskAcceptance)

			// 子任务（任务内的步骤清单）
			authed.GET("/tasks/:id/subtasks", h.ListSubtasks)
			authed.POST("/tasks/:id/subtasks", h.CreateSubtask)
			authed.POST("/tasks/:id/subtasks/bulk", h.BulkCreateSubtasks)
			authed.PUT("/subtasks/:id", h.UpdateSubtask)
			authed.DELETE("/subtasks/:id", h.DeleteSubtask)

			// 图片附件：文件存磁盘，库里只存哈希和元数据
			authed.POST("/attachments", h.UploadAttachment)
			authed.GET("/attachments", h.ListAttachments)
			authed.DELETE("/attachments/:id", h.DeleteAttachment)

			authed.GET("/reminders", h.ListReminders)
			authed.GET("/wechat-filing", h.ListFilingMonitors)
			authed.POST("/wechat-filing", h.CreateFilingMonitor)
			authed.PUT("/wechat-filing/:id", h.UpdateFilingMonitor)
			authed.DELETE("/wechat-filing/:id", h.DeleteFilingMonitor)
			authed.POST("/wechat-filing/:id/login", h.StartFilingLogin)
			authed.GET("/wechat-filing/:id/login", h.PollFilingLogin)
			authed.POST("/wechat-filing/:id/check", h.CheckFilingMonitor)
			authed.POST("/wechat-filing/:id/session", h.ImportAliyunFilingSession)
			authed.POST("/reminders", h.CreateReminder)
			authed.PUT("/reminders/:id", h.UpdateReminder)
			authed.PATCH("/reminders/:id/archive", h.ArchiveReminder)
			authed.DELETE("/reminders/:id", h.DeleteReminder)

			authed.GET("/workdays/preview", h.PreviewMilestoneDue)

			authed.GET("/milestones", h.ListMilestones)
			authed.POST("/milestones", h.CreateMilestone)
			authed.PUT("/milestones/:id", h.UpdateMilestone)
			authed.PATCH("/milestones/:id/status", h.QuickMilestoneStatus)
			authed.DELETE("/milestones/:id", h.DeleteMilestone)

			authed.GET("/tags", h.ListTags)
			authed.POST("/tags", h.CreateTag)
			authed.DELETE("/tags/:id", h.DeleteTag)

			// 灵感记录（收件箱：先存下来，再慢慢消化）
			authed.GET("/ideas", h.ListIdeas)
			authed.GET("/ideas/stats", h.IdeaStats)
			authed.POST("/ideas", h.CreateIdea)
			authed.PUT("/ideas/:id", h.UpdateIdea)
			authed.PATCH("/ideas/:id/status", h.QuickIdeaStatus)
			authed.DELETE("/ideas/:id", h.DeleteIdea)

			// 备份与迁移：导出 = 数据库快照 + 全部图片打成一个 zip；
			// 导入 = 用备份包整库覆盖（换服务器迁移用，见 handler/backup.go）
			authed.GET("/backup/export", h.ExportBackup)
			authed.POST("/backup/import", h.ImportBackup)

			// MCP 连接设置（设置页展示/重置令牌）
			authed.GET("/settings/mcp", h.GetMcpSetting)
			authed.PUT("/settings/mcp", h.UpdateMcpSetting)
			authed.GET("/settings/r2", h.GetR2Setting)
			authed.PUT("/settings/r2", h.UpdateR2Setting)
			authed.POST("/settings/r2/test", h.TestR2Setting)
			authed.DELETE("/settings/r2", h.DeleteR2Setting)
			// 邮件通知（到期提醒）：配置 SMTP、发送测试邮件、清空配置
			authed.GET("/settings/smtp", h.GetSmtpSetting)
			authed.PUT("/settings/smtp", h.UpdateSmtpSetting)
			authed.POST("/settings/smtp/test", h.TestSmtpSetting)
			authed.DELETE("/settings/smtp", h.ClearSmtpSetting)

			// 内容库（Markdown 笔记 / 文章 / 客户素材，可生成公开分享链接）
			authed.GET("/contents", h.ListContents)
			authed.GET("/contents/stats", h.ContentStats)
			authed.POST("/contents", h.CreateContent)
			authed.POST("/contents/from-idea", h.CreateContentFromIdea)
			authed.GET("/contents/:id", h.GetContent)
			authed.PUT("/contents/:id", h.UpdateContent)
			authed.DELETE("/contents/:id", h.DeleteContent)

			authed.POST("/contents/:id/share", h.ShareContent)
			authed.POST("/contents/:id/share/rotate", h.RotateContentShare)
			authed.DELETE("/contents/:id/share", h.RevokeContentShare)

	authed.GET("/content-kinds", h.ListContentKinds)
	authed.POST("/content-kinds", h.CreateContentKind)
	authed.PUT("/content-kinds/:id", h.UpdateContentKind)
	authed.DELETE("/content-kinds/:id", h.DeleteContentKind)

			// 工单（客户反馈）：内部看板、录入、推进、结案
			authed.GET("/tickets", h.ListTickets)
			authed.POST("/tickets", h.CreateTicket)
			authed.GET("/tickets/:id", h.GetTicket)
			authed.PUT("/tickets/:id", h.UpdateTicket)
			authed.DELETE("/tickets/:id", h.DeleteTicket)

			// 项目级客户提报链接：只能提报，不能查看已有工单
			authed.POST("/projects/:id/feedback-token", h.CreateProjectFeedbackToken)
			authed.POST("/projects/:id/feedback-token/rotate", h.RotateProjectFeedbackToken)
			authed.DELETE("/projects/:id/feedback-token", h.RevokeProjectFeedbackToken)
		}
	}

	// MCP（Streamable HTTP）：AI 客户端连 https://<域名>/mcp，请求带
	// Authorization: Bearer <令牌>。令牌在设置页生成（存设置表），MCP_TOKEN 环境变量兜底；
	// 两者都没有时端点返回 401，等效关闭。
	// 桥接访问 API 时用内部签发的管理员令牌：/mcp 入口已用 MCP 令牌鉴权，
	// 再走账号密码登录会让「改了管理员密码」直接变成 401。
	wb := mcpbridge.NewClientWithToken("http://127.0.0.1"+selfPort(cfg.Addr), func(context.Context) (string, error) {
		var u model.User
		if err := h.DB.Select("id", "username", "token_version").Order("id").First(&u).Error; err != nil {
			return "", fmt.Errorf("找不到管理员账号: %w", err)
		}
		return mgr.Sign(u.ID, u.Username, u.TokenVersion)
	})
	server := mcp.NewServer(&mcp.Implementation{Name: "personal-workbench", Version: "0.1.0"}, nil)
	mcpbridge.RegisterTools(server, wb)
	mux := mcp.NewStreamableHTTPHandler(func(*http.Request) *mcp.Server { return server }, nil)
	r.Any("/mcp", func(c *gin.Context) {
		tok := h.McpToken()
		if tok == "" {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "MCP 未启用：请先在工作台设置页生成令牌"})
			return
		}
		// 常量时间比对，避免令牌的时序侧信道
		if subtle.ConstantTimeCompare([]byte(c.GetHeader("Authorization")), []byte("Bearer "+tok)) != 1 {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
			return
		}
		mux.ServeHTTP(c.Writer, c.Request)
	})

	// 生产环境由后端托管前端静态资源（Docker 单容器部署）
	if staticDir := os.Getenv("STATIC_DIR"); staticDir != "" {
		root, err := filepath.Abs(staticDir)
		if err != nil {
			log.Fatalf("STATIC_DIR 无效: %v", err)
		}
		r.Static("/assets", filepath.Join(root, "assets"))
		r.NoRoute(func(c *gin.Context) {
			// 公开分享页是 SPA 路由，也要带上不收索引 / 不传 Referer 的头
			if strings.HasPrefix(c.Request.URL.Path, "/share/") ||
				strings.HasPrefix(c.Request.URL.Path, "/feedback/") ||
				strings.HasPrefix(c.Request.URL.Path, "/t/") {
				c.Header("X-Robots-Tag", "noindex, nofollow, noarchive")
				c.Header("Referrer-Policy", "no-referrer")
			}
			// 根目录下的静态文件（favicon.ico / favicon.svg / site.webmanifest /
			// apple-touch-icon.png / icons/*）不属于 /assets，之前会被通配成
			// index.html —— 浏览器拿到的是一段 HTML，图标就一直是默认的空白页。
			// 这里先按真实文件命中，剩下的路径才交给 SPA 兜底。
			if p := c.Request.URL.Path; p != "/" {
				// path.Clean（斜杠语义，与平台无关）吃掉 ../ 和重复斜杠，
				// 再剥掉前导分隔符得到相对路径。
				rel := strings.TrimPrefix(path.Clean("/"+p), "/")
				if rel != "" && rel != "." && !strings.HasPrefix(rel, "..") {
					target := filepath.Join(root, filepath.FromSlash(rel))
					if info, statErr := os.Stat(target); statErr == nil && !info.IsDir() {
						c.File(target)
						return
					}
				}
			}
			c.File(filepath.Join(root, "index.html"))
		})
	}

	srv := &http.Server{Addr: cfg.Addr, Handler: r, ReadHeaderTimeout: 10 * time.Second}

	// 到期提醒邮件：启动时先查一次，之后每小时一次
	notifyCtx, stopNotify := context.WithCancel(context.Background())
	go h.RunReminderNotifier(notifyCtx)
	go h.RunFilingMonitor(notifyCtx)

	go func() {
		log.Printf("服务启动: http://localhost%s", cfg.Addr)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("listen: %v", err)
		}
	}()

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit
	log.Println("正在关闭服务...")
	stopNotify()

	// 先停止接收新请求，让进行中的请求完成
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := srv.Shutdown(ctx); err != nil {
		log.Printf("HTTP 关闭超时: %v", err)
	}

	// 关闭数据库：触发 WAL checkpoint，保证数据全部落回主库文件
	if err := database.Close(db); err != nil {
		log.Printf("数据库关闭异常: %v", err)
	} else {
		log.Println("数据库已关闭，WAL 已合并")
	}
	log.Println("服务已退出")
}

// selfPort 把监听地址转成 loopback 自访地址：":8080" / "0.0.0.0:8080" → ":8080"。
// MCP 工具在同进程内走 loopback 调 API，用这个拼出 http://127.0.0.1:port。
func selfPort(addr string) string {
	if _, port, err := net.SplitHostPort(addr); err == nil {
		return ":" + port
	}
	return addr
}
