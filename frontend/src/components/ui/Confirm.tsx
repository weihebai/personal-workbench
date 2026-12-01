import { useSyncExternalStore } from 'react'
import { AlertTriangle } from 'lucide-react'
import { Button } from './Button'
import { Dialog } from './Layout'

export interface ConfirmOptions {
  title: string
  /** 具体说明：删的是哪条、会导致什么 */
  description?: string
  confirmLabel?: string
  cancelLabel?: string
  /** 默认按危险操作渲染红色按钮 */
  danger?: boolean
}

type Pending = { options: ConfirmOptions; resolve: (ok: boolean) => void }

// 模块级单实例：任意位置 await confirmAction() 即可，不依赖组件层级
let pending: Pending | null = null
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
  return pending
}

/** 打开确认框，返回用户是否确认。同一时刻只保留一个，后来的会把先前的按取消处理 */
export function confirmAction(options: ConfirmOptions): Promise<boolean> {
  pending?.resolve(false)
  return new Promise((resolve) => {
    pending = { options, resolve }
    emit()
  })
}

/** 删除类确认的简写：标题统一为「删除X」，默认提示不可恢复 */
export function confirmDelete(what: string, detail?: string) {
  return confirmAction({ title: '删除' + what, description: detail ?? '删除后不可恢复。' })
}

function settle(ok: boolean) {
  const current = pending
  if (!current) return
  pending = null
  emit()
  current.resolve(ok)
}

export function ConfirmHost() {
  const current = useSyncExternalStore(subscribe, snapshot, snapshot)
  if (!current) return null

  const o = current.options
  const danger = o.danger !== false

  return (
    <Dialog
      open
      onClose={() => settle(false)}
      title={o.title}
      width="max-w-sm"
      footer={
        <>
          <Button variant="outline" onClick={() => settle(false)}>
            {o.cancelLabel ?? '取消'}
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={() => settle(true)} autoFocus>
            {o.confirmLabel ?? '删除'}
          </Button>
        </>
      }
    >
      <div className="flex items-start gap-2 text-xs leading-relaxed text-ink-600">
        <AlertTriangle size={14} className={danger ? 'mt-0.5 shrink-0 text-red-500' : 'mt-0.5 shrink-0 text-amber-500'} />
        <span>{o.description ?? '这个操作不可撤销。'}</span>
      </div>
    </Dialog>
  )
}
