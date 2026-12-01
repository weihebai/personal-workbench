import { Copy } from 'lucide-react'
import { toast } from './Toast'

/** 本地路径这类不能直接打开的值：点一下复制到剪贴板 */
export function CopyPathButton({ value, label = '路径' }: { value: string; label?: string }) {
  return (
    <button
      type="button"
      title={'复制' + label + '：' + value}
      aria-label={'复制' + label}
      onClick={async (e) => {
        e.stopPropagation()
        e.preventDefault()
        try {
          await navigator.clipboard.writeText(value)
          toast.success('已复制' + label)
        } catch {
          toast.error('复制失败，请手动选择')
        }
      }}
      className="rounded p-0.5 text-ink-300 transition-colors hover:bg-ink-100 hover:text-ink-600"
    >
      <Copy size={10} />
    </button>
  )
}
