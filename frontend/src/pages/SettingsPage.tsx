import { Server, ShieldCheck, Info } from 'lucide-react'
import { Card, PageHeader } from '@/components/ui/Layout'
import AccountSettings from './settings/AccountSettings'
import R2Settings from './settings/R2Settings'
import SmtpSettings from './settings/SmtpSettings'
import PaymentSettings from './settings/PaymentSettings'
import McpSettings from './settings/McpSettings'
import BackupSettings from './settings/BackupSettings'
import ContentKindsSettings from './settings/ContentKindsSettings'

export default function SettingsPage() {
  return (
    <div>
      <PageHeader title="设置" desc="账号与系统信息" />

      <div className="grid gap-3 lg:grid-cols-2">
        <AccountSettings />

        <div className="space-y-3">
          <R2Settings />

          <SmtpSettings />

          <PaymentSettings />

          <Card>
            <h3 className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold text-ink-900">
              <Server size={14} className="text-sky-500" /> 部署信息
            </h3>
            <dl className="space-y-1.5 text-xs">
              <Row k="访问方式" v="Cloudflare Tunnel（源站不开放端口）" />
              <Row k="数据存储" v="SQLite，单文件，容器内 /app/data" />
              <Row k="备份迁移" v="下方「备份与迁移」一键导出 / 导入" />
              <Row k="登录保护" v="JWT + 密码哈希 + 失败限流（5 次锁 10 分钟）" />
            </dl>
          </Card>

          <Card>
            <h3 className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold text-ink-900">
              <ShieldCheck size={14} className="text-emerald-500" /> 安全提示
            </h3>
            <div className="flex gap-2 rounded-lg bg-amber-50 px-2.5 py-2 text-[11px] leading-relaxed text-amber-800">
              <Info size={13} className="mt-0.5 shrink-0" />
              <span>
                若仍在使用初始密码，请立即修改。该工作台保存客户联系方式与收款信息，请勿分享访问地址，
                如需更强保护可在 Cloudflare 侧开启 Access 应用层鉴权。
              </span>
            </div>
          </Card>
        </div>

        <McpSettings />

        <ContentKindsSettings />

        <BackupSettings />
      </div>
    </div>
  )
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex gap-3">
      <dt className="w-20 shrink-0 text-ink-400">{k}</dt>
      <dd className="text-ink-700">{v}</dd>
    </div>
  )
}
