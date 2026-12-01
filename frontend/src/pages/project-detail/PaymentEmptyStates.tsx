import { HandCoins } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { money } from '@/lib/utils'

// 直客项目的收款空态：先干活后收钱，这里空着才正常。
// 点进去再选「客户确认收货」还是别的记法，主按钮只留一个。
export function ConfirmPayEmptyState({ net, onRecord }: { net: number; onRecord: () => void }) {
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
          <Button size="sm" onClick={onRecord}>
            <HandCoins size={13} /> 记录收款{net > 0 ? ' ' + money(net) : ''}
          </Button>
          <span className="text-[10px] text-ink-400">金额按剩余待收预填，可改</span>
        </div>
      </div>
    </div>
  )
}

// 中介项目的收款空态：强调「就一笔」，而不是引导用户去拆分期。
export function BrokerEmptyState({
  net,
  broker,
  onRecord,
}: {
  net: number
  broker?: string
  onRecord: () => void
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
          <Button size="sm" onClick={onRecord}>
            <HandCoins size={13} /> 记录收款{net > 0 ? ' ' + money(net) : ''}
          </Button>
          <span className="text-[10px] text-ink-400">提前记约定日，或钱到账当天记已收</span>
        </div>
      </div>
    </div>
  )
}
