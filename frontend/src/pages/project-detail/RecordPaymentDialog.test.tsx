import { cleanup, render, screen, fireEvent } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { RecordPaymentDialog } from './RecordPaymentDialog'

// 表单本身另有测试，这里只固定三种快捷方式传给它的预填值
vi.mock('../PaymentFormDialog', () => ({
  PaymentFormDialog: (props: any) => <pre data-testid="form">{JSON.stringify(props)}</pre>,
}))

afterEach(cleanup)

function open() {
  render(<RecordPaymentDialog projectId={9} remain={1200} broker="渠道" onClose={() => {}} />)
}

function props() {
  return JSON.parse(screen.getByTestId('form').textContent || '{}')
}

it('中介结款：预填标题、净额，状态和日期都不预设', () => {
  open()
  fireEvent.click(screen.getByRole('button', { name: /中介结款/ }))
  const p = props()
  expect(p.defaultTitle).toBe('中介结款')
  expect(p.defaultAmount).toBe(1200)
  expect(p.defaultStatus).toBeUndefined()
  expect(p.defaultPaidDate).toBeUndefined()
  expect(p.defaultConfirmDate).toBeUndefined()
  expect(p.confirmDelivery).toBeUndefined()
})

it('钱已到账：预填标题、净额、已收状态和到账日', () => {
  open()
  fireEvent.click(screen.getByRole('button', { name: /钱已到账/ }))
  const p = props()
  expect(p.defaultTitle).toBe('中介结款')
  expect(p.defaultAmount).toBe(1200)
  expect(p.defaultStatus).toBe('received')
  expect(typeof p.defaultPaidDate).toBe('string')
  expect(p.confirmDelivery).toBeUndefined()
})

it('客户确认收货：预填验收结款、确认收货日并连带推进项目状态', () => {
  open()
  fireEvent.click(screen.getByRole('button', { name: /客户确认收货/ }))
  const p = props()
  expect(p.defaultTitle).toBe('验收结款')
  expect(p.defaultAmount).toBe(1200)
  expect(typeof p.defaultConfirmDate).toBe('string')
  expect(p.confirmDelivery).toBe(true)
  expect(p.defaultStatus).toBeUndefined()
})

it('手动填写：不带任何预填', () => {
  open()
  fireEvent.click(screen.getByRole('button', { name: /手动填写/ }))
  const p = props()
  expect(p.defaultTitle).toBeUndefined()
  expect(p.defaultAmount).toBeUndefined()
})

it('剩余待收为 0 时不预填金额', () => {
  render(<RecordPaymentDialog projectId={9} remain={0} onClose={() => {}} />)
  fireEvent.click(screen.getByRole('button', { name: /中介结款/ }))
  expect(props().defaultAmount).toBeUndefined()
})
