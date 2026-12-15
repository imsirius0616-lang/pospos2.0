import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence, type TapInfo } from 'framer-motion'
import { Check, CirclePlus, Clock } from 'lucide-react'
import { burstAt } from '@/lib/confetti'
import { EditSheet } from '@/components/EditSheet'
import { ActionSheet } from '@/components/ActionSheet'
import { IconInput } from '@/components/IconInput'
import { QuickNumberSheet } from '@/components/QuickNumberSheet'
import { SegmentedControl } from '@/components/SegmentedControl'
import { useLongPress } from '@/lib/useLongPress'
import {
  MAX_TASK_POINTS,
  isTaskDueOn,
  todayKey,
  type CheckinEntry,
  type Task,
} from '@/lib/store'

/** 手势一次性引导：点按打卡，长按编辑 */
const GESTURE_HINT_KEY = 'gesture-hint-v2'

interface FloatPoint {
  id: number
  text: string
  x: number
  color: string
}

/** 打卡完成态配色：bg 为色相，完成卡只用柔和 tint 底色，避免整卡高饱和 */
export interface DoneAccent {
  bg: string
  fg: string
  /** 完成卡底色透明度（hex alpha）：暗色下略提高以保证可见 */
  tint: string
}
export const DONE_ACCENTS_LIGHT: DoneAccent[] = ['#D7FF35', '#DDE2D8', '#E8EAED', '#CFE7D3'].map(
  (bg) => ({ bg, fg: '#111318', tint: '72' }),
)

/** 周选择器：周一在前，值为 Date.getDay() 的数字 */
const WEEKDAY_OPTIONS = [
  { day: 1, label: '一' },
  { day: 2, label: '二' },
  { day: 3, label: '三' },
  { day: 4, label: '四' },
  { day: 5, label: '五' },
  { day: 6, label: '六' },
  { day: 0, label: '日' },
]

function formatTaskSchedule(task: Task): string {
  if (task.repeat === 'today') {
    const t = todayKey()
    const d = task.onlyDate
    if (!d || d === t) return '仅今天'
    const [y, m, dd] = d.split('-').map((v) => parseInt(v, 10))
    const label = y === new Date().getFullYear() ? `${m}月${dd}日` : `${y}年${m}月${dd}日`
    return d < t ? `仅 ${label} · 已结束` : `仅 ${label}`
  }
  if (task.repeat === 'weekly') {
    const days = task.weekdays ?? []
    if (days.length === 0) return '每周 · 未选日期'
    if (days.length === 7) return '每天'
    const labels = WEEKDAY_OPTIONS.filter((o) => days.includes(o.day)).map((o) => o.label)
    return `每周${labels.join('、')}`
  }
  if (task.repeat === 'range') {
    const thisYear = new Date().getFullYear()
    const fmt = (iso: string) => {
      const [y, m, d] = iso.split('-').map((v) => parseInt(v, 10))
      return y === thisYear ? `${m}月${d}日` : `${y}年${m}月${d}日`
    }
    const { startDate, endDate } = task
    // 临期 / 已结束提示
    let suffix = ''
    if (endDate) {
      const [y, m, d] = endDate.split('-').map((v) => parseInt(v, 10))
      const days = Math.ceil((new Date(y, m - 1, d, 23, 59, 59).getTime() - Date.now()) / 86_400_000)
      if (days < 0) suffix = ' · 已结束'
      else if (days <= 3) suffix = ` · 还剩 ${days} 天`
    }
    if (startDate && endDate) {
      if (startDate === endDate) return `仅 ${fmt(startDate)}${suffix}`
      return `${fmt(startDate)} ~ ${fmt(endDate)}${suffix}`
    }
    if (startDate) return `${fmt(startDate)} 起`
    if (endDate) return `至 ${fmt(endDate)}${suffix}`
    return '时间段未设置'
  }
  return '每天'
}

interface TaskListProps {
  tasks: Task[]
  doneIds: string[]
  /** 全部打卡记录：用于每个项目的累计次数 */
  checkins: Record<string, CheckinEntry[]>
  onCheckin: (id: string) => void
  onAdd: () => void
  onUpdate: (id: string, patch: Partial<Task>) => void
  onRemove: (id: string) => void
}

function useNow(intervalMs = 20_000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), intervalMs)
    return () => clearInterval(t)
  }, [intervalMs])
  return now
}

export function TaskList({ tasks, doneIds, checkins, onCheckin, onAdd, onUpdate, onRemove }: TaskListProps) {
  const [editingId, setEditingId] = useState<string | null>(null)
  /** 长按卡片弹出的操作菜单 / 删除二次确认 */
  const [menuTaskId, setMenuTaskId] = useState<string | null>(null)
  const [deleteTaskId, setDeleteTaskId] = useState<string | null>(null)
  const [quickPointsId, setQuickPointsId] = useState<string | null>(null)
  const [floats, setFloats] = useState<FloatPoint[]>([])
  const [showHint, setShowHint] = useState(() => {
    try {
      return !localStorage.getItem(GESTURE_HINT_KEY)
    } catch {
      return false
    }
  })
  const listRef = useRef<HTMLDivElement>(null)
  const floatSeq = useRef(0)
  const now = useNow()
  // 打卡 / 取消打卡后的轻量反馈：3 秒内可撤销
  const [toast, setToast] = useState<{ key: number; text: string; taskId: string } | null>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const showToast = (text: string, taskId: string) => {
    if (toastTimer.current) clearTimeout(toastTimer.current)
    setToast({ key: Date.now(), text, taskId })
    toastTimer.current = setTimeout(() => setToast(null), 3000)
  }

  // 手势一次性引导：有任务时展示 3.5 秒后永久消失
  useEffect(() => {
    if (!showHint || tasks.length === 0) return
    const t = setTimeout(() => {
      setShowHint(false)
      try {
        localStorage.setItem(GESTURE_HINT_KEY, '1')
      } catch {
        /* 私密模式下忽略 */
      }
    }, 3500)
    return () => clearTimeout(t)
  }, [showHint, tasks.length])

  const pad = (n: number) => String(n).padStart(2, '0')
  const dateTimeLabel = `${now.getMonth() + 1}月${now.getDate()}日 ${pad(now.getHours())}:${pad(now.getMinutes())}`
  // 每个项目的累计打卡次数（含补卡）：同一项目每天打卡，次数逐次累积
  const countByTask = useMemo(() => {
    const map = new Map<string, number>()
    for (const entries of Object.values(checkins)) {
      for (const e of entries) map.set(e.id, (map.get(e.id) ?? 0) + 1)
    }
    return map
  }, [checkins])
  // 排序：今天到期且未完成 → 今天已完成（按打卡先后）→ 今天不到期（置灰垫底，仍可左滑编辑/删除）
  const doneOrder = new Map(doneIds.map((id, index) => [id, index]))
  const dueTasks = tasks.filter((task) => isTaskDueOn(task, now))
  const notDueTasks = tasks.filter((task) => !isTaskDueOn(task, now))
  const visibleTasks: { task: Task; dimmed: boolean }[] = [
    ...dueTasks
      .filter((task) => !doneOrder.has(task.id))
      .map((task) => ({ task, dimmed: false })),
    ...dueTasks
      .filter((task) => doneOrder.has(task.id))
      .sort((a, b) => (doneOrder.get(a.id) ?? 0) - (doneOrder.get(b.id) ?? 0))
      .map((task) => ({ task, dimmed: false })),
    ...notDueTasks.map((task) => ({ task, dimmed: true })),
  ]

  const handleTap = (task: Task, info: TapInfo, accent: DoneAccent, dimmed: boolean) => {
    if (dimmed) return
    const isDone = doneIds.includes(task.id)
    onCheckin(task.id)
    showToast(
      isDone ? `已取消「${task.name}」打卡` : `已打卡「${task.name}」 +${task.points} 分`,
      task.id,
    )
    if (!isDone) {
      burstAt(info.point.x, info.point.y, true)
      navigator.vibrate?.(12)
      const listRect = listRef.current?.getBoundingClientRect()
      const id = ++floatSeq.current
      setFloats((f) => [
        ...f,
        { id, text: `+${task.points}`, x: info.point.x - (listRect?.left ?? 0), color: accent.bg },
      ])
      setTimeout(() => setFloats((f) => f.filter((p) => p.id !== id)), 1100)
    }
  }

  return (
    <section>
      <div className="mb-2 flex items-center justify-between px-1">
        <h2 className="text-[14px] font-semibold tracking-wide text-[hsl(var(--ink-soft))]">
          今日打卡
          <span className="font-num ml-1.5 font-medium text-[hsl(var(--ink-faint))]">
            {dateTimeLabel}
          </span>
        </h2>
      </div>

      <div ref={listRef} className="relative flex flex-col gap-3">
        {/* 左滑手势引导（一次性） */}
        <AnimatePresence>
          {showHint && tasks.length > 0 && (
            <motion.p
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="text-center text-[13px] font-medium text-[hsl(var(--ink-faint))]"
            >
              小贴士：点按卡片打卡，长按编辑或删除
            </motion.p>
          )}
        </AnimatePresence>

        {/* floating point labels */}
        <div className="pointer-events-none absolute inset-0 z-20 overflow-visible">
          <AnimatePresence>
            {floats.map((f) => (
              <motion.span
                key={f.id}
                initial={{ opacity: 0, y: 10, scale: 0.6 }}
                animate={{ opacity: 1, y: -56, scale: 1.1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                transition={{ duration: 0.9, ease: [0.2, 1, 0.2, 1] }}
                style={{ left: Math.min(Math.max(f.x - 20, 8), 280), color: f.color }}
                className="font-num absolute top-2 text-[20px] font-bold"
              >
                {f.text}
              </motion.span>
            ))}
          </AnimatePresence>
        </div>

        {tasks.length === 0 && (
          <div className="rounded-[24px] bg-white px-4 py-8 text-center shadow-[0_1px_2px_hsl(var(--ink)/0.06)]">
            <p className="text-[14px] font-medium text-[hsl(var(--ink-soft))]">
              还没有打卡项目，点下面添加一个吧
            </p>
          </div>
        )}

        <AnimatePresence initial={false}>
          {visibleTasks.map(({ task, dimmed }, index) => {
            const done = doneIds.includes(task.id)
            const palette = DONE_ACCENTS_LIGHT
            const accent = palette[index % palette.length]
            return (
              <motion.div
                key={task.id}
                layout
                initial={{ opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95, height: 0, marginBottom: -10 }}
                transition={{ duration: 0.2, ease: [0.2, 1, 0.2, 1] }}
              >
                <TaskCard
                  task={task}
                  done={done}
                  dimmed={dimmed}
                  accent={accent}
                  totalCount={countByTask.get(task.id) ?? 0}
                  onTap={(info) => handleTap(task, info, accent, dimmed)}
                  onMenu={() => setMenuTaskId(task.id)}
                  onQuickPoints={() => setQuickPointsId(task.id)}
                />
              </motion.div>
            )
          })}
        </AnimatePresence>

        {/* 底部常驻添加栏 */}
        <motion.button
          type="button"
          layout
          onClick={onAdd}
          className="ios-press flex min-h-14 cursor-pointer items-center justify-center gap-1.5 rounded-[24px] bg-white py-4 text-[16px] font-medium text-[hsl(var(--ink))] shadow-[0_1px_2px_hsl(var(--ink)/0.06)]"
        >
          <CirclePlus className="h-5 w-5" aria-hidden />
          添加打卡项目
        </motion.button>
      </div>

      {/* 打卡反馈 Toast：3 秒内可撤销（portal 到 body，避开缩放舞台的 fixed 陷阱） */}
      {createPortal(
        <AnimatePresence>
          {toast && (
            <motion.div
              key={toast.key}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.18 }}
              role="status"
              className="pointer-events-none fixed inset-x-0 bottom-28 z-[80] flex justify-center"
            >
              <div className="pointer-events-auto flex items-center gap-3 rounded-full bg-[hsl(var(--ink)/0.92)] py-2.5 pl-4 pr-2.5 shadow-lg">
                <span className="max-w-52 truncate text-[14px] font-medium text-[hsl(var(--card))]">
                  {toast.text}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.vibrate?.(6)
                    onCheckin(toast.taskId)
                    setToast(null)
                  }}
                  className="ios-press shrink-0 cursor-pointer rounded-full bg-[hsl(var(--card)/0.16)] px-3 py-1 text-[14px] font-semibold text-[hsl(var(--card))]"
                >
                  撤销
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}

      {/* 编辑面板：长按卡片弹出菜单，选「编辑项目」进入 */}
      <TaskEditSheet
        task={tasks.find((t) => t.id === editingId)}
        onUpdate={onUpdate}
        onRemove={onRemove}
        onClose={() => setEditingId(null)}
      />

      {/* 长按卡片的操作菜单：避免误触直接打开编辑面板 */}
      <ActionSheet
        open={menuTaskId !== null}
        title={(() => {
          const t = tasks.find((x) => x.id === menuTaskId)
          return t ? `「${t.name}」` : undefined
        })()}
        actions={[
          {
            label: '编辑项目',
            onPress: () => setEditingId(menuTaskId),
          },
          {
            label: '删除项目',
            destructive: true,
            onPress: () => setDeleteTaskId(menuTaskId),
          },
        ]}
        onClose={() => setMenuTaskId(null)}
      />
      <ActionSheet
        open={deleteTaskId !== null}
        title={`删除“${tasks.find((t) => t.id === deleteTaskId)?.name ?? ''}”？`}
        actions={[
          {
            label: '删除项目',
            destructive: true,
            onPress: () => {
              if (deleteTaskId) onRemove(deleteTaskId)
              setDeleteTaskId(null)
            },
          },
        ]}
        onClose={() => setDeleteTaskId(null)}
      />

      {/* 积分快调：点卡片上的 +N 徽章弹出 */}
      <QuickNumberSheet
        open={quickPointsId !== null}
        onClose={() => setQuickPointsId(null)}
        title="调整打卡积分"
        value={tasks.find((t) => t.id === quickPointsId)?.points ?? 1}
        min={1}
        max={MAX_TASK_POINTS}
        onChange={(v) => {
          const t = tasks.find((x) => x.id === quickPointsId)
          if (t) onUpdate(t.id, { points: v })
        }}
        hint="建议日常小事 1–2 分，重要事项 4–5 分，积分才经得起花"
      />
    </section>
  )
}

/* ---------- task card: scale-pop + fireworks, no flip ---------- */

function TaskCard({
  task,
  done,
  dimmed,
  accent,
  totalCount,
  onTap,
  onMenu,
  onQuickPoints,
}: {
  task: Task
  done: boolean
  dimmed?: boolean
  accent: DoneAccent
  /** 该项目的历史累计打卡次数（含补卡），0 时不显示 */
  totalCount: number
  onTap: (info: TapInfo) => void
  /** 长按卡片：弹出操作菜单（编辑/删除），避免误触直接打开编辑面板 */
  onMenu: () => void
  /** 点 +N 徽章：积分快调 */
  onQuickPoints: () => void
}) {
  const lp = useLongPress(onMenu)
  return (
    <motion.div
      role="button"
      aria-pressed={done}
      aria-label={`${task.name}，点按打卡，长按更多操作`}
      {...lp.handlers}
      onTap={(e, info) => {
        // framer-motion 的 tap 用原生监听，React 的 stopPropagation 拦不住，
        // 这里按事件源头排除快捷调节 chip 的点击
        if ((e?.target as HTMLElement | null)?.closest?.('[data-quick-chip]')) return
        if (!lp.swallowTap()) onTap(info)
      }}
      animate={done ? { scale: [1, 1.045, 1] } : { scale: 1 }}
      transition={{ duration: 0.45, ease: [0.2, 1, 0.2, 1] }}
      style={
        done
          ? {
              // 完成色叠在不透明卡片底色上，避免半透明块透出背景（马力欧主题下会透出蓝天）
              backgroundColor: 'hsl(var(--card))',
              backgroundImage: `linear-gradient(${accent.bg}${accent.tint}, ${accent.bg}${accent.tint})`,
            }
          : undefined
      }
      className={`relative flex min-h-20 select-none items-center gap-3 rounded-[24px] bg-white p-5 shadow-[0_1px_2px_hsl(var(--ink)/0.06)] transition-all duration-300 ${
        dimmed ? 'opacity-45' : 'cursor-pointer'
      }`}
    >
      {/* 项目图标：可在编辑面板中自由修改 */}
      <span
        style={done ? { backgroundColor: `${accent.bg}26` } : undefined}
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[22px] leading-none ${
          done ? '' : 'bg-[hsl(var(--fill)/0.55)]'
        }`}
        aria-hidden
      >
        {task.icon}
      </span>
      <span className="min-w-0 flex-1">
        <span
          className="block truncate text-[17px] font-semibold tracking-tight text-[hsl(var(--ink))] transition-colors duration-300"
        >
          {task.name}
        </span>
        <span
          className="mt-1 flex items-center gap-1 text-[13px] font-medium text-[hsl(var(--ink-faint))] transition-colors duration-300"
        >
          <Clock className="h-3 w-3" aria-hidden />
          {formatTaskSchedule(task)}
          {totalCount > 0 && (
            <span className="font-num shrink-0 rounded-full bg-[hsl(var(--green-bright)/0.12)] px-1.5 py-px text-[10px] font-semibold text-[hsl(var(--green))]">
              累计 {totalCount} 次
            </span>
          )}
        </span>
      </span>
      {/* +N 徽章：点按弹出积分快调（阻止冒泡，避免触发打卡/长按） */}
      <button
        type="button"
        data-quick-chip
        aria-label={`调整${task.name}的积分`}
        onPointerDown={(e) => e.stopPropagation()}
        onPointerUp={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation()
          onQuickPoints()
        }}
        style={done ? { backgroundColor: 'rgba(255,255,255,0.72)', color: '#1B1A1E' } : undefined}
        className={`font-num ios-press-sm shrink-0 cursor-pointer rounded-full px-3.5 py-2 text-[15px] font-bold transition-colors duration-300 ${
          done ? '' : 'bg-[hsl(var(--lime))] text-[hsl(var(--lime-ink))]'
        }`}
      >
        +{task.points}
      </button>
      <motion.span
        initial={false}
        animate={done ? { scale: [0, 1.25, 1], backgroundColor: accent.bg } : { scale: 1 }}
        transition={{ duration: 0.4, ease: [0.2, 1, 0.2, 1] }}
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors duration-300 ${
          done ? '' : 'border-[2.5px] border-[hsl(var(--ink)/0.22)]'
        }`}
        aria-hidden
      >
        {done && <Check className="h-5 w-5" style={{ color: accent.fg }} strokeWidth={3.5} />}
      </motion.span>
    </motion.div>
  )
}

/* ---------- 编辑面板：底部弹板承载全部字段，删除收在面板底部 ---------- */

function TaskEditSheet({
  task,
  onUpdate,
  onRemove,
  onClose,
}: {
  task: Task | undefined
  onUpdate: (id: string, patch: Partial<Task>) => void
  onRemove: (id: string) => void
  onClose: () => void
}) {
  return (
    <EditSheet
      open={!!task}
      onClose={onClose}
      title="编辑打卡项目"
      onDelete={task ? () => onRemove(task.id) : undefined}
      deleteLabel="删除项目"
      deleteConfirmTitle={`删除“${task?.name ?? ''}”？`}
    >
      {task && <TaskEditForm task={task} onUpdate={onUpdate} />}
    </EditSheet>
  )
}

function TaskEditForm({
  task,
  onUpdate,
}: {
  task: Task
  onUpdate: (id: string, patch: Partial<Task>) => void
}) {
  return (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2.5">
            <IconInput
              value={task.icon}
              onChange={(v) => onUpdate(task.id, { icon: v })}
              ariaLabel="项目图标，可输入任意表情"
            />
            <input
              value={task.name}
              maxLength={20}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => onUpdate(task.id, { name: e.target.value })}
              className="min-w-0 flex-1 rounded-lg bg-[hsl(var(--fill))] px-2.5 py-2.5 text-[16px] font-medium text-[hsl(var(--ink))] outline-none"
              aria-label="项目名称"
            />
          </div>

          <label className="flex min-w-0 items-center gap-2 rounded-lg bg-[hsl(var(--fill))] px-2.5 py-2">
            <span className="shrink-0 text-[13px] font-medium text-[hsl(var(--ink-soft))]">积分</span>
            <input
              type="range"
              min={1}
              max={MAX_TASK_POINTS}
              step={1}
              value={task.points}
              onChange={(e) => {
                const points = parseInt(e.target.value, 10)
                if (points !== task.points) navigator.vibrate?.(6)
                onUpdate(task.id, { points })
              }}
              aria-label="打卡积分，1 到 5 分"
              style={
                {
                  '--p': `${((task.points - 1) / (MAX_TASK_POINTS - 1)) * 100}%`,
                } as CSSProperties
              }
              className="ios-slider min-w-0 flex-1 cursor-pointer"
            />
            <span className="font-num w-7 shrink-0 text-right text-[15px] font-bold text-[hsl(var(--ink))]">
              {task.points}
            </span>
          </label>
          <p className="px-1 text-[12px] leading-relaxed text-[hsl(var(--ink-faint))]">
            建议日常小事 1–2 分，重要事项 4–5 分，积分才经得起花
          </p>

          <div className="flex min-w-0 items-center gap-2 px-0.5">
            <span className="shrink-0 pl-2 text-[13px] font-medium text-[hsl(var(--ink-soft))]">重复</span>
            <SegmentedControl
              value={task.repeat}
              onChange={(repeat) => {
                if (repeat === 'range') {
                  onUpdate(task.id, {
                    repeat,
                    startDate: task.startDate ?? todayKey(),
                    endDate: task.endDate ?? todayKey(),
                    weekdays: undefined,
                    onlyDate: undefined,
                  })
                } else if (repeat === 'weekly') {
                  onUpdate(task.id, {
                    repeat,
                    weekdays: task.weekdays?.length ? task.weekdays : [new Date().getDay()],
                    startDate: undefined,
                    endDate: undefined,
                    onlyDate: undefined,
                  })
                } else if (repeat === 'today') {
                  // 仅今天：锁定到当前这一天，过后自动沉底不再提醒
                  onUpdate(task.id, {
                    repeat,
                    onlyDate: todayKey(),
                    weekdays: undefined,
                    startDate: undefined,
                    endDate: undefined,
                  })
                } else {
                  onUpdate(task.id, {
                    repeat: 'daily',
                    weekdays: undefined,
                    startDate: undefined,
                    endDate: undefined,
                    onlyDate: undefined,
                  })
                }
              }}
              options={[
                { value: 'daily', label: '每天' },
                { value: 'weekly', label: '每周' },
                { value: 'range', label: '时间段' },
                { value: 'today', label: '今日' },
              ]}
              ariaLabel="重复频率"
              className="min-w-0 flex-1"
            />
          </div>

          {task.repeat === 'weekly' && (
            <div
              role="group"
              aria-label="选择每周几，可多选"
              className="flex items-center justify-between rounded-lg bg-[hsl(var(--fill))] px-2.5 py-2"
            >
              {WEEKDAY_OPTIONS.map(({ day, label }) => {
                const selected = (task.weekdays ?? []).includes(day)
                return (
                  <button
                    key={day}
                    type="button"
                    aria-pressed={selected}
                    aria-label={`周${label}`}
                    onClick={() => {
                      const current = task.weekdays ?? []
                      // 至少保留一天
                      const next = selected
                        ? current.length > 1
                          ? current.filter((d) => d !== day)
                          : current
                        : [...current, day]
                      if (next !== current) {
                        navigator.vibrate?.(6)
                        onUpdate(task.id, { weekdays: next })
                      }
                    }}
                    className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[14px] font-semibold transition-colors duration-150 ${
                      selected
                        ? 'bg-[hsl(var(--btn))] text-[hsl(var(--on-btn))]'
                        : 'text-[hsl(var(--ink-soft))] active:bg-[hsl(var(--hairline))]'
                    }`}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
          )}

          {task.repeat === 'range' && (
            <div className="flex min-w-0 flex-col gap-2">
              <label className="flex min-w-0 items-center gap-1.5 rounded-lg bg-[hsl(var(--fill))] px-2.5 py-2">
                <span className="shrink-0 text-[13px] font-medium text-[hsl(var(--ink-soft))]">开始</span>
                <input
                  type="date"
                  value={task.startDate ?? ''}
                  max={task.endDate}
                  onChange={(e) => onUpdate(task.id, { startDate: e.target.value || undefined })}
                  aria-label="开始日期"
                  className="font-num min-w-0 flex-1 bg-transparent text-[16px] font-semibold text-[hsl(var(--ink))] outline-none"
                />
                <button
                  type="button"
                  aria-label="开始日期设为今日"
                  onClick={(e) => {
                    e.preventDefault()
                    const t = todayKey()
                    navigator.vibrate?.(6)
                    onUpdate(task.id, {
                      startDate: t,
                      // 保持 开始 ≤ 结束
                      ...(task.endDate && task.endDate < t ? { endDate: t } : {}),
                    })
                  }}
                  className="ios-press-sm shrink-0 cursor-pointer rounded-full bg-white px-2.5 py-1 text-[12px] font-semibold text-[hsl(var(--ink-soft))]"
                >
                  今日
                </button>
              </label>
              <label className="flex min-w-0 items-center gap-1.5 rounded-lg bg-[hsl(var(--fill))] px-2.5 py-2">
                <span className="shrink-0 text-[13px] font-medium text-[hsl(var(--ink-soft))]">结束</span>
                <input
                  type="date"
                  value={task.endDate ?? ''}
                  min={task.startDate}
                  onChange={(e) => onUpdate(task.id, { endDate: e.target.value || undefined })}
                  aria-label="结束日期"
                  className="font-num min-w-0 flex-1 bg-transparent text-[16px] font-semibold text-[hsl(var(--ink))] outline-none"
                />
                <button
                  type="button"
                  aria-label="结束日期设为今日"
                  onClick={(e) => {
                    e.preventDefault()
                    const t = todayKey()
                    navigator.vibrate?.(6)
                    onUpdate(task.id, {
                      endDate: t,
                      // 保持 开始 ≤ 结束
                      ...(task.startDate && task.startDate > t ? { startDate: t } : {}),
                    })
                  }}
                  className="ios-press-sm shrink-0 cursor-pointer rounded-full bg-white px-2.5 py-1 text-[12px] font-semibold text-[hsl(var(--ink-soft))]"
                >
                  今日
                </button>
              </label>
            </div>
          )}

          {task.repeat === 'today' && (
            <p className="rounded-lg bg-[hsl(var(--fill))] px-3 py-2 text-[12px] font-medium leading-relaxed text-[hsl(var(--ink-faint))]">
              只限今天打卡：明天起自动沉底置灰、不再提醒；漏打会在明天结算时扣分
            </p>
          )}
        </div>
  )
}
