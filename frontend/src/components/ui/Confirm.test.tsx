import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ConfirmHost, confirmAction, confirmDelete } from './Confirm'

afterEach(cleanup)

function mount() {
  return render(<ConfirmHost />)
}

it('确认返回 true，取消返回 false', async () => {
  mount()
  let result: boolean | undefined
  await act(async () => {
    void confirmAction({ title: '删除任务', description: '不可恢复' }).then((ok) => {
      result = ok
    })
  })
  expect(screen.getByText('删除任务')).toBeInTheDocument()
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: '删除' }))
  })
  expect(result).toBe(true)
  expect(screen.queryByText('删除任务')).toBeNull()

  let second: boolean | undefined
  await act(async () => {
    void confirmAction({ title: '撤销分享' }).then((ok) => {
      second = ok
    })
  })
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: '取消' }))
  })
  expect(second).toBe(false)
})

it('删除确认把对象拼进标题并带上说明', async () => {
  mount()
  void confirmDelete('项目', '「A 项目」删除后，相关收款与提醒也会一起删除。')
  await act(async () => {})
  expect(screen.getByText('删除项目')).toBeInTheDocument()
  expect(screen.getByText('「A 项目」删除后，相关收款与提醒也会一起删除。')).toBeInTheDocument()
})

it('同时只保留一个确认框，先前的按取消处理', async () => {
  mount()
  const first = vi.fn()
  void confirmAction({ title: '第一个' }).then(first)
  await act(async () => {})
  void confirmAction({ title: '第二个' })
  await act(async () => {})
  expect(first).toHaveBeenCalledWith(false)
  expect(screen.getByText('第二个')).toBeInTheDocument()
  expect(screen.queryByText('第一个')).toBeNull()
})
