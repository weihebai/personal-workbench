import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, errMsg, type Project, type Reminder } from '@/lib/api'
import { FormDialog, SchemaFields, useSchemaForm, validateForm, type FieldDef } from '@/components/ui/SchemaForm'
import type { Option } from '@/components/ui/Select'
import { toDateInput, REMINDER_CATEGORY } from '@/lib/utils'

const CAT_OPTS: Option[] = Object.entries(REMINDER_CATEGORY).map(([v, d]) => ({
  value: v,
  label: d.label,
  dot: d.color,
}))

/** 证书和域名才需要填签发机构，其余类型这一栏不出现 */
const isCertLike = (v: string) => v === 'certificate' || v === 'domain'

const buildFields = (projOpts: Option[]): FieldDef[] => [
  { key: 'title', label: '提醒名称', kind: 'text', required: true, requiredMessage: '提醒名称必填', placeholder: '如：客户A 官网 SSL 证书', autoFocus: true, span: 2 },
  { key: 'category', label: '类型', kind: 'select', options: CAT_OPTS },
  { key: 'projectId', label: '关联项目', kind: 'select', options: projOpts },
  {
    key: 'target',
    label: (values) => (values.category === 'domain' ? '域名' : '目标 / 主机'),
    kind: 'text',
    placeholder: (values) => (values.category === 'certificate' ? 'client-a.com' : '目标地址或说明'),
    span: 2,
  },
  { key: 'expireAt', label: '到期日期', kind: 'date', required: true, requiredMessage: '请选择到期日期' },
  { key: 'remindDays', label: '提前提醒（天）', kind: 'text', inputMode: 'numeric' },
  {
    key: 'issuer',
    label: '签发机构',
    kind: 'text',
    placeholder: "Let's Encrypt / 阿里云 / 腾讯云",
    span: 2,
    hidden: (values) => !isCertLike(values.category),
  },
  { key: 'autoRenew', label: '已配置自动续期（仅作记录）', kind: 'checkbox' },
  { key: 'note', label: '备注', kind: 'textarea', rows: 2, span: 2, placeholder: '续费账号、操作步骤等' },
]

export function ReminderFormDialog({ reminder, onClose }: { reminder: Reminder | null; onClose: () => void }) {
  const qc = useQueryClient()
  const isEdit = !!reminder

  const { data: projects } = useQuery({
    queryKey: ['projects-lite'],
    queryFn: async () => (await api.get<{ items: Project[] }>('/projects', { params: { size: 200 } })).data.items,
  })

  const projOpts: Option[] = [
    { value: '', label: '不关联项目' },
    ...(projects ?? []).map((p) => ({ value: String(p.id), label: p.name })),
  ]
  const fields = buildFields(projOpts)

  const form = useSchemaForm({
    title: reminder?.title ?? '',
    category: reminder?.category ?? 'certificate',
    projectId: reminder?.projectId ? String(reminder.projectId) : '',
    target: reminder?.target ?? '',
    expireAt: toDateInput(reminder?.expireAt),
    remindDays: String(reminder?.remindDays ?? 15),
    issuer: reminder?.issuer ?? '',
    autoRenew: reminder?.autoRenew ? '1' : '0',
    note: reminder?.note ?? '',
  })

  const save = useMutation({
    mutationFn: async () => {
      const v = form.values
      const payload = {
        title: v.title,
        category: v.category,
        projectId: v.projectId ? Number(v.projectId) : null,
        target: v.target,
        expireAt: v.expireAt,
        remindDays: Number(v.remindDays) || 7,
        issuer: v.issuer,
        autoRenew: v.autoRenew === '1',
        note: v.note,
      }
      if (isEdit) return (await api.put(`/reminders/${reminder!.id}`, payload)).data
      return (await api.post('/reminders', payload)).data
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['reminders'] })
      qc.invalidateQueries({ queryKey: ['project'] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
      qc.invalidateQueries({ queryKey: ['dashboard-badges'] })
      onClose()
    },
    onError: (e) => form.setError(errMsg(e)),
  })

  return (
    <FormDialog
      title={isEdit ? '编辑提醒' : '新建到期提醒'}
      description="客户服务器上的证书、域名、账单，到期前提醒你"
      pending={save.isPending}
      error={form.error}
      onClose={onClose}
      onSubmit={() => {
        const msg = validateForm(fields, form.values)
        if (msg) return form.setError(msg)
        form.setError('')
        save.mutate()
      }}
    >
      <SchemaFields fields={fields} values={form.values} set={form.set} setValue={form.setValue} />
    </FormDialog>
  )
}
