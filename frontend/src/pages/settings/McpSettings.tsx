import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plug, Copy, Check, RefreshCw, Eye, EyeOff, Trash2 } from 'lucide-react'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Layout'
import { confirmAction } from '@/components/ui/Confirm'

type McpSetting = { token: string; source: 'db' | 'env' | 'off' }

// 生成 48 位十六进制令牌（192 位熵）
function genToken() {
  const b = new Uint8Array(24)
  crypto.getRandomValues(b)
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
}

function maskToken(t: string) {
  return t.length <= 12 ? '••••••' : `${t.slice(0, 8)}••••••••${t.slice(-6)}`
}

export default function McpSettings() {
  const qc = useQueryClient()
  // MCP 连接
  const [showToken, setShowToken] = useState(false)
  const [copied, setCopied] = useState<'token' | 'text' | null>(null)
  const { data: mcp } = useQuery({
    queryKey: ['mcp-setting'],
    queryFn: async () => (await api.get<McpSetting>('/settings/mcp')).data,
  })
  const saveToken = useMutation({
    mutationFn: async (token: string) => (await api.put('/settings/mcp', { token })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['mcp-setting'] })
      setCopied(null)
    },
  })

  const mcpOn = !!mcp?.token
  const mcpUrl = `${window.location.origin}/mcp`
  const copy = async (kind: 'token' | 'text', text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(kind)
      setTimeout(() => setCopied(null), 2000)
    } catch {
      // 剪贴板不可用（非 https 等）时退化为选中文本提示
      setCopied(null)
    }
  }
  // 发给 AI 的完整配置文案：包含地址、令牌、JSON 与验证步骤，粘贴给 AI 即可代为配置
  const mcpAiText = mcp?.token
    ? `请把下面的 MCP 服务添加到你的 MCP 客户端配置里（Streamable HTTP 传输）：

服务地址：${mcpUrl}
鉴权请求头：Authorization: Bearer ${mcp.token}

可用工具：list_projects、get_project、create_project、update_project、list_tasks、create_task、update_task、get_task_attachments（读取任务上的截图，AI 可直接看图）、list_work_logs、create_work_log、update_work_log（记录/修改按工时计费项目的工时和工作内容）、list_reminders、create_reminder（到期提醒）。没有删除工具，删除请在网页里手动操作。

mcpServers JSON 配置（适用于 Cursor / ZCode 等客户端）：
{
  "mcpServers": {
    "personal-workbench": {
      "url": "${mcpUrl}",
      "headers": { "Authorization": "Bearer ${mcp.token}" }
    }
  }
}

配置完成后，请调用 list_projects 工具验证连接是否正常。`
    : ''

  return (
    <Card className="lg:col-span-2">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-900">
          <Plug size={14} className="text-brand-500" /> MCP 连接（AI 助手接入）
        </h3>
        <span
          className={
            mcpOn
              ? 'rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700'
              : 'rounded-md border border-ink-200 bg-ink-50 px-1.5 py-0.5 text-[10px] font-medium text-ink-400'
          }
        >
          {mcpOn ? (mcp?.source === 'db' ? '已开启' : '已开启 · 来自环境变量') : '未开启'}
        </span>
      </div>
      <p className="mb-3 text-xs leading-relaxed text-ink-400">
        开启后，AI 客户端（Claude / ZCode / Cursor 等）通过 <code className="text-ink-600">{mcpUrl}</code>{' '}
        连接工作台，可以查询和创建项目、任务；没有删除类工具，删除仍在网页里手动做。
      </p>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <code className="max-w-full truncate rounded-md bg-ink-50 px-2 py-1.5 font-mono text-[11px] text-ink-700">
          {mcp?.token ? (showToken ? mcp.token : maskToken(mcp.token)) : '（未生成令牌）'}
        </code>
        {mcp?.token && (
          <>
            <Button size="icon" variant="ghost" title={showToken ? '隐藏' : '显示'} onClick={() => setShowToken((v) => !v)}>
              {showToken ? <EyeOff size={13} /> : <Eye size={13} />}
            </Button>
            <Button size="sm" variant="outline" onClick={() => mcp?.token && copy('token', mcp.token)}>
              {copied === 'token' ? <Check size={13} /> : <Copy size={13} />}
              {copied === 'token' ? '已复制' : '复制令牌'}
            </Button>
          </>
        )}
        <Button
          size="sm"
          variant="secondary"
          loading={saveToken.isPending}
          onClick={() => saveToken.mutate(genToken())}
        >
          <RefreshCw size={13} /> 生成新令牌
        </Button>
        {mcp?.source === 'db' && (
          <Button
            size="sm"
            variant="ghost"
            loading={saveToken.isPending}
            onClick={() => {
              void confirmAction({
        title: '清除 MCP 令牌',
        description: '清除后所有已配置的 AI 客户端都会失去连接。',
        confirmLabel: '清除',
      }).then((ok) => {
        if (ok) saveToken.mutate('')
      })
            }}
          >
            <Trash2 size={13} className="text-red-400" /> 清除
          </Button>
        )}
      </div>

      {mcpOn && (
        <div className="rounded-lg border border-dashed border-[var(--border)] p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-ink-500">
              把下面这段话发给 AI（Claude / ZCode 等），它会帮你把 MCP 配置好：
            </p>
            <Button size="sm" onClick={() => copy('text', mcpAiText)}>
              {copied === 'text' ? <Check size={13} /> : <Copy size={13} />}
              {copied === 'text' ? '已复制，去发给 AI' : '复制配置文案'}
            </Button>
          </div>
          <details>
            <summary className="cursor-pointer text-[11px] text-ink-400 hover:text-ink-600">查看文案内容</summary>
            <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap rounded-md bg-ink-50 p-2.5 font-mono text-[10px] leading-relaxed text-ink-600">
{mcpAiText}
            </pre>
          </details>
        </div>
      )}
    </Card>
  )
}
