import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useOutletContext } from 'react-router-dom'
import { CheckCircle2, Pencil, Plus, Trash2, Wallet } from 'lucide-react'
import { api, type Payment } from '@/lib/api'
import { Button } from '@/components/ui/Button'
import { Badge, Card } from '@/components/ui/Layout'
import { confirmDelete } from '@/components/ui/Confirm'
import { PaymentFormDialog } from '../PaymentFormDialog'
import { Metric } from './ProjectMetrics'
import { BrokerEmptyState, ConfirmPayEmptyState } from './PaymentEmptyStates'
import { RecordPaymentDialog } from './RecordPaymentDialog'
import { cn, money, fmtDate, minutesToHours, dictOf, PAYMENT_STATUS } from '@/lib/utils'
import type { ProjectDetail } from './useProjectDetail'

// 财务页签：金额摘要 + 收款记录
export default function FinanceTab() {
  const { detail } = useOutletContext<{ detail: ProjectDetail }>()
  const p = detail.project
  const qc = useQueryClient()

  // undefined=关闭, null=新建（手动填写）, 对象=编辑
  const [payDialog, setPayDialog] = useState<Payment | null | undefined>(undefined)
  // 新增收款的唯一入口：先选记录方式，再进表单
  const [recordOpen, setRecordOpen] = useState(false)

  const paymentChanged = () => {
    qc.invalidateQueries({ queryKey: ['project', String(p.id)] })
    qc.invalidateQueries({ queryKey: ['projects'] })
    qc.invalidateQueries({ queryKey: ['dashboard'] })
    qc.invalidateQueries({ queryKey: ['dashboard-badges'] })
  }

  const delPay = useMutation({
    mutationFn: async (pid: number) => api.delete('/payments/' + pid),
    onSuccess: paymentChanged,
  })

  // 一键到账：paidDate 不传，后端会自动填今天
  const markReceived = useMutation({
    mutationFn: async (pay: Payment) => api.put('/payments/' + pay.id, { ...pay, status: 'received' }),
    onSuccess: paymentChanged,
  })

  // 收款记录的是实际到账（已扣抽成）的钱，进度和待收都要基于净合同额，
  // 否则会把抽成那部分算成一笔永远收不到的欠款。
  const netQuote = p.netQuote ?? p.quote
  const pct = netQuote > 0 ? Math.min(100, (p.received / netQuote) * 100) : 0
  const remain = netQuote - p.received
  // 走中介的项目：客户把钱付给中介，交付验收后中介一次性结给我。
  // 这种没有「首款/尾款」的概念，收款引导要跟直客项目区分开。
  const isBroker = (p.commission ?? 0) > 0
  const isHourly = p.billingMode === 'hourly'
  // 公司项目不走自己的收款流程
  const isCompany = p.kind === 'company'
  const workMinutes = (detail.workLogs ?? []).reduce((s, l) => s + l.minutes, 0)

  if (isCompany) {
    return (
      <Card>
        <p className="py-6 text-center text-xs text-ink-400">公司项目不走个人收款流程，这里没有收款记录</p>
      </Card>
    )
  }

  return (
    <div className="space-y-3">
      {/* 金额摘要：合同、已收、待收、毛利，一眼看清这笔钱的分账 */}
      <Card padding={false}>
        <div className="border-b border-[var(--border)] px-3 py-2">
          <h3 className="text-xs font-semibold text-ink-900">金额</h3>
        </div>
        <div className="space-y-2.5 px-3 py-2.5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Metric label={isHourly ? '应结金额' : '合同金额'} value={money(p.quote)} />
            <Metric label="已收" value={money(p.received)} tone="emerald" />
            <Metric label="待收" value={money(remain > 0 ? remain : 0)} tone="amber" />
            {/* 毛利按净额算：成本是为拿下净额花的，拿含抽成的合同额去减会把抽成算成利润 */}
            <Metric
              label="成本 / 毛利"
              value={money(p.cost, false) + ' / ' + money((p.netQuote ?? p.quote) - p.cost, false)}
            />
          </div>

          {isHourly && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-cyan-200 bg-cyan-50/60 px-2.5 py-1.5 text-[11px] text-cyan-800">
              <span className="font-semibold">按工时计费</span>
              <span>时薪 {money(p.hourlyRate)}/小时</span>
              <span>
                累计 <b className="tabular">{minutesToHours(workMinutes)}</b> · 应结{' '}
                <b className="tabular">{money(p.quote)}</b>
              </span>
            </div>
          )}

          {p.commissionType !== 'none' && p.commission > 0 && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-amber-200 bg-amber-50/60 px-2.5 py-1.5 text-[11px]">
              <span className="font-semibold text-amber-800">
                中介抽成 {p.commissionType === 'pct' ? p.commissionRate + '%' : money(p.commissionRate)}
              </span>
              <span className="text-ink-500">
                抽走 <b className="tabular text-amber-700">-{money(p.commission)}</b>
              </span>
              <span className="text-ink-500">
                你到手 <b className="tabular text-emerald-600">{money(p.netQuote)}</b>
              </span>
              {p.broker && <span className="text-ink-400">渠道：{p.broker}</span>}
            </div>
          )}

          <div className="h-2 overflow-hidden rounded-full bg-ink-100">
            <div
              className={cn('h-full rounded-full', pct >= 100 ? 'bg-emerald-500' : 'bg-brand-500')}
              style={{ width: pct + '%' }}
            />
          </div>
        </div>
      </Card>

      {/* 收款记录 */}
      <Card padding={false}>
        <div className="flex items-center justify-between border-b border-[var(--border)] px-3 py-2">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold text-ink-900">
            <Wallet size={13} className="text-emerald-600" /> 收款记录
            <span className="text-[10px] font-normal text-ink-400">({detail.payments.length})</span>
          </h3>
          {/* 没有记录时空态里已经给了入口，这里不重复 */}
          {detail.payments.length > 0 && (
            <Button size="sm" variant="outline" onClick={() => setRecordOpen(true)}>
              <Plus size={13} /> 记录收款
            </Button>
          )}
        </div>

        {detail.payments.length === 0 ? (
          isBroker ? (
            <BrokerEmptyState net={remain} broker={p.broker} onRecord={() => setRecordOpen(true)} />
          ) : (
            <ConfirmPayEmptyState net={remain} onRecord={() => setRecordOpen(true)} />
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-[10px] uppercase tracking-wide text-ink-400">
                  <th className="px-3 py-1.5 font-medium">款项</th>
                  <th className="px-2 py-1.5 font-medium">金额</th>
                  <th className="px-2 py-1.5 font-medium">到期日</th>
                  <th className="px-2 py-1.5 font-medium">到账日</th>
                  <th className="px-2 py-1.5 font-medium">状态</th>
                  <th className="px-2 py-1.5" />
                </tr>
              </thead>
              <tbody>
                {detail.payments.map((pay) => {
                  const ps = dictOf(PAYMENT_STATUS, pay.status)
                  return (
                    <tr key={pay.id} className="border-b border-[var(--border)] last:border-0 hover:bg-ink-50/60">
                      <td className="px-3 py-1.5 font-medium text-ink-900">{pay.title || '—'}</td>
                      <td className="tabular px-2 py-1.5 font-semibold text-ink-900">{money(pay.amount)}</td>
                      <td className="tabular px-2 py-1.5 text-ink-500">
                        {pay.planDate ? (
                          fmtDate(pay.planDate)
                        ) : pay.dueDate ? (
                          <span className="text-ink-400">账期至 {fmtDate(pay.dueDate)}</span>
                        ) : (
                          '—'
                        )}
                        {pay.overdue && (
                          <span className="ml-1 rounded bg-red-50 px-1 text-[9px] font-medium text-red-600">
                            逾期 {pay.daysLate} 天
                          </span>
                        )}
                      </td>
                      <td className="tabular px-2 py-1.5 text-ink-500">{fmtDate(pay.paidDate)}</td>
                      <td className="px-2 py-1.5">
                        <Badge soft={ps.soft} dot={ps.color}>
                          {ps.label}
                        </Badge>
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        {pay.status !== 'received' && (
                          <Button variant="ghost" size="icon" title="标记到账" onClick={() => markReceived.mutate(pay)}>
                            <CheckCircle2 size={13} className="text-emerald-500" />
                          </Button>
                        )}
                        <Button variant="ghost" size="icon" onClick={() => setPayDialog(pay)}>
                          <Pencil size={12} />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={async () => {
                            if (await confirmDelete('收款')) delPay.mutate(pay.id)
                          }}
                        >
                          <Trash2 size={12} className="text-red-400" />
                        </Button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {payDialog !== undefined && (
        <PaymentFormDialog payment={payDialog} defaultProjectId={p.id} onClose={() => setPayDialog(undefined)} />
      )}
      {recordOpen && (
        <RecordPaymentDialog
          projectId={p.id}
          remain={remain}
          broker={p.broker}
          onClose={() => setRecordOpen(false)}
        />
      )}
    </div>
  )
}
