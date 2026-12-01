import { useState } from 'react'
import { CheckCircle2, HandCoins, Pencil, Wallet } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Layout'
import { money } from '@/lib/utils'
import { PaymentFormDialog } from '../PaymentFormDialog'
import { todayInput } from './projectHelpers'

type Mode = 'broker' | 'instant' | 'confirm' | 'manual'

/**
 * 收款录入的唯一入口：先选记录方式，再进表单。
 * 三种快捷方式的预填与拆分前各自独立入口时完全一致，只是收在同一个按钮后面。
 */
export function RecordPaymentDialog({
  projectId,
  remain,
  broker,
  onClose,
}: {
  projectId: number
  remain: number
  broker?: string
  onClose: () => void
}) {
  const [mode, setMode] = useState<Mode | null>(null)
  const amount = remain > 0 ? remain : undefined

  if (mode === null) {
    return (
      <Dialog
        open
        onClose={onClose}
        title="记录收款"
        description="按这笔钱当时的情况选一种记法，金额和日期都会先填好，随时可改"
        footer={
          <Button variant="outline" onClick={onClose}>
            取消
          </Button>
        }
      >
        <div className="space-y-2">
          <ModeRow
            icon={<HandCoins size={14} />}
            title="中介结款"
            amount={amount}
            desc={`客户把钱付给${broker ? '「' + broker + '」' : '中介'}，你交付验收后中介结给你。记下中介欠你多少、约好哪天结，到点没到账自动标逾期。`}
            onClick={() => setMode('broker')}
          />
          <ModeRow
            icon={<CheckCircle2 size={14} />}
            title="钱已到账 · 直接记已收"
            amount={amount}
            desc="平台自动确认收货、次月必结的款，不用提前盯着，到账当天记一笔就行。"
            onClick={() => setMode('instant')}
          />
          <ModeRow
            icon={<Wallet size={14} />}
            title="客户确认收货 · 记应收"
            amount={amount}
            desc="直客项目：客户点头那天点这里，记一笔应收、把今天存成确认收货日，账期从这天起算。"
            onClick={() => setMode('confirm')}
          />
          <ModeRow
            icon={<Pencil size={14} />}
            title="手动填写"
            desc="定金、分几次结，或需要自己填所有字段时用这个。"
            onClick={() => setMode('manual')}
          />
        </div>
      </Dialog>
    )
  }

  if (mode === 'broker') {
    return (
      <PaymentFormDialog
        payment={null}
        defaultProjectId={projectId}
        defaultTitle="中介结款"
        defaultAmount={amount}
        hintText={`走中介的项目通常就一笔：客户把钱付给中介，你交付验收后中介结给你。填上${broker ? '「' + broker + '」' : '中介'}说的结款日期，到点没到账会自动标逾期。`}
        onClose={onClose}
      />
    )
  }

  if (mode === 'instant') {
    return (
      <PaymentFormDialog
        payment={null}
        defaultProjectId={projectId}
        defaultTitle="中介结款"
        defaultAmount={amount}
        defaultStatus="received"
        defaultPaidDate={todayInput()}
        hintText="适合平台自动确认收货、次月必结的款：不用提前盯着，钱到账当天记一笔就行。"
        onClose={onClose}
      />
    )
  }

  if (mode === 'confirm') {
    return (
      <PaymentFormDialog
        payment={null}
        defaultProjectId={projectId}
        defaultTitle="验收结款"
        defaultAmount={amount}
        defaultConfirmDate={todayInput()}
        confirmDelivery
        hintText="已按今天记下「客户确认收货」。约定日留空的话，拖过账期还没到账会自动标逾期；项目状态也会一起切成「已交付」。"
        onClose={onClose}
      />
    )
  }

  return <PaymentFormDialog payment={null} defaultProjectId={projectId} onClose={onClose} />
}

function ModeRow({
  icon,
  title,
  desc,
  amount,
  onClick,
}: {
  icon: React.ReactNode
  title: string
  desc: string
  amount?: number
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-start gap-2.5 rounded-lg border border-[var(--border)] px-3 py-2.5 text-left transition-colors hover:border-brand-300 hover:bg-brand-50/40"
    >
      <span className="mt-0.5 shrink-0 text-ink-400">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-xs font-semibold text-ink-900">
          {title}
          {amount !== undefined && (
            <span className="tabular text-[11px] font-normal text-ink-400">预填 {money(amount)}</span>
          )}
        </span>
        <span className="mt-0.5 block text-[11px] leading-relaxed text-ink-500">{desc}</span>
      </span>
    </button>
  )
}
