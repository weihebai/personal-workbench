import { Trash2 } from 'lucide-react'
import type { Task } from '@/lib/api'
import { Badge } from '@/components/ui/Layout'
import { cn, dictOf, TASK_STATUS, fmtDate } from '@/lib/utils'

// 任务行：点标题编辑，点徽章推进状态，悬停出现删除
export function TaskRow({
  task,
  onEdit,
  onAdvance,
  onDelete,
}: {
  task: Task
  onEdit: () => void
  onAdvance: () => void
  onDelete: () => void
}) {
  const ts = dictOf(TASK_STATUS, task.status)
  return (
    <div className="group flex items-center gap-2 rounded-md px-1.5 py-1.5 hover:bg-ink-50">
      <button type="button" onClick={onEdit} className="flex min-w-0 flex-1 items-start gap-2 text-left">
        <span className={cn('dot mt-1', ts.color)} />
        <span
          className={cn(
            'line-clamp-2 text-xs sm:line-clamp-1',
            task.status === 'done' && 'text-ink-400 line-through',
          )}
        >
          {task.title}
        </span>
        {task.dueDate && <span className="shrink-0 text-[10px] text-ink-400">{fmtDate(task.dueDate)}</span>}
      </button>
      <button type="button" title="点一下切换：待办 → 进行中 → 已完成" onClick={onAdvance} className="shrink-0">
        <Badge soft={ts.soft}>{ts.label}</Badge>
      </button>
      <button
        type="button"
        title="删除任务"
        onClick={onDelete}
        className="shrink-0 opacity-0 transition-opacity group-hover:opacity-100"
      >
        <Trash2 size={12} className="text-ink-300 hover:text-red-500" />
      </button>
    </div>
  )
}
