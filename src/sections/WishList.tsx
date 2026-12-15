import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, Reorder, useDragControls } from 'framer-motion'
import {
  Check,
  ChevronDown,
  ChevronUp,
  Gift,
  Minus,
  Plus,
  CirclePlus,
  Coins,
  Link2,
  PiggyBank,
} from 'lucide-react'
import { burstAt } from '@/lib/confetti'
import { EditSheet } from '@/components/EditSheet'
import { IconInput } from '@/components/IconInput'
import { ActionSheet } from '@/components/ActionSheet'
import { ProgressBar } from '@/components/ProgressBar'
import { fmtPts, type Finances, type RedeemRecord, type Wish } from '@/lib/store'

/** 心愿积分档位：按价格区间快速选积分（点方块直接设定所需积分） */
const POINT_TIERS = [
  { max: 100, points: 300, label: '百元内' },
  { max: 500, points: 400, label: '100–499' },
  { max: 1000, points: 500, label: '500–999' },
  { max: 3000, points: 600, label: '1千–3千' },
  { max: 5000, points: 700, label: '3千–5千' },
  { max: 8000, points: 800, label: '5千–8千' },
  { max: 10000, points: 900, label: '8千–1万' },
  { max: 20000, points: 1000, label: '1万–2万' },
  { max: Infinity, points: 2000, label: '2万+' },
] as const

/** 价格落入的积分档位 */
function tierPoints(price: number): number {
  return POINT_TIERS.find((t) => price < t.max).points
}

const fmtShortDate = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  return m ? `${Number(m[2])}月${Number(m[3])}日` : iso
}

interface WishListProps {
  wishes: Wish[]
  redeems: RedeemRecord[]
  points: number
  /** 今日已得积分：余额卡的正反馈小字 */
  todayEarned?: number
  onRedeem: (id: string) => boolean
  onAdd: () => void
  onUpdate: (id: string, patch: Partial<Wish>) => void
  onRemove: (id: string) => void
  /** 长按拖动排序后的 id 顺序 */
  onReorder: (ids: string[]) => void
  /** 点击余额卡：打开积分明细 */
  onOpenPoints: () => void
  /** 财产数据：积分预算右侧的预算联动区块 */
  finances: Finances
  /** 当前联动的预算项目 id */
  linkedBudgetId?: string
  /** 设置/取消联动的预算项目 */
  onLinkBudget: (id?: string) => void
  /** 跳转到财产页 */
  onGoAssets: () => void
  /** 隐藏金额：联动区块的金额同样打码 */
  hideAmounts: boolean
}

export function WishList({ wishes, redeems, points, todayEarned = 0, onRedeem, onAdd, onUpdate, onRemove, onReorder, onOpenPoints, finances, linkedBudgetId, onLinkBudget, onGoAssets, hideAmounts }: WishListProps) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [justRedeemed, setJustRedeemed] = useState<string | null>(null)
  const [redeemTarget, setRedeemTarget] = useState<string | null>(null)
  /** 正在长按拖动的心愿：拖动期间高亮该卡、弱化其余卡片，并实时显示落位角标 */
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const redeemPoint = useRef({ x: 195, y: 400 })

  // 到达额度只点亮蜡烛，卡片不变色不移动；确认兑换后才变色沉底
  const isAchieved = (wish: Wish) => !!wish.achieved || justRedeemed === wish.id
  const activeWishes = wishes.filter((w) => !isAchieved(w))
  const achievedWishes = wishes.filter((w) => isAchieved(w))
  const sortedWishes = [...activeWishes, ...achievedWishes]

  /** 心愿 → 兑换日期（取该心愿最近一次兑换记录） */
  const redeemDateOf = (wishId: string) =>
    redeems.find((r) => r.wishId === wishId)?.date

  /** 编辑态内上移 / 下移：与长按拖拽共用同一排序入口 */
  const moveWish = (id: string, dir: -1 | 1) => {
    const ids = activeWishes.map((w) => w.id)
    const i = ids.indexOf(id)
    const j = i + dir
    if (i < 0 || j < 0 || j >= ids.length) return
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    navigator.vibrate?.(6)
    onReorder([...ids, ...achievedWishes.map((w) => w.id)])
  }

  const confirmRedeem = () => {
    if (!redeemTarget) return
    const ok = onRedeem(redeemTarget)
    if (ok) {
      burstAt(redeemPoint.current.x, redeemPoint.current.y, true)
      navigator.vibrate?.([20, 40, 20])
      setJustRedeemed(redeemTarget)
      setTimeout(() => setJustRedeemed(null), 1600)
    }
    setRedeemTarget(null)
  }

  const redeemWish = redeemTarget ? wishes.find((w) => w.id === redeemTarget) : undefined

  return (
    <section>
      {/* balance card：点击打开积分明细 */}
      <button
        type="button"
        onClick={onOpenPoints}
        aria-label={`积分余额 ${points}，点击查看明细`}
        data-hero
        className="ios-press mb-1.5 flex w-full cursor-pointer items-center justify-between rounded-[18px] bg-[hsl(var(--hero))] p-5 text-left border border-[hsl(var(--hairline)/0.8)]"
      >
        <div>
          <p className="text-[14px] font-semibold text-[hsl(var(--hero-ink)/0.72)]">积分余额</p>
          <p className="font-num mt-1 text-[40px] font-black leading-none tracking-tight text-[hsl(var(--hero-ink))]">
            {fmtPts(points)}
          </p>
          {todayEarned > 0 && (
            <p className="font-num mt-1.5 inline-block rounded-full bg-[hsl(var(--lime))] px-2 py-0.5 text-[12px] font-bold text-[hsl(var(--lime-ink))]">
              今日已得 +{todayEarned} 分
            </p>
          )}
        </div>
        <div
          className="flex h-12 w-12 items-center justify-center rounded-full"
          style={{ backgroundColor: 'hsl(var(--hero-ink) / 0.16)' }}
        >
          <Coins className="h-6 w-6 text-[hsl(var(--hero-ink))]" aria-hidden />
        </div>
      </button>
      <p className="mb-4 px-1 text-[12px] leading-relaxed text-[hsl(var(--ink-faint))]">
        积分为所有心愿共同累计，兑换任意心愿后从余额扣除
      </p>

      {/* 上下排列：积分预算（未达成心愿总积分与总价）在上，预算联动（财产页预算本月进度）在下 */}
      <div className="mb-4 flex flex-col gap-3">
        <WishBudget wishes={activeWishes} points={points} hideAmounts={hideAmounts} />
        <LinkedBudget
          finances={finances}
          linkedBudgetId={linkedBudgetId}
          hideAmounts={hideAmounts}
          onLink={onLinkBudget}
          onGoAssets={onGoAssets}
        />
      </div>

      <div className="mb-2 flex items-center justify-between px-1">
        <h2 className="text-[14px] font-semibold tracking-wide text-[hsl(var(--ink-soft))]">
          积分心愿
        </h2>
        {activeWishes.length > 1 && (
          <span className="text-[12px] font-medium text-[hsl(var(--ink-faint))]">
            长按卡片可拖动排序
          </span>
        )}
      </div>

      <div className="flex flex-col gap-3">
        <Reorder.Group
          axis="y"
          values={activeWishes.map((w) => w.id)}
          onReorder={(ids) => {
            // 每越过一个卡片边界轻震一下，帮助感知落位变化
            if (draggingId) navigator.vibrate?.(4)
            onReorder([...ids, ...achievedWishes.map((w) => w.id)])
          }}
          className="flex flex-col gap-3"
        >
          {activeWishes.map((wish, index) => (
            <WishItem
              key={wish.id}
              wish={wish}
              points={points}
              affordable={points >= wish.cost}
              achieved={false}
              justRedeemed={justRedeemed === wish.id}
              dragging={draggingId === wish.id}
              dimmed={draggingId !== null && draggingId !== wish.id}
              position={index + 1}
              onDragStart={() => setDraggingId(wish.id)}
              onDragFinish={() => setDraggingId(null)}
              onEdit={() => {
                navigator.vibrate?.(6)
                setEditingId(wish.id)
              }}
              onAskRedeem={(e) => {
                redeemPoint.current = { x: e.clientX, y: e.clientY }
                setRedeemTarget(wish.id)
              }}
              hideAmounts={hideAmounts}
            />
          ))}
        </Reorder.Group>

        {wishes.length === 0 && (
          <div className="rounded-[18px] bg-white p-8 text-center border border-[hsl(var(--hairline)/0.8)]">
            <Gift className="mx-auto h-7 w-7 text-[hsl(var(--ink-faint))]" aria-hidden />
            <p className="mt-2 text-[14px] font-medium text-[hsl(var(--ink-soft))]">
              心愿空空的，点下面许个愿吧
            </p>
          </div>
        )}

        {/* 底部常驻添加栏 */}
        <button
          type="button"
          onClick={onAdd}
          className="ios-press flex min-h-14 cursor-pointer items-center justify-center gap-1.5 rounded-[18px] bg-white py-4 text-[16px] font-medium text-[hsl(var(--ink))] border border-[hsl(var(--hairline)/0.8)]"
        >
          <CirclePlus className="h-5 w-5" aria-hidden />
          添加心愿
        </button>

        {/* 已达成心愿：沉底显示，使用品牌深色状态 */}
        {achievedWishes.map((wish) => {
          const date = redeemDateOf(wish.id)
          return (
            <div
              key={wish.id}
              role="button"
              tabIndex={0}
              aria-label={`编辑${wish.name}`}
              onClick={() => {
                navigator.vibrate?.(6)
                setEditingId(wish.id)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  setEditingId(wish.id)
                }
              }}
              className="relative cursor-pointer overflow-hidden rounded-[18px] bg-white p-5 border border-[hsl(var(--hairline)/0.8)]"
            >
              {/* 达成状态使用统一深色底 */}
              <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
                <div className="absolute inset-0 bg-[hsl(var(--hero))]" />
              </div>
              {/* 版式与兑换前一致：图标 + 名称 + 右侧 数字/数字，卡片大小不变 */}
              <div className="relative flex items-center gap-3">
                <span
                  aria-hidden
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/20 text-[22px] leading-none"
                >
                  {wish.icon}
                </span>
                <p className="min-w-0 flex-1 truncate text-[17px] font-semibold tracking-tight text-white">
                  {wish.name}
                </p>
                <div className="shrink-0 text-right">
                  <p className="font-num text-[15px] font-bold tabular-nums text-white">
                    {fmtPts(wish.cost)}/{fmtPts(wish.cost)}
                  </p>
                  {(wish.price || date) && (
                    <p className="font-num mt-0.5 text-[12px] font-medium text-white/75">
                      {[
                        wish.price ? fmtMoney(wish.price, hideAmounts) : null,
                        date ? `${fmtShortDate(date)} 兑换` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* 编辑面板：点卡片弹出 */}
      <WishEditSheet
        wish={wishes.find((w) => w.id === editingId)}
        movable={activeWishes.length > 1 && activeWishes.some((w) => w.id === editingId)}
        onUpdate={onUpdate}
        onRemove={onRemove}
        onMove={(dir) => {
          if (editingId) moveWish(editingId, dir)
        }}
        onClose={() => setEditingId(null)}
      />

      {/* 兑换确认：应用同款底部弹板（胶囊按钮 + 火苗图标），防止误触扣积分 */}
      <RedeemSheet
        wish={redeemWish}
        points={points}
        onConfirm={confirmRedeem}
        onEdit={() => {
          // 可兑换状态下卡片被「兑换」占用，编辑入口收在这里
          const id = redeemTarget
          setRedeemTarget(null)
          if (id) setEditingId(id)
        }}
        onClose={() => setRedeemTarget(null)}
      />
    </section>
  )
}

/* ---------- 兑换确认弹板：与应用一致的圆角弹板 + 胶囊按钮 ---------- */

function RedeemSheet({
  wish,
  points,
  onConfirm,
  onEdit,
  onClose,
}: {
  wish: Wish | undefined
  points: number
  onConfirm: () => void
  /** 进入编辑面板（可兑换时卡片的点按被兑换占用，编辑收在这里） */
  onEdit: () => void
  onClose: () => void
}) {
  return createPortal(
    <AnimatePresence>
      {wish && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 z-[90] bg-black/35"
            aria-hidden
          />
          <motion.div
            role="alertdialog"
            aria-modal="true"
            aria-label={`兑换${wish.name}`}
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
            className="fixed inset-x-0 bottom-0 z-[90] mx-auto max-w-md rounded-t-[32px] bg-white px-6 pb-[calc(env(safe-area-inset-bottom)+20px)] pt-3 shadow-[0_-12px_48px_hsl(var(--ink)/0.28)]"
          >
            <div className="mx-auto mb-5 h-1.5 w-10 rounded-full bg-[hsl(var(--hairline))]" />
            <div className="flex flex-col items-center text-center">
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[hsl(var(--orange)/0.16)]">
                <FlameIcon className="h-9 w-9" />
              </span>
              <p className="mt-4 text-[20px] font-bold tracking-tight text-[hsl(var(--ink))]">
                兑换「{wish.name}」？
              </p>
              <p className="font-num mt-2 text-[14px] font-medium text-[hsl(var(--ink-faint))]">
                扣除 {fmtPts(wish.cost)} 积分 · 兑换后余额 {fmtPts(Math.max(0, points - wish.cost))} 分
              </p>
            </div>
            <button
              type="button"
              onClick={onConfirm}
              className="ios-press mt-6 flex min-h-[52px] w-full cursor-pointer items-center justify-center rounded-full bg-[hsl(var(--btn))] text-[16px] font-bold text-[hsl(var(--on-btn))]"
            >
              确认兑换
            </button>
            <button
              type="button"
              onClick={onClose}
              className="ios-press mt-2.5 flex min-h-[52px] w-full cursor-pointer items-center justify-center rounded-full bg-[hsl(var(--fill))] text-[16px] font-semibold text-[hsl(var(--ink))]"
            >
              再想想
            </button>
            <button
              type="button"
              onClick={onEdit}
              className="ios-press-text mt-1 w-full cursor-pointer py-2 text-center text-[13px] font-medium text-[hsl(var(--ink-faint))]"
            >
              编辑心愿
            </button>
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body,
  )
}

/* ---------- sortable wish card: long-press drag to reorder, swipe to edit ---------- */

interface WishItemProps {
  wish: Wish
  points: number
  affordable: boolean
  achieved: boolean
  justRedeemed: boolean
  /** 点按卡片：打开编辑面板 */
  onEdit: () => void
  onAskRedeem: (e: MouseEvent) => void
  hideAmounts: boolean
  /** 本卡正在被长按拖动：加粗描边 + 显示实时落位角标 */
  dragging: boolean
  /** 拖动中的实时落位（第几位，从 1 开始） */
  position: number
  /** 有其他心愿正在拖动：弱化本卡，让落点空隙更醒目 */
  dimmed: boolean
  onDragStart: () => void
  onDragFinish: () => void
}

/** 长按触发排序拖动的时长与移动容差 */
const LONG_PRESS_MS = 450
const MOVE_TOLERANCE = 8

function WishItem({
  wish,
  points,
  affordable,
  achieved,
  justRedeemed,
  onEdit,
  onAskRedeem,
  hideAmounts,
  dragging,
  position,
  dimmed,
  onDragStart,
  onDragFinish,
}: WishItemProps) {
  const controls = useDragControls()
  const lpTimer = useRef<number | undefined>(undefined)
  const startPos = useRef<{ x: number; y: number } | null>(null)
  /** 长按已触发拖动：屏蔽随后的 click，避免误触蜡烛 / 卡片 */
  const suppressClick = useRef(false)
  /** 长按成立后接管触摸手势（touch-action 切为 none，浏览器不再抢滚动） */
  const [armed, setArmed] = useState(false)

  const clearLongPress = () => {
    window.clearTimeout(lpTimer.current)
    startPos.current = null
  }

  const handlePointerDown = (e: ReactPointerEvent) => {
    startPos.current = { x: e.clientX, y: e.clientY }
    lpTimer.current = window.setTimeout(() => {
      navigator.vibrate?.(10)
      suppressClick.current = true
      setArmed(true)
      controls.start(e)
    }, LONG_PRESS_MS)
  }

  const handlePointerMove = (e: ReactPointerEvent) => {
    const s = startPos.current
    if (!s) return
    if (Math.hypot(e.clientX - s.x, e.clientY - s.y) > MOVE_TOLERANCE) clearLongPress()
  }

  // 达成后该项积分不清零：进度保持满格，显示 成本/成本
  const progress = achieved ? 1 : Math.min(1, points / wish.cost)
  /** 攒够积分：整条点亮为高饱和彩虹，点卡片即兑换 */
  const litUp = !achieved && affordable

  return (
    <Reorder.Item
      value={wish.id}
      dragListener={false}
      dragControls={controls}
      whileDrag={{ scale: 1.05, zIndex: 30, boxShadow: '0 20px 40px -12px hsl(var(--ink)/0.45)' }}
      onDragStart={onDragStart}
      onDragEnd={() => {
        setArmed(false)
        onDragFinish()
        // 拖动松手后的 click 也一并屏蔽
        window.setTimeout(() => {
          suppressClick.current = false
        }, 80)
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={clearLongPress}
      onPointerCancel={() => {
        clearLongPress()
        setArmed(false)
        onDragFinish()
      }}
      onClickCapture={(e) => {
        if (suppressClick.current) {
          e.preventDefault()
          e.stopPropagation()
        }
      }}
      onContextMenu={(e) => e.preventDefault()}
      style={{
        ...(armed ? { touchAction: 'none' as const } : undefined),
        opacity: dimmed ? 0.4 : 1,
      }}
      className="relative touch-pan-y select-none [-webkit-touch-callout:none] transition-opacity duration-150"
    >
        {/* 拖动中的实时落位角标：跟随卡片，随时知道松手后会排到第几位 */}
        {dragging && (
          <motion.span
            aria-hidden
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            className="font-num absolute -top-2.5 right-4 z-40 rounded-full bg-[hsl(var(--lime))] px-2.5 py-1 text-[12px] font-bold text-[hsl(var(--lime-ink))] shadow-[0_2px_8px_hsl(var(--ink)/0.25)]"
          >
            第 {position} 位
          </motion.span>
        )}
        <div
          role="button"
          tabIndex={0}
          aria-label={!achieved && affordable ? `兑换${wish.name}` : `编辑${wish.name}`}
          onClick={(e) => {
            if (suppressClick.current) return
            // 攒够积分：点卡片直接发起兑换；否则打开编辑面板
            if (!achieved && affordable) onAskRedeem(e)
            else onEdit()
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              onEdit()
            }
          }}
          style={undefined}
          className={`relative cursor-pointer overflow-hidden rounded-[18px] p-5 border border-[hsl(var(--hairline)/0.8)] ${
            litUp ? 'bg-[hsl(var(--hero))]' : 'bg-white border border-[hsl(var(--hairline))]'
          } ${dragging ? 'ring-2 ring-[hsl(var(--ink)/0.85)]' : ''}`}
        >
            {/* 彩虹进度：整块卡片即进度条。外框按进度裁剪宽度，内层渐变始终铺满整卡，进度从左向右「揭示」彩虹；攒够后整条点亮 */}
            {!litUp && progress > 0 && (
              <div
                role="progressbar"
                aria-valuenow={Math.round(Math.min(100, Math.max(0, progress * 100)))}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`${wish.name} 进度`}
                className="pointer-events-none absolute inset-y-0 left-0 overflow-hidden transition-[width] duration-500 ease-out"
                style={{ width: `${Math.min(100, Math.max(0, progress * 100))}%` }}
              >
                <div
                  className="absolute inset-y-0 left-0"
                  style={{
                    width: `${100 / Math.min(1, Math.max(0.001, progress))}%`,
                    backgroundColor: 'hsl(var(--lime))',
                    opacity: 0.28,
                  }}
                />
              </div>
            )}
            <div className="relative flex items-center gap-3">
              {/* 心愿图标：可在编辑面板中自由修改 */}
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[22px] leading-none ${
                  litUp ? 'bg-white/20' : 'bg-[hsl(var(--fill)/0.55)]'
                }`}
                aria-hidden
              >
                {wish.icon}
              </span>
              {/* 左侧只显示心愿名称 */}
              <p
                className={`min-w-0 flex-1 truncate text-[17px] font-semibold tracking-tight ${
                  litUp ? 'text-white' : 'text-[hsl(var(--ink))]'
                }`}
              >
                {wish.name}
              </p>
              {/* 右侧：进度 数字/数字（附带价格/目标日期） */}
              <div className="shrink-0 text-right">
                <p
                  className={`font-num text-[15px] font-bold tabular-nums ${
                    litUp ? 'text-white' : 'text-[hsl(var(--ink))]'
                  }`}
                >
                  {fmtPts(achieved ? wish.cost : Math.min(points, wish.cost))}/{fmtPts(wish.cost)}
                </p>
                {(wish.price || (wish.targetDate && !achieved)) && (
                  <p
                    className={`font-num mt-0.5 text-[12px] font-medium ${
                      litUp ? 'text-white/75' : 'text-[hsl(var(--ink-faint))]'
                    }`}
                  >
                    {[
                      wish.price ? fmtMoney(wish.price, hideAmounts) : null,
                      wish.targetDate && !achieved ? `目标${fmtShortDate(wish.targetDate)}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
              </div>
            </div>
            {/* 兑换完成：品牌黑底 + 荧光绿状态标记 */}
            {justRedeemed && (
              <div className="absolute inset-0 z-10 flex items-center justify-center overflow-hidden rounded-[18px]">
                <div
                  aria-hidden
                  className="absolute inset-0"
                  style={{ background: 'hsl(var(--hero))' }}
                />
                <motion.span
                  initial={{ scale: 1.6, opacity: 0, rotate: -8 }}
                  animate={{ scale: 1, opacity: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 320, damping: 18 }}
                  className="relative rounded-full bg-[hsl(var(--lime))] px-4 py-2 text-[14px] font-extrabold text-[hsl(var(--lime-ink))]"
                >
                  愿望达成
                </motion.span>
              </div>
            )}
        </div>
    </Reorder.Item>
  )
}

/* ---------- 编辑面板：底部弹板承载全部字段，删除收在面板底部 ---------- */

function WishEditSheet({
  wish,
  movable,
  onUpdate,
  onRemove,
  onMove,
  onClose,
}: {
  wish: Wish | undefined
  /** 未达成心愿多于 1 个时才显示排序按钮 */
  movable: boolean
  onUpdate: (id: string, patch: Partial<Wish>) => void
  onRemove: (id: string) => void
  onMove: (dir: -1 | 1) => void
  onClose: () => void
}) {
  return (
    <EditSheet
      open={!!wish}
      onClose={onClose}
      title="编辑心愿"
      onDelete={wish ? () => onRemove(wish.id) : undefined}
      deleteLabel="删除心愿"
      deleteConfirmTitle={`删除“${wish?.name ?? ''}”？`}
    >
      {wish && (
        <WishEditForm
          wish={wish}
          movable={movable}
          onUpdate={onUpdate}
          onMove={onMove}
        />
      )}
    </EditSheet>
  )
}

function WishEditForm({
  wish,
  movable,
  onUpdate,
  onMove,
}: {
  wish: Wish
  movable: boolean
  onUpdate: (id: string, patch: Partial<Wish>) => void
  onMove: (dir: -1 | 1) => void
}) {
  // 积分草稿：允许清空重输；输入为合法数值时立即生效，失焦仍为空/非法则还原
  const [costDraft, setCostDraft] = useState(String(wish.cost))
  // 加减按钮改动时同步草稿
  useEffect(() => {
    setCostDraft(String(wish.cost))
  }, [wish.cost])
  // 价格草稿：可留空（留空 = 不显示价格，不计入预算总价）
  const [priceDraft, setPriceDraft] = useState(wish.price ? String(wish.price) : '')
  useEffect(() => {
    setPriceDraft(wish.price ? String(wish.price) : '')
  }, [wish.price])

  return (
    <div>
      {/* 名称行：大图标输入 + 大输入框 */}
      <div className="flex items-center gap-2.5">
        <IconInput
          value={wish.icon}
          onChange={(v) => onUpdate(wish.id, { icon: v })}
          ariaLabel="心愿图标，可输入任意表情"
          size="lg"
        />
        <input
          value={wish.name}
          maxLength={30}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => onUpdate(wish.id, { name: e.target.value })}
          className="min-w-0 flex-1 rounded-xl bg-[hsl(var(--fill))] px-3 py-2.5 text-[17px] font-medium text-[hsl(var(--ink))] outline-none"
          aria-label="心愿名称"
        />
      </div>

      {/* 所需积分：独立一行，大号步进器；支持一位小数（如 2.5 分） */}
      <div className="mt-3 border-t border-[hsl(var(--hairline))] pt-3">
        <div className="flex items-center gap-3">
          <span className="text-[15px] font-medium text-[hsl(var(--ink-soft))]">所需积分</span>
          <div className="flex-1" />
          <div className="flex items-center gap-1.5 rounded-full bg-[hsl(var(--fill))] p-1">
            <button
              type="button"
              aria-label="减少积分"
              onClick={() => onUpdate(wish.id, { cost: Math.max(1, wish.cost - 5) })}
              className="ios-press-sm flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white text-[hsl(var(--ink))] shadow-sm"
            >
              <Minus className="h-4 w-4" />
            </button>
            <input
              type="text"
              inputMode="numeric"
              min={1}
              step={1}
              value={costDraft}
              aria-label="所需积分"
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => {
                const v = e.target.value
                setCostDraft(v)
                const n = parseInt(v, 10)
                if (v.trim() !== '' && !Number.isNaN(n) && n >= 1)
                  onUpdate(wish.id, { cost: n })
              }}
              onBlur={() => {
                const n = parseInt(costDraft, 10)
                if (costDraft.trim() === '' || Number.isNaN(n) || n < 1)
                  setCostDraft(String(wish.cost))
                else setCostDraft(String(n))
              }}
              className="font-num w-16 bg-transparent text-center text-[17px] font-bold text-[hsl(var(--ink))] outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            <button
              type="button"
              aria-label="增加积分"
              onClick={() => onUpdate(wish.id, { cost: wish.cost + 5 })}
              className="ios-press-sm flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white text-[hsl(var(--ink))] shadow-sm"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
          {/* 大额心愿快速加：一次 +1000 */}
          <button
            type="button"
            aria-label="积分加一千"
            onClick={() => onUpdate(wish.id, { cost: wish.cost + 1000 })}
            className="ios-press-sm shrink-0 cursor-pointer rounded-full bg-[hsl(var(--fill))] px-3 py-1.5 text-[13px] font-bold text-[hsl(var(--ink))]"
          >
            +1000
          </button>
        </div>
        {/* 按价格档位快选：3×3 均匀网格，点方块直接设定积分；填了价格时对应档位自动高亮推荐 */}
        <div
          className="mt-2.5 grid grid-cols-3 gap-1.5"
          role="group"
          aria-label="按价格档位快速选择积分"
        >
          {POINT_TIERS.map((t) => {
            const selected = wish.cost === t.points
            const suggested =
              !selected && wish.price != null && tierPoints(wish.price) === t.points
            return (
              <button
                key={t.points}
                type="button"
                onClick={() => onUpdate(wish.id, { cost: t.points })}
                aria-pressed={selected}
                aria-label={`${t.label}，${t.points} 分`}
                className={`ios-press-sm flex cursor-pointer flex-col items-center rounded-2xl py-2 ${
                  selected
                    ? 'bg-[hsl(var(--btn))] text-[hsl(var(--on-btn))]'
                    : suggested
                      ? 'bg-[hsl(var(--btn)/0.18)] text-[hsl(var(--ink))]'
                      : 'bg-[hsl(var(--fill))] text-[hsl(var(--ink-soft))]'
                }`}
              >
                <span className="font-num text-[14px] font-bold leading-tight">{t.points}分</span>
                <span className="mt-0.5 text-[10px] leading-tight opacity-75">{t.label}</span>
              </button>
            )
          })}
        </div>
        <p className="mt-1.5 text-right text-[12px] text-[hsl(var(--ink-faint))]">
          只支持整数
        </p>
      </div>

      {/* 价格（可留空）：显示在卡片积分条下方，并计入上方积分预算的总价 */}
      <div className="mt-3 border-t border-[hsl(var(--hairline))] pt-3">
        <div className="flex items-center gap-3">
          <span className="text-[15px] font-medium text-[hsl(var(--ink-soft))]">价格</span>
          <div className="flex-1" />
          <div className="flex items-center gap-1.5 rounded-full bg-[hsl(var(--fill))] p-1">
            <button
              type="button"
              aria-label="减少价格"
              onClick={() => {
                const n = Math.round(((wish.price ?? 0) - 10) * 100) / 100
                onUpdate(wish.id, { price: n > 0 ? n : undefined })
              }}
              className="ios-press-sm flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white text-[hsl(var(--ink))] shadow-sm"
            >
              <Minus className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-0.5">
              <span className="text-[14px] font-bold text-[hsl(var(--ink-faint))]">¥</span>
              <input
                type="text"
                inputMode="decimal"
                min={0}
                step={10}
                value={priceDraft}
                aria-label="价格（可留空）"
                placeholder="0"
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => {
                  const v = e.target.value
                  setPriceDraft(v)
                  if (v.trim() === '') {
                    onUpdate(wish.id, { price: undefined })
                    return
                  }
                  const n = parseFloat(v)
                  if (!Number.isNaN(n) && n > 0)
                    onUpdate(wish.id, { price: Math.round(n * 100) / 100 })
                }}
                onBlur={() => {
                  const n = parseFloat(priceDraft)
                  if (priceDraft.trim() === '' || Number.isNaN(n) || n <= 0)
                    setPriceDraft(wish.price ? String(wish.price) : '')
                  else setPriceDraft(String(Math.round(n * 100) / 100))
                }}
                className="font-num w-16 bg-transparent text-center text-[17px] font-bold text-[hsl(var(--ink))] outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
            </div>
            <button
              type="button"
              aria-label="增加价格"
              onClick={() =>
                onUpdate(wish.id, { price: Math.round(((wish.price ?? 0) + 10) * 100) / 100 })
              }
              className="ios-press-sm flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white text-[hsl(var(--ink))] shadow-sm"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>
        <p className="mt-1.5 text-right text-[12px] text-[hsl(var(--ink-faint))]">
          可留空；显示在卡片上并计入上方预算总价
        </p>
      </div>

      {/* 目标日期（可留空） */}
      <label className="mt-3 flex items-center gap-2.5 border-t border-[hsl(var(--hairline))] pt-3">
        <span className="shrink-0 text-[15px] font-medium text-[hsl(var(--ink-soft))]">目标日期</span>
        <input
          type="date"
          value={wish.targetDate ?? ''}
          onChange={(e) => onUpdate(wish.id, { targetDate: e.target.value || undefined })}
          aria-label="目标日期（可留空）"
          className="font-num min-w-0 flex-1 rounded-xl bg-[hsl(var(--fill))] px-3 py-2 text-[16px] font-semibold text-[hsl(var(--ink))] outline-none"
        />
      </label>

      {/* 上移 / 下移：排序操作收在表单最底部（删除按钮之上） */}
      {movable && (
        <div className="mt-3 flex gap-2 border-t border-[hsl(var(--hairline))] pt-3">
          <button
            type="button"
            aria-label="上移心愿"
            onClick={() => onMove(-1)}
            className="ios-press flex h-10 flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl bg-[hsl(var(--fill))] text-[15px] font-semibold text-[hsl(var(--ink-soft))]"
          >
            <ChevronUp className="h-4 w-4" strokeWidth={2.5} aria-hidden />
            上移
          </button>
          <button
            type="button"
            aria-label="下移心愿"
            onClick={() => onMove(1)}
            className="ios-press flex h-10 flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl bg-[hsl(var(--fill))] text-[15px] font-semibold text-[hsl(var(--ink-soft))]"
          >
            <ChevronDown className="h-4 w-4" strokeWidth={2.5} aria-hidden />
            下移
          </button>
        </div>
      )}
    </div>
  )
}

/** 火苗：达到目标额度（可兑换）与已达成时展示，橙色调火焰 */
function FlameIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden>
      {/* 火焰原路径视觉重心偏左，整体右移 1 单位做视觉居中 */}
      <g transform="translate(1 0)">
        {/* 外层火焰：深橙 */}
        <path
          d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"
          fill="#F2594B"
        />
        {/* 内层火焰：亮橙黄 */}
        <path
          d="M12 21a4 4 0 0 1-4-4c0-1.6.8-2.8 1.8-3.9.4.9 1 1.6 1.7 2-.2-1.6.2-3.3.5-4.6 1.6 1.9 4 4.3 4 6.5a4 4 0 0 1-4 4z"
          fill="#FFCB3E"
        />
      </g>
    </svg>
  )
}

/** 金额格式化：两位小数 + 千分位；隐藏金额开关打开时打码 */
const fmtMoney = (n: number, hide: boolean) =>
  hide ? '¥＊＊＊' : `¥${(Math.round(n * 100) / 100).toLocaleString('zh-CN')}`

/* ---------- 积分预算：统计所有未达成心愿所需的总积分与总价 ---------- */

function WishBudget({
  wishes,
  points,
  hideAmounts,
}: {
  wishes: Wish[]
  points: number
  hideAmounts: boolean
}) {
  const total = wishes.reduce((n, w) => n + w.cost, 0)
  // 总价：各心愿「价格」字段的合计，与卡片积分条下方的单价保持同步
  const priceTotal = wishes.reduce((n, w) => n + (w.price ?? 0), 0)
  const coverPct = total > 0 ? Math.min(100, (points / total) * 100) : 0
  const lack = Math.max(0, total - points)
  // 余额按「最便宜优先」最多能覆盖的心愿个数（积分是共享池，兑换会扣余额）
  const covered = (() => {
    let rest = points
    let n = 0
    for (const cost of wishes.map((w) => w.cost).sort((a, b) => a - b)) {
      if (cost <= rest) {
        rest -= cost
        n++
      } else break
    }
    return n
  })()

  return (
    <div className="rounded-[18px] bg-white p-5 border border-[hsl(var(--hairline)/0.8)]">
      <div className="flex items-center gap-1.5">
        <PiggyBank className="h-3.5 w-3.5 text-[hsl(var(--ink))]" aria-hidden />
        <span className="text-[13px] font-semibold text-[hsl(var(--ink-soft))]">积分预算</span>
        <span className="min-w-0 flex-1 truncate text-right text-[12px] font-medium text-[hsl(var(--ink-faint))]">
          {wishes.length} 个心愿
        </span>
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-2">
        <span className="font-num text-[16px] font-bold text-[hsl(var(--ink))]">
          共 {fmtPts(total)} 分
        </span>
        {priceTotal > 0 && (
          <span className="font-num shrink-0 text-[14px] font-semibold text-[hsl(var(--ink-soft))]">
            {fmtMoney(priceTotal, hideAmounts)}
          </span>
        )}
      </div>
      <ProgressBar
        value={coverPct}
        color="hsl(var(--green-bright))"
        ariaLabel={`积分预算：余额可覆盖 ${covered} / ${wishes.length} 个愿望`}
        className="mt-2"
      />
      <p
        className={`font-num mt-1.5 text-[12px] font-semibold ${
          total <= 0
            ? 'text-[hsl(var(--ink-faint))]'
            : lack > 0
              ? 'text-[hsl(var(--ink-soft))]'
              : 'text-[hsl(var(--green))]'
        }`}
      >
        {total <= 0
          ? '添加心愿后统计'
          : lack > 0
            ? `余额可覆盖 ${covered} / ${wishes.length} 个愿望 · 还差 ${fmtPts(lack)} 分`
            : '当前积分已足够兑换全部心愿'}
      </p>
      <p className="mt-1 text-[12px] leading-relaxed text-[hsl(var(--ink-faint))]">
        按未达成的心愿统计
      </p>
    </div>
  )
}

/* ---------- 预算联动：绑定财产页的一个预算项目，实时显示本月花费进度（仅展示，不做积分折现） ---------- */

function LinkedBudget({
  finances,
  linkedBudgetId,
  hideAmounts,
  onLink,
  onGoAssets,
}: {
  finances: Finances
  linkedBudgetId?: string
  hideAmounts: boolean
  onLink: (id?: string) => void
  onGoAssets: () => void
}) {
  const [pickerOpen, setPickerOpen] = useState(false)
  const linked = finances.budgets.find((b) => b.id === linkedBudgetId)
  const fm = (n: number) => fmtMoney(n, hideAmounts)

  // 选择器放在卡片外（portal 事件仍会沿 React 树冒泡，避免误触卡片跳转）
  const picker = (
    <ActionSheet
      open={pickerOpen}
      title="选择要联动的预算项目"
      actions={[
        ...finances.budgets.map((b) => ({ label: b.name, onPress: () => onLink(b.id) })),
        ...(linked
          ? [{ label: '取消联动', destructive: true, onPress: () => onLink(undefined) }]
          : []),
      ]}
      onClose={() => setPickerOpen(false)}
    />
  )

  // 财产页还没有预算项目：引导去添加
  if (finances.budgets.length === 0)
    return (
      <div className="rounded-[18px] border border-dashed border-[hsl(var(--hairline))] px-4 py-3.5 text-center">
        <p className="text-[14px] font-medium text-[hsl(var(--ink-soft))]">
          预算联动：财产页还没有预算项目
        </p>
        <button
          type="button"
          onClick={onGoAssets}
          className="ios-press-sm mt-2 cursor-pointer rounded-full bg-[hsl(var(--fill))] px-3.5 py-1.5 text-[13px] font-semibold text-[hsl(var(--ink))]"
        >
          去财产页添加
        </button>
      </div>
    )

  // 尚未联动：虚线入口
  if (!linked)
    return (
      <>
        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          className="ios-press flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-[18px] border border-dashed border-[hsl(var(--hairline))] px-4 py-3.5 text-[14px] font-semibold text-[hsl(var(--ink-soft))]"
        >
          <Link2 className="h-4 w-4" aria-hidden />
          联动一个预算项目，在这里看它的本月进度
        </button>
        {picker}
      </>
    )

  // 已联动：只显示联动板块名称 + 额度，不显示别的
  return (
    <>
      <div
        role="button"
        tabIndex={0}
        aria-label={`预算联动 ${linked.name}，额度 ${fm(linked.amount)}，点击查看财产页`}
        onClick={onGoAssets}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            onGoAssets()
          }
        }}
        className="ios-press flex w-full cursor-pointer items-center gap-2 rounded-[18px] bg-white px-4 py-3.5 text-left border border-[hsl(var(--hairline)/0.8)]"
      >
        <Link2 className="h-3.5 w-3.5 shrink-0 text-[hsl(var(--ink))]" aria-hidden />
        <span className="min-w-0 flex-1 truncate text-[16px] font-bold text-[hsl(var(--ink))]">
          {linked.name}
        </span>
        <span className="font-num shrink-0 text-[16px] font-bold text-[hsl(var(--ink))]">
          {fm(linked.amount)}
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            setPickerOpen(true)
          }}
          className="ios-press-sm shrink-0 cursor-pointer rounded-full bg-[hsl(var(--fill))] px-2.5 py-1 text-[12px] font-semibold text-[hsl(var(--ink-soft))]"
        >
          更换
        </button>
      </div>
      {picker}
    </>
  )
}
