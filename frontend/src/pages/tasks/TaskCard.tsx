import { useMemo } from 'react'
import { useDraggable } from '@dnd-kit/core'
import { Archive, Bell, ClipboardCheck, Clock, FileText, Flame, FolderKanban, GripVertical, MoreHorizontal, Pencil, Trash2, User } from 'lucide-react'
import { type Task } from '@/lib/api'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Layout'
import { cn, dictOf, fmtDateShort, minutesToHours, TASK_BUCKET, TASK_PRIORITY } from '@/lib/utils'
import { MarkdownView } from '@/components/content/MarkdownView'
import { TaskSteps, StepsToggle } from '../TaskSteps'
import { AcceptCriteria } from './AcceptCriteria'
import { ReviewActions } from './ReviewActions'
import { fmtRemind } from './formatters'

export function TaskCard({
  task,
  overlay,
  stepsOpen,
  onToggleSteps,
  onToggle,
  onEdit,
  onArchive,
  onDelete,
  onContextMenu,
  onAccept,
  onReject,
}: {
  task: Task
  /** 拖动时的那份副本：不参与拖拽逻辑，按钮也不可点 */
  overlay?: boolean
  stepsOpen?: boolean
  onToggleSteps?: () => void
  onToggle: () => void
  onEdit: () => void
  onArchive?: () => void
  onDelete: () => void
  onContextMenu?: (e: React.MouseEvent) => void
  /** 待验收卡片的就地验收动作 */
  onAccept?: () => void
  onReject?: (reason: string) => void
}) {
  const ps = dictOf(TASK_PRIORITY, task.priority)
  const bs = dictOf(TASK_BUCKET, task.bucket || 'next')
  const overdue = task.dueState === 'overdue'
  const soon = task.dueState === 'soon'
  const done = task.status === 'done'

  // 整张卡都是拖拽激活区。鼠标靠 5px 位移阈值、触摸靠 180ms 长按来区分
  // 「点击」和「拖动」，所以里面的勾选框和编辑按钮照常可用。
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: task.id,
    disabled: overlay,
  })

  // dnd-kit 的键盘拖拽默认激活键是 Space 和 Enter，
  // 而监听挂在整个卡片上——于是卡片里的「加一步」输入框一敲回车，
  // 事件冒泡上来就被当成「拿起卡片」，整列亮起「松手放到这里」。
  // 这里把来自可编辑元素的按键挡掉，让 Enter 老老实实提交表单。
  const safeListeners = useMemo<typeof listeners>(() => {
    if (!listeners) return undefined
    const original = listeners.onKeyDown
    return {
      ...listeners,
      onKeyDown: (e: React.KeyboardEvent) => {
        const t = e.target as HTMLElement | null
        if (t?.closest('input, textarea, select, [contenteditable="true"]')) return
        original?.(e as never)
      },
    }
  }, [listeners])

  return (
    <div
      ref={overlay ? undefined : setNodeRef}
      {...(overlay ? {} : attributes)}
      {...(overlay ? {} : safeListeners)}
      // 手指的拖拽只允许从手柄发起：dnd-kit 的触摸拖拽要求元素 touch-action:none，
      // 但整张卡都设成 none 的话，手机上就没法上下滚动任务列表了。
      // 所以在捕获阶段拦掉「不是从手柄开始」的触摸，让浏览器照常滚动。
      onTouchStartCapture={(e) => {
        if (overlay) return
        if (!(e.target as HTMLElement).closest('[data-drag-handle]')) e.stopPropagation()
      }}
      onContextMenu={overlay ? undefined : onContextMenu}
      // 双击卡片打开编辑。mouse 拖拽有 5px 阈值，所以双击不会误触拖拽。
      onDoubleClick={overlay ? undefined : onEdit}
      className={cn(
        'group rounded-lg border bg-white p-2.5 shadow-sm transition-all',
        isDragging
          ? 'border-brand-300 opacity-40 ring-2 ring-brand-200'
          : 'border-[var(--border)] hover:border-ink-300',
        !overlay && 'cursor-grab active:cursor-grabbing',
        done && !isDragging && 'opacity-60',
      )}
    >
      <div className="flex items-start gap-1.5">
        <input
          type="checkbox"
          checked={done}
          onChange={onToggle}
          title={task.status === 'review' ? '勾选 = 验收通过，标记完成' : undefined}
          className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-emerald-500"
        />
        <div className="min-w-0 flex-1">
          {task.no && <p className="tabular text-[10px] leading-4 text-ink-400">{task.no}</p>}
          <p
            data-task-title={task.id}
            className={cn('text-xs font-medium leading-snug', done && 'text-ink-400 line-through')}
          >
            {task.title}
          </p>
        </div>
        {/* 手柄：鼠标可以从整张卡拖，手指必须按这里。
            常驻显示，顺带告诉用户「这张卡是可以拖的」。
            touch-none 是 dnd-kit 触摸拖拽的必要条件，只能加在手柄上。 */}
        <button
          type="button"
          data-drag-handle
          title="拖动改变状态"
          aria-label="拖动改变状态"
          className="shrink-0 cursor-grab touch-none rounded p-0.5 text-ink-300 transition-colors hover:bg-ink-100 hover:text-ink-500 active:cursor-grabbing"
        >
          <GripVertical size={12} />
        </button>
        {/* 触屏没有 hover，操作按钮在小屏常驻，宽屏才收起等悬停 */}
        <div className="flex shrink-0 transition-opacity lg:opacity-0 lg:group-hover:opacity-100">
          {done && onArchive && (
            <Button variant="ghost" size="icon" className="h-6 w-6" title="归档任务" onClick={onArchive}>
              <Archive size={11} />
            </Button>
          )}
          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={onEdit}>
            <Pencil size={11} />
          </Button>
          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={onDelete}>
            <Trash2 size={11} className="text-red-400" />
          </Button>
          {!overlay && onContextMenu && (
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              title="更多操作"
              aria-label="更多操作"
              onClick={(e) => {
                // 触屏上的右键替代：在按钮位置弹出同一份菜单
                e.stopPropagation()
                onContextMenu(e)
              }}
            >
              <MoreHorizontal size={11} />
            </Button>
          )}
        </div>
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-1">
        <Badge soft={ps.soft} dot={ps.color}>
          {ps.label}
        </Badge>
        {task.bucket && task.bucket !== 'next' && (
          <Badge soft={bs.soft} dot={bs.color}>
            {bs.label}
          </Badge>
        )}
        {/* 步骤进度徽标点一下就在卡片内展开，不用进编辑弹窗 */}
        {!overlay && onToggleSteps && (
          <StepsToggle task={task} open={!!stepsOpen} onToggle={onToggleSteps} />
        )}
        {/* 说明徽标：描述可能是多行 Markdown，默认收起，点开在卡片内看全文与图片 */}
        {!overlay && onToggleSteps && task.desc && (
          <button
            type="button"
            onClick={onToggleSteps}
            className={cn(
              'flex items-center gap-0.5 rounded px-1 py-0.5 text-[10px] transition-colors',
              stepsOpen ? 'bg-ink-100 font-medium text-ink-600' : 'text-ink-400 hover:bg-ink-100 hover:text-ink-600',
            )}
          >
            <FileText size={9} /> 说明
          </button>
        )}
        {/* 验收标准条数提示：点一下同样在卡片内展开查看全文 */}
        {!overlay && onToggleSteps && task.acceptCriteria && (
          <button
            type="button"
            onClick={onToggleSteps}
            className={cn(
              'flex items-center gap-0.5 rounded px-1 py-0.5 text-[10px] transition-colors',
              task.status === 'review'
                ? 'bg-sky-100 font-medium text-sky-700'
                : 'text-ink-400 hover:bg-ink-100 hover:text-ink-600',
            )}
          >
            <ClipboardCheck size={9} />
            {task.status === 'review' ? '待验收' : '验收'}{' '}
            {task.acceptCriteria.split('\n').filter((s) => s.trim()).length} 条
          </button>
        )}
        {task.projectName && (
          <span data-private>
            <Badge className="border-ink-200 bg-white text-ink-500">
              <FolderKanban size={9} /> {task.projectName}
            </Badge>
          </span>
        )}
        {task.clientName && (
          <span data-private>
            <Badge className="border-ink-200 bg-white text-ink-500">
              <User size={9} /> {task.clientName}
            </Badge>
          </span>
        )}
      </div>

      {/* 待验收卡片的验收标准常驻显示（验收时就在看这一列），其余状态点开步骤时一起看 */}
      {!overlay && task.acceptCriteria && (task.status === 'review' || stepsOpen) && (
        <AcceptCriteria text={task.acceptCriteria} taskId={task.id} />
      )}
      {/* 待验收卡片的就地验收动作：通过 / 打回（打回原因就地填写，可粘贴截图，追加到备注） */}
      {!overlay && task.status === 'review' && onAccept && onReject && (
        <ReviewActions taskId={task.id} onAccept={onAccept} onReject={onReject} />
      )}
      {!overlay && stepsOpen && task.desc && (
        <div className="mt-1.5 rounded-md bg-ink-50/70 px-1.5 py-1">
          <MarkdownView className="text-[11px] leading-relaxed text-ink-600">{task.desc}</MarkdownView>
        </div>
      )}
      {!overlay && stepsOpen && <TaskSteps task={task} />}

      <div className="mt-1.5 flex items-center gap-2.5 text-[10px]">
        {task.dueDate && (
          <span
            className={cn(
              'flex items-center gap-0.5',
              overdue ? 'font-semibold text-red-500' : soon ? 'font-medium text-amber-600' : 'text-ink-400',
            )}
          >
            {overdue || soon ? <Flame size={10} /> : <Clock size={10} />}
            {fmtDateShort(task.dueDate)}
          </span>
        )}
        {task.remindAt && (
          <span className="flex items-center gap-0.5 text-ink-400" title="提醒时间">
            <Bell size={10} />
            {fmtRemind(task.remindAt)}
          </span>
        )}
        {(task.estimateMinutes > 0 || task.actualMinutes > 0) && (
          <span className="text-ink-400">
            {minutesToHours(task.actualMinutes)}/{minutesToHours(task.estimateMinutes)}
          </span>
        )}
        {task.budget > 0 && (
          <span className="tabular ml-auto font-semibold text-emerald-600">¥{task.budget}</span>
        )}
      </div>
    </div>
  )
}
