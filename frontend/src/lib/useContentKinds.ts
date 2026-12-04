import { useQuery } from '@tanstack/react-query'
import { api } from './api'
import { DEFAULT_CONTENT_KINDS, type ContentKindMeta } from './content'

/**
 * 内容类型从接口拉。首屏或接口失败时用内置四类兜底，
 * 保证内容库、编辑器、分享页都不会因为拿不到类型而白屏。
 */
export function useContentKinds(): ContentKindMeta[] {
  const { data } = useQuery({
    queryKey: ['content-kinds'],
    // 老版本后端没有这个接口时 items 可能是 undefined，必须兜底成数组，
    // 否则 react-query 会直接抛 "Query data cannot be undefined"
    queryFn: async () => (await api.get<{ items: ContentKindMeta[] }>('/content-kinds')).data.items ?? [],
    staleTime: 60_000,
  })
  return data && data.length > 0 ? data : DEFAULT_CONTENT_KINDS
}
