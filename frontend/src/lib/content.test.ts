import { describe, expect, it } from 'vitest'
import {
  DEFAULT_CONTENT_KINDS,
  KIND_PALETTE,
  findKind,
  kindPalette,
  CONTENT_STATUS,
  SHARE_EXPIRY_OPTIONS,
  expiryLabel,
  shareState,
  shareUrl,
} from './content'

describe('内容字典', () => {
  it('默认四类兜底齐全，颜色都能映射到具体类名', () => {
    expect(DEFAULT_CONTENT_KINDS.map((k) => k.key)).toEqual(['pitfall', 'article', 'client', 'note'])
    expect(DEFAULT_CONTENT_KINDS.map((k) => k.label)).toEqual(['经验避坑', '文章草稿', '客户素材', '笔记'])
    for (const k of DEFAULT_CONTENT_KINDS) {
      expect(k.builtin).toBe(true)
      expect(KIND_PALETTE[k.color]).toBeTruthy()
      expect(kindPalette(k.color).soft).toBeTruthy()
    }
  })

  it('未知类型按兜底渲染，不抛错', () => {
    const unknown = findKind(DEFAULT_CONTENT_KINDS, 'custom-key')
    expect(unknown.label).toBe('custom-key')
    expect(kindPalette(unknown.color).color).toBeTruthy()
  })

  it('四种状态文案齐全', () => {
    expect(Object.keys(CONTENT_STATUS)).toEqual(['draft', 'ready', 'published', 'archived'])
    expect(CONTENT_STATUS.draft.label).toBe('草稿')
    expect(CONTENT_STATUS.ready.label).toBe('待发')
    expect(CONTENT_STATUS.published.label).toBe('已发布')
    expect(CONTENT_STATUS.archived.label).toBe('已归档')
  })

  it('有效期选项为永久 / 7 天 / 30 天', () => {
    expect(SHARE_EXPIRY_OPTIONS.map((o) => o.value)).toEqual([0, 7, 30])
  })
})

describe('shareState', () => {
  it('未分享', () => {
    expect(shareState({ shareEnabled: false, shareExpired: false })).toBe('none')
  })
  it('有效分享', () => {
    expect(shareState({ shareEnabled: true, shareExpired: false })).toBe('active')
  })
  it('过期优先于启用', () => {
    expect(shareState({ shareEnabled: false, shareExpired: true })).toBe('expired')
    expect(shareState({ shareEnabled: true, shareExpired: true })).toBe('expired')
  })
})

describe('expiryLabel', () => {
  const now = new Date('2026-10-22T12:00:00+08:00')

  it('没有到期时间 = 永久有效', () => {
    expect(expiryLabel(null, now)).toBe('永久有效')
    expect(expiryLabel(undefined, now)).toBe('永久有效')
  })
  it('未来时间显示到期日', () => {
    expect(expiryLabel('2026-10-29T12:00:00+08:00', now)).toBe('2026-10-29 到期')
  })
  it('过去时间 = 已过期', () => {
    expect(expiryLabel('2026-10-21T12:00:00+08:00', now)).toBe('已过期')
  })
  it('非法时间按永久处理', () => {
    expect(expiryLabel('not-a-date', now)).toBe('永久有效')
  })
})

describe('shareUrl', () => {
  it('相对路径拼上当前域名', () => {
    expect(shareUrl('/share/abc')).toBe(`${window.location.origin}/share/abc`)
  })
  it('绝对地址原样返回', () => {
    expect(shareUrl('https://example.com/share/x')).toBe('https://example.com/share/x')
  })
  it('空路径返回空串', () => {
    expect(shareUrl(null)).toBe('')
    expect(shareUrl('')).toBe('')
  })
})
