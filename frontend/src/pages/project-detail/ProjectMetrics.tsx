import { cn } from '@/lib/utils'

export function Metric({ label, value, tone }: { label: string; value: string; tone?: 'emerald' | 'amber' }) {
  return (
    <div className="rounded-md bg-ink-50/70 px-2 py-1.5">
      <p className="text-[10px] text-ink-400">{label}</p>
      <p
        className={cn(
          'tabular text-[13px] font-bold',
          tone === 'emerald' ? 'text-emerald-600' : tone === 'amber' ? 'text-amber-600' : 'text-ink-900',
        )}
      >
        {value}
      </p>
    </div>
  )
}

export function AssetItem({
  icon,
  label,
  value,
  href,
}: {
  icon: React.ReactNode
  label: string
  value: string
  href?: string
}) {
  const content = (
    <span className="flex min-w-0 items-center gap-1">
      <span className="text-ink-400">{icon}</span>
      <span className="text-ink-400">{label}</span>
      <span className={cn('truncate', href ? 'text-sky-600 hover:underline' : 'text-ink-600')}>{value}</span>
    </span>
  )
  if (href)
    return (
      <a href={href} target="_blank" rel="noreferrer" className="max-w-full">
        {content}
      </a>
    )
  return <span className="max-w-full">{content}</span>
}
