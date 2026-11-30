// 提醒时间显示成「01-02 15:04」，卡片上一眼看出什么时候提醒
export function fmtRemind(v: string) {
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return ''
  const p = (x: number) => String(x).padStart(2, '0')
  return p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes())
}

// 打回原因追加到备注末尾，不覆盖 AI 留下的交付物与自检记录
export function withRejectNote(note: string, reason: string) {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  const base = note.trimEnd()
  return `${base ? base + '\n\n' : ''}──────\n【打回 ${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}】${reason}`
}
