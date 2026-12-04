import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import './index.css'

import AppShell from './components/AppShell'
import { SectionTabs } from './components/SectionTabs'
import LoginPage from './pages/LoginPage'
import DashboardPage from './pages/DashboardPage'
import ProjectsPage from './pages/ProjectsPage'
import ProjectDetailPage from './pages/ProjectDetailPage'
import OverviewTab from './pages/project-detail/OverviewTab'
import TasksTab from './pages/project-detail/TasksTab'
import FinanceTab from './pages/project-detail/FinanceTab'
import ProgressTab from './pages/project-detail/ProgressTab'
import DocsTab from './pages/project-detail/DocsTab'
import TasksPage from './pages/TasksPage'
import ReviewPage from './pages/ReviewPage'
import TicketsPage from './pages/TicketsPage'
import PaymentsPage from './pages/PaymentsPage'
import RemindersPage from './pages/RemindersPage'
import WechatFilingPage from './pages/WechatFilingPage'
import IdeasPage from './pages/IdeasPage'
import ContentsPage from './pages/ContentsPage'
import ClientsPage from './pages/ClientsPage'
import SettingsPage from './pages/SettingsPage'
import PublicSharePage from './pages/PublicSharePage'
import PublicFeedbackPage from './pages/PublicFeedbackPage'
import PublicTicketPage from './pages/PublicTicketPage'
import {
  LayoutDashboard,
  CalendarCheck,
  FolderKanban,
  Ticket,
  Wallet,
  Users,
  BellRing,
  ShieldCheck,
  Lightbulb,
  LibraryBig,
} from 'lucide-react'
import { getToken, errMsg } from './lib/api'
import { Toaster, toast } from './components/ui/Toast'

const queryClient = new QueryClient({
  // 多数表单自己做了内联错误提示，这里只兜没有 onError 的请求，避免同一错误弹两次
  mutationCache: new MutationCache({
    onError: (error, _variables, _context, mutation) => {
      if (mutation.options.onError) return
      toast.error(errMsg(error))
    },
  }),
  defaultOptions: {
    queries: { refetchOnWindowFocus: false, retry: 1, staleTime: 10_000 },
  },
})

function RequireAuth({ children }: { children: React.ReactNode }) {
  if (!getToken()) return <Navigate to="/login" replace />
  return <>{children}</>
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          {/* 公开分享阅读页：不需要登录，也不能套 AppShell */}
          <Route path="/share/:token" element={<PublicSharePage />} />
          {/* 客户提报页与工单进度页：同样免登录 */}
          <Route path="/feedback/:token" element={<PublicFeedbackPage />} />
          <Route path="/t/:token" element={<PublicTicketPage />} />
          <Route
            element={
              <RequireAuth>
                <AppShell />
              </RequireAuth>
            }
          >
            {/* 侧栏一级入口下的分组：路由地址保持原样，只在上方多一行页签 */}
            <Route element={<SectionTabs tabs={[{ to: '/', label: '总览', exact: true, icon: LayoutDashboard }, { to: '/review', label: '每周回顾', icon: CalendarCheck }]} />}>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/review" element={<ReviewPage />} />
            </Route>
            <Route element={<SectionTabs tabs={[{ to: '/projects', label: '项目', icon: FolderKanban }, { to: '/tickets', label: '工单', icon: Ticket }]} />}>
              <Route path="/projects" element={<ProjectsPage />} />
              <Route path="/projects/:id" element={<ProjectDetailPage />}>
                <Route index element={<OverviewTab />} />
                <Route path="tasks" element={<TasksTab />} />
                <Route path="finance" element={<FinanceTab />} />
                <Route path="progress" element={<ProgressTab />} />
                <Route path="docs" element={<DocsTab />} />
              </Route>
              <Route path="/tickets" element={<TicketsPage />} />
            </Route>
            <Route path="/tasks" element={<TasksPage />} />
            <Route element={<SectionTabs tabs={[{ to: '/payments', label: '收款', icon: Wallet }, { to: '/clients', label: '客户', icon: Users }]} />}>
              <Route path="/payments" element={<PaymentsPage />} />
              <Route path="/clients" element={<ClientsPage />} />
            </Route>
            <Route element={<SectionTabs tabs={[{ to: '/reminders', label: '到期提醒', icon: BellRing }, { to: '/wechat-filing', label: '备案监控', icon: ShieldCheck }]} />}>
              <Route path="/reminders" element={<RemindersPage />} />
              <Route path="/wechat-filing" element={<WechatFilingPage />} />
            </Route>
            <Route element={<SectionTabs tabs={[{ to: '/ideas', label: '灵感记录', icon: Lightbulb }, { to: '/contents', label: '内容库', icon: LibraryBig }]} />}>
              <Route path="/ideas" element={<IdeasPage />} />
              <Route path="/contents" element={<ContentsPage />} />
              <Route path="/contents/:id" element={<ContentsPage />} />
            </Route>
            <Route path="/settings" element={<SettingsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <Toaster />
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>,
)
