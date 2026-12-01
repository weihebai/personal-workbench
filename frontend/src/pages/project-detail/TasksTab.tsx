import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useOutletContext } from 'react-router-dom'
import { CheckCircle2, Plus } from 'lucide-react'
import { api, type Task } from '@/lib/api'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Layout'
import { confirmDelete } from '@/components/ui/Confirm'
import { TaskFormDialog } from '../TaskFormDialog'
import { TaskQuickDialog } from '../TaskQuickDialog'
import { TaskCompleteDialog } from '@/components/TaskCompleteDialog'
import { TaskRow } from './TaskRow'
import { nextTaskStatus } from './projectHelpers'
import type { ProjectDetail } from './useProjectDetail'

const OPEN_GROUPS: { key: Task['status']; label: string }[] = [
  { key: 'todo', label: '待办' },
  { key: 'doing', label: '进行中' },
  { key: 'review', label: '待验收' },
]

// 任务页签：项目里最高频的操作
export default function TasksTab() {
  const { detail } = useOutletContext<{ detail: ProjectDetail }>()
  const p = detail.project
  const qc = useQueryClient()

  const [quickTitle, setQuickTitle] = useState('')
  // undefined=关闭, null=新建, 对象=编辑
  const [taskDialog, setTaskDialog] = useState<Task | null | undefined>(undefined)
  // 点任务时先开轻量面板，需要改更多字段再进完整编辑
  const [quickTask, setQuickTask] = useState<Task | null>(null)
  // 推进到已完成且填过预计工时时，先问实际用了多久
  const [completeTask, setCompleteTask] = useState<Task | null>(null)
  // 已完成/已取消默认收起，避免长列表把工作区撑开
  const [showClosed, setShowClosed] = useState(false)

  function taskListChanged() {
    qc.invalidateQueries({ queryKey: ['project', String(p.id)] })
    qc.invalidateQueries({ queryKey: ['tasks'] })
    qc.invalidateQueries({ queryKey: ['dashboard'] })
    qc.invalidateQueries({ queryKey: ['dashboard-badges'] })
  }

  // 项目页是高频入口：输入标题回车即建任务，归属和客户自动带上
  const quickAdd = useMutation({
    mutationFn: async (title: string) =>
      api.post('/tasks', {
        title,
        projectId: p.id,
        clientId: p.clientId ?? null,
        kind: p.kind === 'outsource' ? 'freelance' : p.kind,
        status: 'todo',
        priority: 'normal',
      }),
    onSuccess: taskListChanged,
  })

  // 点状态徽章直接推进，不进编辑框
  const taskStatus = useMutation({
    mutationFn: async ({ tid, ...body }: { tid: number } & Record<string, unknown>) => api.put('/tasks/' + tid, body),
    onSuccess: taskListChanged,
  })

  const delTask = useMutation({
    mutationFn: async (tid: number) => api.delete('/tasks/' + tid),
    onSuccess: taskListChanged,
  })

  const tasksBy = (s: Task['status']) => detail.tasks.filter((t) => t.status === s)
  const closedTasks = [...tasksBy('done'), ...tasksBy('canceled')]
  const taskDoneCount = tasksBy('done').length

  const advance = (t: Task) => {
    const next = nextTaskStatus(t.status)
    if (next === 'done' && (t.estimateMinutes ?? 0) > 0 && !(t.actualMinutes ?? 0)) {
      setCompleteTask(t)
      return
    }
    taskStatus.mutate({ tid: t.id, status: next })
  }

  const renderRow = (t: Task) => (
    <TaskRow
      key={t.id}
      task={t}
      onEdit={() => setQuickTask(t)}
      onAdvance={() => advance(t)}
      onDelete={async () => {
        if (await confirmDelete('任务', '「' + t.title + '」删除后不可恢复。')) delTask.mutate(t.id)
      }}
    />
  )

  return (
    <>
      <Card padding={false}>
        <div className="flex items-center justify-between border-b border-[var(--border)] px-3 py-2">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold text-ink-900">
            <CheckCircle2 size={13} className="text-brand-500" /> 任务
            <span className="text-[10px] font-normal text-ink-400">
              已完成 {taskDoneCount}/{detail.tasks.length}
            </span>
          </h3>
          <Button size="sm" variant="outline" onClick={() => setTaskDialog(null)}>
            <Plus size={13} /> 新建
          </Button>
        </div>
        <div className="p-1.5">
          <input
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            onKeyDown={(e) => {
              const title = quickTitle.trim()
              if (e.key !== 'Enter' || !title) return
              quickAdd.mutate(title)
              setQuickTitle('')
            }}
            placeholder="＋ 输入任务标题，回车即添加"
            className="mb-1 h-8 w-full rounded-md bg-ink-50/70 px-2 text-xs text-ink-800 outline-none placeholder:text-ink-400 focus:bg-white focus:ring-1 focus:ring-brand-300"
          />
          {detail.tasks.length === 0 && (
            <p className="py-4 text-center text-xs text-ink-400">还没有任务，输入标题回车就能加</p>
          )}
          {OPEN_GROUPS.map(({ key, label }) => {
            const list = tasksBy(key)
            if (!list.length) return null
            return (
              <div key={key} className="mb-1 last:mb-0">
                <p className="px-1.5 pb-0.5 pt-1 text-[10px] font-medium text-ink-400">
                  {label} {list.length}
                </p>
                {list.map(renderRow)}
              </div>
            )
          })}
          {closedTasks.length > 0 && (
            <div className="mt-1 border-t border-[var(--border)] pt-1">
              <button
                type="button"
                onClick={() => setShowClosed((v) => !v)}
                className="w-full rounded px-1.5 py-1 text-left text-[10px] text-ink-400 hover:bg-ink-50 hover:text-ink-600"
              >
                {showClosed ? '收起' : '已完成 / 已取消 ' + closedTasks.length}
              </button>
              {showClosed && closedTasks.map(renderRow)}
            </div>
          )}
        </div>
      </Card>

      {completeTask && (
        <TaskCompleteDialog
          task={completeTask}
          onClose={() => setCompleteTask(null)}
          onConfirm={(m) => {
            taskStatus.mutate({ tid: completeTask.id, status: 'done', actualMinutes: m })
            setCompleteTask(null)
          }}
        />
      )}
      {quickTask && (
        <TaskQuickDialog
          task={quickTask}
          onClose={() => setQuickTask(null)}
          onEditFull={() => {
            const t = quickTask
            setQuickTask(null)
            setTaskDialog(t)
          }}
        />
      )}
      {taskDialog !== undefined && (
        <TaskFormDialog
          task={taskDialog}
          defaultProjectId={p.id}
          defaultClientId={p.clientId ?? undefined}
          defaultKind={p.kind === 'outsource' ? 'freelance' : p.kind}
          lockProject
          onClose={() => setTaskDialog(undefined)}
        />
      )}
    </>
  )
}
