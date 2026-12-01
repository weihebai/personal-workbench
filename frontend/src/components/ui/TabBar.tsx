import { NavLink } from 'react-router-dom'
import { cn } from '@/lib/utils'

export interface TabItem {
  to: string
  label: string
  /** 父级页签：路径完全相等才算选中，避免 /projects 抢走 /projects/1 */
  exact?: boolean
}

/** 一级入口下的统一下划线页签，各页面共用同一套观感 */
export function TabBar({ tabs, className }: { tabs: TabItem[]; className?: string }) {
  return (
    <nav
      className={cn(
        'mb-4 flex items-center gap-0.5 overflow-x-auto border-b border-[var(--border)]',
        className,
      )}
    >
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
  )
}
