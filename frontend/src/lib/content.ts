import type { Content, ContentStatus } from './api'
import { fmtDate } from './utils'

/** 内容类型：key 存在 contents.kind 里，名称和颜色可以在设置页改 */
export interface ContentKindMeta {
  id: number
  key: string
  label: string
  color: string
  sort: number
  builtin: boolean
  archived: boolean
}

/**
 * 调色板。Tailwind 只能识别写死的类名，所以颜色用固定 key 存，
 * 这里把 key 映射成具体类名，用户新增类型时从这几个里选。
 */
export const KIND_PALETTE: Record<string, { color: string; soft: string; dot: string }> = {
  rose: { color: 'bg-rose-500', soft: 'bg-rose-50 text-rose-700 border-rose-200', dot: 'bg-rose-500' },
  sky: { color: 'bg-sky-500', soft: 'bg-sky-50 text-sky-700 border-sky-200', dot: 'bg-sky-500' },
  brand: { color: 'bg-brand-500', soft: 'bg-brand-50 text-brand-700 border-brand-200', dot: 'bg-brand-500' },
  violet: { color: 'bg-violet-500', soft: 'bg-violet-50 text-violet-700 border-violet-200', dot: 'bg-violet-500' },
  emerald: {
    color: 'bg-emerald-500',
    soft: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-500',
  },
  amber: { color: 'bg-amber-500', soft: 'bg-amber-50 text-amber-700 border-amber-200', dot: 'bg-amber-500' },
  cyan: { color: 'bg-cyan-500', soft: 'bg-cyan-50 text-cyan-700 border-cyan-200', dot: 'bg-cyan-500' },
  slate: { color: 'bg-ink-400', soft: 'bg-ink-100 text-ink-600 border-ink-200', dot: 'bg-ink-400' },
}

export const KIND_COLOR_KEYS = Object.keys(KIND_PALETTE)

export function kindPalette(color?: string) {
  return KIND_PALETTE[color ?? ''] ?? KIND_PALETTE.slate
}

/** 接口没返回或不认识这个 key 时的兜底，保证页面不会因为类型缺失而空掉 */
export const DEFAULT_CONTENT_KINDS: ContentKindMeta[] = [
  { id: 0, key: 'pitfall', label: '经验避坑', color: 'rose', sort: 10, builtin: true, archived: false },
  { id: 0, key: 'article', label: '文章草稿', color: 'sky', sort: 20, builtin: true, archived: false },
  { id: 0, key: 'client', label: '客户素材', color: 'brand', sort: 30, builtin: true, archived: false },
  { id: 0, key: 'note', label: '笔记', color: 'violet', sort: 40, builtin: true, archived: false },
]

/** 按 key 找类型；找不到时按未知类型渲染，不抛错 */
export function findKind(kinds: ContentKindMeta[], key: string): ContentKindMeta {
  return (
    kinds.find((k) => k.key === key) ?? {
      id: 0,
      key,
      label: key || '未分类',
      color: 'slate',
      sort: 999,
      builtin: false,
      archived: false,
    }
  )
}

/** 内容库：个人整理状态，和分享是否开启无关 */
export const CONTENT_STATUS: Record<
  ContentStatus,
  { label: string; color: string; soft: string }
> = {
  draft: { label: '草稿', color: 'bg-ink-400', soft: 'bg-ink-100 text-ink-600 border-ink-200' },
  ready: { label: '待发', color: 'bg-amber-500', soft: 'bg-amber-50 text-amber-700 border-amber-200' },
  published: {
    label: '已发布',
    color: 'bg-emerald-500',
    soft: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  archived: { label: '已归档', color: 'bg-ink-300', soft: 'bg-ink-50 text-ink-400 border-ink-200' },
}

export type ShareState = 'none' | 'active' | 'expired'

export function shareState(c: Pick<Content, 'shareEnabled' | 'shareExpired'>): ShareState {
  if (c.shareExpired) return 'expired'
  if (c.shareEnabled) return 'active'
  return 'none'
}

/** 到期文案：空 = 永久有效；过去 = 已过期 */
export function expiryLabel(expiresAt?: string | null, now: Date = new Date()): string {
  if (!expiresAt) return '永久有效'
  const d = new Date(expiresAt)
  if (Number.isNaN(d.getTime())) return '永久有效'
  if (d.getTime() <= now.getTime()) return '已过期'
  return `${fmtDate(expiresAt)} 到期`
}

/** 后台返回的是 /share/xxx 路径，拼成可复制的完整地址 */
export function shareUrl(path?: string | null): string {
  if (!path) return ''
  if (/^https?:\/\//i.test(path)) return path
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  return `${origin}${path}`
}

/** 分享有效期选项，和后端约定一致 */
export const SHARE_EXPIRY_OPTIONS = [
  { value: 0, label: '永久有效' },
  { value: 7, label: '7 天' },
  { value: 30, label: '30 天' },
] as const
