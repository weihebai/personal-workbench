import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { KeyRound, User } from 'lucide-react'
import { api, errMsg } from '@/lib/api'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Input'
import { Card } from '@/components/ui/Layout'

type Msg = { type: 'ok' | 'err'; text: string }

export default function AccountSettings() {
  const [oldPassword, setOld] = useState('')
  const [newPassword, setNew] = useState('')
  const [msg, setMsg] = useState<Msg | null>(null)

  const { data: me } = useQuery({
    queryKey: ['me'],
    queryFn: async () => (await api.get('/auth/me')).data,
  })

  const change = useMutation({
    mutationFn: async () => (await api.post('/auth/password', { oldPassword, newPassword })).data,
    onSuccess: () => {
      setMsg({ type: 'ok', text: '密码已更新' })
      setOld('')
      setNew('')
    },
    onError: (e) => setMsg({ type: 'err', text: errMsg(e) }),
  })

  return (
    <Card>
      <h3 className="mb-3 flex items-center gap-1.5 text-[13px] font-semibold text-ink-900">
        <User size={14} className="text-brand-500" /> 账号
      </h3>
      <div className="mb-3 flex items-center gap-2.5 rounded-lg bg-ink-50 px-3 py-2">
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-500 text-sm font-bold text-white">
          {(me?.nickname || me?.username || '?').slice(0, 1)}
        </div>
        <div>
          <p className="text-xs font-semibold text-ink-900">{me?.nickname || me?.username || '—'}</p>
          <p className="text-[10px] text-ink-400">@{me?.username || '—'}</p>
        </div>
      </div>

      <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-ink-700">
        <KeyRound size={13} /> 修改密码
      </h4>
      <div className="space-y-2.5">
        <Field label="原密码">
          <Input type="password" value={oldPassword} onChange={(e) => setOld(e.target.value)} />
        </Field>
        <Field label="新密码" hint="至少 6 位">
          <Input type="password" value={newPassword} onChange={(e) => setNew(e.target.value)} />
        </Field>
        {msg && (
          <div
            className={
              msg.type === 'ok'
                ? 'rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs text-emerald-700'
                : 'rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-600'
            }
          >
            {msg.text}
          </div>
        )}
        <Button
          size="sm"
          loading={change.isPending}
          onClick={() => {
            if (!oldPassword || newPassword.length < 6) {
              setMsg({ type: 'err', text: '请填写原密码，新密码至少 6 位' })
              return
            }
            setMsg(null)
            change.mutate()
          }}
        >
          更新密码
        </Button>
      </div>
    </Card>
  )
}
