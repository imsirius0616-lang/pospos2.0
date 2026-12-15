import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Coins,
  ImagePlus,
  ListChecks,
  Lock,
  Pin,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { ActionSheet } from '@/components/ActionSheet'
import { compressImages } from '@/lib/image'
import { todayKey, type CheckinEntry, type DiaryEntry } from '@/lib/store'

const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
const WEEK_SHORT = ['一', '二', '三', '四', '五', '六', '日']

/** '2026-11-20' -> '2026年11月20日 周五' */
const fmtDiaryDate = (d: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d)
  if (!m) return d
  const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return `${Number(m[1])}年${Number(m[2])}月${Number(m[3])}日 ${WEEK[dt.getDay()]}`
}

/** 天气 / 心情：文字 + 表情图标 */
const WEATHER_OPTS = [
  { label: '晴', emoji: '☀️' },
  { label: '多云', emoji: '⛅' },
  { label: '阴', emoji: '☁️' },
  { label: '小雨', emoji: '🌧️' },
  { label: '大雨', emoji: '⛈️' },
  { label: '雪', emoji: '❄️' },
]
const MOOD_OPTS = [
  { label: '开心', emoji: '😊' },
  { label: '平静', emoji: '😌' },
  { label: '疲惫', emoji: '😮‍💨' },
  { label: '焦虑', emoji: '😰' },
  { label: '难过', emoji: '😢' },
  { label: '兴奋', emoji: '🤩' },
]
const weatherEmoji = (w: string) => WEATHER_OPTS.find((o) => o.label === w)?.emoji ?? ''
const moodEmoji = (m: string) => MOOD_OPTS.find((o) => o.label === m)?.emoji ?? ''

interface DiaryPanelProps {
  diaries: DiaryEntry[]
  /** 今日打卡记录：详情页可一键插入「今日打卡摘要」 */
  todayCheckins: CheckinEntry[]
  /** 新建并返回新日记 id，用于直接打开编辑窗口 */
  onAdd: () => string
  onUpdate: (id: string, patch: Partial<Omit<DiaryEntry, 'id' | 'createdAt'>>) => void
  onRemove: (id: string) => void
  /** 舞台缩放：悬浮按钮与底部导航、财产 FAB 同款定位数学 */
  stageScale?: number
}

const CARD = 'rounded-[18px] bg-white p-5 border border-[hsl(var(--hairline)/0.8)]'

export function DiaryPanel({ diaries, todayCheckins, onAdd, onUpdate, onRemove, stageScale = 1 }: DiaryPanelProps) {
  const [detailId, setDetailId] = useState<string | null>(null)
  /** 详情是否处于编辑态：点卡片只进只读详情，显式点「编辑」才可改，防误触 */
  const [editing, setEditing] = useState(false)
  /** 长按弹操作菜单的目标日记 id */
  const [lpTarget, setLpTarget] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [calOpen, setCalOpen] = useState(false)
  /** 待解锁：点开上锁日记时先弹密码，验证通过才真正打开 */
  const [pendingOpen, setPendingOpen] = useState<{ id: string; edit: boolean } | null>(null)
  /** 大图预览：详情页点图片全屏查看 */
  const [previewImg, setPreviewImg] = useState<string | null>(null)

  // 置顶优先，其余按日期倒序、同日期按创建时间倒序
  const sorted = [...diaries].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
    if (a.date !== b.date) return b.date.localeCompare(a.date)
    return b.createdAt - a.createdAt
  })

  // 搜索：按内容或日期匹配；上锁日记只按日期匹配，正文不外泄
  const q = query.trim()
  const filtered = sorted.filter(
    (d) => !q || d.date.includes(q) || (!d.locked && d.text.includes(q)),
  )
  const filtering = !!q

  const current = detailId ? diaries.find((d) => d.id === detailId) : undefined
  const pendingEntry = pendingOpen ? diaries.find((d) => d.id === pendingOpen.id) : undefined

  /** 打开日记：上锁的先过密码门，通过后再进入详情/编辑 */
  const openDiary = (d: DiaryEntry, edit: boolean) => {
    if (d.locked && d.lockPass) {
      setPendingOpen({ id: d.id, edit })
      return
    }
    setDetailId(d.id)
    setEditing(edit)
  }

  const addAndOpen = () => {
    const id = onAdd()
    setDetailId(id)
    // 新建日记直接进入编辑态
    setEditing(true)
  }

  /** 日历点击某天：有日记则打开当天最近一篇（只读详情） */
  const openDay = (dateKey: string) => {
    const entry = sorted.find((d) => d.date === dateKey)
    if (entry) openDiary(entry, false)
  }

  const listView = (
    <div className="space-y-3">
      {/* 搜索 + 日历开关 */}
      <div className="flex items-center gap-2">
        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-full border border-[hsl(var(--hairline))] bg-white px-4 py-2.5">
          <Search className="h-4 w-4 shrink-0 text-[hsl(var(--ink-faint))]" aria-hidden />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索日记内容或日期"
            aria-label="搜索日记"
            className="min-w-0 flex-1 bg-transparent text-[16px] text-[hsl(var(--ink))] outline-none placeholder:text-[hsl(var(--ink-faint))]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="清空搜索"
              className="ios-press-sm flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[hsl(var(--fill))] text-[hsl(var(--ink-soft))]"
            >
              <X className="h-3 w-3" aria-hidden />
            </button>
          )}
        </label>
        <button
          type="button"
          onClick={() => setCalOpen((v) => !v)}
          aria-label={calOpen ? '收起日记日历' : '打开日记日历'}
          aria-expanded={calOpen}
          className={`ios-press-sm flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-[18px] border border-[hsl(var(--hairline)/0.8)] ${
            calOpen
              ? 'bg-[hsl(var(--btn))] text-[hsl(var(--on-btn))]'
              : 'bg-white text-[hsl(var(--ink-soft))]'
          }`}
        >
          <CalendarDays className="h-[18px] w-[18px]" aria-hidden />
        </button>
      </div>

      {/* 日记日历：有记录的日期标绿点，点击直达该天日记 */}
      <AnimatePresence initial={false}>
        {calOpen && (
          <motion.div
            key="cal"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.2, 1, 0.2, 1] }}
            className="overflow-hidden"
          >
            <DiaryCalendar diaries={diaries} onPickDay={openDay} />
          </motion.div>
        )}
      </AnimatePresence>

      {filtering && (
        <p className="px-1 text-[13px] font-medium text-[hsl(var(--ink-faint))]" role="status">
          搜索到 {filtered.length} 篇（共 {diaries.length} 篇）
        </p>
      )}

      {filtered.map((d) => (
        <DiaryCard
          key={d.id}
          entry={d}
          onLongPress={() => setLpTarget(d.id)}
          onPreview={setPreviewImg}
        />
      ))}
      {filtered.length === 0 && filtering && <EmptyHint text="没有匹配的日记，换个关键词试试" />}
      {diaries.length === 0 && <EmptyHint text="还没有日记，点右下角 + 写第一篇吧" />}
    </div>
  )

  const detailView = current && (
    <div>
      {/* 顶部一行：返回 / 日期标题（随日期选择实时更新）/ 置顶 */}
      <div className="mb-2.5 flex items-center gap-2">
        <button
          onClick={() => (editing ? setEditing(false) : setDetailId(null))}
          aria-label={editing ? '完成编辑，返回阅读' : '返回日记列表'}
          className="ios-press-sm flex shrink-0 cursor-pointer items-center gap-0.5 rounded-full bg-[hsl(var(--stepper))] py-1.5 pl-2 pr-3.5 text-[14px] font-bold text-[hsl(var(--ink))] border border-[hsl(var(--hairline)/0.8)]"
        >
          <ChevronLeft className="h-4 w-4" strokeWidth={2.8} />
          {editing ? '完成' : '日记'}
        </button>
        <h2 className="min-w-0 flex-1 truncate text-center text-[16px] font-bold">
          {fmtDiaryDate(current.date)}
        </h2>
        <span className="flex w-14 shrink-0 justify-end">
          <button
            onClick={() => onUpdate(current.id, { pinned: !current.pinned })}
            aria-label={current.pinned ? '取消置顶' : '置顶'}
            aria-pressed={current.pinned}
            className={`ios-press-sm flex h-9 w-9 cursor-pointer items-center justify-center rounded-full transition-colors duration-200 ${
              current.pinned
                ? 'bg-[hsl(var(--btn))] text-[hsl(var(--on-btn))] shadow-[0_2px_8px_hsl(var(--ink)/0.25)]'
                : 'bg-[hsl(var(--fill))] text-[hsl(var(--ink-soft))]'
            }`}
          >
            <Pin
              className="h-[18px] w-[18px]"
              strokeWidth={2.2}
              fill={current.pinned ? 'currentColor' : 'none'}
            />
          </button>
        </span>
      </div>
      {editing ? (
        <>
      <div className={`${CARD} space-y-3`}>
        {/* 日期只放符号按钮（当前日期见顶部标题）：原生选择器透明覆盖在图标上，
            避免 iOS 日期输入框自带最小宽度把卡片顶穿 */}
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-medium text-[hsl(var(--ink-soft))]">日期</span>
          <span className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-[hsl(var(--fill))] text-[hsl(var(--ink-soft))]">
            <CalendarDays className="h-[18px] w-[18px]" strokeWidth={2.2} />
            <input
              type="date"
              value={current.date}
              onChange={(e) => onUpdate(current.id, { date: e.target.value })}
              aria-label="日期"
              className="absolute inset-0 h-full w-full cursor-pointer text-[16px] opacity-0"
            />
          </span>
        </div>
        <DiaryPointsField
          points={current.points}
          awarded={current.pointsAwarded === true}
          onChange={(points) => onUpdate(current.id, { points })}
        />
        <div className="grid grid-cols-2 gap-2">
          <OptionField
            label="天气"
            value={current.weather}
            onChange={(v) => onUpdate(current.id, { weather: v })}
            options={WEATHER_OPTS}
          />
          <OptionField
            label="心情"
            value={current.mood}
            onChange={(v) => onUpdate(current.id, { mood: v })}
            options={MOOD_OPTS}
          />
        </div>
        <div>
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-[hsl(var(--ink-soft))]">记录</span>
            {/* 接近上限时显示字数 */}
            {current.text.length > 1800 && (
              <span className="font-num text-[12px] font-medium text-[hsl(var(--orange))]" role="status">
                {current.text.length}/2000
              </span>
            )}
          </div>
          {/* 一键插入今日打卡摘要（仅当这篇是今天且今天有打卡时显示） */}
          {current.date === todayKey() && todayCheckins.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const lines = todayCheckins
                  .map((e) => `${e.icon} ${e.name} +${e.points}`)
                  .join('\n')
                const block = `今日打卡 ${todayCheckins.length} 项：\n${lines}`
                const text = current.text ? `${current.text}\n\n${block}` : block
                onUpdate(current.id, { text: text.slice(0, 2000) })
                navigator.vibrate?.(6)
              }}
              className="ios-press-sm mt-1 flex cursor-pointer items-center gap-1 rounded-full bg-[hsl(var(--green-bright)/0.14)] px-2.5 py-1 text-[12px] font-semibold text-[hsl(var(--green))]"
            >
              <ListChecks className="h-3.5 w-3.5" aria-hidden />
              插入今日打卡摘要（{todayCheckins.length} 项）
            </button>
          )}
          <AutoTextarea value={current.text} onChange={(v) => onUpdate(current.id, { text: v })} />
        </div>
        {/* 配图：看到好内容随手贴上，最多 9 张 */}
        <DiaryImagesField
          images={current.images ?? []}
          onChange={(images) => onUpdate(current.id, { images })}
        />
        {/* 密码锁：上锁后列表只显示一把锁，查看需输入密码（进入编辑已验过密码，可直接改/解除） */}
        <LockField
          locked={!!current.locked}
          onLock={(pass) => onUpdate(current.id, { locked: true, lockPass: pass })}
          onUnlock={() => onUpdate(current.id, { locked: false, lockPass: undefined })}
        />
      </div>
      <button
        onClick={() => setEditing(false)}
        className="ios-press-sm mt-3 flex h-12 w-full cursor-pointer items-center justify-center rounded-[18px] bg-[hsl(var(--btn))] text-[16px] font-semibold text-[hsl(var(--on-btn))]"
      >
        保存日记
      </button>
      <button
        onClick={() => setDeleteTarget(current.id)}
        className="ios-press-sm mt-2 flex h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-[18px] text-[15px] font-semibold text-[hsl(var(--red))]"
      >
        <Trash2 className="h-4 w-4" strokeWidth={2.2} />
        删除这篇日记
      </button>
        </>
      ) : (
        <>
          {/* 只读详情：点卡片只看不改；编辑与删除统一走列表长按菜单，点击不会进入编辑 */}
          <div className={`${CARD} min-h-[280px]`}>
            {(current.weather || current.mood || current.pointsAwarded) && (
              <div className="mb-3 flex items-center gap-3 text-[15px] font-medium text-[hsl(var(--ink-soft))]">
                {current.weather && (
                  <span className="flex items-center gap-1">
                    <span role="img" aria-label={`天气 ${current.weather}`}>
                      {weatherEmoji(current.weather)}
                    </span>
                    {current.weather}
                  </span>
                )}
                {current.mood && (
                  <span className="flex items-center gap-1">
                    <span role="img" aria-label={`心情 ${current.mood}`}>
                      {moodEmoji(current.mood)}
                    </span>
                    {current.mood}
                  </span>
                )}
                {current.pointsAwarded && (
                  <span className="font-num ml-auto flex shrink-0 items-center gap-1 rounded-full bg-[hsl(var(--lime))] px-2.5 py-1 text-[12px] font-bold text-[hsl(var(--lime-ink))]">
                    <Coins className="h-3.5 w-3.5" aria-hidden />
                    +{current.points} 分
                  </span>
                )}
              </div>
            )}
            <p
              className={`whitespace-pre-wrap break-words text-[17px] leading-[1.85] ${
                current.text ? 'text-[hsl(var(--ink))]' : 'text-[hsl(var(--ink-faint))]'
              }`}
            >
              {current.text || '还没有写内容，点下面开始编辑'}
            </p>
            {(current.images?.length ?? 0) > 0 && (
              <div
                className={`mt-3 grid items-start gap-2 ${
                  (current.images?.length ?? 0) === 1 ? 'grid-cols-1' : 'grid-cols-2'
                }`}
              >
                {current.images!.map((img, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-label={`查看第 ${i + 1} 张图片`}
                    onClick={() => setPreviewImg(img)}
                    className="ios-press-sm cursor-pointer overflow-hidden rounded-2xl"
                  >
                    <img src={img} alt="" className="w-full object-cover" loading="lazy" />
                  </button>
                ))}
              </div>
            )}
          </div>
          <p className="mt-3 text-center text-[12px] font-medium text-[hsl(var(--ink-faint))]">
            返回列表，长按卡片可查看、编辑或删除
          </p>
        </>
      )}
    </div>
  )

  return (
    <div className="space-y-3 pt-2 pb-4">
      {detailId && current ? detailView : listView}
      {/* 上锁日记的密码门 */}
      <PasswordSheet
        open={!!(pendingOpen && pendingEntry)}
        dateLabel={pendingEntry ? fmtDiaryDate(pendingEntry.date) : ''}
        onSubmit={(pass) => {
          if (pendingEntry && pass === pendingEntry.lockPass) {
            const p = pendingOpen
            setPendingOpen(null)
            if (p) {
              setDetailId(p.id)
              setEditing(p.edit)
            }
            return true
          }
          return false
        }}
        onClose={() => setPendingOpen(null)}
      />
      {/* 图片大图预览：点任意处关闭 */}
      {createPortal(
        <AnimatePresence>
          {previewImg && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              role="dialog"
              aria-label="查看图片"
              onClick={() => setPreviewImg(null)}
              className="fixed inset-0 z-[80] flex cursor-zoom-out items-center justify-center bg-black/90 p-4"
            >
              <motion.img
                initial={{ scale: 0.92 }}
                animate={{ scale: 1 }}
                exit={{ scale: 0.95 }}
                transition={{ duration: 0.18 }}
                src={previewImg}
                alt=""
                className="max-h-full max-w-full rounded-2xl object-contain"
              />
              <span className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white">
                <X className="h-5 w-5" aria-hidden />
              </span>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
      {/* 长按日记卡片的操作菜单 */}
      <ActionSheet
        open={lpTarget !== null}
        title={(() => {
          const d = diaries.find((x) => x.id === lpTarget)
          return d ? fmtDiaryDate(d.date) : undefined
        })()}
        actions={[
          {
            label: '查看日记',
            onPress: () => {
              const d = diaries.find((x) => x.id === lpTarget)
              if (d) openDiary(d, false)
            },
          },
          {
            label: '编辑日记',
            onPress: () => {
              const d = diaries.find((x) => x.id === lpTarget)
              if (d) openDiary(d, true)
            },
          },
          {
            label: '删除',
            destructive: true,
            onPress: () => {
              if (lpTarget) setDeleteTarget(lpTarget)
            },
          },
        ]}
        onClose={() => setLpTarget(null)}
      />
      <ActionSheet
        open={deleteTarget !== null}
        title="删除这篇日记？"
        actions={[
          {
            label: '删除',
            destructive: true,
            onPress: () => {
              if (!deleteTarget) return
              onRemove(deleteTarget)
              if (deleteTarget === detailId) setDetailId(null)
              setDeleteTarget(null)
            },
          },
        ]}
        onClose={() => setDeleteTarget(null)}
      />

      {/* 添加日记悬浮按钮：仅列表视图显示，点击直接新建并进入编辑。
          与财产 FAB 同款定位数学：fixed 宽度 390（设计宽）+ 按舞台缩放，右缘对齐舞台 */}
      {!(detailId && current) &&
        createPortal(
          <div
            className="pointer-events-none fixed bottom-0 z-40"
            style={{
              width: 390,
              left: `calc(50vw - ${(390 * stageScale) / 2}px)`,
              transform: `scale(${stageScale})`,
              transformOrigin: 'bottom left',
            }}
          >
            <button
              type="button"
              onClick={() => {
                navigator.vibrate?.(6)
                addAndOpen()
              }}
              aria-label="添加日记"
              className="ios-press-sm pointer-events-auto absolute bottom-[calc(env(safe-area-inset-bottom)+92px)] right-4 flex h-14 w-14 cursor-pointer items-center justify-center rounded-full bg-[hsl(var(--btn))] text-[hsl(var(--on-btn))] shadow-[0_8px_24px_hsl(var(--ink)/0.3)]"
            >
              <Plus className="h-6 w-6" strokeWidth={2.6} aria-hidden />
            </button>
          </div>,
          document.body,
        )}
    </div>
  )
}

/* ---------- 长按手势：500ms 触发，移动/松手取消；触发后抑制随后的 tap ---------- */

function useLongPress(onLongPress: () => void, ms = 500) {
  const timerRef = useRef<number | null>(null)
  const firedRef = useRef(false)
  const cancel = () => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }
  useEffect(() => cancel, [])
  const handlers = {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return
      firedRef.current = false
      cancel()
      timerRef.current = window.setTimeout(() => {
        firedRef.current = true
        timerRef.current = null
        navigator.vibrate?.(15)
        onLongPress()
      }, ms)
    },
    onPointerUp: cancel,
    onPointerMove: cancel,
    onPointerLeave: cancel,
    onPointerCancel: cancel,
    onContextMenu: (e: React.SyntheticEvent) => e.preventDefault(),
  }
  return { handlers, firedRef }
}

/* ---------- 配图编辑：九宫格缩略图 + 添加按钮；选图后压缩为 dataURL 存入日记（最多 9 张） ---------- */

const MAX_DIARY_IMAGES = 9

function DiaryImagesField({
  images,
  onChange,
}: {
  images: string[]
  onChange: (images: string[]) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)

  return (
    <div>
      <div className="flex items-center justify-between">
        <span className="text-[12px] font-medium text-[hsl(var(--ink-soft))]">图片</span>
        {images.length > 0 && (
          <span className="font-num text-[12px] font-medium text-[hsl(var(--ink-faint))]">
            {images.length}/{MAX_DIARY_IMAGES}
          </span>
        )}
      </div>
      <div className="mt-1.5 grid grid-cols-3 gap-2">
        {images.map((img, i) => (
          <div key={i} className="relative aspect-square overflow-hidden rounded-xl bg-[hsl(var(--fill))]">
            <img src={img} alt={`图片 ${i + 1}`} className="h-full w-full object-cover" />
            <button
              type="button"
              aria-label={`删除第 ${i + 1} 张图片`}
              onClick={() => {
                onChange(images.filter((_, j) => j !== i))
                navigator.vibrate?.(6)
              }}
              className="ios-press-sm absolute right-1 top-1 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-black/55 text-white"
            >
              <X className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden />
            </button>
          </div>
        ))}
        {images.length < MAX_DIARY_IMAGES && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
            aria-label="添加图片"
            className="ios-press-sm flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-[hsl(var(--ink)/0.15)] text-[hsl(var(--ink-faint))] disabled:opacity-50"
          >
            <ImagePlus className="h-6 w-6" strokeWidth={2} aria-hidden />
            <span className="text-[12px] font-medium">{busy ? '处理中…' : '添加图片'}</span>
          </button>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        aria-hidden
        tabIndex={-1}
        onChange={async (e) => {
          const files = Array.from(e.target.files ?? [])
          e.target.value = ''
          if (files.length === 0) return
          setBusy(true)
          try {
            const compressed = await compressImages(files)
            if (compressed.length > 0) onChange([...images, ...compressed].slice(0, MAX_DIARY_IMAGES))
          } finally {
            setBusy(false)
          }
        }}
      />
    </div>
  )
}

/* ---------- 列表卡片：正文为主角，日期/天气/心情收为顶部元信息 ---------- */

function DiaryCard({
  entry: d,
  onLongPress,
  onPreview,
}: {
  entry: DiaryEntry
  onLongPress: () => void
  onPreview: (img: string) => void
}) {
  const lp = useLongPress(onLongPress)
  return (
    <motion.div
      aria-label={`日记 ${fmtDiaryDate(d.date)}${d.locked ? '（已上锁）' : ''}，长按查看、编辑或删除`}
      {...lp.handlers}
      className="w-full select-none rounded-[18px] bg-white p-5 text-left border border-[hsl(var(--hairline)/0.8)]"
    >
      {/* 元信息行：日期小号弱化，天气/心情只留表情 */}
      <div className="flex items-center gap-1.5">
        {d.pinned && (
          <Pin className="h-3.5 w-3.5 shrink-0 text-[hsl(var(--ink))]" strokeWidth={2.4} />
        )}
        <p className="min-w-0 flex-1 truncate text-[14px] font-medium text-[hsl(var(--ink-faint))]">
          {fmtDiaryDate(d.date)}
        </p>
        {!d.locked && d.weather && (
          <span className="shrink-0 text-[16px] leading-none" role="img" aria-label={`天气 ${d.weather}`}>
            {weatherEmoji(d.weather)}
          </span>
        )}
        {!d.locked && d.mood && (
          <span className="shrink-0 text-[16px] leading-none" role="img" aria-label={`心情 ${d.mood}`}>
            {moodEmoji(d.mood)}
          </span>
        )}
      </div>
      {d.locked ? (
        /* 上锁：整篇只显示一把锁，正文/天气/心情一律不外泄 */
        <div className="flex flex-col items-center gap-1.5 py-4">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[hsl(var(--fill))] text-[hsl(var(--ink-soft))]">
            <Lock className="h-5 w-5" strokeWidth={2.2} aria-hidden />
          </span>
          <span className="text-[13px] font-medium text-[hsl(var(--ink-faint))]">已上锁</span>
        </div>
      ) : (
        /* 正文：卡片主体，大字宽松排版；全文直出，不折叠 */
        <>
          <p
            className={`mt-2 whitespace-pre-wrap break-words text-[17px] leading-[1.8] ${
              d.text ? 'text-[hsl(var(--ink))]' : 'text-[hsl(var(--ink-faint))]'
            }`}
          >
            {d.text || (d.images?.length ? '' : '还没有写内容')}
          </p>
          {(d.images?.length ?? 0) > 0 && (
            /* 配图直接展出：单张满宽（限高防刷屏），多张两列；点图放大，长按仍弹操作菜单 */
            <div
              className={`mt-2.5 grid items-start gap-2 ${
                d.images!.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
              }`}
            >
              {d.images!.map((img, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`查看第 ${i + 1} 张图片`}
                  onClick={() => onPreview(img)}
                  className="ios-press-sm cursor-pointer overflow-hidden rounded-2xl bg-[hsl(var(--fill))]"
                >
                  <img
                    src={img}
                    alt=""
                    loading="lazy"
                    draggable={false}
                    className={`pointer-events-none w-full object-cover ${
                      d.images!.length === 1 ? 'max-h-[420px]' : ''
                    }`}
                    style={{ WebkitTouchCallout: 'none' }}
                  />
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </motion.div>
  )
}

/* ---------- 日记日历：有记录的日期标绿点 ---------- */

function DiaryCalendar({
  diaries,
  onPickDay,
}: {
  diaries: DiaryEntry[]
  onPickDay: (dateKey: string) => void
}) {
  const now = new Date()
  const [view, setView] = useState({ y: now.getFullYear(), m: now.getMonth() })

  const countByDay = useMemo(() => {
    const map = new Map<string, number>()
    for (const d of diaries) map.set(d.date, (map.get(d.date) ?? 0) + 1)
    return map
  }, [diaries])

  const first = new Date(view.y, view.m, 1)
  const offset = (first.getDay() + 6) % 7 // 周一在前
  const days = new Date(view.y, view.m + 1, 0).getDate()
  const cells: ({ day: number; key: string; count: number } | null)[] = []
  for (let i = 0; i < offset; i++) cells.push(null)
  for (let d = 1; d <= days; d++) {
    const key = todayKey(new Date(view.y, view.m, d))
    cells.push({ day: d, key, count: countByDay.get(key) ?? 0 })
  }

  const shift = (delta: number) => {
    const d = new Date(view.y, view.m + delta, 1)
    setView({ y: d.getFullYear(), m: d.getMonth() })
  }

  return (
    <div className={`${CARD}`}>
      <div className="mb-2 flex items-center justify-between px-1">
        <span className="text-[16px] font-bold text-[hsl(var(--ink))]">
          {view.y}年{view.m + 1}月
        </span>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => shift(-1)}
            aria-label="上个月"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[hsl(var(--ink))] active:opacity-50"
          >
            <ChevronLeft className="h-4.5 w-4.5" />
          </button>
          <button
            type="button"
            onClick={() => shift(1)}
            aria-label="下个月"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[hsl(var(--ink))] active:opacity-50"
          >
            <ChevronRight className="h-4.5 w-4.5" />
          </button>
        </div>
      </div>
      <div className="mb-1 grid grid-cols-7 text-center text-[10px] font-semibold text-[hsl(var(--ink-faint))]">
        {WEEK_SHORT.map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-y-0.5">
        {cells.map((c, i) =>
          c === null ? (
            <span key={`e-${i}`} />
          ) : (
            <button
              key={c.key}
              type="button"
              onClick={() => c.count > 0 && onPickDay(c.key)}
              disabled={c.count === 0}
              aria-label={c.count > 0 ? `${c.day}日有 ${c.count} 篇日记，点击查看` : `${c.day}日，无日记`}
              className={`group flex cursor-pointer flex-col items-center gap-0.5 py-0.5 disabled:cursor-default ${
                c.key === todayKey() ? 'font-bold text-[hsl(var(--ink))]' : 'text-[hsl(var(--ink))]'
              }`}
            >
              <span className="font-num flex h-7 w-7 items-center justify-center rounded-full text-[14px] font-medium transition-colors group-enabled:group-active:bg-[hsl(var(--fill))]">
                {c.day}
              </span>
              <span
                className={`h-1 w-1 rounded-full ${
                  c.count > 0 ? 'bg-[hsl(var(--green))]' : 'bg-transparent'
                }`}
              />
            </button>
          ),
        )}
      </div>
    </div>
  )
}

/** 日记积分：1–3 分三档；空白草稿先不计入，写下内容后发放 */
function DiaryPointsField({
  points,
  awarded,
  onChange,
}: {
  points: number
  awarded: boolean
  onChange: (points: number) => void
}) {
  return (
    <div className="rounded-xl bg-[hsl(var(--fill)/0.6)] px-3 py-2.5">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-[12px] font-medium text-[hsl(var(--ink-soft))]">
          <Coins className="h-3.5 w-3.5" aria-hidden />
          积分规则
        </span>
        <span className="font-num text-[12px] font-semibold text-[hsl(var(--ink-faint))]">
          {awarded ? `已计入 +${points} 分` : `写下内容后 +${points} 分`}
        </span>
      </div>
      <div role="radiogroup" aria-label="积分规则，1 到 3 分" className="mt-2 grid grid-cols-3 gap-1.5">
        {[1, 2, 3].map((p) => {
          const active = p === points
          return (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => {
                if (!active) {
                  onChange(p)
                  navigator.vibrate?.(6)
                }
              }}
              className={`ios-press-sm flex h-11 cursor-pointer items-center justify-center rounded-[18px] text-[15px] font-bold ${
                active
                  ? 'bg-[hsl(var(--btn))] text-[hsl(var(--on-btn))]'
                  : 'bg-white text-[hsl(var(--ink-soft))]'
              }`}
            >
              {p} 分
            </button>
          )
        })}
      </div>
      <p className="mt-1.5 text-[12px] leading-relaxed text-[hsl(var(--ink-faint))]">
        修改分值会按差额调整余额；删除这篇日记会收回已得积分
      </p>
    </div>
  )
}

/** 天气 / 心情：可编辑输入 + 常用选项快捷填充（带表情图标） */
function OptionField({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  options: { label: string; emoji: string }[]
}) {
  return (
    <div>
      <span className="text-[12px] font-medium text-[hsl(var(--ink-soft))]">{label}</span>
      <input
        value={value}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => onChange(e.target.value)}
        maxLength={8}
        placeholder="自定义"
        aria-label={label}
        className="mt-1 w-full rounded-xl bg-[hsl(var(--fill))] px-3 py-2 text-[16px] font-semibold outline-none"
      />
      <div className="mt-1 flex flex-wrap gap-1">
        {options.map((o) => (
          <button
            key={o.label}
            onClick={() => onChange(o.label)}
            aria-pressed={value === o.label}
            className={`ios-press-sm cursor-pointer rounded-full px-2 py-0.5 text-[12px] font-medium ${
              value === o.label
                ? 'bg-[hsl(var(--btn))] text-[hsl(var(--on-btn))]'
                : 'bg-[hsl(var(--fill))] text-[hsl(var(--ink-soft))]'
            }`}
          >
            <span aria-hidden>{o.emoji}</span> {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

/** 密码锁设置：编辑态内联。未上锁可设密码；已上锁可改密码或解除（进编辑前已验过密码） */
function LockField({
  locked,
  onLock,
  onUnlock,
}: {
  locked: boolean
  onLock: (pass: string) => void
  onUnlock: () => void
}) {
  const [mode, setMode] = useState<'idle' | 'set' | 'change'>('idle')
  const [draft, setDraft] = useState('')
  const confirm = () => {
    const p = draft.trim()
    if (!p) return
    onLock(p)
    setDraft('')
    setMode('idle')
  }
  return (
    <div className="rounded-xl bg-[hsl(var(--fill)/0.6)] px-3 py-2.5">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-[12px] font-medium text-[hsl(var(--ink-soft))]">
          <Lock className="h-3.5 w-3.5" aria-hidden />
          密码锁{locked ? '（已上锁）' : ''}
        </span>
        {locked ? (
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => {
                setMode(mode === 'change' ? 'idle' : 'change')
                setDraft('')
              }}
              className="ios-press-sm cursor-pointer rounded-full bg-[hsl(var(--fill))] px-2.5 py-1 text-[12px] font-semibold text-[hsl(var(--ink-soft))]"
            >
              {mode === 'change' ? '取消' : '修改密码'}
            </button>
            <button
              type="button"
              onClick={onUnlock}
              className="ios-press-sm cursor-pointer rounded-full bg-[hsl(var(--fill))] px-2.5 py-1 text-[12px] font-semibold text-[hsl(var(--red))]"
            >
              解除锁定
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setMode(mode === 'set' ? 'idle' : 'set')
              setDraft('')
            }}
            className="ios-press-sm cursor-pointer rounded-full bg-[hsl(var(--fill))] px-2.5 py-1 text-[12px] font-semibold text-[hsl(var(--ink-soft))]"
          >
            {mode === 'set' ? '取消' : '设置密码'}
          </button>
        )}
      </div>
      {locked && mode === 'idle' && (
        <p className="mt-1 text-[12px] leading-relaxed text-[hsl(var(--ink-faint))]">
          列表中只显示一把锁，查看需输入密码
        </p>
      )}
      {(mode === 'set' || mode === 'change') && (
        <div className="mt-2 flex gap-2">
          <input
            type="password"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && confirm()}
            placeholder={mode === 'set' ? '输入密码' : '输入新密码'}
            maxLength={32}
            autoFocus
            aria-label={mode === 'set' ? '设置日记密码' : '修改日记密码'}
            className="min-w-0 flex-1 rounded-xl bg-white px-3 py-2 text-[16px] outline-none"
          />
          <button
            type="button"
            onClick={confirm}
            disabled={!draft.trim()}
            className="ios-press-sm shrink-0 cursor-pointer rounded-xl bg-[hsl(var(--btn))] px-4 py-2 text-[14px] font-semibold text-[hsl(var(--on-btn))] disabled:opacity-40"
          >
            确定
          </button>
        </div>
      )}
    </div>
  )
}

/** 密码门弹层：上锁日记点开时先到这里，验证通过才放行 */
function PasswordSheet({
  open,
  dateLabel,
  onSubmit,
  onClose,
}: {
  open: boolean
  /** 顶部显示的日记日期 */
  dateLabel: string
  /** 返回 true 表示密码正确，弹层自动关闭 */
  onSubmit: (pass: string) => boolean
  onClose: () => void
}) {
  const [draft, setDraft] = useState('')
  const [error, setError] = useState(false)
  useEffect(() => {
    if (open) {
      setDraft('')
      setError(false)
    }
  }, [open])
  const confirm = () => {
    if (!draft) return
    if (!onSubmit(draft)) {
      setError(true)
      navigator.vibrate?.(30)
    }
  }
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
            aria-label="输入日记密码"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%', transition: { duration: 0.18, ease: [0.32, 0.72, 0, 1] } }}
            transition={{ type: 'spring', stiffness: 380, damping: 38 }}
            className="fixed inset-x-0 bottom-0 z-50 mx-auto max-w-md rounded-t-[32px] border-t border-[hsl(var(--hairline)/0.5)] bg-white px-5 pb-[calc(env(safe-area-inset-bottom)+24px)] pt-3 shadow-[0_-12px_48px_hsl(var(--ink)/0.28)]"
          >
            <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-[hsl(var(--hairline))]" />
            <div className="flex flex-col items-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[hsl(var(--fill))] text-[hsl(var(--ink-soft))]">
                <Lock className="h-5 w-5" strokeWidth={2.2} aria-hidden />
              </span>
              <h3 className="mt-2 text-[17px] font-bold text-[hsl(var(--ink))]">这篇日记已上锁</h3>
              <p className="mt-0.5 text-[13px] text-[hsl(var(--ink-faint))]">{dateLabel}</p>
            </div>
            <motion.div
              animate={error ? { x: [0, -8, 8, -5, 5, 0] } : { x: 0 }}
              transition={{ duration: 0.35 }}
              className="mt-4"
            >
              <input
                type="password"
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value)
                  setError(false)
                }}
                onKeyDown={(e) => e.key === 'Enter' && confirm()}
                placeholder="输入密码"
                maxLength={32}
                autoFocus
                aria-label="日记密码"
                aria-invalid={error}
                className={`w-full rounded-xl bg-[hsl(var(--fill))] px-3.5 py-3 text-center text-[17px] tracking-widest outline-none ${
                  error ? 'ring-2 ring-[hsl(var(--red))]' : ''
                }`}
              />
            </motion.div>
            {error && (
              <p className="mt-1.5 text-center text-[13px] font-medium text-[hsl(var(--red))]" role="alert">
                密码不对，再试一次
              </p>
            )}
            <button
              type="button"
              onClick={confirm}
              disabled={!draft}
              aria-label="解锁日记"
              className="ios-press-sm mt-4 flex h-12 w-full cursor-pointer items-center justify-center rounded-[18px] bg-[hsl(var(--btn))] text-[16px] font-semibold text-[hsl(var(--on-btn))] disabled:opacity-40"
            >
              解锁查看
            </button>
            <button
              type="button"
              onClick={onClose}
              className="ios-press-sm mt-2 flex h-11 w-full cursor-pointer items-center justify-center rounded-[18px] text-[15px] font-semibold text-[hsl(var(--ink-soft))]"
            >
              取消
            </button>
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body,
  )
}

/** 记录框：随内容自动增高（最小约 9 行，超过半屏内部滚动），正文是编辑器的主角 */
function AutoTextarea({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const maxH = Math.round(window.innerHeight * 0.62)
    el.style.height = 'auto'
    el.style.height = `${Math.min(Math.max(el.scrollHeight, 320), maxH)}px`
    el.style.overflowY = el.scrollHeight > maxH ? 'auto' : 'hidden'
  }, [value])
  return (
    <textarea
      ref={ref}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder="今天发生了什么…"
      rows={10}
      maxLength={2000}
      autoFocus
      aria-label="日记内容"
      className="mt-1.5 w-full resize-none rounded-[20px] bg-[hsl(var(--fill))] px-4 py-3.5 text-[17px] leading-[1.85] outline-none"
    />
  )
}

function EmptyHint({ text }: { text: string }) {
  return (
    <div className="rounded-[18px] bg-white px-4 py-8 text-center text-[14px] font-medium text-[hsl(var(--ink-soft))] border border-[hsl(var(--hairline)/0.8)]">
      {text}
    </div>
  )
}
