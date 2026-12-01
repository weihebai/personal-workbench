import { useSyncExternalStore } from 'react'
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import { cn } from '@/lib/utils'

export type ToastTone = 'success' | 'error' | 'info'

export interface ToastItem {
  id: number
  tone: ToastTone
  text: string
}

// 模块级队列：任意位置（含非组件代码，如 QueryClient 的全局回调）都能直接调用 toast.error
let items: ToastItem[] = []
let seq = 0
const listeners = new Set<() => void>()

function emit() {
  for (const fn of listeners) fn()
}

function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

function snapshot() {
  return items
}

export function dismissToast(id: number) {
  items = items.filter((item) => item.id !== id)
  emit()
}

// 错误停留更久，其余 3.5 秒；同时最多叠 4 条，再多顶掉最早的
export function pushToast(tone: ToastTone, text: string) {
  if (!text) return 0
  const id = ++seq
  items = [...items, { id, tone, text }].slice(-4)
  emit()
  window.setTimeout(() => dismissToast(id), tone === 'error' ? 6000 : 3500)
  return id
}

export const toast = {
  success: (text: string) => pushToast('success', text),
  error: (text: string) => pushToast('error', text),
  info: (text: string) => pushToast('info', text),
}

const TONE_STYLE: Record<ToastTone, { icon: React.ReactNode; tone: string }> = {
  success: { icon: <CheckCircle2 size={14} />, tone: 'text-emerald-600' },
  error: { icon: <AlertCircle size={14} />, tone: 'text-red-600' },
  info: { icon: <Info size={14} />, tone: 'text-sky-600' },
}

export function Toaster() {
  const list = useSyncExternalStore(subscribe, snapshot, snapshot)

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2 px-3 sm:items-end sm:pr-4"
    >
      {list.map((item) => {
        const style = TONE_STYLE[item.tone]
        return (
          <div
            key={item.id}
            className={cn(
              'animate-in pointer-events-auto flex w-full max-w-sm items-start gap-2 rounded-lg border border-[var(--border)] bg-white px-3 py-2 shadow-lg',
              style.tone,
            )}
          >
            <span className="mt-0.5 shrink-0">{style.icon}</span>
            <span className="min-w-0 flex-1 break-words text-xs leading-relaxed text-ink-700">{item.text}</span>
            <button
              onClick={() => dismissToast(item.id)}
              className="shrink-0 text-ink-300 transition-colors hover:text-ink-500"
              aria-label="关闭提示"
            >
              <X size={12} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
