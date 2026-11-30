import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Check, Loader2, Undo2, X } from 'lucide-react'
import { api, errMsg, type Attachment } from '@/lib/api'
import { Button } from '@/components/ui/Button'
import { Textarea } from '@/components/ui/Input'

// 待验收卡片的就地操作：通过 / 打回。打回在卡片内展开输入框，不用进编辑弹窗；
// 支持 Ctrl+V 粘贴截图——问题经常一张图才能说清，截图随打回原因一起挂到任务的图片区。
export function ReviewActions({
  taskId,
  onAccept,
  onReject,
}: {
  taskId: number
  onAccept: () => void
  onReject: (reason: string) => void
}) {
  const qc = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [reason, setReason] = useState('')
  const [imgs, setImgs] = useState<Attachment[]>([])
  const [pending, setPending] = useState(0)
  const [err, setErr] = useState('')

  const uploadImgs = async (files: File[]) => {
    const images = files.filter((f) => f.type.startsWith('image/'))
    if (!images.length) return
    setErr('')
    setPending((n) => n + images.length)
    for (const f of images) {
      const fd = new FormData()
      fd.append('file', f)
      fd.append('taskId', String(taskId))
      try {
        const a = (await api.post<Attachment>('/attachments', fd)).data
        setImgs((prev) => [...prev, a])
        qc.invalidateQueries({ queryKey: ['attachments'] })
      } catch (e) {
        setErr(errMsg(e, '截图上传失败'))
      } finally {
        setPending((n) => n - 1)
      }
    }
  }

  const removeImg = async (id: number) => {
    setImgs((prev) => prev.filter((x) => x.id !== id))
    await api.delete(`/attachments/${id}`)
    qc.invalidateQueries({ queryKey: ['attachments'] })
  }

  if (editing) {
    const confirmReject = () => {
      const suffix = imgs.length ? `（附截图 ${imgs.length} 张，见图片区）` : ''
      onReject(reason.trim() + suffix)
      setEditing(false)
      setReason('')
      setImgs([])
    }
    return (
      <div className="mt-1.5 rounded-md border border-amber-200 bg-amber-50/60 p-2">
        <Textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          onPaste={(e) => {
            const files = Array.from(e.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/'))
            if (files.length) {
              e.preventDefault()
              uploadImgs(files)
            }
          }}
          rows={2}
          autoFocus
          placeholder="哪条标准不过、现象是什么；截图可直接 Ctrl+V 粘进来"
        />
        {imgs.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {imgs.map((a) => (
              <div key={a.id} className="group relative">
                <a href={a.url} target="_blank" rel="noreferrer">
                  <img
                    src={a.url}
                    alt={a.name}
                    className="h-10 w-10 rounded border border-[var(--border)] object-cover"
                  />
                </a>
                <button
                  type="button"
                  onClick={() => removeImg(a.id)}
                  aria-label="移除截图"
                  className="absolute -right-1 -top-1 rounded-full bg-ink-900/80 p-0.5 text-white opacity-0 transition-opacity hover:bg-red-600 group-hover:opacity-100"
                >
                  <X size={8} />
                </button>
              </div>
            ))}
            {pending > 0 && (
              <span className="flex h-10 items-center gap-1 text-[10px] text-ink-400">
                <Loader2 size={11} className="animate-spin" /> 上传中
              </span>
            )}
          </div>
        )}
        {err && <p className="mt-1 text-[11px] text-red-600">{err}</p>}
        <div className="mt-1.5 flex justify-end gap-1.5">
          <Button size="sm" variant="ghost" onClick={() => { setEditing(false); setReason(''); setErr('') }}>
            取消
          </Button>
          <Button
            size="sm"
            variant="danger"
            disabled={!reason.trim() || pending > 0}
            onClick={confirmReject}
          >
            {pending > 0 ? <Loader2 size={12} className="animate-spin" /> : null}
            确认打回{imgs.length ? `（含 ${imgs.length} 张截图）` : ''}
          </Button>
        </div>
      </div>
    )
  }
  return (
    <div className="mt-1.5 flex gap-1.5">
      <Button size="sm" onClick={onAccept}>
        <Check size={12} /> 验收通过
      </Button>
      <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
        <Undo2 size={12} /> 打回
      </Button>
    </div>
  )
}
