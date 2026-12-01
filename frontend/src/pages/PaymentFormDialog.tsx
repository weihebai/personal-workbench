import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, errMsg, type Payment, type Project } from '@/lib/api'
import { FormDialog, SchemaFields, useSchemaForm, validateForm, type FieldDef } from '@/components/ui/SchemaForm'
import type { Option } from '@/components/ui/Select'
import { toDateInput, PAYMENT_STATUS } from '@/lib/utils'

const STATUS_OPTS: Option[] = Object.entries(PAYMENT_STATUS).map(([v, d]) => ({
  value: v,
  label: d.label,
  dot: d.color,
}))

const buildFields = (projOpts: Option[], lockProject: boolean): FieldDef[] => [
  {
    key: 'projectId',
    label: '所属项目',
    kind: 'select',
    required: true,
    requiredMessage: '请选择项目',
    options: projOpts,
    disabled: lockProject,
    span: 2,
  },
  { key: 'title', label: '款项名称', kind: 'text', hint: '验收结款 / 首款 / 中介结款' },
  {
    key: 'amount',
    label: '金额',
    kind: 'text',
    required: true,
    requiredMessage: '请填写金额',
    inputMode: 'decimal',
    placeholder: '0.00',
  },
  { key: 'confirmDate', label: '确认收货日', kind: 'date', hint: '客户/中介点头那天' },
  { key: 'planDate', label: '约定收款日', kind: 'date', hint: '可留空，按确认收货后账期算' },
  { key: 'status', label: '状态', kind: 'select', options: STATUS_OPTS },
  { key: 'paidDate', label: '实际到账日', kind: 'date' },
  { key: 'note', label: '备注', kind: 'textarea', rows: 2, span: 2, placeholder: '支付方式、发票等' },
]

export function PaymentFormDialog({
  payment,
  defaultProjectId,
  defaultTitle,
  defaultAmount,
  defaultConfirmDate,
  defaultStatus,
  defaultPaidDate,
  confirmDelivery,
  hintText,
  onClose,
}: {
  payment: Payment | null
  defaultProjectId?: number
  defaultTitle?: string
  defaultAmount?: number
  defaultConfirmDate?: string
  defaultStatus?: 'pending' | 'received'
  defaultPaidDate?: string
  /** 确认收货的快捷路径：保存后把项目状态一并切成「已交付」 */
  confirmDelivery?: boolean
  hintText?: string
  onClose: () => void
}) {
  const qc = useQueryClient()
  const isEdit = !!payment

  const { data: projects } = useQuery({
    queryKey: ['projects-lite'],
    queryFn: async () => (await api.get<{ items: Project[] }>('/projects', { params: { size: 200 } })).data.items,
  })

  const projOpts: Option[] = [
    { value: '', label: '选择项目' },
    ...(projects ?? []).map((p) => ({ value: String(p.id), label: p.name })),
  ]
  const fields = buildFields(projOpts, !!defaultProjectId)

  const form = useSchemaForm({
    projectId: String(payment?.projectId ?? defaultProjectId ?? ''),
    title: payment?.title ?? defaultTitle ?? '',
    amount: payment?.amount ? String(payment.amount) : defaultAmount ? String(defaultAmount) : '',
    status: payment?.status ?? defaultStatus ?? 'pending',
    confirmDate: toDateInput(payment?.confirmDate ?? defaultConfirmDate ?? null),
    planDate: toDateInput(payment?.planDate),
    paidDate: toDateInput(payment?.paidDate ?? defaultPaidDate ?? null),
    note: payment?.note ?? '',
  })

  const save = useMutation({
    mutationFn: async () => {
      const v = form.values
      const payload = {
        projectId: Number(v.projectId),
        title: v.title,
        amount: Number(v.amount) || 0,
        status: v.status,
        confirmDate: v.confirmDate,
        planDate: v.planDate,
        paidDate: v.paidDate,
        note: v.note,
      }
      if (isEdit) return (await api.put(`/payments/${payment!.id}`, payload)).data
      return (await api.post('/payments', payload)).data
    },
    onSuccess: async () => {
      // 「确认收货」快捷路径：收款记上的同时，项目推进到已交付。
      // 已结款/已暂停等状态不倒退，只有还挂着「进行中/洽谈中」才推。
      if (confirmDelivery && form.values.projectId) {
        const pid = Number(form.values.projectId)
        const detail = await api.get<{ project: Project }>(`/projects/${pid}`)
        if (['active', 'negotiating'].includes(detail.data.project.status)) {
          await api.put(`/projects/${pid}`, { status: 'delivered' })
        }
      }
      qc.invalidateQueries({ queryKey: ['payments'] })
      qc.invalidateQueries({ queryKey: ['projects'] })
      qc.invalidateQueries({ queryKey: ['project'] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
      qc.invalidateQueries({ queryKey: ['dashboard-badges'] })
      onClose()
    },
    onError: (e) => form.setError(errMsg(e)),
  })

  return (
    <FormDialog
      title={isEdit ? '编辑收款' : '添加收款'}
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
      {hintText && (
        <div className="rounded-md border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[11px] leading-relaxed text-sky-700">
          {hintText}
        </div>
      )}
      <SchemaFields fields={fields} values={form.values} set={form.set} setValue={form.setValue} />
    </FormDialog>
  )
}
