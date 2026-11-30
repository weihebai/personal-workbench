import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ListChecks, Images } from 'lucide-react'
import { api, errMsg, type Attachment, type Project, type Task } from '@/lib/api'
import { Button } from '@/components/ui/Button'
import { Field, Input, Textarea } from '@/components/ui/Input'
import { Select, type Option } from '@/components/ui/Select'
import { DatePicker } from '@/components/ui/DatePicker'
import { TASK_BUCKET, TASK_PRIORITY, TASK_STATUS } from '@/lib/utils'
import { Dialog } from '@/components/ui/Layout'
import { toDateInput } from '@/lib/utils'
import { SubtaskList } from './SubtaskList'
import { AttachmentGallery } from './AttachmentGallery'

// datetime-local 需要 YYYY-MM-DDTHH:mm（本地时间）
function toDateTimeInput(v?: string | null) {
  if (!v) return ''
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return ''
  const p = (x: number) => String(x).padStart(2, '0')
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes())
}

export function TaskFormDialog({
  task,
  defaultProjectId,
  defaultClientId,
  defaultKind,
  lockProject,
  onClose,
}: {
  task: Task | null
  defaultProjectId?: number
  defaultClientId?: number
  defaultKind?: string
  // 从项目页进来时，归属/项目/客户已经确定，不再让用户选
  lockProject?: boolean
  onClose: () => void
}) {
  const qc = useQueryClient()
  const isEdit = !!task
  const [form, setForm] = useState({
    title: task?.title ?? '',
    desc: task?.desc ?? '',
    acceptCriteria: task?.acceptCriteria ?? '',
    projectId: task?.projectId ? String(task.projectId) : defaultProjectId ? String(defaultProjectId) : '',
    clientId: task?.clientId ? String(task.clientId) : defaultClientId ? String(defaultClientId) : '',
    status: task?.status ?? 'todo',
    priority: task?.priority ?? 'normal',
    kind: task?.kind ?? defaultKind ?? 'freelance',
    bucket: task?.bucket ?? 'next',
    waitingFor: task?.waitingFor ?? '',
    followUpAt: toDateInput(task?.followUpAt),
    dueDate: toDateInput(task?.dueDate),
    remindAt: toDateTimeInput(task?.remindAt),
    remindDays: String(task?.remindDays ?? 1),
    estimateMinutes: task?.estimateMinutes ? String(task.estimateMinutes) : '',
    actualMinutes: task?.actualMinutes ? String(task.actualMinutes) : '',
    budget: task?.budget ? String(task.budget) : '',
    note: task?.note ?? '',
  })
  const [err, setErr] = useState('')
  // 新建时只留必用字段，其余收进「更多选项」；编辑时展开完整表单
  const quickMode = !isEdit
  const [showMore, setShowMore] = useState(false)
  const descRef = useRef<HTMLTextAreaElement>(null)
  // 新建任务还没有 id，图片先暂存，建完再上传并把地址插进描述
  const [pendingImgs, setPendingImgs] = useState<File[]>([])
  const [activeUploads, setActiveUploads] = useState(0)
  const uploading = activeUploads > 0
  const createdTaskId = useRef<number | null>(null)
  const uploadedImages = useRef(new Map<File, Attachment>())

  const insertIntoDesc = (text: string) => {
    const el = descRef.current
    if (!el) {
      setForm((f) => ({ ...f, desc: (f.desc ? f.desc + '\n' : '') + text }))
      return
    }
    const start = el.selectionStart ?? el.value.length
    const end = el.selectionEnd ?? el.value.length
    setForm((f) => ({ ...f, desc: f.desc.slice(0, start) + text + f.desc.slice(end) }))
    requestAnimationFrame(() => {
      el.focus()
      const pos = start + text.length
      el.setSelectionRange(pos, pos)
    })
  }

  // 描述里粘贴截图：上传为任务附件，再把 Markdown 图片语法插到光标处
  const pasteImages = async (files: File[]) => {
    const imgs = files.filter((f) => f.type.startsWith('image/'))
    if (!imgs.length) return
    if (!isEdit) {
      setPendingImgs((prev) => [...prev, ...imgs])
      return
    }
    setActiveUploads((count) => count + 1)
    setErr('')
    try {
      for (const f of imgs) {
        const fd = new FormData()
        fd.append('file', f)
        fd.append('taskId', String(task!.id))
        const a = (await api.post<Attachment>('/attachments', fd)).data
        insertIntoDesc(`![${a.name.replace(/[[\]]/g, '') || '图片'}](${a.url})\n`)
      }
      qc.invalidateQueries({ queryKey: ['attachments'] })
    } catch (e) {
      setErr(errMsg(e, '图片上传失败'))
    } finally {
      setActiveUploads((count) => count - 1)
    }
  }

  const { data: projects } = useQuery({
    queryKey: ['projects-lite'],
    queryFn: async () => (await api.get<{ items: Project[] }>('/projects', { params: { size: 200 } })).data.items,
  })
  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        ...form,
        projectId: form.projectId ? Number(form.projectId) : null,
        clientId: form.clientId ? Number(form.clientId) : null,
        remindDays: Number(form.remindDays) || 0,
        estimateMinutes: Number(form.estimateMinutes) || 0,
        actualMinutes: Number(form.actualMinutes) || 0,
        budget: Number(form.budget) || 0,
      }
      if (isEdit) return (await api.put(`/tasks/${task!.id}`, payload)).data
      if (createdTaskId.current === null) {
        const created = (await api.post<Task>('/tasks', payload)).data
        createdTaskId.current = created.id
        qc.invalidateQueries({ queryKey: ['tasks'] })
      }
      const taskId = createdTaskId.current
      // 新建时暂存的图片：任务建好后补传，并把图片语法追加到描述末尾
      if (pendingImgs.length > 0) {
        let desc = payload.desc ?? ''
        for (const f of pendingImgs) {
          const fd = new FormData()
          fd.append('file', f)
          fd.append('taskId', String(taskId))
          let a = uploadedImages.current.get(f)
          if (!a) {
            a = (await api.post<Attachment>('/attachments', fd)).data
            uploadedImages.current.set(f, a)
          }
          desc += `${desc ? '\n' : ''}![${a.name.replace(/[[\]]/g, '') || '图片'}](${a.url})`
        }
        await api.put(`/tasks/${taskId}`, { ...payload, desc })
      }
      else await api.put(`/tasks/${taskId}`, payload)
      qc.invalidateQueries({ queryKey: ['attachments'] })
      return { id: taskId }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tasks'] })
      qc.invalidateQueries({ queryKey: ['project'] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
      qc.invalidateQueries({ queryKey: ['dashboard-badges'] })
      onClose()
    },
    onError: (e) => setErr(errMsg(e)),
  })

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<any>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }))
  const setV = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }))

  const kindOpts: Option[] = [
    { value: 'company', label: '公司任务' },
    { value: 'freelance', label: '私活任务' },
    { value: 'personal', label: '个人项目' },
    { value: 'life', label: '生活' },
  ]
  const priorityOpts: Option[] = Object.entries(TASK_PRIORITY).map(([v, d]) => ({
    value: v,
    label: d.label,
    dot: d.color,
  }))
  const statusOpts: Option[] = Object.entries(TASK_STATUS).map(([v, d]) => ({
    value: v,
    label: d.label,
    dot: d.color,
  }))
  const bucketOpts: Option[] = Object.entries(TASK_BUCKET).map(([v, d]) => ({
    value: v,
    label: d.label,
    dot: d.color,
  }))
  const projOpts: Option[] = [
    { value: '', label: '不关联项目' },
    ...(projects ?? []).map((p) => ({ value: String(p.id), label: p.name })),
  ]

  return (
    <Dialog
      open
      onClose={onClose}
      title={isEdit ? '编辑任务' : '新建任务'}
      width="max-w-xl"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose}>
            取消
          </Button>
          <Button
            size="sm"
            loading={save.isPending}
            disabled={uploading}
            onClick={() => {
              if (!form.title.trim()) return setErr('任务标题必填')
              setErr('')
              save.mutate()
            }}
          >
            保存
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="任务标题" required>
          <Input value={form.title} onChange={set('title')} placeholder="如：为客户制作企业官网首页" autoFocus />
        </Field>
        <div className="grid grid-cols-2 gap-x-3 gap-y-3">
          {!lockProject && (
            <Field label="归属">
              <Select value={form.kind} onChange={setV('kind')} options={kindOpts} />
            </Field>
          )}
          <Field label="优先级">
            <Select value={form.priority} onChange={setV('priority')} options={priorityOpts} />
          </Field>
          <Field label="归类" hint="收集箱先记下，理顺后再进「下一步」">
            <Select value={form.bucket} onChange={setV('bucket')} options={bucketOpts} />
          </Field>
          {!lockProject && (
            <Field label="所属项目">
              <Select
                value={form.projectId}
                onChange={(v) => {
                  // 选了项目就默认带上项目绑定的客户，不再单独让用户选
                  const proj = (projects ?? []).find((p) => String(p.id) === v)
                  setForm((f) => ({
                    ...f,
                    projectId: v,
                    clientId: proj?.clientId ? String(proj.clientId) : '',
                  }))
                }}
                options={projOpts}
              />
            </Field>
          )}
          {isEdit && (
            <Field label="状态">
              <Select value={form.status} onChange={setV('status')} options={statusOpts} />
            </Field>
          )}
          <Field label="截止日期">
            <DatePicker value={form.dueDate} onChange={setV('dueDate')} />
          </Field>
          {form.kind === 'life' && (
            <Field label="提醒时间" hint="到点发邮件提醒，需在设置里开启邮件通知">
              <Input type="datetime-local" value={form.remindAt} onChange={set('remindAt')} />
            </Field>
          )}
          {(!quickMode || showMore) && (
            <>
              {form.dueDate && (
                <Field label="提前提醒（天）">
                  <Input value={form.remindDays} onChange={set('remindDays')} inputMode="numeric" />
                </Field>
              )}
              <Field label="预计工时" hint="分钟，60 = 1 小时；完成时会对照着记录实际用了多久">
                <Input value={form.estimateMinutes} onChange={set('estimateMinutes')} inputMode="numeric" />
              </Field>
              <Field label="等待谁" hint="仅「等待中」用：等客户确认、等中介结款">
                <Input value={form.waitingFor} onChange={set('waitingFor')} placeholder="客户 / 中介 / 同事" />
              </Field>
              <Field label="跟进日期" hint="到这天在「每周回顾」里提醒自己催一下">
                <DatePicker value={form.followUpAt} onChange={setV('followUpAt')} />
              </Field>
            </>
          )}
        </div>
        {quickMode && (
          <button
            type="button"
            onClick={() => setShowMore((v) => !v)}
            className="text-[11px] text-ink-400 underline decoration-dotted hover:text-ink-600"
          >
            {showMore ? '收起更多选项' : '更多选项：提前提醒、工时、描述、验收标准、处理记录'}
          </button>
        )}
        {(!quickMode || showMore) && (
          <>
        <Field label="描述" hint="任务要做什么；AI 执行时会读这段，可直接粘贴截图">
          <Textarea
            ref={descRef}
            value={form.desc}
            onChange={set('desc')}
            rows={3}
            onPaste={(e) => {
              const files = Array.from(e.clipboardData?.files ?? [])
              if (files.some((f) => f.type.startsWith('image/'))) {
                e.preventDefault()
                void pasteImages(files)
              }
            }}
          />
          {uploading && <p className="text-[10px] text-ink-400">图片上传中…</p>}
          {!isEdit && pendingImgs.length > 0 && (
            <p className="text-[10px] text-amber-600">已暂存 {pendingImgs.length} 张图片，保存任务后自动插入描述</p>
          )}
        </Field>
        <Field
          label="验收标准"
          hint="一行一条；AI 完成的任务会先进入「待验收」，对着这里逐条实测后再标记完成"
        >
          <Textarea
            value={form.acceptCriteria}
            onChange={set('acceptCriteria')}
            rows={2}
            placeholder={'如：\n页面 /login 可正常登录并跳转\n接口返回 200 且无控制台报错'}
          />
        </Field>
        {/* 处理记录：AI 交付说明、自检结论、打回原因都会追加到这里，和「描述」不是一回事 */}
        <Field label="处理记录" hint="AI 自检结论、打回原因会自动追加；描述写要做什么，这里留过程">
          <Textarea value={form.note} onChange={set('note')} rows={2} />
        </Field>
          </>
        )}

        {/* 步骤清单：新建时没有任务 id，存完才能挂步骤，所以只在编辑时出现 */}
        {isEdit && (
          <div className="rounded-lg border border-[var(--border)] p-2.5">
            <div className="mb-1.5 flex items-center gap-1.5">
              <ListChecks size={13} className="text-ink-400" />
              <span className="text-xs font-medium text-ink-700">步骤</span>
              <span className="text-[10px] text-ink-400">一条任务内的分步动作</span>
            </div>
            <SubtaskList taskId={task!.id} />
          </div>
        )}

        {/* 图片：同样依赖任务 id */}
        {isEdit && (
          <div className="rounded-lg border border-[var(--border)] p-2.5">
            <div className="mb-1.5 flex items-center gap-1.5">
              <Images size={13} className="text-ink-400" />
              <span className="text-xs font-medium text-ink-700">图片</span>
              <span className="text-[10px] text-ink-400">截图、参考图</span>
            </div>
            <AttachmentGallery taskId={task!.id} enablePaste />
          </div>
        )}
        {err && (
          <div className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-600">{err}</div>
        )}
      </div>
    </Dialog>
  )
}
