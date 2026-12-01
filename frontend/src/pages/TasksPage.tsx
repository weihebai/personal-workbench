import { Fragment, useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  Plus,
  Inbox,
  Search,
  CheckSquare,
  Trash2,
  Pencil,
  FolderKanban,
  ListFilter,
  LayoutGrid,
  ListChecks,
  ArrowRight,
  Copy,
  ClipboardCheck,
  FileText,
  ChevronDown,
  Archive,
  ArchiveRestore,
  Home,
} from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { api, type Paged, type Task } from '@/lib/api'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select, type Option } from '@/components/ui/Select'
import { ContextMenu, useContextMenu, type MenuItem } from '@/components/ui/ContextMenu'
import { Badge, Card, EmptyState, PageHeader, Skeleton } from '@/components/ui/Layout'
import { confirmDelete } from '@/components/ui/Confirm'
import {
  cn,
  fmtDateShort,
  dictOf,
  TASK_STATUS,
  TASK_PRIORITY,
  TASK_BUCKET,
} from '@/lib/utils'
import { MarkdownView } from '@/components/content/MarkdownView'
import { TaskFormDialog } from './TaskFormDialog'
import { TaskCompleteDialog } from '@/components/TaskCompleteDialog'
import { TaskSteps, StepsToggle } from './TaskSteps'
import { BoardColumn } from './tasks/BoardColumn'
import { TaskCard } from './tasks/TaskCard'
import { ReviewActions } from './tasks/ReviewActions'
import { AcceptCriteria } from './tasks/AcceptCriteria'
import { COLUMNS, jumpToColumn, ANNOUNCEMENTS } from './tasks/dnd'
import { withRejectNote } from './tasks/formatters'

const PRIORITY_FILTER: Option[] = [
  { value: '', label: '全部优先级' },
  ...Object.entries(TASK_PRIORITY).map(([v, d]) => ({ value: v, label: d.label, dot: d.color })),
]
const BUCKET_FILTER: Option[] = [
  { value: '', label: '全部归类' },
  ...Object.entries(TASK_BUCKET).map(([v, d]) => ({ value: v, label: d.label, dot: d.color })),
]

const KIND_FILTER: Option[] = [
  { value: '', label: '全部归属' },
  { value: 'company', label: '公司' },
  { value: 'freelance', label: '私活' },
  { value: 'personal', label: '个人' },
]

export default function TasksPage() {
  const [q, setQ] = useState('')
  const [priority, setPriority] = useState('')
  const [kind, setKind] = useState('')
  // 从「每周回顾」点任务进来时带 scope/bucket/open，直接落在对应的筛选和那条任务上
  const [searchParams, setSearchParams] = useSearchParams()
  const paramScope: 'project' | 'life' = searchParams.get('scope') === 'life' ? 'life' : 'project'
  const paramBucket = searchParams.get('bucket') ?? ''
  const paramOpen = Number(searchParams.get('open') ?? 0)
  // GTD 归类过滤：空值表示全部
  const [bucket, setBucket] = useState(paramBucket)
  // 收集箱快速捕获：只要求一个标题，其余留空之后再理清
  const [captureText, setCaptureText] = useState('')
  // 项目任务 / 生活待办分开管理：生活类任务不挂在任何项目下
  const [scope, setScope] = useState<'project' | 'life'>(paramScope)
  const [view, setView] = useState<'board' | 'list' | 'archived'>('board')
  const [editing, setEditing] = useState<Task | null>(null)
  const [creating, setCreating] = useState(false)
  // 勾选完成时，如果填过预计工时，先问一句实际用了多久
  const [completing, setCompleting] = useState<Task | null>(null)
  const [activeId, setActiveId] = useState<number | null>(null)
  // 哪几张卡的步骤是展开的。默认收起，避免看板被步骤撑得太长。
  const [openSteps, setOpenSteps] = useState<Set<number>>(new Set())
  const ctx = useContextMenu()
  const [ctxTask, setCtxTask] = useState<Task | null>(null)
  const qc = useQueryClient()

  const { data, isLoading } = useQuery({
    queryKey: ['tasks', scope, q, priority, kind, bucket],
    queryFn: async () =>
      (
        await api.get<Paged<Task>>('/tasks', {
          // withSubtasks=1：卡片上要能直接展开勾选，一次把步骤带回来，
          // 比每张卡展开时再各发一个请求省事
          params: {
            q,
            priority,
            bucket,
            ...(scope === 'life' ? { kind: 'life' } : { excludeKind: 'life', kind }),
            size: 200,
            sort: 'due',
            withSubtasks: 1,
            excludeStatus: 'archived',
          },
        })
      ).data,
  })

  const { data: archivedData, isLoading: archivedLoading } = useQuery({
    queryKey: ['tasks', 'archived'],
    queryFn: async () =>
      (
        await api.get<Paged<Task>>('/tasks', {
          params: { status: 'archived', size: 200, sort: 'due' },
        })
      ).data,
    enabled: view === 'archived',
  })

  const patch = useMutation({
    mutationFn: async ({ id, body }: { id: number; body: any }) => api.put(`/tasks/${id}`, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tasks'] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
      qc.invalidateQueries({ queryKey: ['dashboard-badges'] })
    },
  })

  // 完成/取消完成：填过预计工时且还没记实际工时的，弹窗问一下
  const toggleDone = (t: Task) => {
    const toDone = t.status !== 'done'
    if (toDone && (t.estimateMinutes ?? 0) > 0 && !(t.actualMinutes ?? 0)) {
      setCompleting(t)
      return
    }
    patch.mutate({ id: t.id, body: { status: toDone ? 'done' : 'todo' } })
  }

  const capture = useMutation({
    mutationFn: async (title: string) =>
      api.post('/tasks', { title, bucket: 'inbox', kind: scope === 'life' ? 'life' : 'freelance' }),
    onSuccess: () => {
      setCaptureText('')
      qc.invalidateQueries({ queryKey: ['tasks'] })
      qc.invalidateQueries({ queryKey: ['dashboard-badges'] })
    },
  })

  const del = useMutation({
    mutationFn: async (id: number) => api.delete(`/tasks/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tasks'] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })

  const items = data?.items ?? []
  const archivedItems = archivedData?.items ?? []

  // 回顾页跳进来时同步筛选条件；同一页内再次点别的任务也能跟着变
  useEffect(() => {
    setScope(paramScope)
    setBucket(paramBucket)
  }, [paramScope, paramBucket])

  // ?open=<id>：直接打开那条任务的编辑框，处理完清掉参数，避免刷新后重开
  useEffect(() => {
    if (!paramOpen) return
    const target = items.find((t) => t.id === paramOpen)
    if (!target) return
    setEditing(target)
    // 只去掉 open，保留 scope/bucket，否则筛选会被同步 effect 复位成默认值
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.delete('open')
        return next
      },
      { replace: true },
    )
  }, [paramOpen, items, setSearchParams])
  const grouped = useMemo(() => {
    const g: Record<string, Task[]> = { todo: [], doing: [], review: [], done: [], canceled: [] }
    for (const t of items) (g[t.status] ??= []).push(t)
    return g
  }, [items])

  // 三种输入各配一个传感器：
  // - 鼠标：移动 5px 才激活，保证点击勾选框/编辑按钮仍是普通点击
  // - 触摸：长按 180ms 才激活，且必须按在手柄上（见下面的 touch 守卫）
  // - 键盘：空格拿起、方向键换列、空格放下
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: jumpToColumn }),
  )

  const activeTask = activeId ? items.find((t) => t.id === activeId) ?? null : null

  const toggleSteps = (id: number) =>
    setOpenSteps((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  // 右键菜单：同一个任务在看板和列表里菜单项一致，省得两处维护两套
  const openCtx = (e: React.MouseEvent, t: Task) => {
    setCtxTask(t)
    ctx.open(e)
  }

  const ctxItems = useMemo<MenuItem[]>(() => {
    const t = ctxTask
    if (!t) return []
    const hasSteps = (t.subtaskTotal ?? 0) > 0
    const archived = t.status === 'archived'
    return [
      {
        label: '编辑任务',
        icon: <Pencil size={12} />,
        hint: '双击',
        onClick: () => setEditing(t),
      },
      {
        label: hasSteps
          ? openSteps.has(t.id)
            ? '收起步骤'
            : `展开步骤 ${t.subtaskDone}/${t.subtaskTotal}`
          : '添加步骤',
        icon: <ListChecks size={12} />,
        onClick: () => {
          if (hasSteps) toggleSteps(t.id)
          else setEditing(t)
        },
      },
      { type: 'separator' },
      ...(!archived
        ? [
            {
              label: t.status === 'done' ? '标记为未完成' : '标记为已完成',
              icon: <CheckSquare size={12} />,
              onClick: () => toggleDone(t),
            },
            ...COLUMNS.filter((c) => c.key !== t.status && c.key !== 'done').map((c) => ({
              label: `移到「${c.label}」`,
              icon: <ArrowRight size={12} />,
              onClick: () => patch.mutate({ id: t.id, body: { status: c.key } }),
            })),
          ]
        : []),
      { type: 'separator' as const },
      {
        label: '复制标题',
        icon: <Copy size={12} />,
        onClick: () => navigator.clipboard?.writeText(t.title),
      },
      ...(t.status === 'done' || archived
        ? [
            {
              label: archived ? '恢复到已完成' : '归档任务',
              icon: archived ? <ArchiveRestore size={12} /> : <Archive size={12} />,
              onClick: () => patch.mutate({ id: t.id, body: { status: archived ? 'done' : 'archived' } }),
            },
          ]
        : []),
      {
        label: '删除任务',
        icon: <Trash2 size={12} />,
        danger: true,
        onClick: async () => {
          if (await confirmDelete('任务', `「${t.title}」删除后不可恢复。`)) del.mutate(t.id)
        },
      },
    ]
  }, [ctxTask, openSteps, patch, del])

  const handleDragEnd = (e: DragEndEvent) => {
    setActiveId(null)
    const overId = e.over?.id
    if (!overId) return
    const task = items.find((t) => t.id === e.active.id)
    const target = overId as Task['status']
    if (task && COLUMNS.some((c) => c.key === target) && task.status !== target) {
      patch.mutate({ id: task.id, body: { status: target } })
    }
  }

  const overdueCount = items.filter((t) => t.dueState === 'overdue').length

  return (
    <div>
      <PageHeader
        title="任务"
        desc={
          view === 'archived'
            ? `${archivedItems.length} 个已归档任务`
            : scope === 'life'
              ? `${items.length} 个生活待办${overdueCount ? ` · ${overdueCount} 个已逾期` : ''}`
              : `${items.length} 个任务${overdueCount ? ` · ${overdueCount} 个已逾期` : ''}`
        }
        actions={
          <Button size="sm" onClick={() => setCreating(true)}>
            <Plus size={14} /> {scope === 'life' ? '新建生活待办' : '新建任务'}
          </Button>
        }
      />

      <div className="mb-3 flex items-center gap-2">
        <div className="relative flex-1">
          <Inbox size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-400" />
          <Input
            value={captureText}
            onChange={(e) => setCaptureText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && captureText.trim() && !capture.isPending) capture.mutate(captureText.trim())
            }}
            placeholder="想到什么先记下来，稍后再理清"
            className="h-8 pl-8 text-xs"
          />
        </div>
        <Button
          size="sm"
          variant="outline"
          disabled={!captureText.trim() || capture.isPending}
          onClick={() => capture.mutate(captureText.trim())}
        >
          <Plus size={14} /> 收集
        </Button>
      </div>

      {bucket && (
        <p className="mb-2 text-[10px] text-ink-400">
          {`已按「${dictOf(TASK_BUCKET, bucket).label}」筛选：看板列和列表只显示这一类；列本身仍表示执行进度`}
        </p>
      )}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex shrink-0 rounded-md border border-[var(--border)] bg-white p-0.5">
          <button
            onClick={() => {
              setScope('project')
              setKind('')
            }}
            className={cn(
              'flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium',
              scope === 'project' ? 'bg-ink-100 text-ink-900' : 'text-ink-400',
            )}
          >
            <FolderKanban size={12} /> 项目
          </button>
          <button
            onClick={() => {
              setScope('life')
              setKind('')
            }}
            className={cn(
              'flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium',
              scope === 'life' ? 'bg-ink-100 text-ink-900' : 'text-ink-400',
            )}
          >
            <Home size={12} /> 生活
          </button>
        </div>
        <div className="relative w-full sm:w-auto sm:flex-1 sm:max-w-xs">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-400" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="搜索任务…"
            className="h-8 pl-8 text-xs"
          />
        </div>
        {/* 窄屏时三个筛选器平分一行，宽屏才用固定宽度 */}
        <div className="grid w-full grid-flow-col auto-cols-fr gap-1.5 sm:flex sm:w-auto sm:items-center sm:gap-2">
          <Select value={priority} onChange={setPriority} options={PRIORITY_FILTER} size="sm" className="sm:w-32" />
          <Select value={bucket} onChange={setBucket} options={BUCKET_FILTER} size="sm" className="sm:w-28" />
          {scope === 'project' && (
            <Select value={kind} onChange={setKind} options={KIND_FILTER} size="sm" className="sm:w-28" />
          )}
        </div>
        <div className="ml-auto flex rounded-md border border-[var(--border)] bg-white p-0.5">
          <button
            onClick={() => setView('board')}
            className={cn(
              'flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium',
              view === 'board' ? 'bg-ink-100 text-ink-900' : 'text-ink-400',
            )}
          >
            <LayoutGrid size={12} /> 看板
          </button>
          <button
            onClick={() => setView('list')}
            className={cn(
              'flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium',
              view === 'list' ? 'bg-ink-100 text-ink-900' : 'text-ink-400',
            )}
          >
            <ListFilter size={12} /> 列表
          </button>
          <button
            onClick={() => setView('archived')}
            className={cn(
              'flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium',
              view === 'archived' ? 'bg-ink-100 text-ink-900' : 'text-ink-400',
            )}
          >
            <Archive size={12} /> 已归档
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="grid gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-64" />
          ))}
        </div>
      ) : view === 'archived' ? (
        <Card padding={false} className="overflow-hidden">
          {archivedLoading ? (
            <div className="p-3">
              <Skeleton className="h-24" />
            </div>
          ) : archivedItems.length === 0 ? (
            <EmptyState
              icon={<Archive size={20} />}
              title="没有已归档的任务"
              desc="已完成的任务可以归档，归档后不会再出现在看板和列表里"
            />
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[var(--border)] bg-ink-50/60 text-left text-[10px] uppercase tracking-wide text-ink-400">
                  <th className="px-3 py-2 font-medium">任务</th>
                  <th className="hidden px-2 py-2 font-medium sm:table-cell">项目</th>
                  <th className="px-2 py-2 font-medium">完成时间</th>
                  <th className="px-2 py-2 font-medium">状态</th>
                  <th className="px-2 py-2" />
                </tr>
              </thead>
              <tbody>
                {archivedItems.map((t) => {
                  const ts = dictOf(TASK_STATUS, t.status)
                  return (
                    <tr
                      key={t.id}
                      onContextMenu={(e) => openCtx(e, t)}
                      onDoubleClick={() => setEditing(t)}
                      className="border-b border-[var(--border)] hover:bg-ink-50/60"
                    >
                      <td className="px-3 py-2">
                        <span className="truncate text-ink-400">
                          {t.no && <span className="tabular mr-1.5 text-[10px] text-ink-400">{t.no}</span>}
                          {t.title}
                        </span>
                      </td>
                      <td className="hidden px-2 py-2 text-ink-500 sm:table-cell" data-private>
                        {t.projectName || '—'}
                      </td>
                      <td className="tabular px-2 py-2 text-ink-500">{fmtDateShort(t.doneAt)}</td>
                      <td className="px-2 py-2">
                        <Badge soft={ts.soft} dot={ts.color}>
                          {ts.label}
                        </Badge>
                      </td>
                      <td className="px-2 py-2 text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => patch.mutate({ id: t.id, body: { status: 'done' } })}
                        >
                          <ArchiveRestore size={12} /> 恢复
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          title="删除任务"
                          onClick={async () => {
                            if (await confirmDelete('任务', `「${t.title}」删除后不可恢复。`)) del.mutate(t.id)
                          }}
                        >
                          <Trash2 size={12} className="text-red-400" />
                        </Button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </Card>
      ) : items.length === 0 ? (
        <Card>
          <EmptyState
            icon={<CheckSquare size={20} />}
            title={scope === 'life' ? '还没有生活待办' : '还没有任务'}
            desc={
              scope === 'life'
                ? '买菜、体检、家里的杂事放这里，不掺进项目里'
                : '把个人计划和客户交付分开管理，别让它们混在一起'
            }
            action={
              <Button size="sm" onClick={() => setCreating(true)}>
                <Plus size={14} /> {scope === 'life' ? '添加第一个生活待办' : '添加第一个任务'}
              </Button>
            }
          />
        </Card>
      ) : view === 'board' ? (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={(e) => setActiveId(e.active.id as number)}
          onDragCancel={() => setActiveId(null)}
          onDragEnd={handleDragEnd}
          accessibility={{ announcements: ANNOUNCEMENTS }}
        >
          <div className="grid items-start gap-2.5 lg:grid-cols-4">
            {COLUMNS.map((col) => (
              <BoardColumn key={col.key} col={col} count={grouped[col.key]?.length ?? 0}>
                {(grouped[col.key] ?? []).map((t) => (
                  <TaskCard
                    key={t.id}
                    task={t}
                    stepsOpen={openSteps.has(t.id)}
                    onToggleSteps={() => toggleSteps(t.id)}
                    onToggle={() =>
                      toggleDone(t)
                    }
                    onEdit={() => setEditing(t)}
                    onArchive={() => patch.mutate({ id: t.id, body: { status: 'archived' } })}
                    onDelete={async () => {
                      if (await confirmDelete('任务', `「${t.title}」删除后不可恢复。`)) del.mutate(t.id)
                    }}
                    onContextMenu={(e) => openCtx(e, t)}
                    onAccept={() => patch.mutate({ id: t.id, body: { status: 'done' } })}
                    onReject={(reason) =>
                      patch.mutate({ id: t.id, body: { status: 'doing', note: withRejectNote(t.note, reason) } })
                    }
                  />
                ))}
              </BoardColumn>
            ))}
          </div>

          {/* 拖动时跟着指针走的那张卡，用真实卡片渲染，不是黑块 */}
          <DragOverlay dropAnimation={null}>
            {activeTask ? (
              <div className="rotate-1 opacity-95 shadow-xl">
                <TaskCard
                  task={activeTask}
                  overlay
                  onToggle={() => {}}
                  onEdit={() => {}}
                  onArchive={() => {}}
                  onDelete={() => {}}
                />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      ) : (
        <Card padding={false} className="overflow-hidden">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[var(--border)] bg-ink-50/60 text-left text-[10px] uppercase tracking-wide text-ink-400">
                <th className="px-3 py-2 font-medium">任务</th>
                <th className="hidden px-2 py-2 font-medium sm:table-cell">项目</th>
                <th className="px-2 py-2 font-medium">优先级</th>
                <th className="px-2 py-2 font-medium">截止</th>
                <th className="px-2 py-2 font-medium">状态</th>
                <th className="px-2 py-2" />
              </tr>
            </thead>
            <tbody>
              {items.map((t) => {
                const ts = dictOf(TASK_STATUS, t.status)
                const ps = dictOf(TASK_PRIORITY, t.priority)
                const open = openSteps.has(t.id)
                return (
                  <Fragment key={t.id}>
                    <tr
                      onContextMenu={(e) => openCtx(e, t)}
                      onDoubleClick={() => setEditing(t)}
                      className="border-b border-[var(--border)] hover:bg-ink-50/60"
                    >
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={t.status === 'done'}
                            onChange={() =>
                              toggleDone(t)
                            }
                            className="h-3.5 w-3.5 accent-emerald-500"
                          />
                          <span
                            className={cn(
                              'truncate',
                              t.status === 'done' && 'text-ink-400 line-through',
                            )}
                          >
                            {t.no && <span className="tabular mr-1.5 text-[10px] text-ink-400">{t.no}</span>}
                            {t.title}
                          </span>
                          {t.bucket && t.bucket !== 'next' && (
                            <Badge soft={dictOf(TASK_BUCKET, t.bucket).soft}>{dictOf(TASK_BUCKET, t.bucket).label}</Badge>
                          )}
                          <StepsToggle task={t} open={open} onToggle={() => toggleSteps(t.id)} />
                          {t.desc && (
                            <button
                              type="button"
                              onClick={() => toggleSteps(t.id)}
                              onDoubleClick={(e) => e.stopPropagation()}
                              aria-expanded={open}
                              className={cn(
                                'inline-flex shrink-0 items-center gap-0.5 rounded border px-1 py-0.5 text-[10px] font-medium transition-colors',
                                open
                                  ? 'border-ink-300 bg-ink-100 text-ink-600'
                                  : 'border-ink-200 bg-white text-ink-500 hover:border-brand-300 hover:text-brand-600',
                              )}
                            >
                              <FileText size={9} /> 说明
                            </button>
                          )}
                          {/* 只有验收标准、没有步骤的任务也要能点开和收起 */}
                          {t.acceptCriteria && !(t.subtaskTotal ?? 0) && (
                            <button
                              type="button"
                              onClick={() => toggleSteps(t.id)}
                              onDoubleClick={(e) => e.stopPropagation()}
                              aria-expanded={open}
                              title={open ? '收起验收标准' : '展开验收标准'}
                              className="inline-flex shrink-0 items-center gap-0.5 rounded border border-ink-200 bg-white px-1 py-0.5 text-[10px] font-medium text-ink-500 transition-colors hover:border-brand-300 hover:text-brand-600"
                            >
                              <ClipboardCheck size={9} />
                              验收 <span className="tabular">{t.acceptCriteria.split('\n').filter((s) => s.trim()).length}</span> 条
                              <ChevronDown size={9} className={cn('transition-transform', open && 'rotate-180')} />
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="hidden px-2 py-2 text-ink-500 sm:table-cell" data-private>
                        {t.projectName || '—'}
                      </td>
                      <td className="px-2 py-2">
                        <Badge soft={ps.soft} dot={ps.color}>
                          {ps.label}
                        </Badge>
                      </td>
                      <td
                        className={cn(
                          'tabular px-2 py-2',
                          t.dueState === 'overdue'
                            ? 'font-semibold text-red-500'
                            : t.dueState === 'soon'
                              ? 'font-medium text-amber-600'
                              : 'text-ink-500',
                        )}
                      >
                        {fmtDateShort(t.dueDate)}
                      </td>
                      <td className="px-2 py-2">
                        <Badge soft={ts.soft} dot={ts.color}>
                          {ts.label}
                        </Badge>
                      </td>
                      <td className="px-2 py-2 text-right">
                        {t.status === 'done' && (
                          <Button
                            variant="ghost"
                            size="icon"
                            title="归档任务"
                            onClick={() => patch.mutate({ id: t.id, body: { status: 'archived' } })}
                          >
                            <Archive size={12} />
                          </Button>
                        )}
                        <Button variant="ghost" size="icon" onClick={() => setEditing(t)}>
                          <Pencil size={12} />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={async () => {
                            if (await confirmDelete('任务', `「${t.title}」删除后不可恢复。`)) del.mutate(t.id)
                          }}
                        >
                          <Trash2 size={12} className="text-red-400" />
                        </Button>
                      </td>
                    </tr>
                    {/* 展开的步骤单独占一行，不挤在任务标题那一格里 */}
                    {open && (
                      <tr className="border-b border-[var(--border)] bg-ink-50/30">
                        <td colSpan={6} className="px-3 pb-2 pt-0">
                          {t.desc && (
                            <div className="pt-1.5">
                              <MarkdownView className="text-[11px] leading-relaxed text-ink-600">{t.desc}</MarkdownView>
                            </div>
                          )}
                          {t.acceptCriteria && <AcceptCriteria text={t.acceptCriteria} taskId={t.id} />}
                          {t.status === 'review' && (
                            <ReviewActions
                              taskId={t.id}
                              onAccept={() => patch.mutate({ id: t.id, body: { status: 'done' } })}
                              onReject={(reason) =>
                                patch.mutate({ id: t.id, body: { status: 'doing', note: withRejectNote(t.note, reason) } })
                              }
                            />
                          )}
                          <TaskSteps task={t} dense />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </Card>
      )}

      {(creating || editing) && (
        <TaskFormDialog
          task={editing}
          defaultKind={scope === 'life' ? 'life' : undefined}
          lockProject={scope === 'life' || editing?.kind === 'life'}
          onClose={() => {
            setCreating(false)
            setEditing(null)
          }}
        />
      )}

      {completing && (
        <TaskCompleteDialog
          task={completing}
          onClose={() => setCompleting(null)}
          onConfirm={(m) => {
            patch.mutate({ id: completing.id, body: { status: 'done', actualMinutes: m } })
            setCompleting(null)
          }}
        />
      )}

      {/* 右键菜单 */}
      {ctx.state && (
        <ContextMenu x={ctx.state.x} y={ctx.state.y} items={ctxItems} onClose={ctx.close} />
      )}

      {/* 拖动残影交给 dnd-kit 的 DragOverlay，这里不再手写 */}
    </div>
  )
}
