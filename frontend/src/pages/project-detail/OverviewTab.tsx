import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useOutletContext } from 'react-router-dom'
import { BellRing, ExternalLink, FolderOpen, GitBranch, Globe, Server, Ticket } from 'lucide-react'
import { api } from '@/lib/api'
import { Badge, Card } from '@/components/ui/Layout'
import { confirmAction } from '@/components/ui/Confirm'
import { CopyPathButton } from '@/components/ui/CopyPathButton'
import { Button } from '@/components/ui/Button'
import { cn, fmtDate, minutesToHours, dictOf, REMINDER_CATEGORY } from '@/lib/utils'
import { AssetItem } from './ProjectMetrics'
import type { ProjectDetail } from './useProjectDetail'

// 概览：到期提醒 + 项目资料（客户、资产、提报链接、备注）
export default function OverviewTab() {
  const { detail } = useOutletContext<{ detail: ProjectDetail }>()
  const p = detail.project
  const qc = useQueryClient()

  // 客户提报链接：客户免登录提交问题，只能提报，看不到任何已有工单
  const feedback = useMutation({
    mutationFn: async (action: 'create' | 'rotate' | 'revoke') => {
      if (action === 'create') return (await api.post('/projects/' + p.id + '/feedback-token')).data
      if (action === 'rotate') return (await api.post('/projects/' + p.id + '/feedback-token/rotate')).data
      return (await api.delete('/projects/' + p.id + '/feedback-token')).data
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['project', String(p.id)] }),
  })

  return (
    <div className="space-y-3">
      {/* 到期提醒：没有就不占位置 */}
      {detail.reminders.length > 0 && (
        <Card padding={false}>
          <div className="border-b border-[var(--border)] px-3 py-2">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold text-ink-900">
              <BellRing size={13} className="text-rose-500" /> 到期提醒
              <span className="text-[10px] font-normal text-ink-400">({detail.reminders.length})</span>
            </h3>
          </div>
          <div className="p-1.5">
            {detail.reminders.map((r) => {
              const rd = dictOf(REMINDER_CATEGORY, r.category)
              const expired = new Date(r.expireAt) < new Date()
              return (
                <div key={r.id} className="flex items-center gap-2 rounded-md px-1.5 py-1.5 hover:bg-ink-50">
                  <span className={cn('dot', expired ? 'bg-red-500' : rd.color)} />
                  <span className="truncate text-xs">{r.title}</span>
                  <Badge soft={rd.soft} className="ml-auto shrink-0">
                    {fmtDate(r.expireAt)}
                  </Badge>
                </div>
              )
            })}
          </div>
        </Card>
      )}

      {/* 项目资料：客户、资产、提报链接、备注 */}
      <Card padding={false}>
        <div className="border-b border-[var(--border)] px-3 py-2">
          <h3 className="text-xs font-semibold text-ink-900">
            项目资料
            <span className="ml-1.5 text-[10px] font-normal text-ink-400">客户 · 资产 · 提报链接 · 备注</span>
          </h3>
        </div>
        <div className="space-y-2.5 px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {p.tags.map((t) => (
              <Badge key={t}>{t}</Badge>
            ))}
            {detail.client && (
              <Link to="/clients" className="text-[11px] text-sky-600 hover:underline" data-private>
                客户：{detail.client.name}
              </Link>
            )}
            {p.techStack && <span className="ml-auto text-[11px] text-ink-400">{p.techStack}</span>}
          </div>

          {p.summary && <p className="text-xs leading-relaxed text-ink-500">{p.summary}</p>}

          <div className="flex flex-wrap gap-x-5 gap-y-1.5 border-t border-[var(--border)] pt-2.5 text-[11px]">
            {p.sourcePath && (
              <span className="flex items-center gap-0.5">
                <AssetItem icon={<FolderOpen size={12} />} label="源码" value={p.sourcePath} />
                <CopyPathButton value={p.sourcePath} label="源码路径" />
              </span>
            )}
            {p.onlineUrl && <AssetItem icon={<Globe size={12} />} label="线上" value={p.onlineUrl} href={p.onlineUrl} />}
            {p.adminUrl && (
              <AssetItem icon={<ExternalLink size={12} />} label="后台" value={p.adminUrl} href={p.adminUrl} />
            )}
            {p.gitRepo && <AssetItem icon={<GitBranch size={12} />} label="仓库" value={p.gitRepo} href={p.gitRepo} />}
            {p.deployAt && <AssetItem icon={<Server size={12} />} label="部署" value={p.deployAt} />}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-2.5 text-[11px]">
            <span className="flex items-center gap-1 text-ink-500">
              <Ticket size={12} /> 客户提报
            </span>
            {p.feedbackToken ? (
              <>
                <span className="min-w-0 flex-1 truncate text-ink-400">
                  {window.location.origin + '/feedback/' + p.feedbackToken}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => navigator.clipboard?.writeText(window.location.origin + '/feedback/' + p.feedbackToken)}
                >
                  复制
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  loading={feedback.isPending}
                  onClick={async () => {
                    const ok = await confirmAction({
                      title: '换新提报链接',
                      description: '旧链接立即失效，已经发给客户的链接会打不开。',
                      confirmLabel: '换新',
                    })
                    if (ok) feedback.mutate('rotate')
                  }}
                >
                  换新
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  loading={feedback.isPending}
                  onClick={async () => {
                    if (
                      await confirmAction({
                        title: '撤销提报链接',
                        description: '客户手上的链接立即失效。',
                        confirmLabel: '撤销',
                      })
                    )
                      feedback.mutate('revoke')
                  }}
                >
                  撤销
                </Button>
              </>
            ) : (
              <>
                <span className="text-ink-400">还没生成</span>
                <Button size="sm" variant="outline" loading={feedback.isPending} onClick={() => feedback.mutate('create')}>
                  生成链接
                </Button>
              </>
            )}
          </div>

          <div className="flex flex-wrap gap-4 text-[11px] text-ink-400">
            {p.startDate && <span>开始 {fmtDate(p.startDate)}</span>}
            {p.dueDate && (
              <span className={cn(new Date(p.dueDate) < new Date() && p.status !== 'paid' && 'text-red-500')}>
                截止 {fmtDate(p.dueDate)}
              </span>
            )}
            <span>
              工时 {minutesToHours(p.actualMinutes)} / 预计 {minutesToHours(p.estimateMinutes)}
            </span>
          </div>

          {p.note && (
            <p className="whitespace-pre-wrap border-t border-[var(--border)] pt-2 text-xs leading-relaxed text-ink-500">
              {p.note}
            </p>
          )}
        </div>
      </Card>
    </div>
  )
}