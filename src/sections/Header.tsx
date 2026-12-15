import { useEffect, useState, type ReactNode } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Coins, Flame, Settings, Sparkles } from 'lucide-react'
import { ProgressBar } from '@/components/ProgressBar'
import type { Task } from '@/lib/store'
import { fmtPts } from '@/lib/store'

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

function useNow(intervalMs = 20_000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), intervalMs)
    return () => clearInterval(t)
  }, [intervalMs])
  return now
}

interface HeaderProps {
  /** 页面大标题：精简模式下展示为超大标题字 */
  title?: string
  /** 日期行的角标（如年份选择器） */
  titleExtra?: ReactNode
  /** 副标题：精简模式下展示在大标题下方 */
  subtitle?: string
  points: number
  streak: number
  tasks: Task[]
  doneIds: string[]
  /** 精简模式：只有日期行（打卡页以外的标签） */
  compact?: boolean
  onOpenSettings: () => void
  /** 点击积分：打开积分明细 */
  onOpenPoints: () => void
}

export function Header({
  title = '今天',
  titleExtra,
  subtitle,
  points,
  streak,
  tasks,
  doneIds,
  compact = false,
  onOpenSettings,
  onOpenPoints,
}: HeaderProps) {
  const now = useNow()
  const [pointsPulse, setPointsPulse] = useState(false)
  const [prevPoints, setPrevPoints] = useState(points)

  useEffect(() => {
    if (points !== prevPoints) {
      setPrevPoints(points)
      setPointsPulse(true)
      const t = setTimeout(() => setPointsPulse(false), 600)
      return () => clearTimeout(t)
    }
  }, [points, prevPoints])

  const dateText = `${now.getMonth() + 1}月${now.getDate()}日 ${WEEKDAYS[now.getDay()]}`
  const doneCount = doneIds.length
  const allDone = tasks.length > 0 && doneCount === tasks.length

  return (
    <header className={compact ? 'pt-5 pb-1' : 'pt-5 pb-2'}>
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-[hsl(var(--lime))]" />
          <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[hsl(var(--ink-soft))]">OKComputer</span>
          <span className="text-[12px] text-[hsl(var(--ink-faint))]">/</span>
          <span className="text-[12px] font-medium text-[hsl(var(--ink-soft))]">{dateText}</span>
        </div>
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="打开设置"
          className="ios-press-sm flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[hsl(var(--hairline))] bg-white text-[hsl(var(--ink))]"
        >
          <Settings className="h-[17px] w-[17px]" aria-hidden />
        </button>
      </div>

      <div className="mt-6 px-1">
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-[32px] font-extrabold leading-[1.08] tracking-[-0.055em] text-[hsl(var(--ink))]">
              {title}
              {!compact && <span className="text-[hsl(var(--lime))]">.</span>}
            </h1>
            {subtitle && (
              <p className="mt-2 text-[13px] font-medium tracking-[0.01em] text-[hsl(var(--ink-soft))]">{subtitle}</p>
            )}
          </div>
          {titleExtra && <div className="shrink-0 pb-0.5">{titleExtra}</div>}
        </div>
      </div>

      {!compact && (
        <div className="mt-5 overflow-hidden rounded-[20px] bg-[hsl(var(--hero))] px-4 py-4 text-[hsl(var(--hero-ink))]">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onOpenPoints}
              aria-label={`积分余额 ${points}，点击查看明细`}
              className="ios-press-sm flex cursor-pointer items-center gap-2 rounded-full bg-[hsl(var(--lime))] px-3 py-2 text-[13px] font-extrabold text-[hsl(var(--lime-ink))]"
            >
              <Coins className="h-4 w-4" aria-hidden />
              <motion.span
                animate={pointsPulse ? { scale: [1, 1.18, 1] } : {}}
                transition={{ duration: 0.5, ease: [0.2, 1, 0.2, 1] }}
                className="font-num"
              >
                {fmtPts(points)}
              </motion.span>
              <span className="text-[11px] font-semibold opacity-70">积分</span>
            </button>
            <div className="flex items-center gap-1.5 text-[13px] font-semibold">
              <Flame className="h-4 w-4 text-[hsl(var(--lime))]" aria-hidden />
              <span className="font-num">{streak}</span>
              <span className="font-normal text-white/55">天连续</span>
            </div>
          </div>
          <div className="mt-4 flex items-end justify-between">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.14em] text-white/45">DAILY PROGRESS</p>
              <p className="mt-1 text-[23px] font-bold tracking-[-0.04em]">
                {doneCount}<span className="ml-1 text-[14px] font-medium text-white/45">/ {tasks.length} 项完成</span>
              </p>
            </div>
            <Sparkles className="mb-1 h-5 w-5 text-[hsl(var(--lime))]" aria-hidden />
          </div>
          <ProgressBar
            value={tasks.length ? (doneCount / tasks.length) * 100 : 0}
            ariaLabel={`今日完成 ${doneCount}/${tasks.length}`}
            color="hsl(var(--lime))"
            track="rgba(255,255,255,.16)"
            className="mt-3 h-[5px]"
          />
        </div>
      )}

      <AnimatePresence>
        {!compact && allDone && (
          <motion.p
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mt-3 text-center text-[13px] font-semibold text-[hsl(var(--green))]"
          >
            今日目标全部达成，干得漂亮
          </motion.p>
        )}
      </AnimatePresence>
    </header>
  )
}
