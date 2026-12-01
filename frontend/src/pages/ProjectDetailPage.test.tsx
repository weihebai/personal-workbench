import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import ProjectDetailPage from './ProjectDetailPage'

// 页签内容各自有查询和弹窗，这里只验证壳的页签与嵌套路由接线
const stub = (text: string) => () => <div>{text}</div>

const detail = {
  project: {
    id: 1,
    name: '示例项目',
    kind: 'outsource',
    status: 'doing',
    quote: 10000,
    netQuote: 9000,
    received: 3000,
    clientId: null,
    tags: [],
  },
  payments: [],
  tasks: [],
  client: null,
  reminders: [],
  milestones: [],
  workLogs: [],
}

vi.mock('./project-detail/useProjectDetail', () => ({
  useProjectDetail: () => ({ data: detail, isLoading: false }),
}))

vi.mock('./ProjectFormDialog', () => ({ ProjectFormDialog: () => null }))

afterEach(cleanup)

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/projects/:id" element={<ProjectDetailPage />}>
          <Route index element={stub('概览内容')()} />
          <Route path="tasks" element={stub('任务内容')()} />
          <Route path="finance" element={stub('财务内容')()} />
          <Route path="progress" element={stub('进度内容')()} />
          <Route path="docs" element={stub('文档内容')()} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

it('直接打开子路由就落到对应页签', () => {
  renderAt('/projects/1/finance')
  expect(screen.getByText('财务内容')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: '财务' })).toHaveAttribute('aria-current', 'page')
  expect(screen.getByRole('link', { name: '概览' })).not.toHaveAttribute('aria-current')
})

it('顶层地址落回概览页签', () => {
  renderAt('/projects/1')
  expect(screen.getByText('概览内容')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: '概览' })).toHaveAttribute('aria-current', 'page')
  // 子页签地址以顶层路径开头，不能把概览也点亮
  expect(screen.getByRole('link', { name: '任务' })).not.toHaveAttribute('aria-current')
})

it('页签地址包含项目关键数字', () => {
  renderAt('/projects/1/progress')
  expect(screen.getByText('进度内容')).toBeInTheDocument()
  expect(screen.getByText('待收')).toBeInTheDocument()
})
