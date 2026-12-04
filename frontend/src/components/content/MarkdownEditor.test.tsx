import { createRef } from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { MarkdownEditor, type MarkdownEditorHandle } from './MarkdownEditor'

describe('MarkdownEditor', () => {
  it('渲染初始 Markdown 内容', () => {
    const { container } = render(<MarkdownEditor value="## 驳回原因" onChange={() => {}} />)
    expect(container.querySelector('.cm-content')?.textContent).toContain('## 驳回原因')
  })

  it('编辑/并排/预览三态可切换，并记住上次选择', () => {
    // 桌面和移动各有一组按钮，取第一组（桌面）来断言
    const desktopButton = (name: string) => screen.getAllByRole('button', { name })[0]

    const { unmount } = render(<MarkdownEditor value="" onChange={() => {}} />)
    expect(desktopButton('并排')).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(desktopButton('预览'))
    expect(desktopButton('预览')).toHaveAttribute('aria-pressed', 'true')
    expect(localStorage.getItem('wb_md_view')).toBe('preview')

    unmount()
    render(<MarkdownEditor value="" onChange={() => {}} />)
    expect(desktopButton('预览')).toHaveAttribute('aria-pressed', 'true')
  })

  it('insertMarkdown 把片段写进正文并触发 onChange', () => {
    const ref = createRef<MarkdownEditorHandle>()
    const onChange = vi.fn()
    render(<MarkdownEditor ref={ref} value="" onChange={onChange} />)

    act(() => {
      ref.current?.insertMarkdown('![截图](/api/attachments/abc/raw)')
    })

    expect(onChange).toHaveBeenCalled()
    expect(onChange.mock.calls.at(-1)?.[0]).toContain('![截图](/api/attachments/abc/raw)')
  })
})
