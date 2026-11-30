import { useDroppable } from '@dnd-kit/core'
import { cn } from '@/lib/utils'
import { COLUMNS } from './dnd'

// 一列 = 一个可放置区。整列都是落点，所以往列内任何位置松手都算，
// 不需要精确对准某张卡片。
export function BoardColumn({
  col,
  count,
  children,
}: {
  col: (typeof COLUMNS)[number]
  count: number
  children: React.ReactNode
}) {
  const { setNodeRef, isOver } = useDroppable({ id: col.key })
  return (
    <div
      ref={setNodeRef}
      id={`col-${col.key}`}
      className={cn(
        // min-h 保证空列也有足够的落点区域，否则空列只有标题那点高度
        'flex min-h-[200px] flex-col rounded-xl p-1.5 transition-colors',
        isOver ? 'bg-brand-100 ring-2 ring-brand-400' : 'bg-ink-100/60',
      )}
    >
      <div className="flex items-center gap-1.5 px-1.5 py-1.5">
        <span className={cn('dot', col.accent)} />
        <span className="text-[11px] font-semibold text-ink-700">{col.label}</span>
        <span className="tabular text-[10px] text-ink-400">{count}</span>
        {isOver && <span className="ml-auto text-[10px] font-medium text-brand-600">松手放到这里</span>}
      </div>
      <div className="flex-1 space-y-1.5">
        {children}
        {count === 0 && (
          <p className={cn('px-2 py-12 text-center text-[11px]', isOver ? 'font-medium text-brand-600' : 'text-ink-400')}>
            {isOver ? '松手放到这里' : '拖拽任务到这里'}
          </p>
        )}
      </div>
    </div>
  )
}
