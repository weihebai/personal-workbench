import { Outlet } from 'react-router-dom'
import { TabBar, type TabItem } from './ui/TabBar'

export type SectionTab = TabItem

/**
 * 侧栏一级入口下的页签壳。
 * 页面组件和路由地址都不变，只是在内容区上方加一行切换，
 * 这样收藏夹、分享链接、回顾页跳转过来的 ?scope&bucket 参数都还能用。
 */
export function SectionTabs({ tabs }: { tabs: SectionTab[] }) {
  return (
    <div>
      <TabBar tabs={tabs} />
      <Outlet />
    </div>
  )
}
