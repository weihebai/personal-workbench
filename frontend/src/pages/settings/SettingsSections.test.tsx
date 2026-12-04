import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import SettingsPage from '../SettingsPage'
import { api } from '@/lib/api'

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>()
  return { ...actual, api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }
})

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const invalidate = vi.spyOn(client, 'invalidateQueries')
  return { ...render(<QueryClientProvider client={client}><SettingsPage /></QueryClientProvider>), invalidate }
}

describe('Settings 独立区域回归', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(api.get).mockImplementation(async (url: string) => {
      const data: Record<string, unknown> = {
        '/auth/me': { username: 'admin', nickname: '我' },
        '/settings/r2': { configured: false, accountId: 'account', bucket: 'images', accessKeyIdMasked: '', jurisdiction: '' },
        '/settings/smtp': { configured: false, enabled: true, host: 'smtp.example.com', port: 587, username: 'user', from: 'from@example.com', to: 'to@example.com', ssl: false, passwordSaved: false },
        '/settings/mcp': { token: '123456789012345678901234', source: 'db' },
        '/settings': { paymentCreditDays: '7' },
        '/content-kinds': { items: [] },
      }
      if (!(url in data)) throw new Error('unexpected GET ' + url)
      return { data: data[url] } as never
    })
    vi.mocked(api.put).mockResolvedValue({ data: { ok: true } } as never)
    vi.mocked(api.post).mockResolvedValue({ data: { ok: true } } as never)
  })

  it('初次挂载仍查询全部区域，R2 保存保留原 payload 和失效键', async () => {
    const { invalidate } = renderPage()
    await waitFor(() => expect(screen.getByDisplayValue('account')).toBeInTheDocument())
    expect(vi.mocked(api.get).mock.calls.map(([url]) => url).sort()).toEqual([
      '/auth/me', '/content-kinds', '/settings', '/settings/mcp', '/settings/r2', '/settings/smtp',
    ])
    await userEvent.click(screen.getByRole('button', { name: '保存并启用' }))
    await waitFor(() => expect(api.put).toHaveBeenCalledWith('/settings/r2', {
      accountId: 'account', bucket: 'images', accessKeyId: '', secretAccessKey: '', jurisdiction: '',
    }))
    expect(await screen.findByText('已保存，新上传图片会写入 R2')).toBeInTheDocument()
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['r2-setting'] })
  })

  it('SMTP 校验、端口转换、测试消息和密码清空保持不变', async () => {
    const { container, invalidate } = renderPage()
    const host = await screen.findByDisplayValue('smtp.example.com')
    await userEvent.clear(host)
    await userEvent.click(screen.getByRole('button', { name: '发送测试邮件' }))
    expect(screen.getByText('请填写服务器、发件人和收件人')).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()
    await userEvent.type(host, 'smtp.example.com')
    const smtpCard = host.closest('.card')!
    const smtpPassword = smtpCard.querySelector('input[autocomplete="new-password"]')!
    await userEvent.type(smtpPassword, 'mail-secret')
    await userEvent.click(screen.getByRole('button', { name: '发送测试邮件' }))
    expect(await screen.findByText('测试邮件已发送，请查收')).toBeInTheDocument()
    const payload = { host: 'smtp.example.com', port: 587, username: 'user', password: 'mail-secret', from: 'from@example.com', to: 'to@example.com', ssl: false, enabled: true }
    expect(api.post).toHaveBeenCalledWith('/settings/smtp/test', payload)
    await userEvent.click(screen.getByRole('button', { name: '保存配置' }))
    expect(await screen.findByText('邮件通知配置已保存')).toBeInTheDocument()
    expect(api.put).toHaveBeenCalledWith('/settings/smtp', payload)
    expect(smtpPassword).toHaveValue('')
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['smtp-setting'] })
  })

  it('MCP 显隐和复制行为保持不变', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('button', { name: '复制令牌' })
    expect(screen.getByText('12345678••••••••901234')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '显示' }))
    expect(screen.getByText('123456789012345678901234')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '复制令牌' }))
    expect(await screen.findByText('已复制')).toBeInTheDocument()
    expect(await navigator.clipboard.readText()).toBe('123456789012345678901234')
  })

  it('选择备份仍只弹出确认框，取消不发出导入请求', async () => {
    const { container } = renderPage()
    const file = new File(['backup'], 'backup.zip', { type: 'application/zip' })
    fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } })
    const dialog = screen.getByRole('dialog', { name: '确认导入备份' })
    expect(within(dialog).getByText('backup.zip（6 B）')).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()
    await userEvent.click(within(dialog).getByRole('button', { name: '取消' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()
  })
})
