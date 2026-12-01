// 本地时区的今天，YYYY-MM-DD，用作确认收货日、打卡日的默认值
export function todayInput() {
  const d = new Date()
  const p = (x: number) => String(x).padStart(2, '0')
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate())
}

// 项目页点徽章推进状态：常用三步循环，待验收点一下算完成
export function nextTaskStatus(s: string) {
  if (s === 'todo') return 'doing'
  if (s === 'doing' || s === 'review') return 'done'
  return 'todo'
}
