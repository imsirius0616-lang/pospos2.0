import { motion } from 'framer-motion'
import { CalendarDays, Gift, NotebookPen, Target, Wallet } from 'lucide-react'

export type TabKey = 'os' | 'tasks' | 'assets' | 'diary' | 'wishes'

interface BottomNavProps {
  tab: TabKey
  onChange: (tab: TabKey) => void
  scale?: number
  designWidth?: number
}

const TABS: { key: TabKey; label: string; icon: typeof Gift }[] = [
  { key: 'tasks', label: '今日', icon: CalendarDays },
  { key: 'os', label: '目标', icon: Target },
  { key: 'assets', label: '财务', icon: Wallet },
  { key: 'diary', label: '日记', icon: NotebookPen },
  { key: 'wishes', label: '心愿', icon: Gift },
]

export function BottomNav({ tab, onChange, scale = 1, designWidth }: BottomNavProps) {
  const fixedStyle = designWidth
    ? {
        width: designWidth,
        left: `calc(50vw - ${(designWidth * scale) / 2}px)`,
        transform: `scale(${scale})`,
        transformOrigin: 'bottom left',
      }
    : undefined

  return (
    <nav
      style={fixedStyle}
      className={`fixed bottom-0 z-40 flex justify-center pb-[calc(env(safe-area-inset-bottom)+12px)] ${
        designWidth ? '' : 'inset-x-0'
      }`}
      aria-label="主导航"
    >
      <div className="flex items-center gap-1 rounded-full border border-black/10 bg-[#111318] p-1.5 shadow-[0_10px_28px_rgba(17,19,24,0.20)] ring-1 ring-white/10">
        {TABS.map(({ key, label, icon: Icon }) => {
          const active = tab === key
          return (
            <motion.button
              key={key}
              type="button"
              whileTap={{ scale: 0.94 }}
              transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              onClick={() => onChange(key)}
              aria-label={label}
              aria-pressed={active}
              className={`relative flex min-h-11 cursor-pointer items-center rounded-full px-3.5 text-[13px] font-semibold transition-colors duration-200 ${
                active ? 'text-[#111318]' : 'text-white/65'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="nav-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  className="absolute inset-0 rounded-full bg-[#d7ff35] shadow-[0_1px_0_rgba(255,255,255,0.35)_inset]"
                />
              )}
              <Icon className="relative z-10 h-[18px] w-[18px] shrink-0" aria-hidden />
              <motion.span
                initial={false}
                animate={{
                  width: active ? 'auto' : 0,
                  opacity: active ? 1 : 0,
                  marginLeft: active ? 6 : 0,
                }}
                transition={{ duration: 0.18 }}
                className="relative z-10 overflow-hidden whitespace-nowrap"
              >
                {label}
              </motion.span>
            </motion.button>
          )
        })}
      </div>
    </nav>
  )
}
