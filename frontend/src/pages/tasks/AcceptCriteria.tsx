import { useState } from 'react'
import { ClipboardCheck } from 'lucide-react'
import { cn } from '@/lib/utils'

// 验收标准块：一行一条，每条一个勾选框。待验收时人工对着这里逐条实测打勾。
export function AcceptCriteria({ text, taskId }: { text: string; taskId: number }) {
  const lines = text
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
  const storageKey = `wb_accept_${taskId}`
  // 按标准原文存勾选状态：标准被改写后旧勾选自然失效，不会错记到新条目上
  const [checked, setChecked] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(storageKey)
      return new Set<string>(raw ? JSON.parse(raw) : [])
    } catch {
      return new Set()
    }
  })

  const toggle = (line: string) =>
    setChecked((prev) => {
      const next = new Set(prev)
      if (next.has(line)) next.delete(line)
      else next.add(line)
      localStorage.setItem(storageKey, JSON.stringify([...next]))
      return next
    })

  if (!lines.length) return null
  return (
    <div className="mt-1.5 rounded-md border border-sky-200 bg-sky-50/60 px-2 py-1.5">
      <p className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-sky-700">
        <ClipboardCheck size={11} /> 验收标准
        <span className="tabular text-[10px] font-normal text-sky-500">
          {lines.filter((l) => checked.has(l)).length}/{lines.length}
        </span>
        <span className="ml-auto text-[10px] font-normal text-sky-500">逐条实测通过后打勾</span>
      </p>
      <ul className="space-y-1">
        {lines.map((l, i) => (
          <li key={i}>
            <label
              className="flex cursor-pointer items-start gap-1.5 text-xs leading-relaxed text-sky-900"
              onPointerDown={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
            >
              <input
                type="checkbox"
                checked={checked.has(l)}
                onChange={() => toggle(l)}
                className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-sky-600"
              />
              <span className={cn('min-w-0 break-words', checked.has(l) && 'text-sky-900/50 line-through')}>
                {l}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  )
}
