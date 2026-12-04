import { useEffect } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, FileText, Link2, Plus, Search, ShieldAlert, StickyNote, Briefcase, Inbox } from 'lucide-react'
import { api, type Content, type ContentStats } from '@/lib/api'
import { Button } from '@/components/ui/Button'
import { Card, EmptyState, Skeleton } from '@/components/ui/Layout'
import { Select, type Option } from '@/components/ui/Select'
import { cn, fmtDate } from '@/lib/utils'
import { CONTENT_STATUS, findKind, kindPalette, shareState } from '@/lib/content'
import { useContentKinds } from '@/lib/useContentKinds'
import { ContentEditorPane } from '@/components/content/ContentEditorPane'

const STATUS_FILTER: Option[] = [
  { value: '', label: '全部状态' },
  ...Object.entries(CONTENT_STATUS).map(([v, d]) => ({ value: v, label: d.label, dot: d.color })),
]

// 内置类型的图标；自定义类型没有专属图标，统一用文档图标
const KIND_ICON: Record<string, React.ReactNode> = {
  pitfall: <ShieldAlert size={13} />,
  article: <FileText size={13} />,
  client: <Briefcase size={13} />,
  note: <StickyNote size={13} />,
}

/**
 * 内容库：左栏紧凑列表 + 右栏原地编辑。
 * 选中哪条由 URL 的 :id 决定，所以 /contents/:id 依然是可分享、可收藏的地址；
 * 移动端没有并排空间，选中后只显示编辑器，返回按钮回到列表。
 */
export default function ContentsPage() {
  const { id } = useParams<{ id: string }>()
  const contentId = id ? Number(id) : 0
  const navigate = useNavigate()
  const qc = useQueryClient()
  // 筛选条件放 URL：刷新、收藏、分享都能还原，和选中项 :id 保持一致
  const [searchParams, setSearchParams] = useSearchParams()
  const kind = searchParams.get('kind') ?? ''
  const status = searchParams.get('status') ?? ''
  const q = searchParams.get('q') ?? ''

  // 只改传进来的字段，空值就从地址栏移除；用 replace 避免每敲一个字都多一条历史
  const setFilter = (patch: Record<string, string>) => {
    const next = new URLSearchParams(searchParams)
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setSearchParams(next, { replace: true })
  }
  const setKind = (v: string) => setFilter({ kind: v })
  const setStatus = (v: string) => setFilter({ status: v })
  const setQ = (v: string) => setFilter({ q: v })

  const { data, isLoading } = useQuery({
    queryKey: ['contents', kind, status, q],
    queryFn: async () => {
      const { data } = await api.get<{ items: Content[]; total: number }>('/contents', {
        params: { kind, status, q, size: 100 },
      })
      return data
    },
  })
  const { data: stats } = useQuery({
    queryKey: ['contents-stats'],
    queryFn: async () => (await api.get<ContentStats>('/contents/stats')).data,
  })
  const { data: current, isLoading: loadingCurrent } = useQuery({
    queryKey: ['content', contentId],
    queryFn: async () => (await api.get<Content>(`/contents/${contentId}`)).data,
    enabled: contentId > 0,
  })

  const items = data?.items ?? []
  const kinds = useContentKinds()
  // 类型筛选跟着接口走，后台新增类型后这里自动多一项；计数放在右侧 hint 里
  const kindOptions: Option[] = [
    { value: '', label: '全部类型', hint: stats ? String(stats.total) : '' },
    ...kinds.map((k) => {
      const n = stats?.byKind[k.key]
      return {
        value: k.key,
        label: k.label,
        dot: kindPalette(k.color).dot,
        hint: typeof n === 'number' && n > 0 ? String(n) : '',
      }
    }),
  ]

  // 桌面端第一次进来没有选中项时，直接落在最近更新的一条上，少一次点击
  useEffect(() => {
    if (contentId || items.length === 0) return
    if (!window.matchMedia('(min-width: 1024px)').matches) return
    navigate(`/contents/${items[0].id}`, { replace: true })
  }, [contentId, items, navigate])

  const create = useMutation({
    mutationFn: async () => {
      const payload = {
        title: '未命名笔记',
        kind: kind || 'note',
        status: 'draft',
        body: '',
        tags: '',
      }
      return (await api.post<Content>('/contents', payload)).data
    },
    onSuccess: (c) => {
      qc.invalidateQueries({ queryKey: ['contents'] })
      qc.invalidateQueries({ queryKey: ['contents-stats'] })
      navigate(`/contents/${c.id}`)
    },
  })

  const selected = contentId > 0

  return (
    // 内容库是工作区：桌面端撑满视口高度，左右两栏各自滚动，页面本身不再滚
    <div className="flex flex-col lg:h-[calc(100dvh_-_6.5rem)]">
      {/* 不再单独占一行页面标题：左侧二级导航已表明位置，新建入口放进列表区 */}
      <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[200px_minmax(0,1fr)]">
        {/* 左栏：筛选 + 紧凑列表 */}
        <div className={cn('min-h-0 min-w-0 flex-col', selected ? 'hidden lg:flex' : 'flex')}>
          <div className="mb-3 space-y-2">
            <div className="flex items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-400" />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="搜标题、正文、标签…"
                  className="h-8 w-full rounded-lg border border-[var(--border)] bg-white pl-7 pr-2 text-xs outline-none placeholder:text-ink-400 focus:border-brand-400 focus:ring-2 focus:ring-brand-500/12"
                />
              </div>
              <Button size="sm" className="h-8 shrink-0" loading={create.isPending} onClick={() => create.mutate()}>
                <Plus size={14} /> 新建
              </Button>
            </div>
            <div className="flex items-center gap-2">
              <Select
                value={kind}
                onChange={setKind}
                options={kindOptions}
                size="sm"
                className="h-8 min-w-0 flex-1 text-xs"
              />
              <Select
                value={status}
                onChange={setStatus}
                options={STATUS_FILTER}
                size="sm"
                className="h-8 w-24 shrink-0 text-xs"
              />
            </div>
          </div>

          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-[var(--border)] bg-white">
            {isLoading ? (
              <div className="space-y-1 p-3">
                {[0, 1, 2, 3, 4].map((i) => (
                  <Skeleton key={i} className="h-12" />
                ))}
              </div>
            ) : items.length === 0 ? (
              <EmptyState
                icon={<Inbox size={20} />}
                title={kind || status || q ? '没有匹配的内容' : '还没有内容'}
                desc={kind || status || q ? '换个筛选条件试试' : '点右上角「新建」开始写'}
              />
            ) : (
              <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5">
                {items.map((it) => {
                  const meta = findKind(kinds, it.kind)
                  const share = shareState(it)
                  const active = it.id === contentId
                  return (
                    <li key={it.id}>
                      <button
                        type="button"
                        onClick={() => navigate(`/contents/${it.id}`)}
                        className={cn(
                          'relative flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors',
                          active ? 'bg-brand-50/80 text-brand-700' : 'text-ink-700 hover:bg-ink-50',
                        )}
                      >
                        {active && (
                          <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-brand-500" />
                        )}
                        <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-md', kindPalette(meta.color).soft)}>
                          {KIND_ICON[meta.key] ?? <StickyNote size={13} />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={cn('block truncate text-[13px] font-medium', active ? 'text-brand-700' : 'text-ink-800')}>
                            {it.title || '未命名内容'}
                          </span>
                          <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-ink-400">
                            <span>{meta.label}</span>
                            <span>·</span>
                            <span>{fmtDate(it.updatedAt)}</span>
                          </span>
                        </span>
                        {share !== 'none' && (
                          <Link2 size={12} className={share === 'active' ? 'shrink-0 text-emerald-500' : 'shrink-0 text-amber-500'} />
                        )}
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </div>

        {/* 右栏：原地编辑 */}
        <div className={cn('min-w-0 lg:flex lg:min-h-0 lg:flex-col lg:overflow-hidden', !selected && 'hidden lg:block')}>
          <div className="mb-2 lg:hidden">
            <Button size="sm" variant="ghost" onClick={() => navigate('/contents')}>
              <ArrowLeft size={13} /> 返回列表
            </Button>
          </div>
          {!selected ? (
            <Card>
              <EmptyState icon={<StickyNote size={20} />} title="选择左侧一条内容" desc="也可以点右上角「新建」直接开始写" />
            </Card>
          ) : loadingCurrent ? (
            <div className="space-y-3">
              <Skeleton className="h-24" />
              <Skeleton className="h-64" />
            </div>
          ) : current ? (
            <ContentEditorPane
              key={current.id}
              content={current}
              onDeleted={() => navigate('/contents', { replace: true })}
              onSaved={() => qc.invalidateQueries({ queryKey: ['contents'] })}
            />
          ) : (
            <Card>
              <EmptyState icon={<FileText size={20} />} title="这条内容不存在" desc="可能已被删除" />
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
