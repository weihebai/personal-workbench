import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Wallet } from 'lucide-react'
import { api, errMsg } from '@/lib/api'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Input'
import { Card } from '@/components/ui/Layout'

type Msg = { type: 'ok' | 'err'; text: string }

export default function PaymentSettings() {
  const qc = useQueryClient()
  // 收款账期：确认收货后 N 天还没到账就算逾期（只影响没填约定日的收款）
  const { data: settings } = useQuery({
    queryKey: ['settings'],
    queryFn: async () => (await api.get<Record<string, string>>('/settings')).data,
  })
  const [creditDays, setCreditDays] = useState('')
  const [settingsMsg, setSettingsMsg] = useState<Msg | null>(null)
  useEffect(() => {
    if (settings?.paymentCreditDays) setCreditDays(settings.paymentCreditDays)
  }, [settings])

  const saveSettings = useMutation({
    mutationFn: async () => (await api.put('/settings', { paymentCreditDays: creditDays })).data,
    onSuccess: () => {
      setSettingsMsg({ type: 'ok', text: '账期已更新' })
      // 逾期是后端读取时现算的，改完要刷新各处列表
      qc.invalidateQueries({ queryKey: ['payments'] })
      qc.invalidateQueries({ queryKey: ['projects'] })
      qc.invalidateQueries({ queryKey: ['project'] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
    },
    onError: (e) => setSettingsMsg({ type: 'err', text: errMsg(e) }),
  })

  return (
    <Card>
      <h3 className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold text-ink-900">
        <Wallet size={14} className="text-emerald-500" /> 收款
      </h3>
      <Field label="收款账期（天）" hint="确认收货后 N 天还没到账，自动标逾期（只影响没填约定日的收款）">
        <Input
          value={creditDays}
          onChange={(e) => setCreditDays(e.target.value.replace(/\D/g, ''))}
          inputMode="numeric"
          className="w-24"
          placeholder="7"
        />
      </Field>
      {settingsMsg && (
        <div
          className={
            settingsMsg.type === 'ok'
              ? 'mt-2 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs text-emerald-700'
              : 'mt-2 rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-600'
          }
        >
          {settingsMsg.text}
        </div>
      )}
      <Button
        size="sm"
        className="mt-2"
        loading={saveSettings.isPending}
        onClick={() => {
          setSettingsMsg(null)
          saveSettings.mutate()
        }}
      >
        保存
      </Button>
    </Card>
  )
}
