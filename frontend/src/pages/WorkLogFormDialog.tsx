import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Clock } from 'lucide-react'
import { api, errMsg, type WorkLog } from '@/lib/api'
import { FormDialog, SchemaFields, useSchemaForm, validateForm, type FieldDef } from '@/components/ui/SchemaForm'
import { money, toDateInput } from '@/lib/utils'

const FIELDS: FieldDef[] = [
  { key: 'workDate', label: '日期', kind: 'date', required: true, requiredMessage: '日期必填' },
  {
    key: 'hours',
    label: '工时',
    kind: 'text',
    required: true,
    requiredMessage: '工时必须大于 0',
    hint: '小时，支持小数，如 1.5',
    inputMode: 'decimal',
    placeholder: '0',
    autoFocus: true,
    validate: (v) => (Number(v) > 0 ? '' : '工时必须大于 0'),
  },
  {
    key: 'content',
    label: '工作内容',
    kind: 'textarea',
    required: true,
    requiredMessage: '工作内容必填',
    hint: '这次做了什么，之后对账和复盘都靠它',
    rows: 3,
    span: 2,
    placeholder: '如：首页改版、对接支付回调、修列表分页问题',
  },
]

export function WorkLogFormDialog({
  projectId,
  log,
  hourlyRate,
  onClose,
}: {
  projectId: number
  log: WorkLog | null
  hourlyRate: number
  onClose: () => void
}) {
  const qc = useQueryClient()
  const isEdit = !!log

  const form = useSchemaForm({
    workDate: toDateInput(log?.workDate) || todayInput(),
    hours: log ? minutesToHoursInput(log.minutes) : '',
    content: log?.content ?? '',
  })

  const hours = Number(form.values.hours) || 0
  const amount = hours > 0 && hourlyRate > 0 ? Math.round(hours * hourlyRate * 100) / 100 : 0

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        workDate: form.values.workDate,
        minutes: Math.round(hours * 60),
        content: form.values.content.trim(),
      }
      if (isEdit) return (await api.put(`/worklogs/${log!.id}`, payload)).data
      return (await api.post(`/projects/${projectId}/worklogs`, payload)).data
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['project', String(projectId)] })
      qc.invalidateQueries({ queryKey: ['project'] })
      qc.invalidateQueries({ queryKey: ['projects'] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
      onClose()
    },
    onError: (e) => form.setError(errMsg(e)),
  })

  return (
    <FormDialog
      title={isEdit ? '编辑工时' : '记录工时'}
      description={hourlyRate > 0 ? '记下这次干了多久、做了什么，应结金额自动跟着算' : '记下这次干了多久、做了什么'}
      submitLabel={isEdit ? '保存修改' : '添加记录'}
      pending={save.isPending}
      error={form.error}
      onClose={onClose}
      onSubmit={() => {
        const msg = validateForm(FIELDS, form.values)
        if (msg) return form.setError(msg)
        form.setError('')
        save.mutate()
      }}
    >
      <SchemaFields fields={FIELDS} values={form.values} set={form.set} setValue={form.setValue} />

      {amount > 0 && (
        <div className="flex items-center gap-1.5 rounded-lg border border-cyan-200 bg-cyan-50/60 px-2.5 py-2 text-[11px] text-cyan-800">
          <Clock size={12} />
          <span>
            {hours} 小时 × {money(hourlyRate)}/小时 = <b className="tabular">{money(amount)}</b>
          </span>
        </div>
      )}
    </FormDialog>
  )
}

function todayInput() {
  const d = new Date()
  const p = (x: number) => String(x).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function minutesToHoursInput(minutes: number) {
  return String(Number((minutes / 60).toFixed(2)))
}
