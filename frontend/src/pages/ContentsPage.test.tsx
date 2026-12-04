import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import ContentsPage from './ContentsPage'
import { api } from '@/lib/api'

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>()
  return { ...actual, api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }
})

function Probe() {
  const loc = useLocation()
  return <span data-testid="loc">{decodeURIComponent(loc.search)}</span>
}

function renderAt(path: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[path]}>
        <Probe />
        <ContentsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(api.get).mockImplementation(async (url: string) => {
    if (url === '/contents') return { data: { items: [], total: 0 } } as never
    if (url === '/contents/stats') return { data: { total: 0, byKind: {}, byStatus: {}, shared: 0 } } as never
    if (url === '/content-kinds') return { data: { items: [] } } as never
    throw new Error('unexpected GET ' + url)
  })
})

it('带参数的链接进入时还原筛选', async () => {
  renderAt('/contents?kind=pitfall&status=draft&q=备案')
  await waitFor(() =>
    expect(api.get).toHaveBeenCalledWith(
      '/contents',
      expect.objectContaining({
        params: expect.objectContaining({ kind: 'pitfall', status: 'draft', q: '备案' }),
      }),
    ),
  )
})

it('输入搜索词后地址栏跟着变，清空后参数被移除', async () => {
  renderAt('/contents')
  const input = screen.getByPlaceholderText('搜标题、正文、标签…')

  fireEvent.change(input, { target: { value: '链接' } })
  await waitFor(() => expect(screen.getByTestId('loc').textContent).toBe('?q=链接'))

  fireEvent.change(input, { target: { value: '' } })
  await waitFor(() => expect(screen.getByTestId('loc').textContent).toBe(''))
})
