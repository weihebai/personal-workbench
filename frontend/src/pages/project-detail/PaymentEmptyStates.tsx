import { CheckCircle2, Plus } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { money } from '@/lib/utils'

// 直客项目的收款空态：先干活后收钱，这里空着才正常。
// 主推「确认收货」这一步——把验收时点记下来，账期从这天起算，拖着不结会自己变逾期。
export function ConfirmPayEmptyState({
  net,
  onConfirm,
  onManual,
}: {
  net: number
  onConfirm: () => void
  onManual: () => void
}) {
  return (
    <div className="px-3 py-4">
      <div className="rounded-lg border border-brand-200 bg-brand-50/50 px-3 py-2.5">
        <p className="text-[11px] font-semibold text-brand-700">
          先干活，客户确认收货后再来记收款，完全来得及
        </p>
        <p className="mt-1 text-[11px] leading-relaxed text-ink-500">
          客户（或中介）点头的那一刻点下面的按钮：记一笔应收、把今天存成确认收货日，
          之后超过账期还没到账会自动标逾期。
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={onConfirm}>
            <CheckCircle2 size={13} /> 客户确认收货了 · 记应收{net > 0 ? ' ' + money(net) : ''}
          </Button>
          <span className="text-[10px] text-ink-400">金额按剩余待收预填，可改</span>
        </div>
        <button
          onClick={onManual}
          className="mt-2 text-[10px] text-ink-400 underline decoration-dotted hover:text-ink-600"
        >
          收定金或分几次结？手动添加
        </button>
      </div>
    </div>
  )
}

// 中介项目的收款空态：强调「就一笔」，而不是引导用户去拆分期。
// 两种记法：要盯的提前记约定日（超时自动标逾期）；
// 平台自动确认、稳到账的，等钱到了直接记一笔已收。
export function BrokerEmptyState({
  net,
  broker,
  onAdd,
  onInstant,
  onDivide,
}: {
  net: number
  broker?: string
  onAdd: () => void
  onInstant: () => void
  onDivide: () => void
}) {
  return (
    <div className="px-3 py-4">
      <div className="rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2.5">
        <p className="text-[11px] font-semibold text-amber-800">
          这个项目走中介，通常只有一笔收款
        </p>
        <p className="mt-1 text-[11px] leading-relaxed text-ink-500">
          客户把钱付给{broker ? '「' + broker + '」' : '中介'}，你开发交付、客户确认收货后，
          中介再结给你。所以只需要记一条：<b className="text-ink-700">中介欠你多少、说好哪天结</b>。
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={onAdd}>
            <Plus size={13} /> 记中介结款{net > 0 ? ' ' + money(net) : ''}
          </Button>
          <Button size="sm" variant="outline" onClick={onInstant}>
            <CheckCircle2 size={13} /> 钱已到账 · 直接记已收
          </Button>
        </div>
        <p className="mt-1.5 text-[10px] leading-relaxed text-ink-400">
          左边提前记好约定日期，到点没到账自动标逾期；像平台自动确认收货、次月必结的，
          用右边等钱到了记一笔就行。
        </p>
        <button
          onClick={onDivide}
          className="mt-2 text-[10px] text-ink-400 underline decoration-dotted hover:text-ink-600"
        >
          中介也分几次给？手动添加多笔
        </button>
      </div>
    </div>
  )
}
