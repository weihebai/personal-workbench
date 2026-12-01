import { useQuery } from '@tanstack/react-query'
import {
  api,
  type Client,
  type Milestone,
  type Payment,
  type Project,
  type Reminder,
  type Task,
  type WorkLog,
} from '@/lib/api'

export interface ProjectDetail {
  project: Project
  payments: Payment[]
  tasks: Task[]
  client: Client | null
  reminders: Reminder[]
  milestones: Milestone[]
  workLogs: WorkLog[]
}

// 五个页签共用同一份详情数据：同一个 queryKey，react-query 只发一次请求
export function useProjectDetail(id: string | undefined) {
  return useQuery({
    queryKey: ['project', id],
    queryFn: async () => (await api.get<ProjectDetail>('/projects/' + id)).data,
    enabled: Boolean(id),
  })
}
