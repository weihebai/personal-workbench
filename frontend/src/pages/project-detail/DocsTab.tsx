import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useOutletContext } from 'react-router-dom'
import { api, type Content } from '@/lib/api'
import { ProjectDocuments } from './ProjectDocuments'
import type { ProjectDetail } from './useProjectDetail'

// 文档页签：项目关联的内容笔记
export default function DocsTab() {
  const { detail } = useOutletContext<{ detail: ProjectDetail }>()
  const projectId = detail.project.id
  const qc = useQueryClient()
  const navigate = useNavigate()

  const { data: projectContents, isLoading, isError } = useQuery({
    queryKey: ['contents', 'project', projectId],
    queryFn: async () =>
      (await api.get<{ items: Content[]; total: number }>('/contents', { params: { projectId, size: 100 } })).data,
    enabled: Boolean(projectId),
  })

  const createProjectContent = useMutation({
    mutationFn: async () =>
      (
        await api.post<Content>('/contents', {
          title: '未命名笔记',
          kind: 'note',
          status: 'draft',
          body: '',
          tags: '',
          projectId,
        })
      ).data,
    onSuccess: (content) => {
      qc.invalidateQueries({ queryKey: ['contents'] })
      navigate('/contents/' + content.id)
    },
  })

  return (
    <ProjectDocuments
      projectContents={projectContents}
      contentsLoading={isLoading}
      contentsError={isError}
      creating={createProjectContent.isPending}
      onCreate={() => createProjectContent.mutate()}
    />
  )
}
