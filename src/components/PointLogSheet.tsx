import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { CheckCircle2, Coins, Gift, MinusCircle, NotebookPen, Star, Trophy } from 'lucide-react'
import type { PointLog } from '@/lib/store'
import { fmtPts, todayPointStats } from '@/lib/store'

interface PointLogSheetProps {
  open: boolean
  onClose: () => void
  balance: number
  logs: PointLog[]
}

const KIND_ICON = {
  checkin: CheckCircle2,
  vision: Star,
  redeem: Gift,
  penalty: MinusCircle,
  goal: Trophy,
  diary: NotebookPen,
} as const

const KIND_COLOR = {
  checkin: 'text-[hsl(var(--green))]',
  vision: 'text-[hsl(var(--orange))]',
  redeem: 'text-[hsl(var(--ink))]',
  penalty: 'text-[hsl(var(--red))]',
  goal: 'text-[hsl(var(--ink))]',
  diary: 'text-[hsl(var(--green))]',
} as const

/** 时:分（天分组内只显示时间） */
function fmtClock(at: number): string {
  const d = new Date(at)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

interface DayGroup {
  key: string
  label: string
  logs: PointLog[]
  /** 当天净变动：+8 / −5 */
  net: number
}

/** 按天分组（logs 需新→旧排列）：组标题为 今天 / 昨天 / 日期 */
function groupByDay(logs: PointLog[]): DayGroup[] {
  const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
  const now = new Date()
  const todayK = dayKey(now)
  const y = new Date(now)
  y.setDate(y.getDate() - 1)
  const yesterdayK = dayKey(y)

  const groups: DayGroup[] = []
  for (const log of logs) {
    const d = new Date(log.at)
    const k = dayKey(d)
    const label =
      k === todayK
        ? '今天'
        : k === yesterdayK
          ? '昨天'
          : d.getFullYear() === now.getFullYear()
            ? `${d.getMonth() + 1}月${d.getDate()}日`
            : `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`
    const last = groups[groups.length - 1]
    if (last && last.key === k) {
      last.logs.push(log)
      last.net += log.delta
    } else {
      groups.push({ key: k, label, logs: [log], net: log.delta })
    }
  }
  return groups
}

/** 积分明细：余额总览 + 获得/花费汇总 + 按天分组的流水（新的在前） */
export function PointLogSheet({ open, onClose, balance, logs }: PointLogSheetProps) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const sorted = [...logs].reverse()
  const groups = groupByDay(sorted)
  /** 今日统计口径（store.todayPointStats）：同一事项对冲净额，兑换心愿计入扣除 */
  const today = todayPointStats(logs)
  const todayNet = today.earned - today.spent - today.consumed

  return createPortal(
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 z-50 bg-black/35"
            aria-hidden
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="积分明细"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%', transition: { duration: 0.18, ease: [0.32, 0.72, 0, 1] } }}
            transition={{ type: 'spring', stiffness: 380, damping: 38 }}
            drag="y"
            dragConstraints={{ top: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 90) onClose()
            }}
            className="fixed inset-x-0 bottom-0 z-50 mx-auto max-w-md rounded-t-[32px] border-t border-[hsl(var(--hairline)/0.5)] bg-white px-5 pb-[calc(env(safe-area-inset-bottom)+24px)] pt-3 shadow-[0_-12px_48px_hsl(var(--ink)/0.28)]"
          >
            <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-[hsl(var(--hairline))]" />
            <div className="flex items-center justify-between">
              <h3 className="text-[20px] font-bold tracking-tight text-[hsl(var(--ink))]">积分明细</h3>
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭积分明细"
                className="ios-press-sm cursor-pointer rounded-full bg-[hsl(var(--fill))] px-4 py-1.5 text-[14px] font-semibold text-[hsl(var(--ink))]"
              >
                完成
              </button>
            </div>

            {/* 余额大卡：与心愿页余额卡同款深色卡，一眼看清余额；右上角显示今日净变动 */}
            <div className="mt-4 rounded-[24px] bg-[hsl(var(--hero))] p-4">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold text-[hsl(var(--hero-ink)/0.72)]">当前余额</span>
                {todayNet !== 0 && (
                  <span className="font-num rounded-full bg-[hsl(var(--lime))] px-2 py-0.5 text-[12px] font-bold text-[hsl(var(--lime-ink))]">
                    今日{todayNet > 0 ? '+' : '−'}{fmtPts(Math.abs(todayNet))}
                  </span>
                )}
              </div>
              <p className="font-num mt-1 flex items-baseline gap-1.5 leading-none text-[hsl(var(--hero-ink))]">
                <Coins className="h-6 w-6 translate-y-0.5 self-center" aria-hidden />
                <span className="text-[32px] font-black tracking-tight">{fmtPts(balance)}</span>
                <span className="text-[14px] font-bold">分</span>
              </p>
            </div>

            {/* 今日收支：两格，范围写死在标题上，不与累计混淆 */}
            <p className="mt-4 px-1 text-[13px] font-semibold text-[hsl(var(--ink-soft))]">今日</p>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              <div className="rounded-2xl bg-[hsl(var(--fill)/0.55)] px-3 py-2.5 text-center">
                <p className="text-[12px] font-medium text-[hsl(var(--ink-faint))]">获得</p>
                <p className="font-num mt-0.5 text-[18px] font-bold text-[hsl(var(--green))]">
                  +{fmtPts(today.earned)}
                </p>
              </div>
              <div className="rounded-2xl bg-[hsl(var(--fill)/0.55)] px-3 py-2.5 text-center">
                <p className="text-[12px] font-medium text-[hsl(var(--ink-faint))]">扣除</p>
                <p className="font-num mt-0.5 text-[18px] font-bold text-[hsl(var(--red))]">
                  −{fmtPts(today.spent)}
                </p>
              </div>
            </div>

            <p className="mt-1.5 px-1 text-[11px] leading-relaxed text-[hsl(var(--ink-faint)/0.75)]">
              打卡后取消、写日记后删除等同一事项的加减会相互抵消，不计入统计
            </p>

            {/* 流水：按天分组，行内只有 事项 + 时间 + 变动分数 */}
            <div className="mt-2 max-h-[50vh] overflow-y-auto no-scrollbar">
              {groups.length === 0 ? (
                <p className="py-10 text-center text-[14px] text-[hsl(var(--ink-soft))]">
                  还没有积分记录，打卡后开始累积
                </p>
              ) : (
                groups.map((g) => (
                  <div key={g.key}>
                    <div className="flex items-baseline justify-between px-1 pb-1.5 pt-3">
                      <p className="text-[12px] font-semibold text-[hsl(var(--ink-faint))]">{g.label}</p>
                      {g.net !== 0 && (
                        <p
                          className={`font-num text-[12px] font-bold ${
                            g.net > 0 ? 'text-[hsl(var(--green))]' : 'text-[hsl(var(--red))]'
                          }`}
                        >
                          {g.net > 0 ? `+${fmtPts(g.net)}` : `−${fmtPts(-g.net)}`}
                        </p>
                      )}
                    </div>
                    <div className="rounded-[20px] bg-[hsl(var(--fill)/0.45)] px-3.5">
                      {g.logs.map((log, i) => {
                        const Icon = KIND_ICON[log.kind]
                        const positive = log.delta > 0
                        return (
                          <div
                            key={log.id}
                            className="flex items-center gap-3 py-2.5"
                            style={i > 0 ? { borderTop: '0.5px solid hsl(var(--hairline)/0.6)' } : undefined}
                          >
                            <span
                              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white ${KIND_COLOR[log.kind]}`}
                            >
                              <Icon className="h-4 w-4" aria-hidden />
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[15px] font-semibold text-[hsl(var(--ink))]">
                                {log.label}
                              </p>
                              <p className="font-num mt-0.5 text-[12px] text-[hsl(var(--ink-faint))]">
                                {fmtClock(log.at)}
                              </p>
                            </div>
                            <span
                              className={`font-num shrink-0 text-[17px] font-bold ${
                                positive ? 'text-[hsl(var(--green))]' : 'text-[hsl(var(--red))]'
                              }`}
                            >
                              {positive ? `+${fmtPts(log.delta)}` : `−${fmtPts(-log.delta)}`}
                              <span className="ml-0.5 text-[11px] font-semibold">分</span>
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body,
  )
}
