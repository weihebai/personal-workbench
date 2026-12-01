import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useLocation, useOutletContext } from 'react-router-dom'
import { Clock, GitBranch, Pencil, Trash2 } from 'lucide-react'
import { api, type Milestone, type WorkLog } from '@/lib/api'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Layout'
import { confirmDelete } from '@/components/ui/Confirm'
import { MilestoneTimeline } from '@/components/MilestoneTimeline'
import { MilestoneFormDialog } from '../MilestoneFormDialog'
import { WorkLogFormDialog } from '../WorkLogFormDialog'
import { todayInput } from './projectHelpers'
import { money, fmtDate, minutesToHours } from '@/lib/utils'
import type { ProjectDetail } from './useProjectDetail'

// 进度与工时页签：里程碑时间线 + 工时记录
export default function ProgressTab() {
  const { detail } = useOutletContext<{ detail: ProjectDetail }>()
  const p = detail.project
  const qc = useQueryClient()
  const location = useLocation()

  // undefined=关闭, null=新建, 对象=编辑
  const [msDialog, setMsDialog] = useState<Milestone | null | undefined>(undefined)
  const [logDialog, setLogDialog] = useState<WorkLog | null | undefined>(undefined)

  // 从项目卡片点击「进度」跳转过来时，自动滚到进度区
  useEffect(() => {
    if (location.hash !== '#milestones') return
    const el = document.getElementById('milestones')
    if (!el) return
    const t = setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'center' }), 120)
    return () => clearTimeout(t)
  }, [location.hash, detail])

  const changed = () => {
    qc.invalidateQueries({ queryKey: ['project', String(p.id)] })
    qc.invalidateQueries({ queryKey: ['projects'] })
    qc.invalidateQueries({ queryKey: ['dashboard'] })
  }

  const delLog = useMutation({
    mutationFn: async (lid: number) => api.delete('/worklogs/' + lid),
    onSuccess: changed,
  })

  // 一键记工时：默认记今天，内容先写「开发」，要详细再进自定义
  const quickLog = useMutation({
    mutationFn: async (minutes: number) =>
      api.post('/projects/' + p.id + '/worklogs', { workDate: todayInput(), minutes, content: '开发' }),
    onSuccess: changed,
  })

  const isHourly = p.billingMode === 'hourly'
  const isCompany = p.kind === 'company'
  const workMinutes = (detail.workLogs ?? []).reduce((s, l) => s + l.minutes, 0)
  const todayMinutes = (detail.workLogs ?? [])
    .filter((l) => fmtDate(l.workDate) === todayInput())
    .reduce((s, l) => s + l.minutes, 0)

  const msItems = detail.milestones ?? []
  const msTotal = msItems.filter((m) => m.status !== 'canceled').length
  const msDone = msItems.filter((m) => m.status === 'done').length

  return (
    <div className="space-y-3">
      {/* 工时：按工时计费的项目，一键打卡，不用开对话框 */}
      {isHourly && (
        <Card padding={false}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-3 py-2">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold text-ink-900">
              <Clock size={13} className="text-cyan-600" /> 工时
              <span className="text-[10px] font-normal text-ink-400">
                今天 {minutesToHours(todayMinutes)} · 累计 {minutesToHours(workMinutes)}
                {!isCompany && ' · 应结 ' + money(p.quote)}
              </span>
            </h3>
            <div className="flex items-center gap-1">
              <Button size="sm" variant="outline" loading={quickLog.isPending} onClick={() => quickLog.mutate(30)}>
                +30m
              </Button>
              <Button size="sm" variant="outline" loading={quickLog.isPending} onClick={() => quickLog.mutate(60)}>
                +1h
              </Button>
              <Button size="sm" variant="outline" loading={quickLog.isPending} onClick={() => quickLog.mutate(120)}>
                +2h
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setLogDialog(null)}>
                自定义
              </Button>
            </div>
          </div>

          {detail.workLogs.length === 0 ? (
            <div className="px-3 py-4 text-center">
              <p className="text-xs text-ink-400">还没有工时记录</p>
              <p className="mt-1 text-[11px] text-ink-400">
                点上面的 +30m / +1h 直接记今天{!isCompany && '，累计工时 × 时薪就是应结金额'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[var(--border)] text-left text-[10px] uppercase tracking-wide text-ink-400">
                    <th className="px-3 py-1.5 font-medium">日期</th>
                    <th className="px-2 py-1.5 font-medium">工时</th>
                    <th className="px-2 py-1.5 font-medium">工作内容</th>
                    {!isCompany && <th className="px-2 py-1.5 font-medium">金额</th>}
                    <th className="px-2 py-1.5" />
                  </tr>
                </thead>
                <tbody>
                  {detail.workLogs.slice(0, 5).map((l) => (
                    <tr key={l.id} className="border-b border-[var(--border)] last:border-0 hover:bg-ink-50/60">
                      <td className="tabular whitespace-nowrap px-3 py-1.5 text-ink-500">{fmtDate(l.workDate)}</td>
                      <td className="tabular whitespace-nowrap px-2 py-1.5 font-semibold text-ink-900">
                        {minutesToHours(l.minutes)}
                      </td>
                      <td className="whitespace-pre-wrap px-2 py-1.5 text-ink-600">{l.content}</td>
                      {!isCompany && (
                        <td className="tabular whitespace-nowrap px-2 py-1.5 text-ink-700">
                          {money((l.minutes / 60) * p.hourlyRate)}
                        </td>
                      )}
                      <td className="whitespace-nowrap px-2 py-1.5 text-right">
                        <Button variant="ghost" size="icon" onClick={() => setLogDialog(l)}>
                          <Pencil size={12} />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={async () => {
                            if (await confirmDelete('工时记录')) delLog.mutate(l.id)
                          }}
                        >
                          <Trash2 size={12} className="text-red-400" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* 进度：默认只露出当前和下一个节点，需要时展开 */}
      <Card padding={false} id="milestones" className="scroll-mt-16">
        <div className="border-b border-[var(--border)] px-3 py-2">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold text-ink-900">
            <GitBranch size={13} className="text-brand-500" /> 项目进度
            <span className="text-[10px] font-normal text-ink-400">
              ({msDone}/{msTotal})
            </span>
          </h3>
        </div>
        <div className="p-3">
          <MilestoneTimeline compact items={msItems} onEdit={(m) => setMsDialog(m)} onAdd={() => setMsDialog(null)} />
        </div>
      </Card>

      {msDialog !== undefined && (
        <MilestoneFormDialog milestone={msDialog} projectId={p.id} onClose={() => setMsDialog(undefined)} />
      )}
      {logDialog !== undefined && (
        <WorkLogFormDialog
          projectId={p.id}
          log={logDialog}
          hourlyRate={p.hourlyRate}
          onClose={() => setLogDialog(undefined)}
        />
      )}
    </div>
  )
}
