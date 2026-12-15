import { useId } from 'react'
import { motion } from 'framer-motion'

interface SegmentedControlProps<T extends string> {
  value: T
  onChange: (value: T) => void
  options: { value: T; label: string }[]
  ariaLabel: string
  className?: string
}

/** 潮流胶囊分段控件：奶油槽 + 滑动墨黑/青柠选中块 */
export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
  className = '',
}: SegmentedControlProps<T>) {
  const layoutId = useId()
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`flex rounded-full bg-[hsl(var(--stepper))] p-1 ${className}`}
    >
      {options.map((opt) => {
        const active = opt.value === value
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => {
              if (!active) {
                onChange(opt.value)
                navigator.vibrate?.(6)
              }
            }}
            className="relative min-w-0 flex-1 cursor-pointer rounded-full py-1.5 text-[14px] font-semibold"
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                className="absolute inset-0 rounded-full bg-[hsl(var(--seg-pill))]"
              />
            )}
            <span
              className={`relative z-10 block truncate transition-colors duration-150 ${
                active ? 'text-[hsl(var(--seg-on-pill))]' : 'text-[hsl(var(--ink-soft))]'
              }`}
            >
              {opt.label}
            </span>
          </button>
        )
      })}
    </div>
  )
}
