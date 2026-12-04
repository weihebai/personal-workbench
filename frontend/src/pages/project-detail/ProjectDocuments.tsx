import { Link } from 'react-router-dom'
import { FileText, Plus } from 'lucide-react'
import type { Content } from '@/lib/api'
import { Button } from '@/components/ui/Button'
import { Badge, Card, Skeleton } from '@/components/ui/Layout'
import { CONTENT_STATUS, findKind, kindPalette } from '@/lib/content'
import { useContentKinds } from '@/lib/useContentKinds'
import { fmtDate } from '@/lib/utils'

export function ProjectDocuments({ projectContents, contentsLoading, contentsError, creating, onCreate }: {
  projectContents?: { items: Content[]; total: number }
  contentsLoading: boolean
  contentsError: boolean
  creating: boolean
  onCreate: () => void
}) {
  const kinds = useContentKinds()

  return (
      <Card padding={false}>
        <div className="flex items-center justify-between border-b border-[var(--border)] px-3 py-2">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold text-ink-900">
            <FileText size={13} className="text-brand-500" /> 关联文档
            <span className="text-[10px] font-normal text-ink-400">({projectContents?.total ?? 0})</span>
          </h3>
          <Button size="sm" variant="outline" loading={creating} onClick={onCreate}>
            <Plus size={13} /> 新建文档
          </Button>
        </div>
        {contentsLoading ? (
          <div className="space-y-2 p-2">
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
          </div>
        ) : contentsError ? (
          <p className="px-3 py-4 text-center text-xs text-red-500">关联文档加载失败</p>
        ) : projectContents && projectContents.items.length > 0 ? (
          <div className="divide-y divide-[var(--border)]">
            {projectContents.items.map((content) => {
              const kind = findKind(kinds, content.kind)
              const status = CONTENT_STATUS[content.status]
              return (
                <Link
                  key={content.id}
                  to={`/contents/${content.id}`}
                  className="flex min-w-0 items-center gap-2 px-3 py-2 transition-colors hover:bg-ink-50/70"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium text-ink-800">{content.title || '未命名内容'}</span>
                    {content.excerpt && <span className="mt-0.5 block truncate text-[10px] text-ink-400">{content.excerpt}</span>}
                  </span>
                  <Badge soft={kindPalette(kind.color).soft}>{kind.label}</Badge>
                  <Badge soft={status.soft}>{status.label}</Badge>
                  <span className="shrink-0 text-[10px] text-ink-400">{fmtDate(content.updatedAt)}</span>
                </Link>
              )
            })}
          </div>
        ) : (
          <p className="px-3 py-4 text-center text-xs text-ink-400">还没有关联文档，可在内容库中关联到此项目</p>
        )}
      </Card>
  )
}
