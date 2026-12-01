import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { FormDialog, SchemaFields, validateForm, type FieldDef } from './SchemaForm'

afterEach(cleanup)

const FIELDS: FieldDef[] = [
  { key: 'title', label: '提醒名称', kind: 'text', required: true, requiredMessage: '提醒名称必填' },
  {
    key: 'hours',
    label: '工时',
    kind: 'text',
    required: true,
    requiredMessage: '工时必须大于 0',
    validate: (v) => (Number(v) > 0 ? '' : '工时必须大于 0'),
  },
  { key: 'issuer', label: '签发机构', kind: 'text', required: true, hidden: (v) => v.category !== 'certificate' },
]

it('必填校验保留各表单原来的提示语', () => {
  expect(validateForm(FIELDS, { title: '', hours: '', issuer: '', category: 'domain' })).toBe('提醒名称必填')
})

it('自定义校验在必填之后执行', () => {
  expect(validateForm(FIELDS, { title: '证书', hours: '0', issuer: '', category: 'domain' })).toBe('工时必须大于 0')
  expect(validateForm(FIELDS, { title: '证书', hours: '1.5', issuer: '', category: 'domain' })).toBe('')
})

it('隐藏的字段不参与校验', () => {
  expect(validateForm(FIELDS, { title: '证书', hours: '1', issuer: '', category: 'certificate' })).toBe('签发机构必填')
  expect(screen.queryByText('签发机构')).toBeNull()
})

it('字段按定义渲染，条件字段跟着值出现和消失', () => {
  const { rerender } = render(
    <SchemaFields fields={FIELDS} values={{ title: '', hours: '', issuer: '', category: 'domain' }} set={() => () => {}} setValue={() => () => {}} />,
  )
  expect(screen.getByText('提醒名称')).toBeInTheDocument()
  expect(screen.queryByText('签发机构')).toBeNull()

  rerender(
    <SchemaFields fields={FIELDS} values={{ title: '', hours: '', issuer: '', category: 'certificate' }} set={() => () => {}} setValue={() => () => {}} />,
  )
  expect(screen.getByText('签发机构')).toBeInTheDocument()
})

it('对话框统一提供取消、提交和错误条', () => {
  const submit = vi.fn()
  const close = vi.fn()
  render(
    <FormDialog title="编辑提醒" pending={false} error="到期日期不能为空" onClose={close} onSubmit={submit}>
      <div>字段区</div>
    </FormDialog>,
  )
  expect(screen.getByText('到期日期不能为空')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: '保存' }))
  expect(submit).toHaveBeenCalledOnce()
  fireEvent.click(screen.getByRole('button', { name: '取消' }))
  expect(close).toHaveBeenCalledOnce()
})
