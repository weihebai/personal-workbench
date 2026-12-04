import { fireEvent, render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, expect, it, vi } from 'vitest'
import { ProjectDocuments } from './ProjectDocuments'
import { ConfirmPayEmptyState, BrokerEmptyState } from './PaymentEmptyStates'
import type { Content } from '@/lib/api'

afterEach(cleanup)

it('关联文档保留详情链接、数量和新建行为', () => {
  const create = vi.fn()
  // 类型从接口拉，测试里给个 QueryClient；拿不到数据会退回内置四类
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <ProjectDocuments projectContents={{ total: 1, items: [{ id: 7, title: '项目文档', kind: 'note', status: 'draft', excerpt: '摘要', updatedAt: '2026-11-30' } as Content] }} contentsLoading={false} contentsError={false} creating={false} onCreate={create} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  expect(screen.getByRole('link', { name: /项目文档/ })).toHaveAttribute('href', '/contents/7')
  fireEvent.click(screen.getByRole('button', { name: /新建文档/ }))
  expect(create).toHaveBeenCalledOnce()
})

it('直客与中介收款空态都只留一个录入入口', () => {
  const confirmRecord = vi.fn()
  const { unmount } = render(<ConfirmPayEmptyState net={100} onRecord={confirmRecord} />)
  expect(screen.getAllByRole('button')).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: /记录收款/ }))
  expect(confirmRecord).toHaveBeenCalledOnce()
  unmount()

  const brokerRecord = vi.fn()
  render(<BrokerEmptyState net={100} broker="渠道" onRecord={brokerRecord} />)
  expect(screen.getAllByRole('button')).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: /记录收款/ }))
  expect(brokerRecord).toHaveBeenCalledOnce()
})
