import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ArrowUp, Archive, ArchiveRestore, Pencil, Plus, Tag, Trash2 } from 'lucide-react'
import { api, errMsg } from '@/lib/api'
import { Button } from '@/components/ui/Button'
import { Badge, Card, Skeleton } from '@/components/ui/Layout'
import { FormDialog, SchemaFields, useSchemaForm, validateForm, type FieldDef } from '@/components/ui/SchemaForm'
import type { Option } from '@/components/ui/Select'
import { confirmAction, confirmDelete } from '@/components/ui/Confirm'
import { toast } from '@/components/ui/Toast'
import { KIND_COLOR_KEYS, kindPalette, type ContentKindMeta } from '@/lib/content'

const COLOR_LABELS: Record<string, string> = {
  rose: '玫红',
  sky: '天蓝',
  brand: '品牌橙',
  violet: '紫',
  emerald: '绿',
  amber: '琥珀',
  cyan: '青',
  slate: '灰',
}

const COLOR_OPTIONS: Option[] = KIND_COLOR_KEYS.map((c) => ({
  value: c,
  label: COLOR_LABELS[c] ?? c,
  dot: kindPalette(c).dot,
}))

const FIELDS: FieldDef[] = [
  { key: 'label', label: '名称', kind: 'text', required: true, requiredMessage: '名称不能为空', placeholder: '如：运营素材', span: 2 },
  { key: 'color', label: '颜色', kind: 'select', options: COLOR_OPTIONS, span: 2 },
]

// 内容类型管理：内置四类可改名改色，自定义类型可增删和调整顺序
export default function ContentKindsSettings() {
  const qc = useQueryClient()
  const [editing, setEditing] = useState<ContentKindMeta | null | undefined>(undefined)
  const [showArchived, setShowArchived] = useState(false)

  const { data, isLoading } = useQuery({
    queryKey: ['content-kinds', showArchived],
    queryFn: async () =>
      (
        await api.get<{ items: ContentKindMeta[] }>('/content-kinds', {
          params: showArchived ? { archived: 1 } : {},
        })
      ).data.items,
  })
  const items = data ?? []

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['content-kinds'] })
    qc.invalidateQueries({ queryKey: ['contents-stats'] })
  }

  const update = useMutation({
    mutationFn: async ({ id, body }: { id: number; body: Record<string, unknown> }) =>
      (await api.put('/content-kinds/' + id, body)).data,
    onSuccess: invalidate,
    onError: (e) => toast.error(errMsg(e)),
  })

  const archive = useMutation({
    mutationFn: async ({ id, archived }: { id: number; archived: boolean }) =>
      (await api.put('/content-kinds/' + id, { archived })).data,
    onSuccess: () => {
      invalidate()
      toast.success('已更新')
    },
    onError: (e) => toast.error(errMsg(e)),
  })

  const del = useMutation({
    mutationFn: async (id: number) => api.delete('/content-kinds/' + id),
    onSuccess: () => {
      invalidate()
      toast.success('已删除')
    },
    onError: (e) => toast.error(errMsg(e)),
  })

  // 顺序靠 sort 值交换，和相邻那条对调即可
  const move = async (item: ContentKindMeta, dir: -1 | 1) => {
    const idx = items.findIndex((i) => i.id === item.id)
    const target = items[idx + dir]
    if (!target) return
    await update.mutateAsync({ id: item.id, body: { sort: target.sort } })
    await update.mutateAsync({ id: target.id, body: { sort: item.sort } })
  }

  const remove = async (item: ContentKindMeta) => {
    const ok = await confirmDelete('内容类型', `「${item.label}」删除后不可恢复；还有内容在用时会被拦住。`)
    if (ok) del.mutate(item.id)
  }

  const toggleArchive = async (item: ContentKindMeta) => {
    if (!item.archived) {
      const ok = await confirmAction({
        title: '归档类型',
        description: `归档后「${item.label}」不再出现在新建内容的类型里，已用它写的不会变。`,
        confirmLabel: '归档',
        danger: false,
      })
      if (!ok) return
    }
    archive.mutate({ id: item.id, archived: !item.archived })
  }

  return (
    <Card>
      <div className="mb-2 flex items-center gap-1.5">
        <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-900">
          <Tag size={14} className="text-brand-500" /> 内容类型
        </h3>
        <button
          onClick={() => setShowArchived((v) => !v)}
          className="text-[11px] text-ink-400 hover:text-ink-600"
        >
          {showArchived ? '只看启用中' : '显示已归档'}
        </button>
        <Button size="sm" variant="outline" className="ml-auto" onClick={() => setEditing(null)}>
          <Plus size={13} /> 新增类型
        </Button>
      </div>

      <p className="mb-2 text-[11px] leading-relaxed text-ink-400">
        内置类型可改名改色但不能删除；被内容引用的类型删不掉，先把那些内容改成别的类型。
      </p>

      {isLoading ? (
        <div className="space-y-1.5">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-8" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <p className="py-4 text-center text-xs text-ink-400">还没有类型</p>
      ) : (
        <ul className="divide-y divide-[var(--border)]">
          {items.map((item, idx) => (
            <li key={item.id} className="flex items-center gap-2 py-1.5">
              <span className={'h-2.5 w-2.5 shrink-0 rounded-full ' + kindPalette(item.color).dot} />
              <span className={'truncate text-xs font-medium ' + (item.archived ? 'text-ink-400' : 'text-ink-800')}>
                {item.label}
              </span>
              <span className="shrink-0 font-mono text-[10px] text-ink-300">{item.key}</span>
              {item.builtin && <Badge soft="border-ink-200 bg-ink-50 text-ink-500">内置</Badge>}
              {item.archived && <Badge soft="border-amber-200 bg-amber-50 text-amber-700">已归档</Badge>}

              <div className="ml-auto flex shrink-0 items-center">
                <Button
                  variant="ghost"
                  size="icon"
                  title="上移"
                  disabled={idx === 0 || update.isPending}
                  onClick={() => void move(item, -1)}
                >
                  <ArrowUp size={12} />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  title="下移"
                  disabled={idx === items.length - 1 || update.isPending}
                  onClick={() => void move(item, 1)}
                >
                  <ArrowDown size={12} />
                </Button>
                <Button variant="ghost" size="icon" title="改名改色" onClick={() => setEditing(item)}>
                  <Pencil size={12} />
                </Button>
                {!item.builtin && (
                  <Button
                    variant="ghost"
                    size="icon"
                    title={item.archived ? '恢复' : '归档'}
                    disabled={archive.isPending}
                    onClick={() => void toggleArchive(item)}
                  >
                    {item.archived ? <ArchiveRestore size={12} /> : <Archive size={12} />}
                  </Button>
                )}
                {!item.builtin && (
                  <Button variant="ghost" size="icon" title="删除" onClick={() => void remove(item)}>
                    <Trash2 size={12} className="text-red-400" />
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {editing !== undefined && (
        <KindDialog key={editing?.id ?? 'new'} kind={editing} onClose={() => setEditing(undefined)} />
      )}
    </Card>
  )
}

function KindDialog({ kind, onClose }: { kind: ContentKindMeta | null; onClose: () => void }) {
  const qc = useQueryClient()
  const form = useSchemaForm({
    label: kind?.label ?? '',
    color: kind?.color ?? 'slate',
  })

  const save = useMutation({
    mutationFn: async () => {
      const payload = { label: form.values.label.trim(), color: form.values.color }
      if (kind) return (await api.put('/content-kinds/' + kind.id, payload)).data
      return (await api.post('/content-kinds', payload)).data
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['content-kinds'] })
      toast.success(kind ? '已更新' : '已添加')
      onClose()
    },
    onError: (e) => form.setError(errMsg(e)),
  })

  return (
    <FormDialog
      title={kind ? '编辑内容类型' : '新增内容类型'}
      description={kind?.builtin ? '内置类型可以改名改色，key 不会变，已有内容不受影响' : undefined}
      submitLabel={kind ? '保存' : '添加'}
      pending={save.isPending}
      error={form.error}
      onClose={onClose}
      onSubmit={() => {
        const msg = validateForm(FIELDS, form.values)
        if (msg) return form.setError(msg)
        form.setError('')
        save.mutate()
      }}
    >
      <SchemaFields fields={FIELDS} values={form.values} set={form.set} setValue={form.setValue} />
    </FormDialog>
  )
}
