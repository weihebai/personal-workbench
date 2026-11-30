import { type KeyboardCoordinateGetter } from '@dnd-kit/core'
import { type Task } from '@/lib/api'

export const COLUMNS: { key: Task['status']; label: string; accent: string }[] = [
  { key: 'todo', label: '待办', accent: 'bg-ink-400' },
  { key: 'doing', label: '进行中', accent: 'bg-brand-500' },
  // AI 完成的工作先到这里，人工对着验收标准实测通过才进「已完成」；
  // 人自己做的任务直接拖进「已完成」，不走验收。
  { key: 'review', label: '待验收', accent: 'bg-sky-500' },
  { key: 'done', label: '已完成', accent: 'bg-emerald-500' },
]

const COLUMN_LABEL = Object.fromEntries(COLUMNS.map((c) => [c.key, c.label])) as Record<string, string>

// 键盘拖拽默认每次只挪 25px，跨一列要按二十几下，等于没用。
// 这里改成「左右（或上下）方向键直接跳到相邻列」，三次按键就能从待办拖到已完成。
export const jumpToColumn: KeyboardCoordinateGetter = (event, { context: { collisionRect }, currentCoordinates }) => {
  if (!collisionRect) return undefined
  const colRects = COLUMNS.map((c) => document.getElementById(`col-${c.key}`)?.getBoundingClientRect()).filter(
    (r): r is DOMRect => !!r,
  )
  if (colRects.length < 2) return undefined

  // 桌面端三列并排（左右键），手机端纵向堆叠（上下键），按实际布局决定用哪组键
  const horizontal = colRects[1].left > colRects[0].left + 10
  const next = horizontal ? 'ArrowRight' : 'ArrowDown'
  const prev = horizontal ? 'ArrowLeft' : 'ArrowUp'
  const dir = event.code === next ? 1 : event.code === prev ? -1 : 0
  if (!dir) return undefined

  const centerX = collisionRect.left + collisionRect.width / 2
  const centerY = collisionRect.top + collisionRect.height / 2
  const cur = colRects.findIndex((r) =>
    horizontal ? centerX >= r.left && centerX <= r.right : centerY >= r.top && centerY <= r.bottom,
  )
  if (cur < 0) return undefined
  const target = colRects[cur + dir]
  if (!target) return undefined // 已经在首尾列，不越界

  // 只移动换列所需的那个轴，另一个轴保持不动，避免卡片在屏幕上乱跳
  if (horizontal) {
    return { x: currentCoordinates.x + (target.left + target.width / 2 - centerX), y: currentCoordinates.y }
  }
  return { x: currentCoordinates.x, y: currentCoordinates.y + (target.top + target.height / 2 - centerY) }
}

// 键盘拖拽时给屏幕阅读器的播报，让「拿起/移动/放下」有反馈
export const ANNOUNCEMENTS = {
  onDragStart({ active }: { active: { id: string | number } }) {
    const el = document.querySelector(`[data-task-title="${active.id}"]`)
    return `已拿起任务${el?.textContent ?? ''}，用方向键移动到目标列，按空格放下`
  },
  onDragOver({ over }: { over: { id: string | number } | null }) {
    return over ? `移动到${COLUMN_LABEL[String(over.id)] ?? '未知列'}` : '不在任何列上'
  },
  onDragEnd({ over }: { over: { id: string | number } | null }) {
    return over ? `已放到${COLUMN_LABEL[String(over.id)]}` : '已取消'
  },
  onDragCancel() {
    return '已取消拖拽'
  },
}
