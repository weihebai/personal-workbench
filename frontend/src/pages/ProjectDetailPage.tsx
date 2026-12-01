import { useState } from 'react'
import { Outlet, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Pencil } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Badge, Skeleton } from '@/components/ui/Layout'
import { TabBar } from '@/components/ui/TabBar'
import { ProjectFormDialog } from './ProjectFormDialog'
import { useProjectDetail } from './project-detail/useProjectDetail'
import { money, minutesToHours, dictOf, PROJECT_KIND, PROJECT_STATUS } from '@/lib/utils'

/**
 * 项目详情页壳：顶部项目名与关键数字 + 五个页签。
 * 每个页签是独立子路由，直接开 /projects/:id/finance 这类地址也能落到对应页签。
 * 详情数据只在这一层取，页签通过 Outlet context 拿到同一份，避免重复请求。
 */
export default function ProjectDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [editing, setEditing] = useState(false)
  const { data, isLoading } = useProjectDetail(id)

  if (isLoading || !data) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-40" />
        <Skeleton className="h-56" />
      </div>
    )
  }

  const p = data.project
  const kd = dictOf(PROJECT_KIND, p.kind)
  const sd = dictOf(PROJECT_STATUS, p.status)
  // 收款记录的是实际到账（已扣抽成）的钱，进度和待收都要基于净合同额
  const netQuote = p.netQuote ?? p.quote
  const remain = netQuote - p.received
  const isCompany = p.kind === 'company'
  const workMinutes = (data.workLogs ?? []).reduce((s, l) => s + l.minutes, 0)
  const msItems = data.milestones ?? []
  const msTotal = msItems.filter((m) => m.status !== 'canceled').length
  const msDone = msItems.filter((m) => m.status === 'done').length

  const tabs = [
    { to: '/projects/' + id, label: '概览', exact: true },
    { to: '/projects/' + id + '/tasks', label: '任务' },
    { to: '/projects/' + id + '/finance', label: '财务' },
    { to: '/projects/' + id + '/progress', label: '进度与工时' },
    { to: '/projects/' + id + '/docs', label: '文档' },
  ]

  return (
    <div className="space-y-3">
      {/* 顶部：项目名 + 关键数字 + 操作，一行看完，不再占整屏 */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Button variant="ghost" size="icon" onClick={() => navigate('/projects')}>
          <ArrowLeft size={16} />
        </Button>
        <h1 className="min-w-0 truncate text-base font-bold text-ink-900" data-private>
          {p.name}
        </h1>
        <Badge soft={kd.soft} dot={kd.color}>
          {kd.label}
        </Badge>
        <Badge soft={sd.soft} dot={sd.color}>
          {sd.label}
        </Badge>
        <div className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-500">
          {!isCompany && (
            <span>
              待收 <b className="tabular text-amber-600">{money(remain > 0 ? remain : 0)}</b>
            </span>
          )}
          <span>
            工时 <b className="tabular text-ink-800">{minutesToHours(workMinutes)}</b>
          </span>
          <span>
            进度 <b className="tabular text-ink-800">{msDone}/{msTotal}</b>
          </span>
          <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
            <Pencil size={13} /> 编辑
          </Button>
        </div>
      </div>

      <TabBar tabs={tabs} />

      <Outlet context={{ detail: data }} />

      {editing && <ProjectFormDialog project={p} onClose={() => setEditing(false)} />}
    </div>
  )
}
