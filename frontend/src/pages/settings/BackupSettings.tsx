import { useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { DatabaseBackup, Download, Upload } from 'lucide-react'
import { api, errMsg } from '@/lib/api'
import { Button } from '@/components/ui/Button'
import { Card, Dialog } from '@/components/ui/Layout'

type Msg = { type: 'ok' | 'err'; text: string }

function fmtSize(n: number) {
  if (n >= 1024 * 1024) return (n / 1024 / 1024).toFixed(1) + ' MB'
  if (n >= 1024) return (n / 1024).toFixed(0) + ' KB'
  return n + ' B'
}

export default function BackupSettings() {
  // 备份与迁移
  const qc = useQueryClient()
  const [backupMsg, setBackupMsg] = useState<Msg | null>(null)
  const [exporting, setExporting] = useState(false)
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [progress, setProgress] = useState(0)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // 导出是流式下载，备份包可能不小，单独关掉默认 20s 超时
  async function doExport() {
    setExporting(true)
    setBackupMsg(null)
    try {
      const res = await api.get('/backup/export', { responseType: 'blob', timeout: 0 })
      const url = URL.createObjectURL(res.data)
      const a = document.createElement('a')
      const now = new Date()
      const pad = (n: number) => String(n).padStart(2, '0')
      a.href = url
      a.download = `workbench-backup-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}.zip`
      a.click()
      URL.revokeObjectURL(url)
      setBackupMsg({ type: 'ok', text: '备份包已生成并开始下载' })
    } catch (e) {
      setBackupMsg({ type: 'err', text: errMsg(e, '导出失败') })
    } finally {
      setExporting(false)
    }
  }

  const importBackup = useMutation({
    mutationFn: async (file: File) => {
      const fd = new FormData()
      fd.append('file', file)
      return await api.post('/backup/import', fd, {
        timeout: 0,
        onUploadProgress: (e) => {
          if (e.total) setProgress(Math.round((e.loaded / e.total) * 100))
        },
      })
    },
    onSuccess: (res) => {
      const files = (res.data as { filesRestored?: number })?.filesRestored ?? 0
      setBackupMsg({
        type: 'ok',
        text: `导入完成${files > 0 ? `，恢复图片 ${files} 张` : ''}，页面即将刷新…`,
      })
      setPendingFile(null)
      qc.invalidateQueries()
      setTimeout(() => window.location.reload(), 1200)
    },
    onError: (e) => {
      setBackupMsg({ type: 'err', text: errMsg(e, '导入失败') })
      setPendingFile(null)
    },
  })

  return (
    <>
      <Card className="lg:col-span-2">
        <h3 className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold text-ink-900">
          <DatabaseBackup size={14} className="text-violet-500" /> 备份与迁移
        </h3>
        <p className="mb-3 text-xs leading-relaxed text-ink-400">
          备份是一个 zip 包：完整数据库（含已删除记录）+ 全部图片。换服务器时，在新部署的设置页导入这个包即可完成迁移。
          导入会<b className="text-ink-600">覆盖当前全部数据</b>，不可恢复。
        </p>
        {backupMsg && (
          <div
            className={
              backupMsg.type === 'ok'
                ? 'mb-3 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs text-emerald-700'
                : 'mb-3 rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-600'
            }
          >
            {backupMsg.text}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" loading={exporting} onClick={doExport}>
            <Download size={14} /> 导出备份
          </Button>
          <Button
            size="sm"
            variant="secondary"
            loading={importBackup.isPending}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={14} /> 导入备份
          </Button>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept=".zip"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) {
              setBackupMsg(null)
              setProgress(0)
              setPendingFile(f)
            }
          }}
        />
      </Card>
      <Dialog
        open={!!pendingFile}
        onClose={() => {
          if (!importBackup.isPending) setPendingFile(null)
        }}
        title="确认导入备份"
        description={pendingFile ? `${pendingFile.name}（${fmtSize(pendingFile.size)}）` : undefined}
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              disabled={importBackup.isPending}
              onClick={() => setPendingFile(null)}
            >
              取消
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={importBackup.isPending}
              onClick={() => pendingFile && importBackup.mutate(pendingFile)}
            >
              覆盖导入
            </Button>
          </>
        }
      >
        <div className="rounded-lg bg-red-50 px-3 py-2.5 text-xs leading-relaxed text-red-700">
          导入会用备份包<b>覆盖当前全部数据</b>（项目、任务、客户、图片等），此操作不可恢复。
          建议先「导出备份」留一份当前数据再操作。
        </div>
        {importBackup.isPending && (
          <div className="mt-3">
            <div className="mb-1 flex justify-between text-[11px] text-ink-400">
              <span>正在上传备份包</span>
              <span>{progress}%</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-ink-100">
              <div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${progress}%` }} />
            </div>
          </div>
        )}
        <p className="mt-3 text-[11px] leading-relaxed text-ink-400">
          导入完成后如登录态失效，用备份包里的账号密码重新登录即可。
        </p>
      </Dialog>
    </>
  )
}
