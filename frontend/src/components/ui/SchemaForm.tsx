import { useState } from 'react'
import { Button } from './Button'
import { Dialog } from './Layout'
import { Field, Input, Textarea } from './Input'
import { DatePicker } from './DatePicker'
import { Select, type Option } from './Select'
import { cn } from '@/lib/utils'

export type FormValues = Record<string, string>

/** 字段定义：值统一按字符串存放，提交前各自转换 */
export interface FieldDef {
  key: string
  /** 静态标签，或按当前值算出来的标签（如「域名」/「目标 / 主机」二选一） */
  label: string | ((values: FormValues) => string)
  kind: 'text' | 'textarea' | 'date' | 'select' | 'checkbox'
  required?: boolean
  /** 必填校验的提示语，默认是「label + 必填」 */
  requiredMessage?: string
  hint?: string
  placeholder?: string | ((values: FormValues) => string)
  inputMode?: 'decimal' | 'numeric'
  autoFocus?: boolean
  rows?: number
  options?: Option[]
  disabled?: boolean
  /** 占满两列 */
  span?: 2
  /** 条件显示：按当前值决定这个字段是否出现在表单里 */
  hidden?: (values: FormValues) => boolean
  /** 自定义校验，返回错误文案，空串表示通过 */
  validate?: (value: string, values: FormValues) => string
}

/** 按顺序校验，返回第一条错误；空串表示通过 */
export function validateForm(fields: FieldDef[], values: FormValues): string {
  for (const f of fields) {
    if (f.hidden?.(values)) continue
    const raw = values[f.key] ?? ''
    if (f.required && raw.trim() === '') {
      return f.requiredMessage ?? (typeof f.label === 'string' ? f.label : f.key) + '必填'
    }
    const custom = f.validate?.(raw, values)
    if (custom) return custom
  }
  return ''
}

export function useSchemaForm(initial: FormValues) {
  const [values, setValues] = useState<FormValues>(initial)
  const [error, setError] = useState('')

  const set = (key: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setValues((v) => ({ ...v, [key]: e.target.value }))
  const setValue = (key: string) => (v: string) => setValues((s) => ({ ...s, [key]: v }))

  return { values, setValues, set, setValue, error, setError }
}

/** 把字段定义渲染成两列表单；span=2 的字段占满一行 */
export function SchemaFields({
  fields,
  values,
  set,
  setValue,
}: {
  fields: FieldDef[]
  values: FormValues
  set: (key: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void
  setValue: (key: string) => (v: string) => void
}) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-3">
      {fields
        .filter((f) => !f.hidden?.(values))
        .map((f) => {
          if (f.kind === 'checkbox') {
            return (
              <label key={f.key} className="col-span-2 flex items-center gap-2 text-xs text-ink-600">
                <input
                  type="checkbox"
                  checked={values[f.key] === '1'}
                  onChange={(e) => setValue(f.key)(e.target.checked ? '1' : '0')}
                  className="h-3.5 w-3.5 accent-brand-500"
                />
                {typeof f.label === 'function' ? f.label(values) : f.label}
              </label>
            )
          }

          return (
            <Field
              key={f.key}
              label={typeof f.label === 'function' ? f.label(values) : f.label}
              required={f.required}
              hint={f.hint}
              className={cn(f.span === 2 && 'col-span-2')}
            >
              {f.kind === 'text' && (
                <Input
                  value={values[f.key] ?? ''}
                  onChange={set(f.key)}
                  placeholder={typeof f.placeholder === 'function' ? f.placeholder(values) : f.placeholder}
                  inputMode={f.inputMode}
                  autoFocus={f.autoFocus}
                />
              )}
              {f.kind === 'textarea' && (
                <Textarea
                  value={values[f.key] ?? ''}
                  onChange={set(f.key)}
                  rows={f.rows}
                  placeholder={typeof f.placeholder === 'function' ? f.placeholder(values) : f.placeholder}
                />
              )}
              {f.kind === 'date' && <DatePicker value={values[f.key] ?? ''} onChange={setValue(f.key)} />}
              {f.kind === 'select' && (
                <Select
                  value={values[f.key] ?? ''}
                  onChange={setValue(f.key)}
                  options={f.options ?? []}
                  disabled={f.disabled}
                />
              )}
            </Field>
          )
        })}
    </div>
  )
}

/** 对话框壳：取消/保存按钮、提交中状态和错误条都在这里，表单只负责字段和提交逻辑 */
export function FormDialog({
  title,
  description,
  submitLabel = '保存',
  pending,
  error,
  onClose,
  onSubmit,
  children,
}: {
  title: string
  description?: string
  submitLabel?: string
  pending: boolean
  error: string
  onClose: () => void
  onSubmit: () => void
  children: React.ReactNode
}) {
  return (
    <Dialog
      open
      onClose={onClose}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            取消
          </Button>
          <Button loading={pending} onClick={onSubmit}>
            {submitLabel}
          </Button>
        </>
      }
    >
      <div className="space-y-3.5">
        {children}
        {error && (
          <div className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-600">{error}</div>
        )}
      </div>
    </Dialog>
  )
}
