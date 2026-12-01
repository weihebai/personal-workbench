import axios from 'axios'

export const api = axios.create({
  baseURL: '/api',
  timeout: 20000,
})

const TOKEN_KEY = 'wb_token'

export function getToken() {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(t: string | null) {
  if (t) localStorage.setItem(TOKEN_KEY, t)
  else localStorage.removeItem(TOKEN_KEY)
}

api.interceptors.request.use((cfg) => {
  const t = getToken()
  if (t) cfg.headers.Authorization = `Bearer ${t}`
  return cfg
})

api.interceptors.response.use(
  (res) => res,
  (err) => {
    const status = err?.response?.status
    const url: string = err?.config?.url ?? ''
    // 改密码接口对「原密码错误」也返回 401，不能当成登录过期把用户踢出去
    const credentialCheck = url.includes('/auth/login') || url.includes('/auth/password')
    if (status === 401 && !credentialCheck) {
      setToken(null)
      if (!location.pathname.startsWith('/login')) location.href = '/login'
    }
    return Promise.reject(err)
  },
)

export function errMsg(e: any, fallback = '操作失败') {
  return e?.response?.data?.error || e?.message || fallback
}

/* ---------- 类型 ---------- */

export interface FilingMonitor {
  id: number
  name: string
  provider: 'wechat' | 'aliyun'
  baOrderId: string
  nodeId: string
  title: string
  progressInfo: string
  projectId: number | null
  enabled: boolean
  sessionState: 'disconnected' | 'connected' | 'expired'
  accountId: string
  status: number | null
  statusText: string
  lastCheckedAt: string | null
  lastSuccessAt: string | null
  lastError: string
  notificationError: string
}

export interface FilingLogin {
  state: 'waiting' | 'scanned' | 'confirmed' | 'connected' | 'expired'
  qrCode: string
  expiresAt: string
}

export interface Paged<T> {
  items: T[]
  total: number
  page: number
  size: number
  pages: number
}

export interface Project {
  id: number
  name: string
  kind: 'company' | 'outsource' | 'personal'
  status: string
  summary: string
  sourcePath: string
  onlineUrl: string
  adminUrl: string
  gitRepo: string
  deployAt: string
  techStack: string
  clientId?: number | null
  quote: number
  cost: number
  /** fixed 固定总价 / hourly 按工时计费 */
  billingMode: 'fixed' | 'hourly'
  /** 时薪（元/小时），仅按工时计费时有意义 */
  hourlyRate: number
  commissionType: 'none' | 'pct' | 'fixed'
  commissionRate: number
  broker: string
  /** 抽成金额（只读，后端计算） */
  commission: number
  /** 扣完抽成后应得的合同额（只读） */
  netQuote: number
  startDate?: string | null
  dueDate?: string | null
  estimateMinutes: number
  actualMinutes: number
  note: string
  received: number
  tags: string[]
  createdAt: string
  updatedAt: string
  milestoneTotal: number
  milestoneDone: number
  nextMilestone: string
  nextDueIn?: number | null
  /** 客户提报链接的 Token；空表示还没生成 */
  feedbackToken?: string | null
  /** 提报链接路径，如 /feedback/xxxxx */
  feedbackPath?: string
}

export interface Payment {
  id: number
  projectId: number
  title: string
  amount: number
  status: 'pending' | 'received' | 'overdue'
  /** 确认收货日：没填约定日时，从这天起算账期 */
  confirmDate?: string | null
  planDate?: string | null
  paidDate?: string | null
  note: string
  /** 约定日已过但还没到账，由后端按日期算出来 */
  overdue?: boolean
  daysLate?: number
  /** 生效到期日：约定日，没填则按确认收货+账期推，由后端算出来 */
  dueDate?: string | null
  projectName?: string
}

/** 工时记录：按工时计费的项目逐次记录时长和工作内容 */
export interface WorkLog {
  id: number
  projectId: number
  workDate: string
  minutes: number
  content: string
  createdAt: string
  updatedAt: string
}

export interface Task {
  id: number
  /** 任务号，如 T-000012，发给 AI 定位用 */
  no?: string
  title: string
  desc: string
  projectId?: number | null
  clientId?: number | null
  status: 'todo' | 'doing' | 'review' | 'done' | 'canceled' | 'archived'
  priority: 'low' | 'normal' | 'high' | 'urgent'
  kind: string
  /** GTD 归类桶：收集箱 / 下一步行动 / 等待他人 / 将来也许 */
  bucket: 'inbox' | 'next' | 'waiting' | 'someday'
  /** 等待谁（bucket=waiting 时有意义） */
  waitingFor: string
  /** 跟进/复查日期 */
  followUpAt?: string | null
  /** 验收标准：一行一条，任务完成的判定依据。AI 完成后流转到 review 待人工验收 */
  acceptCriteria: string
  dueDate?: string | null
  /** 生活待办的提醒时间（到点发邮件） */
  remindAt?: string | null
  remindDays: number
  estimateMinutes: number
  actualMinutes: number
  budget: number
  doneAt?: string | null
  note: string
  dueState?: 'normal' | 'soon' | 'overdue' | ''
  projectName?: string
  clientName?: string
  createdAt: string
  /** 子任务清单（只有详情里带，列表只给计数） */
  subtasks?: Subtask[]
  subtaskDone?: number
  subtaskTotal?: number
}

/** 任务内部的步骤 */
export interface Subtask {
  id: number
  taskId: number
  title: string
  done: boolean
  sort: number
}

/** 图片附件：文件在服务器磁盘上，这里只有元数据 */
export interface Attachment {
  id: number
  hash: string
  name: string
  mime: string
  size: number
  width: number
  height: number
  taskId?: number | null
  projectId?: number | null
  contentId?: number | null
  ticketId?: number | null
  url: string
  createdAt: string
}

export interface Reminder {
  id: number
  title: string
  category: 'certificate' | 'domain' | 'server' | 'client' | 'other'
  projectId?: number | null
  target: string
  expireAt: string
  remindDays: number
  issuer: string
  autoRenew: boolean
  enabled: boolean
  archived: boolean
  note: string
  state?: 'normal' | 'soon' | 'expired'
  daysLeft?: number
  projectName?: string
}

export interface Client {
  id: number
  name: string
  contact: string
  phone: string
  wechat: string
  source: string
  note: string
}

export interface Milestone {
  id: number
  projectId: number
  title: string
  expect: string
  status: 'waiting' | 'done' | 'delayed' | 'canceled'
  sort: number
  startDate?: string | null
  dayType: 'workday' | 'natural'
  days: number
  dueDate?: string | null
  remindDays: number
  doneAt?: string | null
  note: string
  projectName?: string
  daysLeft?: number | null
  state?: 'normal' | 'soon' | 'overdue'
  createdAt: string
}

export interface DashboardData {
  counts: {
    projects: number
    activeProjects: number
    unpaidProjects: number
    todoTasks: number
    doingTasks: number
    overdueTasks: number
    remindersSoon: number
    remindersExpired: number
    followUps: number
  }
  finance: {
    quote: number
    cost: number
    received: number
    pending: number
    /** 预估利润 = 净合同额 - 成本 */
    profit: number
    /** 已实现利润 = 已收 - 成本 */
    profitRealized: number
    unreceived: number
    /** 中介抽成总额 */
    commission: number
    /** 扣完抽成的净合同额 */
    netQuote: number
  }
  monthly: { month: string; quote: number; received: number }[]
  byKind: { kind: string; count: number; quote: number; received: number }[]
  overdueTasks: Task[]
  pendingPayments: Payment[]
  soonReminders: Reminder[]
  followUps: FollowUp[]
}

export interface FollowUp {
  id: number
  title: string
  expect: string
  projectId: number
  projectName: string
  dueDate: string
  daysLeft: number
  status: 'waiting' | 'delayed'
  remindDays: number
}

/** 灵感记录：先存下来，之后慢慢消化 */
export interface Idea {
  id: number
  title: string
  url: string
  source: 'wechat' | 'github' | 'article' | 'video' | 'note' | 'other'
  content: string
  note: string
  status: 'inbox' | 'reading' | 'digested' | 'archived'
  star: number
  tags: string
  projectId?: number | null
  projectName?: string
  tagList: string[]
  readingMins: number
  /** 已经整理出的内容 id，0 表示还没有 */
  contentId: number
  createdAt: string
  updatedAt: string
}

export interface IdeaStats {
  byStatus: { inbox: number; reading: number; digested: number; archived: number }
  total: number
  starred: number
}

/* ---------- 内容库 ---------- */

export type ContentKind = 'pitfall' | 'article' | 'client' | 'note'
export type ContentStatus = 'draft' | 'ready' | 'published' | 'archived'

export interface Content {
  id: number
  title: string
  kind: ContentKind
  status: ContentStatus
  /** 列表接口不返回正文，只有详情才有 */
  body?: string
  tags: string
  sourceIdeaId?: number | null
  projectId?: number | null
  clientId?: number | null
  shareExpiresAt?: string | null
  /** 以下为后端回填的只读字段 */
  tagList: string[]
  projectName?: string
  clientName?: string
  sourceIdeaTitle?: string
  shareEnabled: boolean
  shareExpired: boolean
  sharePath?: string
  excerpt: string
  attachmentCount: number
  coverUrl?: string
  createdAt: string
  updatedAt: string
}

export interface ContentStats {
  total: number
  byKind: Record<ContentKind, number>
  byStatus: Record<ContentStatus, number>
  shared: number
}

export interface ContentInput {
  title: string
  kind: ContentKind
  status: ContentStatus
  body: string
  tags: string
  projectId?: number | null
  clientId?: number | null
}

export interface PublicContent {
  title: string
  body: string
  tags: string[]
  updatedAt: string
  attachments: { url: string; width: number; height: number }[]
}

/* ---------- 工单（客户反馈） ---------- */

export type TicketStatus = 'pending' | 'doing' | 'waiting' | 'closed'

/** 工单沟通记录。visibility=internal 的条目只在内部详情出现 */
export interface TicketMessage {
  id: number
  ticketId: number
  side: 'customer' | 'owner'
  visibility: 'public' | 'internal'
  body: string
  authorName: string
  createdAt: string
}

export interface Ticket {
  id: number
  /** 工单号，如 WT-000012 */
  no: string
  projectId: number
  projectName?: string
  clientId?: number | null
  clientName?: string
  title: string
  desc: string
  expect: string
  pageUrl: string
  status: TicketStatus
  /** 客户打回次数 */
  round: number
  reporter: string
  contact: string
  closeNote: string
  closedAt?: string | null
  /** 客户查看进度的链接，如 /t/xxxxx */
  accessPath?: string
  messageCount: number
  messages?: TicketMessage[]
  attachments?: Attachment[]
  createdAt: string
  updatedAt: string
}

/** 客户提报入口：项目信息 + 自己提交过的工单摘要 */
export interface PublicFeedback {
  projectName: string
  projectSummary: string
  tickets: {
    no: string
    title: string
    status: TicketStatus
    round: number
    updatedAt: string
    accessPath: string
  }[]
}

export interface PublicTicket {
  no: string
  title: string
  desc: string
  expect: string
  pageUrl: string
  status: TicketStatus
  round: number
  reporter: string
  closeNote: string
  projectName: string
  createdAt: string
  updatedAt: string
  closedAt?: string | null
  messages: { side: 'customer' | 'owner'; body: string; authorName: string; createdAt: string }[]
  attachments: { url: string; width: number; height: number }[]
}
