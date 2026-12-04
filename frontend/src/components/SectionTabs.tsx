import { NavLink, Outlet } from 'react-router-dom'
import { cn } from '@/lib/utils'
import type { TabItem } from './ui/TabBar'

export type SectionTab = TabItem

/** 二级导航由 AppShell 左侧主菜单承载；窄屏仍在内容区顶部显示 */
export function SectionTabs({ tabs }: { tabs: SectionTab[] }) {
  return (
    <div>
      <nav className="no-scrollbar -mx-1 mb-3 flex gap-0.5 overflow-x-auto border-b border-[var(--border)] lg:hidden">
        {tabs.map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            end={t.exact}
            className={({ isActive }) =>
              cn(
                '-mb-px shrink-0 whitespace-nowrap border-b-2 px-2.5 pb-2 pt-1 text-[13px] font-medium transition-colors',
                isActive
                  ? 'border-brand-500 text-ink-900'
                  : 'border-transparent text-ink-400 hover:border-ink-200 hover:text-ink-700',
              )
            }
          >
            {t.label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </div>
  )
}
