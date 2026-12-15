import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { Check, CirclePlus, X } from 'lucide-react'
import { fireworksAt } from '@/lib/confetti'
import { EditSheet } from '@/components/EditSheet'
import { ActionSheet } from '@/components/ActionSheet'
import { IconInput } from '@/components/IconInput'
import { QuickNumberSheet } from '@/components/QuickNumberSheet'
import { useLongPress } from '@/lib/useLongPress'
import {
  MAX_VISION_POINTS,
  type WeeklyVision,
} from '@/lib/store'
import { DONE_ACCENTS_LIGHT, type DoneAccent } from './TaskList'

/** 手势一次性引导：点按完成，长按编辑/未达成（与今日打卡一致） */
const HOLD_HINT_KEY = 'vision-gesture-hint-v3'

/** 截止周几选择器：周一在前，值为 Date.getDay() 的数字；缺省（未设置）视为周日（整周） */
const DUE_WEEKDAY_OPTIONS = [
  { day: 1, label: '一' },
  { day: 2, label: '二' },
  { day: 3, label: '三' },
  { day: 4, label: '四' },
  { day: 5, label: '五' },
  { day: 6, label: '六' },
  { day: 0, label: '日' },
]
/** 截止日标签：按 Date.getDay() 取「周X」 */
const DOW_LABEL = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

interface FloatPoint {
  id: number
  text: string
  x: number
  color: string
}

interface WeeklyVisionListProps {
  visions: WeeklyVision[]
  /** 本周已完成愿景 id 列表 */
  doneIds: string[]
  /** 已手动标记「未达成」的愿景 id 列表（当场已扣分） */
  failedIds: string[]
  onToggle: (id: string) => void
  /** 长按菜单「未达成」：当场扣分 */
  onFail: (id: string) => void
  /** 撤销「未达成」：退回扣掉的积分 */
  onUnfail: (id: string) => void
  onAdd: () => void
  onUpdate: (id: string, patch: Partial<WeeklyVision>) => void
  onRemove: (id: string) => void
}

export function WeeklyVisionList({
  visions,
  doneIds,
  failedIds,
  onToggle,
  onFail,
  onUnfail,
  onAdd,
  onUpdate,
  onRemove,
}: WeeklyVisionListProps) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [quickPointsId, setQuickPointsId] = useState<string | null>(null)
  /** 长按卡片弹出的操作菜单（编辑/删除）；删除需二次确认 */
  const [menuVisionId, setMenuVisionId] = useState<string | null>(null)
  const [deleteVisionId, setDeleteVisionId] = useState<string | null>(null)
  const [floats, setFloats] = useState<FloatPoint[]>([])
  const [showHint, setShowHint] = useState(() => {
    try {
      return !localStorage.getItem(HOLD_HINT_KEY)
    } catch {
      return false
    }
  })
  const listRef = useRef<HTMLDivElement>(null)
  const floatSeq = useRef(0)
  const [toast, setToast] = useState<{ key: number; text: string; undo?: () => void } | null>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const showToast = (text: string, undo?: () => void) => {
    if (toastTimer.current) clearTimeout(toastTimer.current)
    setToast({ key: Date.now(), text, undo })
    toastTimer.current = setTimeout(() => setToast(null), 3000)
  }

  // 长按手势一次性引导：有愿景时展示 3.5 秒后永久消失
  useEffect(() => {
    if (!showHint || visions.length === 0) return
    const t = setTimeout(() => {
      setShowHint(false)
      try {
        localStorage.setItem(HOLD_HINT_KEY, '1')
      } catch {
        /* 私密模式下忽略 */
      }
    }, 3500)
    return () => clearTimeout(t)
  }, [showHint, visions.length])

  // 排序：进行中在前（保持原有顺序），已达成沉底，未达成垫底
  const sorted = [
    ...visions.filter((v) => !doneIds.includes(v.id) && !failedIds.includes(v.id)),
    ...visions.filter((v) => doneIds.includes(v.id)),
    ...visions.filter((v) => failedIds.includes(v.id)),
  ]

  const complete = (vision: WeeklyVision, clientX: number, clientY: number, accent: DoneAccent) => {
    onToggle(vision.id)
    fireworksAt(clientX, clientY)
    navigator.vibrate?.([15, 40, 15])
    showToast(`已达成「${vision.name}」 +${vision.points} 分`, () => onToggle(vision.id))
    const listRect = listRef.current?.getBoundingClientRect()
    const id = ++floatSeq.current
    setFloats((f) => [
      ...f,
      { id, text: `+${vision.points}`, x: clientX - (listRect?.left ?? 0), color: accent.bg },
    ])
    setTimeout(() => setFloats((f) => f.filter((p) => p.id !== id)), 1100)
  }

  const cancel = (vision: WeeklyVision) => {
    onToggle(vision.id)
    showToast(`已取消「${vision.name}」`, () => onToggle(vision.id))
  }

  /** 标记未达成：当场扣分，结算时不再重复扣 */
  const fail = (vision: WeeklyVision) => {
    onFail(vision.id)
    navigator.vibrate?.([20, 60, 20])
    showToast(`已标记未达成「${vision.name}」 −${vision.points} 分`, () => onUnfail(vision.id))
  }

  /** 撤销未达成：退回当场扣掉的积分 */
  const unfail = (vision: WeeklyVision) => {
    onUnfail(vision.id)
    navigator.vibrate?.(6)
    showToast(`已撤销未达成，退回 +${vision.points} 分`, () => onFail(vision.id))
  }

  /** 长按弹操作菜单的目标愿景 */
  const menuVision = visions.find((v) => v.id === menuVisionId)
  const menuDone = menuVision ? doneIds.includes(menuVision.id) : false
  const menuFailed = menuVision ? failedIds.includes(menuVision.id) : false

  return (
    <section>
      <div className="mb-2 flex items-center justify-between px-1">
        <h2 className="text-[14px] font-semibold tracking-wide text-[hsl(var(--ink-soft))]">
          每周愿景
          <span className="ml-1.5 font-medium text-[hsl(var(--ink-faint))]">点按完成</span>
        </h2>
        {visions.length > 0 && (
          <span className="font-num text-[13px] font-medium text-[hsl(var(--ink-faint))]">
            已达成 {doneIds.length}/{visions.length}
          </span>
        )}
      </div>

      <div ref={listRef} className="relative flex flex-col gap-3">
        {/* 长按手势引导（一次性） */}
        <AnimatePresence>
          {showHint && visions.length > 0 && (
            <motion.p
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="text-center text-[13px] font-medium text-[hsl(var(--ink-faint))]"
            >
              小贴士：点按完成，长按可编辑、删除或标记未达成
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

        {visions.length === 0 && (
          <div className="rounded-[24px] bg-white px-4 py-8 text-center shadow-[0_1px_2px_hsl(var(--ink)/0.06)]">
            <p className="text-[14px] font-medium text-[hsl(var(--ink-soft))]">
              还没有每周愿景，点下面添加一个吧
            </p>
          </div>
        )}

        <AnimatePresence initial={false}>
          {sorted.map((vision, index) => {
            const done = doneIds.includes(vision.id)
            const failed = failedIds.includes(vision.id)
            const palette = DONE_ACCENTS_LIGHT
            const accent = palette[index % palette.length]
            return (
              <motion.div
                key={vision.id}
                layout
                initial={{ opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95, height: 0, marginBottom: -10 }}
                transition={{ duration: 0.2, ease: [0.2, 1, 0.2, 1] }}
              >
                <VisionCard
                  vision={vision}
                  done={done}
                  failed={failed}
                  accent={accent}
                  onTapToggle={(x, y) =>
                    failed ? unfail(vision) : done ? cancel(vision) : complete(vision, x, y, accent)
                  }
                  onMenu={() => setMenuVisionId(vision.id)}
                  onQuickPoints={() => setQuickPointsId(vision.id)}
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
          添加每周愿景
        </motion.button>
      </div>

      {/* 达成 / 取消反馈 Toast：3 秒内可撤销（portal 到 body，避开缩放舞台的 fixed 陷阱） */}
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
                {toast.undo && (
                  <button
                    type="button"
                    onClick={() => {
                      navigator.vibrate?.(6)
                      toast.undo?.()
                      setToast(null)
                    }}
                    className="ios-press shrink-0 cursor-pointer rounded-full bg-[hsl(var(--card)/0.16)] px-3 py-1 text-[14px] font-semibold text-[hsl(var(--card))]"
                  >
                    撤销
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}

      {/* 编辑面板：点按卡片弹出菜单，选「编辑愿景」进入 */}
      <VisionEditSheet
        vision={visions.find((v) => v.id === editingId)}
        onUpdate={onUpdate}
        onRemove={onRemove}
        onClose={() => setEditingId(null)}
      />

      {/* 长按卡片的操作菜单：完成/取消直接点卡片即可；未达成在菜单里手动标记，当场扣分 */}
      <ActionSheet
        open={menuVisionId !== null}
        title={menuVision ? `「${menuVision.name}」` : undefined}
        actions={[
          ...(menuVision && !menuDone && !menuFailed
            ? [
                {
                  label: `未达成（扣 ${menuVision.points} 分）`,
                  destructive: true,
                  onPress: () => fail(menuVision),
                },
              ]
            : []),
          ...(menuVision && menuFailed
            ? [
                {
                  label: `撤销未达成（退回 ${menuVision.points} 分）`,
                  onPress: () => unfail(menuVision),
                },
              ]
            : []),
          {
            label: '编辑愿景',
            onPress: () => setEditingId(menuVisionId),
          },
          {
            label: '删除愿景',
            destructive: true,
            onPress: () => setDeleteVisionId(menuVisionId),
          },
        ]}
        onClose={() => setMenuVisionId(null)}
      />
      <ActionSheet
        open={deleteVisionId !== null}
        title={`删除“${visions.find((v) => v.id === deleteVisionId)?.name ?? ''}”？`}
        actions={[
          {
            label: '删除愿景',
            destructive: true,
            onPress: () => {
              if (deleteVisionId) onRemove(deleteVisionId)
              setDeleteVisionId(null)
            },
          },
        ]}
        onClose={() => setDeleteVisionId(null)}
      />

      {/* 积分快调：点卡片上的 +N 徽章弹出 */}
      <QuickNumberSheet
        open={quickPointsId !== null}
        onClose={() => setQuickPointsId(null)}
        title="调整愿景积分"
        value={visions.find((v) => v.id === quickPointsId)?.points ?? 1}
        min={1}
        max={MAX_VISION_POINTS}
        onChange={(v) => {
          const vision = visions.find((x) => x.id === quickPointsId)
          if (vision) onUpdate(vision.id, { points: v })
        }}
        hint="每周愿景是更重要的事，积分可设 1–10 分"
      />
    </section>
  )
}

/* ---------- vision card: 长按环形进度确认 + 烟花 ---------- */

function VisionCard({
  vision,
  done,
  failed,
  accent,
  onTapToggle,
  onMenu,
  onQuickPoints,
}: {
  vision: WeeklyVision
  done: boolean
  /** 已手动标记未达成（当场扣过分）：红色态，点按撤销 */
  failed: boolean
  accent: DoneAccent
  /** 点按卡片：完成 / 取消完成 / 撤销未达成（与今日打卡同一套手势） */
  onTapToggle: (clientX: number, clientY: number) => void
  /** 长按卡片：弹出编辑菜单 */
  onMenu: () => void
  /** 点 +N 徽章：积分快调 */
  onQuickPoints: () => void
}) {
  const lp = useLongPress(onMenu)

  return (
    <motion.div
      role="button"
      aria-pressed={done}
      aria-label={`${vision.name}，${
        failed
          ? '未达成已扣分，点按撤销，长按编辑或删除'
          : done
            ? '已达成，点按取消，长按编辑或删除'
            : '点按完成，长按编辑或删除'
      }`}
      {...lp.handlers}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        // 长按抬起后的合成 click 吞掉，避免误触发完成
        if (lp.swallowTap()) return
        onTapToggle(e.clientX, e.clientY)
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
          : failed
            ? {
                backgroundColor: 'hsl(var(--card))',
                backgroundImage:
                  'linear-gradient(hsl(var(--red) / 0.09), hsl(var(--red) / 0.09))',
              }
            : undefined
      }
      className={`relative flex min-h-20 cursor-pointer select-none items-center gap-3 rounded-[24px] bg-white p-5 shadow-[0_1px_2px_hsl(var(--ink)/0.06)] transition-all duration-300`}
    >
      {/* 愿景图标：可在编辑面板中自由修改 */}
      <span
        style={done ? { backgroundColor: `${accent.bg}26` } : failed ? { backgroundColor: 'hsl(var(--red) / 0.12)' } : undefined}
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[22px] leading-none ${
          done || failed ? '' : 'bg-[hsl(var(--fill)/0.55)]'
        }`}
        aria-hidden
      >
        {vision.icon}
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={`block break-words text-[17px] font-semibold leading-snug tracking-tight transition-colors duration-300 ${
            failed ? 'text-[hsl(var(--ink-soft))] line-through decoration-[hsl(var(--red)/0.6)]' : 'text-[hsl(var(--ink))]'
          }`}
        >
          {vision.name}
        </span>
        {/* 截止标签：仅进行中且显式设置了截止周几时展示；今天到期用橙色强调 */}
        {!done && !failed && vision.dueWeekday != null && (
          <span
            className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${
              vision.dueWeekday === new Date().getDay()
                ? 'bg-[hsl(var(--orange)/0.12)] text-[hsl(var(--orange))]'
                : 'bg-[hsl(var(--fill)/0.55)] text-[hsl(var(--ink-faint))]'
            }`}
          >
            {vision.dueWeekday === new Date().getDay()
              ? '今天截止'
              : `${DOW_LABEL[vision.dueWeekday]}截止`}
          </span>
        )}
        {/* 未达成标签：红色，提示已扣分、点按可撤销 */}
        {failed && (
          <span className="mt-1 inline-block rounded-full bg-[hsl(var(--red)/0.12)] px-2 py-0.5 text-[11px] font-semibold text-[hsl(var(--red))]">
            未达成 · 已扣 {vision.points} 分
          </span>
        )}
      </span>
      {/* +N 徽章：点按弹出积分快调（阻止冒泡，避免触发完成/打开编辑菜单）；未达成后改为红色 −N 展示，不可再调 */}
      {failed ? (
        <span className="font-num shrink-0 rounded-full bg-[hsl(var(--red)/0.12)] px-3.5 py-2 text-[15px] font-bold text-[hsl(var(--red))]">
          −{vision.points}
        </span>
      ) : (
        <button
          type="button"
          aria-label={`调整${vision.name}的积分`}
          onPointerDown={(e) => e.stopPropagation()}
          onPointerUp={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation()
            onQuickPoints()
          }}
          style={done ? { backgroundColor: 'rgba(255,255,255,0.72)', color: 'hsl(var(--ink))' } : undefined}
          className={`font-num ios-press-sm shrink-0 cursor-pointer rounded-full px-3.5 py-2 text-[15px] font-bold transition-colors duration-300 ${
            done ? '' : 'bg-[hsl(var(--lime))] text-[hsl(var(--lime-ink))]'
          }`}
        >
          +{vision.points}
        </button>
      )}
      {/* 状态圆标：达成 ✓ / 未达成 ✕ / 进行中空心圈 */}
      <span className="relative flex h-8 w-8 shrink-0 items-center justify-center" aria-hidden>
        <motion.span
          initial={false}
          animate={done ? { scale: [0, 1.25, 1], backgroundColor: accent.bg } : { scale: 1 }}
          transition={{ duration: 0.4, ease: [0.2, 1, 0.2, 1] }}
          className={`flex h-6 w-6 items-center justify-center rounded-full transition-colors duration-300 ${
            done
              ? ''
              : failed
                ? 'bg-[hsl(var(--red))]'
                : 'border-2 border-[hsl(var(--ink-faint)/0.5)]'
          }`}
        >
          {done && <Check className="h-4 w-4" style={{ color: accent.fg }} strokeWidth={3.5} />}
          {failed && !done && <X className="h-4 w-4 text-white" strokeWidth={3.5} />}
        </motion.span>
      </span>
    </motion.div>
  )
}

/* ---------- 编辑面板：底部弹板承载全部字段，删除收在面板底部 ---------- */

function VisionEditSheet({
  vision,
  onUpdate,
  onRemove,
  onClose,
}: {
  vision: WeeklyVision | undefined
  onUpdate: (id: string, patch: Partial<WeeklyVision>) => void
  onRemove: (id: string) => void
  onClose: () => void
}) {
  return (
    <EditSheet
      open={!!vision}
      onClose={onClose}
      title="编辑每周愿景"
      onDelete={vision ? () => onRemove(vision.id) : undefined}
      deleteLabel="删除愿景"
      deleteConfirmTitle={`删除“${vision?.name ?? ''}”？`}
    >
      {vision && <VisionEditForm vision={vision} onUpdate={onUpdate} />}
    </EditSheet>
  )
}

function VisionEditForm({
  vision,
  onUpdate,
}: {
  vision: WeeklyVision
  onUpdate: (id: string, patch: Partial<WeeklyVision>) => void
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2.5">
        <IconInput
          value={vision.icon}
          onChange={(v) => onUpdate(vision.id, { icon: v })}
          ariaLabel="愿景图标，可输入任意表情"
        />
        <input
          value={vision.name}
          maxLength={50}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => onUpdate(vision.id, { name: e.target.value })}
          className="min-w-0 flex-1 rounded-lg bg-[hsl(var(--fill))] px-2.5 py-2.5 text-[16px] font-medium text-[hsl(var(--ink))] outline-none"
          aria-label="愿景名称"
        />
      </div>
      <label className="flex min-w-0 items-center gap-2 rounded-lg bg-[hsl(var(--fill))] px-2.5 py-2">
        <span className="shrink-0 text-[13px] font-medium text-[hsl(var(--ink-soft))]">积分</span>
        <input
          type="range"
          min={1}
          max={MAX_VISION_POINTS}
          step={1}
          value={vision.points}
          onChange={(e) => {
            const points = parseInt(e.target.value, 10)
            if (points !== vision.points) navigator.vibrate?.(6)
            onUpdate(vision.id, { points })
          }}
          aria-label="达成积分，1 到 10 分"
          style={{ '--p': `${((vision.points - 1) / (MAX_VISION_POINTS - 1)) * 100}%` } as CSSProperties}
          className="ios-slider min-w-0 flex-1 cursor-pointer"
        />
        <span className="font-num w-7 shrink-0 text-right text-[15px] font-bold text-[hsl(var(--ink))]">
          {vision.points}
        </span>
      </label>
      {/* 截止周几：单选，缺省为周日（即整周内完成）。未在截止日结束前达成会按积分扣除 */}
      <div
        role="group"
        aria-label="选择截止周几，单选"
        className="flex items-center gap-2 rounded-lg bg-[hsl(var(--fill))] px-2.5 py-2"
      >
        <span className="shrink-0 text-[13px] font-medium text-[hsl(var(--ink-soft))]">截止</span>
        <div className="flex min-w-0 flex-1 items-center justify-between">
          {DUE_WEEKDAY_OPTIONS.map(({ day, label }) => {
            const selected = (vision.dueWeekday ?? 0) === day
            return (
              <button
                key={day}
                type="button"
                aria-pressed={selected}
                aria-label={`周${label}截止`}
                onClick={() => {
                  if (selected) return
                  navigator.vibrate?.(6)
                  onUpdate(vision.id, { dueWeekday: day })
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
      </div>
      <p className="px-1 text-[12px] leading-relaxed text-[hsl(var(--ink-faint))]">
        每周愿景是更重要的事，积分可设 1–10 分；未在截止周几前达成会自动扣除对应积分，缺省截止周日
      </p>
    </div>
  )
}
