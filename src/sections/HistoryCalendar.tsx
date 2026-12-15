import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { ChevronLeft, ChevronRight, X, CalendarX2 } from 'lucide-react'
import { isTaskDueOn, todayKey, type CheckinEntry, type Task } from '@/lib/store'

const WEEK_LABELS = ['一', '二', '三', '四', '五', '六', '日']
const WEEKDAYS_FULL = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

/** 允许补卡的历史窗口：过去 7 天（含今天） */
const BACKFILL_DAYS = 7

interface HistoryCalendarProps {
  checkins: Record<string, CheckinEntry[]>
  totalEarned: number
  tasks: Task[]
  onBackfill: (taskId: string, dateKey: string) => void
}

/** month heatmap calendar; tapping a day opens an iOS-style detail sheet */
export function HistoryCalendar({ checkins, totalEarned, tasks, onBackfill }: HistoryCalendarProps) {
  const now = new Date()
  const [view, setView] = useState({ y: now.getFullYear(), m: now.getMonth() })
  const [sheetDay, setSheetDay] = useState<string | null>(null)

  const isCurrentMonth = view.y === now.getFullYear() && view.m === now.getMonth()
  const isFutureMonth =
    view.y > now.getFullYear() || (view.y === now.getFullYear() && view.m > now.getMonth())

  const cells = useMemo(() => {
    const first = new Date(view.y, view.m, 1)
    const offset = (first.getDay() + 6) % 7 // Monday-first
    const days = new Date(view.y, view.m + 1, 0).getDate()
    const list: ({ day: number; key: string; count: number; future: boolean } | null)[] = []
    for (let i = 0; i < offset; i++) list.push(null)
    for (let d = 1; d <= days; d++) {
      const key = todayKey(new Date(view.y, view.m, d))
      list.push({
        day: d,
        key,
        count: checkins[key]?.length ?? 0,
        future: new Date(view.y, view.m, d + 1).getTime() > Date.now() + 86_400_000,
      })
    }
    return list
  }, [view, checkins])

  const monthCount = useMemo(
    () => cells.reduce((n, c) => n + (c ? c.count : 0), 0),
    [cells],
  )
  const totalCount = useMemo(
    () => Object.values(checkins).reduce((n, arr) => n + arr.length, 0),
    [checkins],
  )

  const shiftMonth = (delta: number) => {
    setView((v) => {
      const d = new Date(v.y, v.m + delta, 1)
      return { y: d.getFullYear(), m: d.getMonth() }
    })
  }

  return (
    <section className="mt-6">
      <div className="mb-2 flex items-center justify-between px-1">
        <h2 className="text-[14px] font-semibold tracking-wide text-[hsl(var(--ink-soft))]">
          打卡日历
        </h2>
        <span className="font-num text-[14px] font-medium text-[hsl(var(--ink-faint))]">
          本月 {monthCount} 次
        </span>
      </div>

      <div className="rounded-[24px] bg-white p-5 shadow-[0_1px_2px_hsl(var(--ink)/0.06)]">
        {/* month nav */}
        <div className="mb-3 flex items-center justify-between px-1">
          <span className="text-[17px] font-bold text-[hsl(var(--ink))]">
            {view.y}年{view.m + 1}月
          </span>
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="上个月"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[hsl(var(--ink))] transition-colors hover:bg-[hsl(var(--fill))] active:opacity-50"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              disabled={isCurrentMonth || isFutureMonth}
              aria-label="下个月"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[hsl(var(--ink))] transition-colors hover:bg-[hsl(var(--fill))] active:opacity-50 disabled:cursor-not-allowed disabled:opacity-25"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* week header */}
        <div className="mb-1 grid grid-cols-7 text-center text-[12px] font-semibold text-[hsl(var(--ink-faint))]">
          {WEEK_LABELS.map((w) => (
            <span key={w} className="py-1">
              {w}
            </span>
          ))}
        </div>

        {/* day grid */}
        <div className="grid grid-cols-7 gap-y-1">
          {cells.map((c, i) =>
            c === null ? (
              <span key={`empty-${i}`} />
            ) : (
              <DayCell
                key={c.key}
                day={c.day}
                count={c.count}
                future={c.future}
                today={c.key === todayKey()}
                onSelect={() => !c.future && setSheetDay(c.key)}
              />
            ),
          )}
        </div>

        {/* legend */}
        <div className="mt-3 flex items-center justify-end gap-1 text-[10px] font-medium text-[hsl(var(--ink-faint))]">
          少
          {[0.15, 0.4, 0.7, 1].map((a) => (
            <span
              key={a}
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: `hsl(var(--green-bright) / ${a})` }}
            />
          ))}
          多
        </div>
      </div>

      {/* lifetime summary */}
      <div className="mt-2.5 grid grid-cols-2 gap-2.5">
        <div className="rounded-[24px] bg-white p-5 shadow-[0_1px_2px_hsl(var(--ink)/0.06)]">
          <p className="font-num text-[20px] font-bold leading-none text-[hsl(var(--ink))]">{totalCount}</p>
          <p className="mt-1.5 text-[12px] font-medium text-[hsl(var(--ink-soft))]">累计打卡（次）</p>
        </div>
        <div className="rounded-[24px] bg-white p-5 shadow-[0_1px_2px_hsl(var(--ink)/0.06)]">
          <p className="font-num text-[20px] font-bold leading-none text-[hsl(var(--ink))]">{totalEarned}</p>
          <p className="mt-1.5 text-[12px] font-medium text-[hsl(var(--ink-soft))]">累计获得积分</p>
        </div>
      </div>

      {/* day detail sheet */}
      <DayDetailSheet
        dayKey={sheetDay}
        entries={sheetDay ? (checkins[sheetDay] ?? []) : []}
        tasks={tasks}
        onBackfill={onBackfill}
        onClose={() => setSheetDay(null)}
      />
    </section>
  )
}

function DayCell({
  day,
  count,
  future,
  today,
  onSelect,
}: {
  day: number
  count: number
  future: boolean
  today: boolean
  onSelect: () => void
}) {
  const alpha = count === 0 ? 0 : Math.min(1, 0.15 + (count / 5) * 0.85)
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={future}
      aria-label={`${day}日，打卡${count}次，查看详情`}
      className="group flex cursor-pointer flex-col items-center gap-0.5 py-1 disabled:cursor-default"
    >
      <span
        className={`font-num flex h-9 w-9 items-center justify-center rounded-full text-[16px] transition-all duration-150 group-active:scale-90 ${
          today
            ? 'bg-[hsl(var(--btn))] font-bold text-[hsl(var(--on-btn))]'
            : future
              ? 'border border-[hsl(var(--hairline)/0.45)] bg-white font-medium text-[hsl(var(--ink-faint)/0.6)]'
              : count > 0
                ? 'font-medium'
                : 'bg-[hsl(var(--fill))] font-medium text-[hsl(var(--ink-soft))] group-hover:bg-[hsl(var(--hairline)/0.6)]'
        }`}
        style={
          count > 0 && !today && !future
            ? { backgroundColor: `hsl(var(--green-bright) / ${alpha * 0.9})`, color: alpha > 0.55 ? '#fff' : 'hsl(var(--ink))' }
            : undefined
        }
      >
        {day}
      </span>
      {/* 次数徽标：有记录时直接显示次数，比圆点深浅更可读 */}
      <span
        className={`font-num flex h-2.5 items-center justify-center text-[10px] font-bold leading-none ${
          count > 0 && !future
            ? today
              ? 'text-[hsl(var(--ink))]'
              : 'text-[hsl(var(--green))]'
            : 'text-transparent'
        }`}
        aria-hidden
      >
        {count > 0 ? count : '·'}
      </span>
    </button>
  )
}

/* ---------- iOS-style day detail sheet ---------- */

function DayDetailSheet({
  dayKey,
  entries,
  tasks,
  onBackfill,
  onClose,
}: {
  dayKey: string | null
  entries: CheckinEntry[]
  tasks: Task[]
  onBackfill: (taskId: string, dateKey: string) => void
  onClose: () => void
}) {
  // Esc to close
  useEffect(() => {
    if (!dayKey) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dayKey, onClose])

  const date = dayKey ? new Date(`${dayKey}T12:00:00`) : null
  const totalPoints = entries.reduce((n, e) => n + e.points, 0)

  // 补卡：当天应打卡但还没打的项目（仅 7 天内、非未来日期）
  const canBackfill = useMemo(() => {
    if (!dayKey || !date) return []
    const weekAgo = new Date()
    weekAgo.setDate(weekAgo.getDate() - BACKFILL_DAYS)
    if (dayKey > todayKey() || dayKey < todayKey(weekAgo)) return []
    const doneIds = new Set(entries.map((e) => e.id))
    return tasks.filter((t) => !doneIds.has(t.id) && isTaskDueOn(t, date))
  }, [dayKey, date, entries, tasks])

  return createPortal(
    <AnimatePresence>
      {dayKey && date && (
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
            aria-label={`${date.getMonth() + 1}月${date.getDate()}日打卡详情`}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 38 }}
            drag="y"
            dragConstraints={{ top: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 90) onClose()
            }}
            className="fixed inset-x-0 bottom-0 z-50 mx-auto max-w-md rounded-t-[32px] border-t border-[hsl(var(--hairline)/0.5)] bg-white px-5 pb-[calc(env(safe-area-inset-bottom)+24px)] pt-3 shadow-[0_-12px_48px_hsl(var(--ink)/0.28)]"
          >
            {/* grabber */}
            <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-[hsl(var(--hairline))]" />

            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-[20px] font-bold tracking-tight text-[hsl(var(--ink))]">
                  {date.getMonth() + 1}月{date.getDate()}日 {WEEKDAYS_FULL[date.getDay()]}
                </h3>
                <p className="font-num mt-0.5 text-[14px] font-medium text-[hsl(var(--ink-soft))]">
                  {entries.length > 0
                    ? `完成 ${entries.length} 项 · 获得 ${totalPoints} 积分`
                    : '这一天没有打卡记录'}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-[hsl(var(--fill))] text-[hsl(var(--ink-soft))] transition-transform active:scale-90"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <div className="mt-4 max-h-[46vh] overflow-y-auto no-scrollbar">
              {entries.length > 0 ? (
                <div className="overflow-hidden rounded-[24px] bg-[hsl(var(--bg))]">
                  {entries.map((e, i) => (
                    <motion.div
                      key={`${e.id}-${i}`}
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.05 * i, duration: 0.2 }}
                      className="flex items-center gap-3 px-4 py-3"
                      style={i > 0 ? { borderTop: '0.5px solid hsl(var(--hairline))' } : undefined}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[16px] font-semibold text-[hsl(var(--ink))]">
                          {e.name}
                          {e.backfilled && (
                            <span className="ml-1.5 rounded-full bg-[hsl(var(--orange)/0.14)] px-1.5 py-px align-middle text-[10px] font-semibold text-[hsl(var(--orange))]">
                              补
                            </span>
                          )}
                        </p>
                        {e.time && (
                          <p className="font-num text-[13px] text-[hsl(var(--ink-faint))]">
                            {e.time} 打卡
                          </p>
                        )}
                      </div>
                      <span className="font-num rounded-full bg-[hsl(var(--green-bright)/0.15)] px-2 py-0.5 text-[14px] font-bold text-[hsl(var(--green))]">
                        +{e.points}
                      </span>
                    </motion.div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center py-8">
                  <CalendarX2 className="h-8 w-8 text-[hsl(var(--ink-faint))]" aria-hidden />
                  <p className="mt-2 text-[14px] font-medium text-[hsl(var(--ink-soft))]">
                    这一天还没打卡，继续加油
                  </p>
                </div>
              )}

              {/* 补卡：7 天内漏打的项目可以补登，积分照常发放 */}
              {canBackfill.length > 0 && (
                <div className="mt-4">
                  <p className="mb-2 text-[13px] font-semibold text-[hsl(var(--ink-soft))]">
                    补卡（漏打的项目）
                  </p>
                  <div className="flex flex-col gap-1.5">
                    {canBackfill.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          navigator.vibrate?.(8)
                          onBackfill(t.id, dayKey!)
                        }}
                        aria-label={`补卡 ${t.name}，获得 ${t.points} 积分`}
                        className="ios-press flex cursor-pointer items-center gap-2.5 rounded-xl bg-[hsl(var(--fill)/0.55)] px-3 py-2.5 text-left"
                      >
                        <span className="min-w-0 flex-1 truncate text-[15px] font-medium text-[hsl(var(--ink))]">
                          {t.name}
                        </span>
                        <span className="font-num text-[14px] font-bold text-[hsl(var(--ink))]">
                          {t.points}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body,
  )
}
