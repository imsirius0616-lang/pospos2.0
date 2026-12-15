import { ChevronLeft, ChevronRight } from 'lucide-react'

/** 年份切换：墨黑胶囊步进器 ‹ 2026年 ›，与底部导航同一语言 */
export function YearBadge({
  year,
  onChange,
  ariaLabel = '选择年份',
}: {
  year: number
  onChange: (y: number) => void
  ariaLabel?: string
}) {
  const btn =
    'ios-press-sm flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[hsl(var(--ink)/0.5)] active:bg-[hsl(var(--ink)/0.08)] active:text-[hsl(var(--ink))]'
  return (
    <span
      role="group"
      aria-label={ariaLabel}
      className="flex w-full items-center justify-between rounded-full bg-[hsl(var(--stepper))] p-1 shadow-[0_1px_2px_hsl(var(--ink)/0.06)]"
    >
      <button
        type="button"
        onClick={() => {
          onChange(year - 1)
          navigator.vibrate?.(6)
        }}
        aria-label="上一年"
        className={btn}
      >
        <ChevronLeft className="h-4 w-4" strokeWidth={2.8} />
      </button>
      <span className="font-num flex-1 text-center text-[15px] font-bold tabular-nums text-[hsl(var(--ink))]">
        {year}年
      </span>
      <button
        type="button"
        onClick={() => {
          onChange(year + 1)
          navigator.vibrate?.(6)
        }}
        aria-label="下一年"
        className={btn}
      >
        <ChevronRight className="h-4 w-4" strokeWidth={2.8} />
      </button>
    </span>
  )
}
