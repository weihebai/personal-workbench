import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, expect, it, vi } from 'vitest'
import { TaskFormDialog } from './TaskFormDialog'
import { api } from '@/lib/api'

vi.mock('@/lib/api', async (original) => ({ ...await original<typeof import('@/lib/api')>(), api: { get: vi.fn(), post: vi.fn(), put: vi.fn() } }))
afterEach(() => { cleanup(); vi.resetAllMocks() })

it('图片部分上传失败后重试保存不重复创建任务或上传已成功图片', async () => {
  vi.mocked(api.get).mockResolvedValue({ data: { items: [] } })
  let uploads = 0
  vi.mocked(api.post).mockImplementation(async (url) => {
    if (url === '/tasks') return { data: { id: 42 } }
    uploads++
    if (uploads === 2) throw new Error('upload failed')
    return { data: { name: 'image.png', url: '/image-' + uploads } }
  })
  vi.mocked(api.put).mockResolvedValue({ data: { id: 42 } })
  const close = vi.fn()
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><TaskFormDialog task={null} onClose={close} /></QueryClientProvider>)
  fireEvent.change(screen.getByPlaceholderText('如：为客户制作企业官网首页'), { target: { value: 'task' } })
  fireEvent.click(screen.getByText(/更多选项：/))
  const desc = screen.getAllByRole('textbox').find((e) => e.tagName === 'TEXTAREA')!
  fireEvent.paste(desc, { clipboardData: { files: [new File(['a'], 'a.png', { type: 'image/png' }), new File(['b'], 'b.png', { type: 'image/png' })] } })
  fireEvent.click(screen.getByRole('button', { name: '保存' }))
  await screen.findByText(/upload failed/)
  expect(close).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: '保存' }))
  await waitFor(() => expect(close).toHaveBeenCalledOnce())
  expect(vi.mocked(api.post).mock.calls.filter(([url]) => url === '/tasks')).toHaveLength(1)
  expect(uploads).toBe(3)
  expect(api.put).toHaveBeenLastCalledWith('/tasks/42', expect.objectContaining({ desc: expect.stringContaining('/image-1') }))
})
it('连续粘贴时所有上传完成前不能保存', async () => {
  vi.mocked(api.get).mockResolvedValue({ data: { items: [] } })
  const resolvers: ((value: unknown) => void)[] = []
  vi.mocked(api.post).mockImplementation(() => new Promise((resolve) => { resolvers.push(resolve) }))
  render(<QueryClientProvider client={new QueryClient()}><TaskFormDialog task={{ id: 42, title: 'task', kind: 'personal' } as import('@/lib/api').Task} onClose={vi.fn()} /></QueryClientProvider>)
  const desc = screen.getAllByRole('textbox').find((e) => e.tagName === 'TEXTAREA')!
  for (const name of ['a.png', 'b.png']) fireEvent.paste(desc, { clipboardData: { files: [new File(['x'], name, { type: 'image/png' })] } })
  expect(resolvers).toHaveLength(2)
  resolvers[1]({ data: { name: 'b.png', url: '/b' } })
  await waitFor(() => expect((desc as HTMLTextAreaElement).value).toContain('/b'))
  expect(screen.getByRole('button', { name: '保存' })).toBeDisabled()
  resolvers[0]({ data: { name: 'a.png', url: '/a' } })
  await waitFor(() => expect(screen.getByRole('button', { name: '保存' })).not.toBeDisabled())
})
