import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  BookOpen,
  Briefcase,
  Check,
  ChevronDown,
  ChevronUp,
  CirclePlus,
  Coins,
  Globe,
  Heart,
  HeartPulse,
  Home,
  Minus,
  Palette,
  Palmtree,
  Plus,
  ShieldAlert,
  Sparkles,
  Target,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { EditSheet } from '@/components/EditSheet'
import { IconInput } from '@/components/IconInput'
import { SegmentedControl } from '@/components/SegmentedControl'
import { useLongPress } from '@/lib/useLongPress'
import {
  DOMAIN_COLORS,
  MAX_GOAL_POINTS,
  clampGoalPoints,
  domainIconToEmoji,
  domainProgressWith,
  subCurrentValue,
  subProgressWith,
  type GoalDomain,
  type GoalSub,
  type GoalSubSource,
  type SubLinkCtx,
  type Task,
} from '@/lib/store'

/** 板块图标键 → lucide 组件（与全局线条图标风格统一） */
const DOMAIN_ICON_MAP: Record<string, LucideIcon> = {
  'heart-pulse': HeartPulse,
  briefcase: Briefcase,
  coins: Coins,
  'book-open': BookOpen,
  users: Users,
  palmtree: Palmtree,
  target: Target,
  sparkles: Sparkles,
  home: Home,
  heart: Heart,
  palette: Palette,
  globe: Globe,
}

/** 板块图标：预设键渲染 lucide 线条图标，自定义表情直接渲染文字；无底衬，图标本体着色 */
function DomainIcon({ icon, color, size = 40 }: { icon: string; color: string; size?: number }) {
  const Icon = DOMAIN_ICON_MAP[icon]
  return (
    <span
      aria-hidden
      className="flex shrink-0 items-center justify-center"
      style={{ width: size, height: size, color }}
    >
      {Icon ? (
        <Icon style={{ width: size * 0.55, height: size * 0.55 }} strokeWidth={2.2} />
      ) : (
        <span role="img" aria-label="板块图标" style={{ fontSize: size * 0.55, lineHeight: 1 }}>
          {icon || '🎯'}
        </span>
      )}
    </span>
  )
}

/** 空状态一键模板：常见人生板块 + 示例子目标 */
const DOMAIN_TEMPLATES = [
  {
    name: '健康',
    icon: 'heart-pulse',
    color: '#62BE7B',
    subs: [
      { name: '体重减到目标值', target: 10 },
      { name: '年度运动次数', target: 100 },
    ],
  },
  {
    name: '事业',
    icon: 'briefcase',
    color: '#4E83E0',
    subs: [
      { name: '读完专业书', target: 12 },
      { name: '主导核心项目', target: 3 },
    ],
  },
  {
    name: '财务',
    icon: 'coins',
    color: '#E0A800',
    subs: [{ name: '攒下应急金（元）', target: 50000 }],
  },
  {
    name: '学习',
    icon: 'book-open',
    color: '#B494E8',
    subs: [{ name: '完成在线课程', target: 6 }],
  },
]

interface OsPanelProps {
  /** 年度倒计时展示的年份（由页面标题旁的年份角标选择） */
  year: number
  vision: string
  antiVision: string
  domains: GoalDomain[]
  /** 全部打卡项目：子目标「打卡联动」的数据源选择 */
  tasks: Task[]
  /** 数据联动上下文：打卡记录 + 储蓄总额 */
  linkCtx: SubLinkCtx
  onVision: (v: string) => void
  onAntiVision: (v: string) => void
  onAddDomain: () => void
  onAddTemplate: (preset: (typeof DOMAIN_TEMPLATES)[number]) => void
  onUpdateDomain: (id: string, patch: Partial<Pick<GoalDomain, 'name' | 'icon' | 'color'>>) => void
  onRemoveDomain: (id: string) => void
  /** 新增子目标并返回其 id（面板紧接着打开编辑窗） */
  onAddSub: (domainId: string) => string
  onUpdateSub: (domainId: string, subId: string, patch: Partial<Omit<GoalSub, 'id'>>) => void
  onRemoveSub: (domainId: string, subId: string) => void
  /** 调整板块 / 子目标顺序：dir=-1 上移，+1 下移 */
  onMoveDomain: (id: string, dir: -1 | 1) => void
  onMoveSub: (domainId: string, subId: string, dir: -1 | 1) => void
}

/** 编辑面板里的「位置」行：上移 / 下移，到顶/到底自动禁用，可连点连续移动 */
function MoveRow({
  canMoveUp,
  canMoveDown,
  onMove,
}: {
  canMoveUp: boolean
  canMoveDown: boolean
  onMove: (dir: -1 | 1) => void
}) {
  const btn =
    'ios-press-sm flex h-9 flex-1 cursor-pointer items-center justify-center gap-1 rounded-full bg-[hsl(var(--fill))] text-[14px] font-semibold text-[hsl(var(--ink))] disabled:cursor-default disabled:opacity-35'
  return (
    <div className="flex items-center gap-2.5">
      <span className="pl-1 text-[13px] font-medium text-[hsl(var(--ink-soft))]">位置</span>
      <div className="flex flex-1 gap-2">
        <button
          type="button"
          disabled={!canMoveUp}
          onClick={() => {
            navigator.vibrate?.(4)
            onMove(-1)
          }}
          aria-label="上移"
          className={btn}
        >
          <ChevronUp className="h-4 w-4" aria-hidden />
          上移
        </button>
        <button
          type="button"
          disabled={!canMoveDown}
          onClick={() => {
            navigator.vibrate?.(4)
            onMove(1)
          }}
          aria-label="下移"
          className={btn}
        >
          <ChevronDown className="h-4 w-4" aria-hidden />
          下移
        </button>
      </div>
    </div>
  )
}

/** 年度倒计时卡：跟随页面标题旁的年份角标；往年显示「已结束」，来年显示全年天数 */
function YearCountdown({ year }: { year: number }) {
  const now = new Date()
  const yearStart = new Date(year, 0, 1).getTime()
  const yearEnd = new Date(year + 1, 0, 1).getTime()
  const totalDays = Math.round((yearEnd - yearStart) / 86_400_000)
  const isPast = now.getTime() >= yearEnd
  const daysLeftInYear = isPast
    ? 0
    : Math.min(totalDays, Math.ceil((yearEnd - now.getTime()) / 86_400_000))
  const yearProgress = Math.min(1, Math.max(0, (now.getTime() - yearStart) / (yearEnd - yearStart)))
  return (
    <div className="rounded-[18px] bg-white p-5 border border-[hsl(var(--hairline)/0.8)]">
      <div className="flex items-baseline justify-between">
        <span className="text-[15px] font-semibold text-[hsl(var(--ink-soft))]">
          {year} 年度倒计时
        </span>
        <span className="font-num text-[20px] font-bold text-[hsl(var(--ink))]">
          {isPast ? '已结束' : `还剩 ${daysLeftInYear} 天`}
        </span>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-[hsl(var(--fill))]">
        <motion.div
          className="h-full rounded-full bg-[hsl(var(--green-bright))]"
          initial={false}
          animate={{ width: `${yearProgress * 100}%` }}
          transition={{ type: 'spring', stiffness: 120, damping: 20 }}
        />
      </div>
      <p className="font-num mt-2 text-[13px] font-medium text-[hsl(var(--ink-faint))]">
        {isPast ? '这一年已过去 100%' : `这一年已过去 ${Math.floor(yearProgress * 100)}%`}
      </p>
    </div>
  )
}

/** 愿景 / 反愿景：平时只读展示，点击进入编辑态 */
function VisionCard({
  kind,
  value,
  onChange,
}: {
  kind: 'vision' | 'anti'
  value: string
  onChange: (v: string) => void
}) {
  const [editing, setEditing] = useState(false)
  const isVision = kind === 'vision'
  const Icon = isVision ? Sparkles : ShieldAlert
  const label = isVision ? '愿景' : '反愿景'
  const placeholder = isVision
    ? '描述你想成为的样子、想过的生活…'
    : '描述你绝不想要的生活，用来警醒自己…'
  return (
    <div
      data-pastel
      style={{ backgroundColor: `hsl(var(${isVision ? '--p-lav' : '--p-peach'}))` }}
      className="rounded-[18px] p-5 border border-[hsl(var(--hairline)/0.8)]"
    >
      <div className="flex items-center gap-2">
        <span
          className="flex h-8 w-8 items-center justify-center rounded-full"
          style={{ backgroundColor: 'rgba(255,255,255,0.66)' }}
        >
          <Icon className="h-[18px] w-[18px]" aria-hidden />
        </span>
        <span className="text-[16px] font-bold tracking-wide">
          {label}
        </span>
        {!editing && (
          <span className="ml-auto text-[12px] font-medium opacity-55">
            点击文字编辑
          </span>
        )}
      </div>
      {editing ? (
        <div>
          <textarea
            value={value}
            rows={2}
            maxLength={200}
            autoFocus
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            aria-label={label}
            className="mt-2 w-full resize-none bg-transparent text-[16px] leading-relaxed outline-none [field-sizing:content] placeholder:opacity-50"
          />
          <div className="mt-1 flex justify-end">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="ios-press-sm flex h-7 cursor-pointer items-center gap-1 rounded-full px-3 text-[13px] font-bold"
              style={{ backgroundColor: 'rgba(255,255,255,0.72)' }}
            >
              <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />
              完成
            </button>
          </div>
        </div>
      ) : (
        <p
          role="button"
          tabIndex={0}
          aria-label={`编辑${label}`}
          onClick={() => setEditing(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              setEditing(true)
            }
          }}
          className={`mt-2.5 cursor-pointer whitespace-pre-wrap break-words text-[17px] leading-relaxed ${
            value ? '' : 'opacity-50'
          }`}
        >
          {value || placeholder}
        </p>
      )}
    </div>
  )
}

export function OsPanel({
  year,
  vision,
  antiVision,
  domains,
  tasks,
  linkCtx,
  onVision,
  onAntiVision,
  onAddDomain,
  onAddTemplate,
  onUpdateDomain,
  onRemoveDomain,
  onAddSub,
  onUpdateSub,
  onRemoveSub,
  onMoveDomain,
  onMoveSub,
}: OsPanelProps) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [editingDomainId, setEditingDomainId] = useState<string | null>(null)
  const [editingSubId, setEditingSubId] = useState<string | null>(null)
  const [editingSubDomainId, setEditingSubDomainId] = useState<string | null>(null)

  const toggleCollapse = (id: string) =>
    setCollapsed((c) => ({ ...c, [id]: !c[id] }))

  const editingDomainIdx = domains.findIndex((d) => d.id === editingDomainId)
  const editingDomain = editingDomainIdx >= 0 ? domains[editingDomainIdx] : undefined
  const editingSubDomain = domains.find((d) => d.id === editingSubDomainId)
  const editingSubIdx = editingSubDomain?.subs.findIndex((s) => s.id === editingSubId) ?? -1
  const editingSub = editingSubIdx >= 0 ? editingSubDomain?.subs[editingSubIdx] : undefined

  return (
    <section className="flex flex-col gap-5">
      {/* 年度倒计时 */}
      <YearCountdown year={year} />

      {/* 愿景 / 反愿景 */}
      <div className="flex flex-col gap-3">
        <VisionCard kind="vision" value={vision} onChange={onVision} />
        <VisionCard kind="anti" value={antiVision} onChange={onAntiVision} />
      </div>

      {/* 一级板块列表 */}
      <div>
        <div className="mb-2 flex items-center justify-between px-1">
          <h3 className="text-[14px] font-semibold tracking-wide text-[hsl(var(--ink-soft))]">
            目标板块
            <span className="font-num ml-1.5 font-medium text-[hsl(var(--ink-faint))]">
              {domains.length}
            </span>
          </h3>
        </div>

        <div className="flex flex-col gap-3">
          {domains.length === 0 && (
            <div className="rounded-[18px] bg-white p-5 border border-[hsl(var(--hairline)/0.8)]">
              <p className="text-center text-[14px] font-medium text-[hsl(var(--ink-soft))]">
                还没有板块，从常见模板快速开始：
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {DOMAIN_TEMPLATES.map((t) => (
                  <button
                    key={t.name}
                    type="button"
                    onClick={() => {
                      navigator.vibrate?.(6)
                      onAddTemplate(t)
                    }}
                    aria-label={`添加${t.name}模板板块`}
                    className="ios-press flex cursor-pointer items-center gap-2 rounded-xl bg-[hsl(var(--fill)/0.55)] px-3 py-2.5 text-left"
                  >
                    <DomainIcon icon={t.icon} color={t.color} size={28} />
                    <span className="text-[15px] font-semibold text-[hsl(var(--ink))]">
                      {t.name}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {domains.map((domain) => {
            const pct = domainProgressWith(domain, linkCtx)
            const isCollapsed = !!collapsed[domain.id]
            return (
              <div
                key={domain.id}
                className="rounded-[18px] border border-[hsl(var(--hairline))] border-l-[4px] border-l-[hsl(var(--lime))] bg-white p-5"
              >
                {/* 一级板块头：点按收起/展开，长按打开编辑面板 */}
                <DomainHeader
                  domain={domain}
                  pct={pct}
                  isCollapsed={isCollapsed}
                  onToggle={() => toggleCollapse(domain.id)}
                  onEdit={() => setEditingDomainId(domain.id)}
                />

                {/* 二级板块：与一级同页展示，可收起 */}
                <AnimatePresence initial={false}>
                  {!isCollapsed && (
                    <motion.div
                      key="subs"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.22, ease: [0.2, 1, 0.2, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="mt-1">
                        {domain.subs.length === 0 && (
                          <p className="py-2 text-center text-[14px] text-[hsl(var(--ink-faint))]">
                            还没有子目标
                          </p>
                        )}
                        {domain.subs.map((sub, i) => (
                          <div
                            key={sub.id}
                            className={i > 0 ? 'border-t border-[hsl(var(--ink)/0.07)]' : ''}
                          >
                            <SubCard
                              sub={sub}
                              color={domain.color}
                              tasks={tasks}
                              linkCtx={linkCtx}
                              onEdit={() => {
                                setEditingSubDomainId(domain.id)
                                setEditingSubId(sub.id)
                              }}
                            />
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() => {
                            // 新增后直接打开编辑窗，一步到位
                            const id = onAddSub(domain.id)
                            setEditingSubDomainId(domain.id)
                            setEditingSubId(id)
                          }}
                          className="ios-press mt-1 flex w-full cursor-pointer items-center justify-center gap-1 border-t border-[hsl(var(--ink)/0.07)] py-2.5 text-[14px] font-semibold text-[hsl(var(--ink-soft))]"
                        >
                          <CirclePlus className="h-4 w-4" aria-hidden />
                          添加子目标
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )
          })}

          {/* 添加一级板块 */}
          <button
            type="button"
            onClick={onAddDomain}
            className="ios-press flex min-h-14 cursor-pointer items-center justify-center gap-1.5 rounded-[18px] bg-white py-4 text-[16px] font-medium text-[hsl(var(--ink))] border border-[hsl(var(--hairline)/0.8)]"
          >
            <CirclePlus className="h-5 w-5" aria-hidden />
            添加板块
          </button>
        </div>
      </div>

      {/* 板块编辑面板：长按板块头弹出 */}
      <DomainEditSheet
        domain={editingDomain}
        onUpdate={onUpdateDomain}
        onRemove={onRemoveDomain}
        onClose={() => setEditingDomainId(null)}
        canMoveUp={editingDomainIdx > 0}
        canMoveDown={editingDomainIdx >= 0 && editingDomainIdx < domains.length - 1}
        onMove={(dir) => {
          if (editingDomainId) onMoveDomain(editingDomainId, dir)
        }}
      />

      {/* 子目标编辑面板：点子目标卡片弹出 */}
      <SubEditSheet
        sub={editingSub}
        tasks={tasks}
        onUpdate={(patch) => {
          if (editingSubDomainId && editingSubId) onUpdateSub(editingSubDomainId, editingSubId, patch)
        }}
        onRemove={() => {
          if (editingSubDomainId && editingSubId) onRemoveSub(editingSubDomainId, editingSubId)
        }}
        onClose={() => {
          setEditingSubId(null)
          setEditingSubDomainId(null)
        }}
        canMoveUp={editingSubIdx > 0}
        canMoveDown={
          editingSubIdx >= 0 && editingSubIdx < (editingSubDomain?.subs.length ?? 0) - 1
        }
        onMove={(dir) => {
          if (editingSubDomainId && editingSubId) onMoveSub(editingSubDomainId, editingSubId, dir)
        }}
      />
    </section>
  )
}

/* ---------- 截止日期提示文案与颜色 ---------- */

function deadlineInfo(sub: GoalSub): { text: string; tone: 'normal' | 'soon' | 'over' } | null {
  if (!sub.endDate) return null
  const [y, m, d] = sub.endDate.split('-').map((v) => parseInt(v, 10))
  const end = new Date(y, m - 1, d, 23, 59, 59).getTime()
  const days = Math.ceil((end - Date.now()) / 86_400_000)
  if (days < 0) return { text: `已超期 ${-days} 天`, tone: 'over' }
  if (days === 0) return { text: '今天截止', tone: 'soon' }
  if (days <= 7) return { text: `剩 ${days} 天`, tone: 'soon' }
  return { text: `剩 ${days} 天`, tone: 'normal' }
}

/** 大数字格式化：目标值可能上万，千分位可读 */
const fmtNum = (n: number) => n.toLocaleString('zh-CN')

/* ---------- 一级板块头：图标 + 名称 + 百分比 + 细进度条；点按收起/展开，长按编辑 ---------- */

function DomainHeader({
  domain,
  pct,
  isCollapsed,
  onToggle,
  onEdit,
}: {
  domain: GoalDomain
  pct: number
  isCollapsed: boolean
  onToggle: () => void
  onEdit: () => void
}) {
  const lp = useLongPress(onEdit)
  const clamped = Math.min(100, Math.max(0, pct))
  return (
    <motion.div
      role="button"
      tabIndex={0}
      aria-expanded={!isCollapsed}
      aria-label={`${domain.name}，进度 ${clamped}%，点按${isCollapsed ? '展开' : '收起'}，长按编辑`}
      {...lp.handlers}
      onTap={() => {
        if (!lp.swallowTap()) onToggle()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onToggle()
        }
      }}
      className="cursor-pointer select-none"
    >
      <div className="flex items-center gap-2.5">
        {/* 板块图标：主题色浅底方块，给板块一个身份标识 */}
        <span
          aria-hidden
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
          style={{ backgroundColor: `${domain.color}26` }}
        >
          <DomainIcon icon={domain.icon} color={domain.color} size={40} />
        </span>
        <span className="min-w-0 flex-1 truncate text-[20px] font-bold tracking-tight text-[hsl(var(--ink))]">
          {domain.name}
        </span>
        <span
          className="font-num shrink-0 text-[20px] font-bold leading-none"
          style={{ color: clamped > 0 ? domain.color : 'hsl(var(--ink-faint))' }}
        >
          {clamped}%
        </span>
        <motion.span
          animate={{ rotate: isCollapsed ? -90 : 0 }}
          transition={{ duration: 0.2 }}
          className="shrink-0 text-[hsl(var(--ink-faint))]"
        >
          <ChevronDown className="h-4.5 w-4.5" aria-hidden />
        </motion.span>
      </div>
      {/* 板块总进度：细轨道条，填充为板块主题色 */}
      <div
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${domain.name} 进度`}
        className="mt-2.5 h-1.5 overflow-hidden rounded-full"
        style={{ backgroundColor: `${domain.color}26` }}
      >
        <div
          className="h-full rounded-full transition-[width] duration-300"
          style={{ width: `${clamped}%`, backgroundColor: domain.color }}
        />
      </div>
    </motion.div>
  )
}

/* ---------- 二级目标行：名称 + 百分比 + 细进度条 + 数值/元信息一行；点按开编辑面板 ---------- */

function SubCard({
  sub,
  color,
  tasks,
  linkCtx,
  onEdit,
}: {
  sub: GoalSub
  color: string
  tasks: Task[]
  linkCtx: SubLinkCtx
  /** 点按卡片：打开编辑面板 */
  onEdit: () => void
}) {
  const pct = subProgressWith(sub, linkCtx)
  const current = subCurrentValue(sub, linkCtx)
  const deadline = deadlineInfo(sub)
  // 打卡联动（可多选）：取所有选中项目的名称
  const linkedNames =
    sub.source === 'task'
      ? (sub.taskIds ?? (sub.taskId ? [sub.taskId] : []))
          .map((id) => tasks.find((t) => t.id === id)?.name)
          .filter((x): x is string => !!x)
      : []
  const linkLabel =
    sub.source === 'saving'
      ? '联动储蓄'
      : sub.source === 'task' && linkedNames.length > 0
        ? `联动 ${
            linkedNames.length <= 2 ? linkedNames.join('、') : `${linkedNames[0]} 等${linkedNames.length}项`
          }`
        : null
  const clamped = Math.min(100, Math.max(0, pct))
  // 名称一行放不下时，行尾出现一个箭头，点按展开查看全部文字（再点收起）
  const [expanded, setExpanded] = useState(false)
  const [truncated, setTruncated] = useState(false)
  const nameRef = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    // 只在收起状态测量：展开时名称换行，scrollWidth 不再反映截断
    if (expanded) return
    const el = nameRef.current
    if (el) setTruncated(el.scrollWidth > el.clientWidth + 1)
  }, [sub.name, expanded])
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`编辑${sub.name}，进度 ${clamped}%`}
      onClick={onEdit}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onEdit()
        }
      }}
      className="cursor-pointer py-3"
    >
      {/* 名称 + 展开箭头（仅截断时出现）+ 百分比 */}
      <div className="flex items-center justify-between gap-2">
        <p
          ref={nameRef}
          className={`min-w-0 flex-1 text-[16px] font-semibold leading-snug text-[hsl(var(--ink))] ${
            expanded ? 'break-words' : 'truncate'
          }`}
        >
          {sub.name}
        </p>
        {truncated && (
          <button
            type="button"
            aria-label={expanded ? `收起${sub.name}的全文` : `展开查看${sub.name}的全部文字`}
            aria-expanded={expanded}
            onClick={(e) => {
              e.stopPropagation()
              navigator.vibrate?.(4)
              setExpanded((v) => !v)
            }}
            // 阻止冒泡到卡片的 Enter/空格 处理（那会打开编辑面板）
            onKeyDown={(e) => e.stopPropagation()}
            className={`ios-press-sm flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-[hsl(var(--ink-faint))] ${
              expanded ? 'self-start' : ''
            }`}
          >
            <motion.span
              animate={{ rotate: expanded ? 180 : 0 }}
              transition={{ duration: 0.2 }}
              className="flex"
            >
              <ChevronDown className="h-4 w-4" aria-hidden />
            </motion.span>
          </button>
        )}
        <span
          className={`font-num shrink-0 text-[15px] font-bold ${expanded ? 'self-start pt-[3px]' : ''}`}
          style={{ color: clamped > 0 ? color : 'hsl(var(--ink-faint))' }}
        >
          {clamped}%
        </span>
      </div>
      {/* 进度条 */}
      <div
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${sub.name} 进度`}
        className="mt-2 h-1.5 overflow-hidden rounded-full"
        style={{ backgroundColor: `${color}26` }}
      >
        <div
          className="h-full rounded-full transition-[width] duration-300"
          style={{ width: `${clamped}%`, backgroundColor: color }}
        />
      </div>
      {/* 数值 + 元信息（纯文本一行，不用胶囊） */}
      <div className="mt-1.5 flex items-center gap-2 text-[12px] font-medium">
        <span className="font-num shrink-0 text-[hsl(var(--ink-soft))]">
          {fmtNum(current)}/{fmtNum(sub.target)}
        </span>
        {(linkLabel || deadline || (sub.points ?? 0) > 0) && (
          <span className="min-w-0 flex-1 truncate text-right">
            {[
              linkLabel && <span key="l" className="text-[hsl(var(--ink-faint))]">{linkLabel}</span>,
              deadline && (
                <span
                  key="d"
                  className={
                    deadline.tone === 'over'
                      ? 'text-[hsl(var(--red))]'
                      : deadline.tone === 'soon'
                        ? 'text-[hsl(var(--orange))]'
                        : 'text-[hsl(var(--ink-faint))]'
                  }
                >
                  {deadline.text}
                </span>
              ),
              (sub.points ?? 0) > 0 &&
                (sub.awardedAt != null ? (
                  <span key="r" className="font-semibold text-[hsl(var(--green))]">
                    已奖 +{sub.points}
                  </span>
                ) : (
                  <span key="r" className="text-[hsl(var(--ink-faint))]">
                    奖 {sub.points} 分
                  </span>
                )),
            ]
              .filter(Boolean)
              .map((el, i, arr) => (
                <span key={i}>
                  {el}
                  {i < arr.length - 1 && <span className="text-[hsl(var(--ink-faint)/0.6)]"> · </span>}
                </span>
              ))}
          </span>
        )}
      </div>
    </div>
  )
}

/* ---------- 一级板块编辑面板：图标 + 名称 + 主题色，删除收在底部 ---------- */

function DomainEditSheet({
  domain,
  onUpdate,
  onRemove,
  onClose,
  canMoveUp,
  canMoveDown,
  onMove,
}: {
  domain: GoalDomain | undefined
  onUpdate: (id: string, patch: Partial<Pick<GoalDomain, 'name' | 'icon' | 'color'>>) => void
  onRemove: (id: string) => void
  onClose: () => void
  canMoveUp: boolean
  canMoveDown: boolean
  onMove: (dir: -1 | 1) => void
}) {
  return (
    <EditSheet
      open={!!domain}
      onClose={onClose}
      title="编辑板块"
      onDelete={domain ? () => onRemove(domain.id) : undefined}
      deleteLabel="删除板块"
      deleteConfirmTitle={`删除“${domain?.name ?? ''}”？其中的子目标会一起删除。`}
    >
      {domain && (
        <div className="flex flex-col gap-3">
          <DomainEditForm domain={domain} onUpdate={onUpdate} />
          <MoveRow canMoveUp={canMoveUp} canMoveDown={canMoveDown} onMove={onMove} />
        </div>
      )}
    </EditSheet>
  )
}

function DomainEditForm({
  domain,
  onUpdate,
}: {
  domain: GoalDomain
  onUpdate: (id: string, patch: Partial<Pick<GoalDomain, 'name' | 'icon' | 'color'>>) => void
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2.5">
        <IconInput
          value={domainIconToEmoji(domain.icon)}
          onChange={(v) => onUpdate(domain.id, { icon: v })}
          ariaLabel="板块图标，可输入任意表情"
        />
        <input
          value={domain.name}
          maxLength={12}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => onUpdate(domain.id, { name: e.target.value })}
          aria-label="板块名称"
          className="min-w-0 flex-1 rounded-lg bg-[hsl(var(--fill))] px-2.5 py-2.5 text-[16px] font-medium text-[hsl(var(--ink))] outline-none"
        />
      </div>
      {/* 主题色选择 */}
      <div className="flex items-center gap-2 px-0.5" role="group" aria-label="板块主题色">
        <span className="text-[13px] font-medium text-[hsl(var(--ink-soft))]">颜色</span>
        <div className="flex flex-1 items-center justify-between">
          {DOMAIN_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                navigator.vibrate?.(4)
                onUpdate(domain.id, { color: c })
              }}
              aria-label={`选择颜色 ${c}`}
              aria-pressed={domain.color === c}
              className="ios-press-sm flex h-7 w-7 cursor-pointer items-center justify-center rounded-full"
              style={{ backgroundColor: c }}
            >
              {domain.color === c && (
                <Check className="h-3.5 w-3.5" style={{ color: '#1B1A1E' }} strokeWidth={3.5} aria-hidden />
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ---------- 二级板块编辑面板：加高面板 + 草稿式编辑（点「完成」才提交，关闭即放弃） ---------- */

function SubEditSheet({
  sub,
  tasks,
  onUpdate,
  onRemove,
  onClose,
  canMoveUp,
  canMoveDown,
  onMove,
}: {
  sub: GoalSub | undefined
  tasks: Task[]
  onUpdate: (patch: Partial<Omit<GoalSub, 'id'>>) => void
  onRemove: () => void
  onClose: () => void
  canMoveUp: boolean
  canMoveDown: boolean
  onMove: (dir: -1 | 1) => void
}) {
  // 表单把「提交草稿」注册到这里，由面板的「完成」按钮统一触发
  const saveRef = useRef<(() => void) | null>(null)
  return (
    <EditSheet
      open={!!sub}
      onClose={onClose}
      onDone={() => {
        saveRef.current?.()
        onClose()
      }}
      tall
      title="编辑子目标"
      onDelete={sub ? onRemove : undefined}
      deleteLabel="删除子目标"
      deleteConfirmTitle={`删除“${sub?.name ?? ''}”？`}
    >
      {/* key 保证切换子目标时草稿重置；位置调整即时生效，不进草稿 */}
      {sub && (
        <div className="flex flex-col gap-4">
          <SubEditForm key={sub.id} sub={sub} tasks={tasks} saveRef={saveRef} onUpdate={onUpdate} />
          <MoveRow canMoveUp={canMoveUp} canMoveDown={canMoveDown} onMove={onMove} />
        </div>
      )}
    </EditSheet>
  )
}

/** 带 −/+ 步进器的数字字段：草稿在本地，仅把合法数值回传给父级 */
function NumField({
  label,
  value,
  onChange,
  min = 0,
  max,
  ariaLabel,
}: {
  label: string
  value: number
  onChange: (n: number) => void
  min?: number
  max?: number
  ariaLabel: string
}) {
  const [draft, setDraft] = useState(String(value))
  const clampNum = (n: number) =>
    Math.min(max ?? Number.MAX_SAFE_INTEGER, Math.max(min, Math.round(n)))
  const commit = (n: number) => {
    const v = clampNum(n)
    onChange(v)
    setDraft(String(v))
  }
  const stepBtn =
    'ios-press-sm flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white text-[hsl(var(--ink))] shadow-[0_1px_2px_hsl(var(--ink)/0.08)]'
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
      <span className="pl-1 text-[13px] font-medium text-[hsl(var(--ink-soft))]">{label}</span>
      <div className="flex items-center gap-1 rounded-2xl bg-[hsl(var(--fill))] p-1.5">
        <button
          type="button"
          onClick={() => commit(value - 1)}
          aria-label={`${label}减一`}
          className={stepBtn}
        >
          <Minus className="h-4 w-4" aria-hidden />
        </button>
        <input
          type="text"
          inputMode="numeric"
          value={draft}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => {
            setDraft(e.target.value)
            const n = parseInt(e.target.value, 10)
            if (e.target.value.trim() !== '' && !Number.isNaN(n)) onChange(clampNum(n))
          }}
          onBlur={() => {
            const n = parseInt(draft, 10)
            if (draft.trim() === '' || Number.isNaN(n)) setDraft(String(value))
            else commit(n)
          }}
          aria-label={ariaLabel}
          className="font-num w-full min-w-0 bg-transparent text-center text-[17px] font-bold text-[hsl(var(--ink))] outline-none"
        />
        <button
          type="button"
          onClick={() => commit(value + 1)}
          aria-label={`${label}加一`}
          className={stepBtn}
        >
          <Plus className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </div>
  )
}

function SubEditForm({
  sub,
  tasks,
  saveRef,
  onUpdate,
}: {
  sub: GoalSub
  tasks: Task[]
  saveRef: React.MutableRefObject<(() => void) | null>
  onUpdate: (patch: Partial<Omit<GoalSub, 'id'>>) => void
}) {
  // 全部为本地草稿：编辑过程中不写回数据，点「完成」才一次性提交
  const [name, setName] = useState(sub.name)
  const [source, setSource] = useState<GoalSubSource>(sub.source ?? 'manual')
  // 打卡联动多选：旧数据 taskId 单选迁移为单元素数组
  const [taskIds, setTaskIds] = useState<string[]>(
    sub.taskIds ?? (sub.taskId ? [sub.taskId] : []),
  )
  const [current, setCurrent] = useState(sub.current)
  const [target, setTarget] = useState(sub.target)
  const [startDate, setStartDate] = useState(sub.startDate ?? '')
  const [endDate, setEndDate] = useState(sub.endDate ?? '')
  const [points, setPoints] = useState(sub.points ?? 0)

  saveRef.current = () => {
    onUpdate({
      name: name.trim() || sub.name,
      source,
      taskIds: source === 'task' ? taskIds : undefined,
      taskId: source === 'task' ? taskIds[0] : undefined,
      // 联动来源的 current 由数据自动计算，保留原值兜底
      current: source === 'manual' ? Math.max(0, current) : sub.current,
      target: Math.max(1, target),
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      points: clampGoalPoints(points),
    })
  }

  const labelCls = 'pl-1 text-[13px] font-medium text-[hsl(var(--ink-soft))]'
  return (
    <div className="flex flex-col gap-4 pb-1">
      {/* 名称 */}
      <div className="flex flex-col gap-1.5">
        <span className={labelCls}>名称</span>
        <input
          value={name}
          maxLength={20}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => setName(e.target.value)}
          aria-label="子目标名称"
          placeholder="给这个目标起个名字"
          className="rounded-2xl bg-[hsl(var(--fill))] px-4 py-3 text-[16px] font-medium text-[hsl(var(--ink))] outline-none placeholder:text-[hsl(var(--ink-faint))]"
        />
      </div>

      {/* 进度来源：手动填写 / 打卡联动 / 储蓄联动 */}
      <div className="flex flex-col gap-1.5">
        <span className={labelCls}>进度来源</span>
        <SegmentedControl
          value={source}
          onChange={(v) => setSource(v as GoalSubSource)}
          options={[
            { value: 'manual', label: '手动' },
            { value: 'task', label: '打卡' },
            { value: 'saving', label: '储蓄' },
          ]}
          ariaLabel="进度来源"
        />
        {source === 'task' &&
          (tasks.length > 0 ? (
            <div
              className="mt-1 flex flex-wrap gap-1.5"
              role="group"
              aria-label="选择联动的打卡项目，可多选"
              aria-multiselectable="true"
            >
              {tasks.map((t) => {
                const on = taskIds.includes(t.id)
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() =>
                      setTaskIds((ids) =>
                        on ? ids.filter((x) => x !== t.id) : [...ids, t.id],
                      )
                    }
                    aria-pressed={on}
                    className={`ios-press-sm cursor-pointer rounded-full px-3 py-1.5 text-[14px] font-medium ${
                      on
                        ? 'bg-[hsl(var(--btn))] text-[hsl(var(--on-btn))]'
                        : 'bg-[hsl(var(--fill))] text-[hsl(var(--ink-soft))]'
                    }`}
                  >
                    {t.name}
                  </button>
                )
              })}
            </div>
          ) : (
            <p className="px-1 text-[13px] text-[hsl(var(--ink-faint))]">
              还没有打卡项目，先去「打卡」页添加一个吧
            </p>
          ))}
        {source === 'task' && (
          <p className="px-1 text-[12px] text-[hsl(var(--ink-faint))]">
            可多选；进度 = 所选项目的累计打卡次数合计，自动统计
          </p>
        )}
        {source === 'saving' && (
          <p className="px-1 text-[12px] text-[hsl(var(--ink-faint))]">
            进度 = 财产页储蓄总额（元），自动统计
          </p>
        )}
      </div>

      {/* 当前 / 目标：带步进器，方便微调 */}
      <div className="flex gap-2.5">
        {source === 'manual' && (
          <NumField label="当前" value={current} onChange={setCurrent} min={0} ariaLabel="当前进度数值" />
        )}
        <NumField label="目标" value={target} onChange={setTarget} min={1} ariaLabel="目标数值" />
      </div>

      {/* 时间段（可选） */}
      <div className="flex flex-col gap-1.5">
        <span className={labelCls}>时间段（可不填）</span>
        <div className="flex gap-2.5">
          <label className="flex min-w-0 flex-1 items-center gap-1.5 rounded-2xl bg-[hsl(var(--fill))] px-3 py-3">
            <span className="shrink-0 text-[13px] font-medium text-[hsl(var(--ink-soft))]">
              开始
            </span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              aria-label="开始日期"
              className="w-full min-w-0 bg-transparent text-[16px] text-[hsl(var(--ink))] outline-none"
            />
          </label>
          <label className="flex min-w-0 flex-1 items-center gap-1.5 rounded-2xl bg-[hsl(var(--fill))] px-3 py-3">
            <span className="shrink-0 text-[13px] font-medium text-[hsl(var(--ink-soft))]">
              结束
            </span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              aria-label="结束日期"
              className="w-full min-w-0 bg-transparent text-[16px] text-[hsl(var(--ink))] outline-none"
            />
          </label>
        </div>
      </div>

      {/* 达成奖励：进度 100% 时自动发放积分 */}
      <NumField
        label="达成奖励（分）"
        value={points}
        onChange={setPoints}
        min={0}
        max={MAX_GOAL_POINTS}
        ariaLabel={`达成奖励积分，0 到 ${MAX_GOAL_POINTS} 分`}
      />
      <p className="px-1 text-[12px] text-[hsl(var(--ink-faint))]">
        进度达到 100% 时自动发放，可设 0–{MAX_GOAL_POINTS} 分，0 表示不奖励
      </p>
    </div>
  )
}
