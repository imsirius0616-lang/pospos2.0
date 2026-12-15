import { useCallback, useEffect, useRef, useState } from 'react'

export type TaskRepeat = 'daily' | 'weekly' | 'range' | 'today'

export interface Task {
  id: string
  name: string
  icon: string
  points: number
  /** 重复频率：每天 / 每周几（可多选）/ 指定日期区间内每天打卡 / 仅今天 */
  repeat: TaskRepeat
  /** repeat 为 weekly 时的星期列表：0=周日 … 6=周六，可多选 */
  weekdays?: number[]
  /** repeat 为 range 时的开始日期，yyyy-MM-dd（缺省表示不限） */
  startDate?: string
  /** repeat 为 range 时的结束日期，yyyy-MM-dd（缺省表示不限） */
  endDate?: string
  /** repeat 为 today 时的目标日期，yyyy-MM-dd：只在这一天需要打卡，过后不再出现 */
  onlyDate?: string
}

/** 每周愿景：长按确认，达成后一直保持（不自动重置），完成时炸烟花 */
export interface WeeklyVision {
  id: string
  name: string
  icon: string
  points: number
  createdAt: number
  /** 达成时间戳；缺省表示未达成 */
  doneAt?: number
  /** 手动标记「未达成」的时间戳：当场扣分；与达成一样跨周保持，结算时视为已扣过、不再重复扣 */
  failedAt?: number
  /** 截止周几完成（0=周日 … 6=周六，与 Date.getDay() 一致）；缺省为周日（即整周） */
  dueWeekday?: number
}

export interface Wish {
  id: string
  name: string
  icon: string
  cost: number
  /** 自定义背景图（压缩后的 data URL） */
  image?: string
  /** 背景图取景位置，0–100 的百分比焦点（对应 object-position） */
  imagePos?: { x: number; y: number }
  /** 愿望达成（点击蜡烛兑换后置为 true）：卡片显示橙色并沉底 */
  achieved?: boolean
  /** 心愿的实际价格（可选，元）：显示在卡片上，并计入积分预算的总价 */
  price?: number
  /** 希望达成的目标日期（可选，yyyy-MM-dd） */
  targetDate?: string
}

export interface RedeemRecord {
  id: string
  /** 来源心愿 id（心愿删除后记录仍保留） */
  wishId?: string
  name: string
  icon?: string
  cost: number
  date: string
}

/** 积分流水：每次加/扣分记录一条，点开「积分余额」查看明细 */
export interface PointLog {
  id: string
  /** 时间戳 */
  at: number
  /** 变动积分：正为加分、负为扣分 */
  delta: number
  /** 变动后的余额 */
  balance: number
  /** 事由，如「打卡 · 早起」「漏打卡扣除」 */
  label: string
  /** 分类：明细页图标与颜色 */
  kind: 'checkin' | 'vision' | 'redeem' | 'penalty' | 'goal' | 'diary'
}

/** 流水条数上限：超出丢弃最旧的 */
const MAX_POINT_LOGS = 300

function appendPointLog(
  logs: PointLog[] | undefined,
  balance: number,
  delta: number,
  kind: PointLog['kind'],
  label: string,
): PointLog[] {
  const entry: PointLog = {
    id: `pl${Date.now()}${Math.random().toString(36).slice(2, 6)}`,
    at: Date.now(),
    delta,
    balance,
    label,
    kind,
  }
  const list = [...(logs ?? []), entry]
  return list.length > MAX_POINT_LOGS ? list.slice(list.length - MAX_POINT_LOGS) : list
}

/** 子目标进度来源：手动填写 / 绑定打卡项目（按累计打卡次数）/ 绑定储蓄（按储蓄总额） */
export type GoalSubSource = 'manual' | 'task' | 'saving'

/** Personal OS 二级目标：数值进度 + 可规定时间段 */
export interface GoalSub {
  id: string
  name: string
  /** 目标数值（1 ~ 不限） */
  target: number
  /** 当前完成数值（0 ~ 不限）；source 非 manual 时由数据联动计算，此值仅作展示兜底 */
  current: number
  /** 规定时间段（可选，yyyy-MM-dd） */
  startDate?: string
  endDate?: string
  /** 进度来源，缺省为 manual */
  source?: GoalSubSource
  /** source 为 task 时绑定的打卡项目 id（多选）；taskId 为兼容旧数据的单选写法，读取时以 taskIds 为准 */
  taskIds?: string[]
  taskId?: string
  /** 达成奖励积分（0–50，0 表示不奖励）：进度到 100% 时一次性发放 */
  points?: number
  /** 奖励发放时间戳；缺省表示未发放 */
  awardedAt?: number
}

/** Personal OS 一级板块：可随意增删，进度 = 二级板块进度的平均值 */
export const MAX_GOAL_POINTS = 50
export function clampGoalPoints(points: number): number {
  if (Number.isNaN(points)) return 0
  return Math.min(MAX_GOAL_POINTS, Math.max(0, Math.round(points)))
}

export interface GoalDomain {
  id: string
  name: string
  icon: string
  /** 板块主题色：进度条与子目标环绕描边使用，二级板块跟随一级 */
  color: string
  subs: GoalSub[]
}

/** snapshot of one check-in, kept so history survives task edits/deletes */
export interface CheckinEntry {
  id: string
  name: string
  icon: string
  points: number
  /** HH:mm, when the check-in happened (optional for legacy entries) */
  time?: string
  /** 补卡标记：在历史日历中补登的记录 */
  backfilled?: boolean
}

/* ---------- 财产模块 ---------- */

/** 预算看板：每月额度（元）。子预算总和恒等于总预算：已确认看板金额固定，
 * 未确认看板自动均分「总预算 − 已确认合计」的剩余额度 */
export interface BudgetBoard {
  id: string
  name: string
  /** 每月额度（元；0 表示未设置） */
  amount: number
  /** 确认分配：金额固定不变，不参与自动加减 */
  confirmed?: boolean
}

/** 收入 / 支出 / 储蓄记录：金额 + 发生日期，自动汇总全部 / 本月 / 本年 */
export interface MoneyBoard {
  id: string
  name: string
  /** 金额，>= 0 */
  amount: number
  /** 发生日期 yyyy-MM-dd */
  date: string
  /** 分类（支出分类与预算看板按名称打通；可选） */
  category?: string
}

/** 支出 / 收入的预设分类（可在记录里自由输入自定义分类） */
export const EXPENSE_CATEGORIES = ['餐饮', '交通', '购物', '娱乐', '住房', '医疗', '教育', '其他']
export const INCOME_CATEGORIES = ['工资', '兼职', '投资', '红包', '其他']

/** 负债项 */
export interface DebtItem {
  id: string
  name: string
  amount: number
  /** 还款日（可选，yyyy-MM-dd） */
  dueDate?: string
}

/** 日记：日期 + 天气 + 心情 + 文字记录，可置顶 */
export interface DiaryEntry {
  id: string
  /** 日期 yyyy-MM-dd */
  date: string
  /** 天气，可编辑 */
  weather: string
  /** 心情，可编辑 */
  mood: string
  /** 正文 */
  text: string
  /** 配图（压缩后的 dataURL，最多 9 张）；看到好内容随手贴上 */
  images?: string[]
  /** 写日记可获得的积分（1–3） */
  points: number
  /** 是否已计入积分余额：旧数据/空白新日记为 false，避免追溯或空日记刷分 */
  pointsAwarded?: boolean
  /** 置顶 */
  pinned: boolean
  /** 密码锁：上锁后列表只显示一把锁，查看需输入密码 */
  locked?: boolean
  /** 查看密码（仅 locked 时有值） */
  lockPass?: string
  /** 创建时间戳：同日期时按创建时间倒序 */
  createdAt: number
}

/** 财产模块名称：一层级各模块的文字可编辑 */
export interface FinanceNames {
  assets: string
  budget: string
  income: string
  expense: string
  saving: string
  debt: string
  category: string
}

export const DEFAULT_FINANCE_NAMES: FinanceNames = {
  assets: '全部资产',
  budget: '预算',
  income: '收入',
  expense: '支出',
  saving: '储蓄',
  debt: '负债',
  category: '分类',
}

/** 支出/预算共用的分类：由财产页「分类」模块统一管理，不能随意自行添加 */
export interface MoneyCategory {
  id: string
  name: string
}

export interface Finances {
  names: FinanceNames
  /** 总预算池（元/月）：子预算之和恒等于它，未确认看板随它变化自动加减 */
  totalBudget: number
  budgets: BudgetBoard[]
  incomes: MoneyBoard[]
  expenses: MoneyBoard[]
  savings: MoneyBoard[]
  debts: DebtItem[]
  categories: MoneyCategory[]
}

export const EMPTY_FINANCES: Finances = {
  names: DEFAULT_FINANCE_NAMES,
  totalBudget: 0,
  budgets: [],
  incomes: [],
  expenses: [],
  savings: [],
  debts: [],
  categories: EXPENSE_CATEGORIES.map((name, i) => ({ id: `cat${i}`, name })),
}

const MONEY_DATE_RE = /^\d{4}-\d{2}-\d{2}$/

/** 收入/支出/储蓄记录的统一补丁逻辑：名称截断、金额取整到分、日期校验格式、分类截断 */
function applyMoneyPatch(b: MoneyBoard, patch: Partial<Omit<MoneyBoard, 'id'>>): MoneyBoard {
  return {
    ...b,
    ...(patch.name !== undefined ? { name: patch.name.slice(0, 12) } : {}),
    ...(patch.amount !== undefined
      ? { amount: Math.max(0, Math.round(patch.amount * 100) / 100 || 0) }
      : {}),
    ...(patch.date !== undefined && MONEY_DATE_RE.test(patch.date) ? { date: patch.date } : {}),
    ...(patch.category !== undefined
      ? { category: patch.category.trim().slice(0, 8) || undefined }
      : {}),
  }
}

export type ThemeMode = 'light'

/** 可按导航分区清除的内容区 */
export type ResetSection = 'tasks' | 'os' | 'assets' | 'diary' | 'wishes'

/** 积分显示：四舍五入到 1 位小数并去掉浮点尾差（2.5 显示「2.5」，3 显示「3」） */
export function fmtPts(n: number): string {
  return Math.round(n).toLocaleString('zh-CN')
}

/** 积分统计口径（心愿页余额卡与积分明细共用，保证各处数字一致）：
 *  同一事项的加减先对冲再统计（打卡后取消、写日记后删除/调分等），兑换心愿永不抵消。
 *  恒等式：余额 = 获得 − 扣除 − 心愿消费 */
export function pointStats(logs: PointLog[]): { earned: number; spent: number; consumed: number } {
  const byItem = new Map<string, number>()
  let consumed = 0
  for (const l of logs) {
    if (l.kind === 'redeem') {
      if (l.delta < 0) consumed += -l.delta
      continue
    }
    // 事项键：去掉动作前缀（打卡/取消打卡/补卡…），按 类型+事项 归组；日记类统一归为一项
    const item = l.label.includes(' · ') ? l.label.split(' · ').slice(1).join(' · ') : l.kind
    const key = `${l.kind}:${item}`
    byItem.set(key, (byItem.get(key) ?? 0) + l.delta)
  }
  let earned = 0
  let spent = 0
  for (const net of byItem.values()) {
    if (net > 0) earned += net
    else if (net < 0) spent += -net
  }
  return { earned, spent, consumed }
}

/** 当日积分统计：pointStats 的今天过滤版 */
export function todayPointStats(logs: PointLog[], now = new Date()) {
  return pointStats(
    logs.filter((l) => {
      const d = new Date(l.at)
      return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate()
    }),
  )
}

/** OS 某一年的数据：愿景 / 反愿景 / 目标板块 */
export interface OsYearData {
  vision: string
  antiVision: string
  domains: GoalDomain[]
}

export interface PersistedState {
  title: string
  points: number
  tasks: Task[]
  wishes: Wish[]
  checkins: Record<string, CheckinEntry[]> // 'yyyy-MM-dd' -> snapshots
  /** 每周愿景列表（达成状态在愿景的 doneAt 上） */
  visions: WeeklyVision[]
  redeems: RedeemRecord[]
  /** 界面主题：亮色 / 暗色（iOS 健康 App 风格） */
  theme: ThemeMode
  /** Personal OS：当前所选年份的愿景 / 反愿景 / 目标板块（每年独立，互不影响） */
  vision: string
  antiVision: string
  domains: GoalDomain[]
  /** OS 页当前查看/编辑的年份 */
  osYear: number
  /** 非当前年份的 OS 数据存档：'yyyy' → 该年数据；切年时与当前数据互换 */
  osArchive: Record<string, OsYearData>
  /** 财产：全部资产 / 预算 / 收入 / 支出 / 储蓄 / 负债 */
  finances: Finances
  /** 日记列表 */
  diaries: DiaryEntry[]
  /** 隐藏金额：财产与积分数字显示为 ¥＊＊＊ */
  hideAmounts: boolean
  /** 漏打卡扣分已结算到的日期（含，yyyy-MM-dd）；缺省表示从未结算（历史不追溯） */
  settledThrough?: string
  /** 愿景扣分已结算到的周一（yyyy-MM-dd）：该周一之前结束的周都已结算；缺省表示从未结算 */
  visionSettledThrough?: string
  /** 积分流水（加/扣分记录，新条目在末尾） */
  pointLogs: PointLog[]
  /** 心愿页积分预算右侧联动的预算项目 id（财产页预算看板）；缺省表示未联动 */
  linkedBudgetId?: string
}

const STORAGE_KEY = 'daily-checkin-v1'

export const MAX_TASK_POINTS = 5
export function clampTaskPoints(points: number): number {
  if (Number.isNaN(points)) return 1
  return Math.min(MAX_TASK_POINTS, Math.max(1, Math.round(points)))
}

/** 每周愿景积分上限更高：它们是更重要的事 */
export const MAX_VISION_POINTS = 10
export function clampVisionPoints(points: number): number {
  if (Number.isNaN(points)) return 1
  return Math.min(MAX_VISION_POINTS, Math.max(1, Math.round(points)))
}

/** 日记积分：每篇 1–3 分；空白日记先不计入，写下内容后发放 */
export const MIN_DIARY_POINTS = 1
export const MAX_DIARY_POINTS = 3
export function clampDiaryPoints(points: number): number {
  if (Number.isNaN(points)) return MIN_DIARY_POINTS
  return Math.min(MAX_DIARY_POINTS, Math.max(MIN_DIARY_POINTS, Math.round(points)))
}

export const TASK_ICONS = ['🧴', '🌙', '💧', '🏃‍♀️', '⚖️', '🍅', '📖', '🧘‍♀️', '🍎', '☀️', '🦷', '💤', '🎧', '✍️', '🥗', '🚶‍♀️']
export const WISH_ICONS = ['🎬', '💐', '🧋', '💄', '🎮', '🧸', '🍰', '✈️', '📚', '🎁', '👟', '🕯️']
export const VISION_ICONS = ['🌟', '🎯', '💪', '🌱', '🧗', '🎨', '📚', '🧘', '🏃', '🎵', '✍️', '🌍']

export function todayKey(d = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** 累计获得积分：由现存数据实时计算——打卡记录只统计仍在列表里的打卡项目，
 *  愿景只统计仍存在且已达成的；项目/愿景被删除后其积分不再计入 */
export function calcTotalEarned(
  checkins: Record<string, CheckinEntry[]>,
  tasks: Task[],
  visions: WeeklyVision[],
): number {
  const taskIds = new Set(tasks.map((t) => t.id))
  let n = 0
  for (const entries of Object.values(checkins)) {
    for (const e of entries) if (taskIds.has(e.id)) n += e.points
  }
  for (const v of visions) if (v.doneAt != null) n += v.points
  return n
}

/** 漏打卡扣分结算结果 */
export interface SettleResult {
  state: PersistedState
  /** 本次扣除的总积分 */
  deducted: number
  /** 漏打卡的项目次数（跨天累计） */
  missed: number
}

/** 漏打卡扣分结算：对 (settledThrough, 昨天] 的每一天，检查当天应打卡但未打的现存项目，
 *  按其设定积分从余额扣除（最低扣到 0）。幂等：同一天只结算一次。
 *  首次运行不追溯历史——把昨天直接标记为已结算，从之后的「昨天」起才真正扣分。 */
export function settleMissedDays(s: PersistedState): SettleResult {
  const yesterday = todayKey(new Date(Date.now() - 86_400_000))
  const from = s.settledThrough
  if (!from) {
    return { state: { ...s, settledThrough: yesterday }, deducted: 0, missed: 0 }
  }
  if (from >= yesterday) return { state: s, deducted: 0, missed: 0 }

  let deducted = 0
  let missed = 0
  let cursor = from
  while (cursor < yesterday) {
    const [y, m, d] = cursor.split('-').map((v) => parseInt(v, 10))
    const next = new Date(y, m - 1, d + 1, 12)
    const key = todayKey(next)
    const doneIds = new Set((s.checkins[key] ?? []).map((e) => e.id))
    for (const t of s.tasks) {
      if (isTaskDueOn(t, next) && !doneIds.has(t.id)) {
        deducted += t.points
        missed += 1
      }
    }
    cursor = key
  }
  const newPoints = Math.max(0, s.points - deducted)
  return {
    state: {
      ...s,
      points: newPoints,
      settledThrough: yesterday,
      pointLogs:
        deducted > 0
          ? appendPointLog(s.pointLogs, newPoints, -deducted, 'penalty', `漏打卡扣除（${missed} 项）`)
          : (s.pointLogs ?? []),
    },
    deducted,
    missed,
  }
}

/** 每周愿景按各自「截止周几」逐日结算：对 (visionSettledThrough, 昨天] 之间的每一天，
 *  截止日正好是当天、且当天所在周开始前已存在、且截止日结束前未达成的愿景，
 *  按其积分从余额扣除（最低扣到 0）。缺省截止日为周日（整周），此时与旧的
 *  周一统一结算等价：周日截止的愿景在周一时被结算。幂等：同一天只结算一次。
 *  首次运行不追溯历史，从次日起才开始真正扣分。 */
export function settleVisionsWeekly(s: PersistedState): SettleResult {
  const today = todayKey()
  const now = new Date()
  const end = todayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))
  const from = s.visionSettledThrough
  if (!from) {
    return { state: { ...s, visionSettledThrough: today }, deducted: 0, missed: 0 }
  }
  if (from >= end) return { state: s, deducted: 0, missed: 0 }

  let deducted = 0
  let missed = 0
  const [y, m, d] = from.split('-').map((v) => parseInt(v, 10))
  let cur = new Date(y, m - 1, d + 1)
  while (todayKey(cur) <= end) {
    const dow = cur.getDay()
    // 当天所在周的周一 00:00：愿景需在该周开始前已存在（周内新建的，当周不扣）
    const weekStart = new Date(
      cur.getFullYear(),
      cur.getMonth(),
      cur.getDate() - ((dow + 6) % 7),
    ).getTime()
    const dayEnd = new Date(
      cur.getFullYear(),
      cur.getMonth(),
      cur.getDate(),
      23,
      59,
      59,
      999,
    ).getTime()
    for (const v of s.visions) {
      if ((v.dueWeekday ?? 0) !== dow) continue
      if (v.createdAt >= weekStart) continue
      if (v.doneAt != null && v.doneAt <= dayEnd) continue
      // 手动标记「未达成」的愿景当场已扣过，结算跳过不重复扣
      if (v.failedAt != null && v.failedAt <= dayEnd) continue
      deducted += v.points
      missed += 1
    }
    cur = new Date(cur.getFullYear(), cur.getMonth(), cur.getDate() + 1)
  }
  const newPoints = Math.max(0, s.points - deducted)
  return {
    state: {
      ...s,
      points: newPoints,
      visionSettledThrough: end,
      pointLogs:
        deducted > 0
          ? appendPointLog(s.pointLogs, newPoints, -deducted, 'penalty', `愿景未达成扣除（${missed} 个）`)
          : (s.pointLogs ?? []),
    },
    deducted,
    missed,
  }
}

/** 任务在某个日期是否应该出现在打卡列表里：每天 / 每周几 / 落在指定日期区间内 */
export function isTaskDueOn(task: Task, d = new Date()): boolean {
  if (task.repeat === 'today') return task.onlyDate !== undefined && todayKey(d) === task.onlyDate
  if (task.repeat === 'weekly') return (task.weekdays ?? []).includes(d.getDay())
  if (task.repeat === 'range') {
    const key = todayKey(d)
    if (task.startDate && key < task.startDate) return false
    if (task.endDate && key > task.endDate) return false
    return true
  }
  return true
}

/** 一级板块图标（lucide 名称，与全局线条图标风格统一） */
export const DOMAIN_ICONS = [
  'heart-pulse',
  'briefcase',
  'coins',
  'book-open',
  'users',
  'palmtree',
  'target',
  'sparkles',
  'home',
  'heart',
  'palette',
  'globe',
]

/** 旧版 emoji 图标 → lucide 名称 迁移映射 */
const EMOJI_TO_DOMAIN_ICON: Record<string, string> = {
  '💚': 'heart-pulse',
  '💼': 'briefcase',
  '💰': 'coins',
  '📚': 'book-open',
  '🤝': 'users',
  '🌴': 'palmtree',
  '🎯': 'target',
  '✨': 'sparkles',
  '🏠': 'home',
  '❤️': 'heart',
  '🎨': 'palette',
  '🌍': 'globe',
}

/** 板块图标归一化：任意非空字符串（lucide 名称或自定义表情）原样保留，空值按序号兜底 */
function normalizeDomainIcon(icon: unknown, index: number): string {
  if (typeof icon === 'string' && icon.trim()) return icon.trim()
  return DOMAIN_ICONS[index % DOMAIN_ICONS.length]
}

/** lucide 名称 → 对应表情（编辑图标时预填用）；自定义表情原样返回 */
const DOMAIN_ICON_TO_EMOJI: Record<string, string> = Object.fromEntries(
  Object.entries(EMOJI_TO_DOMAIN_ICON).map(([emoji, key]) => [key, emoji]),
)
export function domainIconToEmoji(icon: string): string {
  return DOMAIN_ICON_TO_EMOJI[icon] ?? icon
}

/** 一级板块主题色循环表：新建板块按数量取色（参考图高饱和彩色卡色系） */
export const DOMAIN_COLORS = [
  '#F2594B', // 珊瑚红
  '#4E83E0', // 蓝
  '#62BE7B', // 草绿
  '#B494E8', // 薰衣草紫
  '#FF8A3C', // 橙
  '#E0A800', // 暖黄加深
  '#E86AA0', // 粉
  '#3E3E46', // 石墨
]

/** 财务分类专用调色板：12 个互不相同的浅色，分类记录整条染色后深色文字仍清晰。
 *  前 7 色与旧版顺序一致，老数据视觉不跳变；超出 12 个分类才取模复用 */
export const MONEY_CAT_COLORS = [
  '#F2594B', // 珊瑚红
  '#4E83E0', // 蓝
  '#62BE7B', // 草绿
  '#B494E8', // 薰衣草紫
  '#FF8A3C', // 橙
  '#E0A800', // 暖黄
  '#E86AA0', // 粉
  '#98A2B3', // 石灰蓝
  '#4FC3AE', // 浅青
  '#9D8BF0', // 浅紫罗兰
  '#A9C95A', // 浅橄榄
  '#56C7E0', // 天青
]

/** 分类取色：按分类在列表中的位次取色（稳定、互不重复）；列表外的历史分类名按名称散列，保证同一名字永远同色 */
export function moneyCategoryColor(cat: string, catOrder: string[]): string {
  const i = catOrder.indexOf(cat)
  if (i >= 0) return MONEY_CAT_COLORS[i % MONEY_CAT_COLORS.length]
  let h = 0
  for (const ch of cat) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return MONEY_CAT_COLORS[h % MONEY_CAT_COLORS.length]
}

/** 二级目标进度百分比（0-100） */
export function subProgress(sub: GoalSub): number {
  if (sub.target <= 0) return 0
  return Math.min(100, Math.round((sub.current / sub.target) * 100))
}

/** 一级板块进度 = 二级板块进度的平均值 */
export function domainProgress(domain: GoalDomain): number {
  if (domain.subs.length === 0) return 0
  const sum = domain.subs.reduce((n, s) => n + subProgress(s), 0)
  return Math.round(sum / domain.subs.length)
}

/** 目标板块列表清洗：当前年份与年度存档共用 */
function sanitizeDomains(list: unknown): GoalDomain[] {
  return (Array.isArray(list) ? list : []).map((d: Partial<GoalDomain>, i: number) => ({
    id: d?.id ?? `d${Date.now()}`,
    name: (d?.name ?? '新板块').slice(0, 12),
    icon: normalizeDomainIcon(d?.icon, i),
    color:
      typeof d?.color === 'string' && d.color
        ? d.color
        : DOMAIN_COLORS[i % DOMAIN_COLORS.length],
    subs: (Array.isArray(d?.subs) ? d.subs : []).map(sanitizeSub),
  }))
}

function sanitizeSub(s: Partial<GoalSub>): GoalSub {
  const source: GoalSubSource =
    s.source === 'task' || s.source === 'saving' ? s.source : 'manual'
  return {
    id: s.id ?? `s${Date.now()}`,
    name: (s.name ?? '新目标').slice(0, 20),
    target: Math.max(1, Math.round(s.target ?? 100)),
    current: Math.max(0, Math.round(s.current ?? 0)),
    startDate: s.startDate || undefined,
    endDate: s.endDate || undefined,
    source,
    // 打卡联动多选：优先读 taskIds，旧数据的 taskId 单选迁移为单元素数组；taskId 同步为第一项兜底
    ...(() => {
      const ids = (
        Array.isArray(s.taskIds) ? s.taskIds.filter((x): x is string => typeof x === 'string' && !!x) : s.taskId ? [s.taskId] : []
      )
      return {
        taskIds: source === 'task' && ids.length > 0 ? ids : undefined,
        taskId: source === 'task' && ids.length > 0 ? ids[0] : undefined,
      }
    })(),
    points: clampGoalPoints(typeof s.points === 'number' ? s.points : 0),
    awardedAt: typeof s.awardedAt === 'number' && Number.isFinite(s.awardedAt) ? s.awardedAt : undefined,
  }
}

const DEFAULT_STATE: PersistedState = {
  title: '每日打卡',
  points: 0,
  tasks: [],
  wishes: [],
  checkins: {},
  visions: [],
  redeems: [],
  theme: 'light',
  vision: '',
  antiVision: '',
  domains: [],
  osYear: new Date().getFullYear(),
  osArchive: {},
  finances: EMPTY_FINANCES,
  diaries: [],
  hideAmounts: false,
  pointLogs: [],
}

/** 把（可能来自旧版本的）部分状态迁移成完整状态，供本地缓存与云端快照共用 */
export function migrateState(parsed: Partial<PersistedState>): PersistedState {
  const merged = { ...DEFAULT_STATE, ...parsed }
  // 主题已下线：只保留亮色，旧存档一律回落为亮色
  merged.theme = 'light'
  // 标题：旧默认值「今天」与空标题统一迁移为「每日打卡」，最长 12 字
  merged.title =
    typeof merged.title === 'string' && merged.title.trim() && merged.title !== '今天'
      ? merged.title.slice(0, 12)
      : '每日打卡'
  // 旧数据没有 repeat：补成“每天”；旧版 once+date 迁移为日期区间；remindTime 已废弃剔除
  merged.tasks = (merged.tasks ?? []).map((t) => {
    const legacy = t as Task & {
      repeat?: Task['repeat'] | 'once'
      date?: string
      remindTime?: string
    }
    const { remindTime: _t, date: legacyDate, ...rest } = legacy
    const isRange = rest.repeat === 'range' || rest.repeat === 'once'
    const isWeekly = rest.repeat === 'weekly'
    const isToday = rest.repeat === 'today'
    const startDate = rest.startDate ?? (isRange ? legacyDate : undefined)
    const endDate = rest.endDate ?? (isRange ? legacyDate : undefined)
    const weekdays =
      isWeekly && Array.isArray(rest.weekdays)
        ? [...new Set(rest.weekdays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))]
        : undefined
    // 仅今天：日期损坏时回退为今天，保证项目可见可编辑
    const onlyDate =
      isToday && typeof rest.onlyDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rest.onlyDate)
        ? rest.onlyDate
        : isToday
          ? todayKey()
          : undefined
    return {
      ...rest,
      points: clampTaskPoints(rest.points ?? 5),
      repeat: isRange ? ('range' as const) : isWeekly ? ('weekly' as const) : isToday ? ('today' as const) : ('daily' as const),
      weekdays: isWeekly ? weekdays : undefined,
      startDate: isRange ? startDate : undefined,
      endDate: isRange ? (endDate && startDate && endDate < startDate ? startDate : endDate) : undefined,
      onlyDate,
    }
  })
  // migrate legacy checkins (string id arrays) to snapshots
  const checkins: Record<string, CheckinEntry[]> = {}
  for (const [day, entries] of Object.entries(merged.checkins ?? {})) {
    checkins[day] = (entries as unknown as (string | CheckinEntry)[]).map((e) => {
      if (typeof e === 'string') {
        const t = merged.tasks.find((x) => x.id === e)
        return {
          id: e,
          name: t?.name ?? '已删除的习惯',
          icon: t?.icon ?? '✅',
          points: t?.points ?? 0,
        }
      }
      return e
    })
  }
  merged.checkins = checkins
  // 每周愿景：缺省/损坏数据回退为空列表；旧版按周记录（visionDone）迁移为愿景上的 doneAt
  const legacyVisionDone = new Set<string>()
  const rawVisionDone = (parsed as { visionDone?: unknown }).visionDone
  if (rawVisionDone && typeof rawVisionDone === 'object') {
    for (const ids of Object.values(rawVisionDone as Record<string, unknown>)) {
      if (Array.isArray(ids)) for (const x of ids) if (typeof x === 'string') legacyVisionDone.add(x)
    }
  }
  merged.visions = (Array.isArray(merged.visions) ? merged.visions : []).map((v, i) => ({
    id: v?.id ?? `wv${Date.now()}${i}`,
    name: (typeof v?.name === 'string' && v.name.trim() ? v.name : '每周愿景').slice(0, 50),
    icon:
      typeof v?.icon === 'string' && v.icon ? v.icon : VISION_ICONS[i % VISION_ICONS.length],
    points: clampVisionPoints(v?.points ?? 5),
    createdAt:
      typeof v?.createdAt === 'number' && Number.isFinite(v.createdAt) ? v.createdAt : Date.now(),
    doneAt:
      typeof v?.doneAt === 'number' && Number.isFinite(v.doneAt)
        ? v.doneAt
        : legacyVisionDone.has(v?.id ?? '')
          ? Date.now()
          : undefined,
    // 手动未达成标记：非法时间戳丢弃；与达成互斥（达成优先）
    failedAt:
      typeof v?.failedAt === 'number' && Number.isFinite(v.failedAt)
        ? v.failedAt
        : undefined,
    // 截止周几：仅保留合法 0–6，其余视为整周（周日）
    dueWeekday:
      Number.isInteger(v?.dueWeekday) && (v.dueWeekday as number) >= 0 && (v.dueWeekday as number) <= 6
        ? (v.dueWeekday as number)
        : undefined,
  }))
  // Personal OS：愿景 / 反愿景 / 一二级板块
  merged.vision = typeof merged.vision === 'string' ? merged.vision : ''
  merged.antiVision = typeof merged.antiVision === 'string' ? merged.antiVision : ''
  merged.domains = sanitizeDomains(merged.domains)
  // OS 年度：所选年份缺省今年；非当前年份的数据存档逐条校验（旧数据没有即为空档）
  merged.osYear =
    Number.isInteger(parsed.osYear) && (parsed.osYear as number) >= 1900 && (parsed.osYear as number) <= 2200
      ? (parsed.osYear as number)
      : new Date().getFullYear()
  const rawArchive = (parsed as { osArchive?: unknown }).osArchive
  const osArchive: Record<string, OsYearData> = {}
  if (rawArchive && typeof rawArchive === 'object') {
    for (const [y, v] of Object.entries(rawArchive as Record<string, unknown>)) {
      if (!/^\d{4}$/.test(y) || !v || typeof v !== 'object') continue
      const e = v as Partial<OsYearData>
      osArchive[y] = {
        vision: typeof e.vision === 'string' ? e.vision : '',
        antiVision: typeof e.antiVision === 'string' ? e.antiVision : '',
        domains: sanitizeDomains(e.domains),
      }
    }
  }
  merged.osArchive = osArchive
  // 财产：五个子列表全部可空，缺省/损坏数据回退为空框架
  const fin = (parsed.finances ?? {}) as Partial<Finances>
  const money = (v: unknown) => {
    const n = typeof v === 'number' ? v : parseFloat(String(v))
    return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0
  }
  // 模块名称：缺省/空值回退默认名
  const finNames = (fin.names ?? {}) as Partial<FinanceNames>
  const names = { ...DEFAULT_FINANCE_NAMES }
  for (const k of Object.keys(names) as (keyof FinanceNames)[]) {
    const v = finNames[k]
    if (typeof v === 'string' && v.trim()) names[k] = v.trim().slice(0, 12)
  }
  // 发生日期：合法 yyyy-MM-dd 保留，缺省/损坏补今天
  const date = (v: unknown) =>
    typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : todayKey()
  merged.finances = {
    names,
    // 旧版「总预算 × 比例」迁移为手动额度：额度 = 总预算 × 比例；新版直接读 amount
    budgets: (Array.isArray(fin.budgets) ? fin.budgets : []).map((b, i) => {
      const legacy = b as Partial<BudgetBoard> & { ratio?: number }
      const legacyAmount = (money(fin.budgetTotal) * (Number(legacy?.ratio) || 0)) / 100
      return {
        id: legacy?.id ?? `b${Date.now()}${i}`,
        name: (legacy?.name ?? '新预算').slice(0, 12),
        amount: money(legacy?.amount ?? legacyAmount),
        confirmed: legacy?.confirmed === true,
      }
    }),
    // 总预算池：已存的直接用；旧数据没有则取各看板额度合计
    totalBudget: (() => {
      const t = money((fin as { totalBudget?: unknown }).totalBudget)
      if (t > 0) return t
      return (Array.isArray(fin.budgets) ? fin.budgets : []).reduce((s, b) => {
        const legacy = b as Partial<BudgetBoard> & { ratio?: number }
        return s + money(legacy?.amount ?? ((money(fin.budgetTotal) * (Number(legacy?.ratio) || 0)) / 100))
      }, 0)
    })(),
    incomes: (Array.isArray(fin.incomes) ? fin.incomes : []).map((b, i) => ({
      id: b?.id ?? `in${Date.now()}${i}`,
      name: (b?.name ?? '新收入').slice(0, 12),
      amount: money(b?.amount),
      date: date(b?.date),
      category: typeof b?.category === 'string' && b.category.trim() ? b.category.trim().slice(0, 8) : undefined,
    })),
    expenses: (Array.isArray(fin.expenses) ? fin.expenses : []).map((b, i) => ({
      id: b?.id ?? `ex${Date.now()}${i}`,
      name: (b?.name ?? '新支出').slice(0, 12),
      amount: money(b?.amount),
      date: date(b?.date),
      category: typeof b?.category === 'string' && b.category.trim() ? b.category.trim().slice(0, 8) : undefined,
    })),
    // 旧版储蓄目标（target/current）迁移为储蓄记录：金额取已存 current，日期补今天
    savings: (Array.isArray(fin.savings) ? fin.savings : []).map((g, i) => {
      const legacy = g as MoneyBoard & { current?: number }
      return {
        id: legacy?.id ?? `sv${Date.now()}${i}`,
        name: (legacy?.name ?? '新储蓄').slice(0, 12),
        amount: money(legacy?.amount ?? legacy?.current),
        date: date(legacy?.date),
      }
    }),
    debts: (Array.isArray(fin.debts) ? fin.debts : []).map((d, i) => ({
      id: d?.id ?? `debt${Date.now()}${i}`,
      name: (d?.name ?? '新负债').slice(0, 12),
      amount: money(d?.amount),
      dueDate: typeof d?.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.dueDate) ? d.dueDate : undefined,
    })),
    // 分类：已存的直接用（哪怕是空数组，尊重用户删除）；旧数据没有则从预设 + 现有预算/支出名称汇总
    categories: (() => {
      const out: MoneyCategory[] = []
      const seen = new Set<string>()
      const push = (name: unknown, id?: unknown) => {
        if (typeof name !== 'string') return
        const n = name.trim().slice(0, 8)
        if (!n || seen.has(n)) return
        seen.add(n)
        out.push({ id: typeof id === 'string' ? id : `cat${out.length}-${Date.now()}`, name: n })
      }
      if (Array.isArray(fin.categories)) {
        fin.categories.forEach((c) => push(c?.name, c?.id))
      } else {
        EXPENSE_CATEGORIES.forEach(push)
        ;(Array.isArray(fin.budgets) ? fin.budgets : []).forEach((b) => push(b?.name))
        ;(Array.isArray(fin.expenses) ? fin.expenses : []).forEach((e) => push(e?.category))
      }
      return out
    })(),
  }
  // 日记：缺省/损坏数据回退为空列表；日期不合法补今天
  merged.diaries = (Array.isArray(merged.diaries) ? merged.diaries : []).map((d, i) => {
    const lockPass = typeof d?.lockPass === 'string' ? d.lockPass.slice(0, 32) : ''
    const hasStoredPoints = typeof d?.points === 'number' && Number.isFinite(d.points)
    return {
      id: d?.id ?? `diary${Date.now()}${i}`,
      date: date(d?.date),
      weather: typeof d?.weather === 'string' ? d.weather.slice(0, 8) : '',
      mood: typeof d?.mood === 'string' ? d.mood.slice(0, 8) : '',
      text: typeof d?.text === 'string' ? d.text.slice(0, 2000) : '',
      // 配图：只保留合法的图片 dataURL，最多 9 张
      images: Array.isArray(d?.images)
        ? d.images.filter((x): x is string => typeof x === 'string' && x.startsWith('data:image/')).slice(0, 9)
        : undefined,
      points: clampDiaryPoints(hasStoredPoints ? d.points : MIN_DIARY_POINTS),
      // 旧版日记没有积分字段：默认 1 分但不追溯发放；已有 points 而缺标记的数据按已发放兼容
      pointsAwarded:
        d?.pointsAwarded === true || (d?.pointsAwarded === undefined && hasStoredPoints),
      pinned: d?.pinned === true,
      locked: d?.locked === true && lockPass !== '',
      lockPass: lockPass || undefined,
      createdAt:
        typeof d?.createdAt === 'number' && Number.isFinite(d.createdAt) ? d.createdAt : Date.now(),
    }
  })
  // 隐藏金额开关：缺省关闭
  merged.hideAmounts = parsed.hideAmounts === true
  // 心愿页联动的预算项目 id：仅保留字符串，失效 id 由界面按「未联动」兜底
  merged.linkedBudgetId =
    typeof parsed.linkedBudgetId === 'string' ? parsed.linkedBudgetId : undefined
  // 积分流水：缺省/损坏数据回退为空列表
  merged.pointLogs = Array.isArray(merged.pointLogs) ? merged.pointLogs : []
  // 心愿：积分取正整数（旧数据可能带小数）；目标日期校验；价格仅保留正数（两位小数），其余视为未设置
  merged.wishes = (Array.isArray(merged.wishes) ? merged.wishes : []).map((w) => ({
    ...w,
    cost: Math.max(1, Math.round(typeof w?.cost === 'number' ? w.cost : 50)),
    price: money(w?.price) > 0 ? money(w?.price) : undefined,
    targetDate:
      typeof w?.targetDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(w.targetDate)
        ? w.targetDate
        : undefined,
  }))
  return merged
}

function load(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_STATE
    return migrateState(JSON.parse(raw) as Partial<PersistedState>)
  } catch {
    return DEFAULT_STATE
  }
}

/** 云端保存钩子：登录后由 CloudSync 注册，退出登录时注销 */
let cloudSaver: ((s: PersistedState) => void) | null = null
export function setCloudSaver(fn: ((s: PersistedState) => void) | null) {
  cloudSaver = fn
}

/** 云同步状态：头部用小圆点展示（同步中 / 已同步 / 同步失败） */
export type SyncStatus = 'idle' | 'saving' | 'synced' | 'error'
let syncListener: ((s: SyncStatus) => void) | null = null
export function setSyncStatusListener(fn: ((s: SyncStatus) => void) | null) {
  syncListener = fn
}
export function reportSyncStatus(s: SyncStatus) {
  syncListener?.(s)
}

/** 子目标进度来源为「打卡/储蓄」时，实时计算当前值 */
export interface SubLinkCtx {
  checkins: Record<string, CheckinEntry[]>
  savingsTotal: number
}
export function subCurrentValue(sub: GoalSub, ctx?: SubLinkCtx): number {
  if (!ctx) return sub.current
  if (sub.source === 'task') {
    // 多选联动：所选打卡项目的累计次数合计（兼容旧数据 taskId 单选）
    const ids = sub.taskIds ?? (sub.taskId ? [sub.taskId] : [])
    if (ids.length === 0) return sub.current
    const linked = new Set(ids)
    let n = 0
    for (const entries of Object.values(ctx.checkins)) {
      for (const e of entries) if (linked.has(e.id)) n += 1
    }
    return n
  }
  if (sub.source === 'saving') return ctx.savingsTotal
  return sub.current
}

/** 二级目标进度百分比（0-100），支持数据联动来源 */
export function subProgressWith(sub: GoalSub, ctx?: SubLinkCtx): number {
  if (sub.target <= 0) return 0
  return Math.min(100, Math.round((subCurrentValue(sub, ctx) / sub.target) * 100))
}

/** 一级板块进度 = 二级板块进度的平均值，支持数据联动来源 */
export function domainProgressWith(domain: GoalDomain, ctx?: SubLinkCtx): number {
  if (domain.subs.length === 0) return 0
  const sum = domain.subs.reduce((n, s) => n + subProgressWith(s, ctx), 0)
  return Math.round(sum / domain.subs.length)
}

/** 目标奖励结算：进度达到 100% 且设置了奖励积分的二级目标，一次性发放积分。
 *  幂等：已发放（awardedAt）的目标不会重复发。 */
export function settleGoalRewards(s: PersistedState): {
  state: PersistedState
  awards: { name: string; points: number }[]
} {
  const ctx: SubLinkCtx = {
    checkins: s.checkins,
    savingsTotal: s.finances.savings.reduce((n, x) => n + x.amount, 0),
  }
  const awards: { name: string; points: number }[] = []
  let points = s.points
  let pointLogs = s.pointLogs ?? []
  const domains = s.domains.map((d) => ({
    ...d,
    subs: d.subs.map((sub) => {
      const reward = clampGoalPoints(sub.points ?? 0)
      if (reward <= 0 || sub.awardedAt != null) return sub
      if (sub.target <= 0 || subCurrentValue(sub, ctx) < sub.target) return sub
      points += reward
      awards.push({ name: sub.name, points: reward })
      pointLogs = appendPointLog(pointLogs, points, reward, 'goal', `达成目标 · ${sub.name}`)
      return { ...sub, awardedAt: Date.now() }
    }),
  }))
  if (awards.length === 0) return { state: s, awards }
  return { state: { ...s, points, domains, pointLogs }, awards }
}

export function getDefaultState(): PersistedState {
  return DEFAULT_STATE
}

/** 退出登录时清空本地缓存 */
export function clearLocalState() {
  localStorage.removeItem(STORAGE_KEY)
}

export function useCheckinStore() {
  const [state, setState] = useState<PersistedState>(load)

  /* 本地持久化：localStorage 写入是同步主线程操作，拖拽排序 / 滑块 / 连续打字这类
   * 高频状态流若每帧都全量 stringify 会造成卡顿。改为 250ms 防抖合并写入；
   * 页面隐藏或关闭（含刷新）时立即落盘，防抖窗口内不丢数据 */
  const latestRef = useRef(state)
  latestRef.current = state
  const saveTimer = useRef<number | undefined>(undefined)
  useEffect(() => {
    cloudSaver?.(state) // 云端保存自身有防抖，立即转发即可
    window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    }, 250)
  }, [state])
  useEffect(() => {
    const flush = () => {
      window.clearTimeout(saveTimer.current)
      localStorage.setItem(STORAGE_KEY, JSON.stringify(latestRef.current))
    }
    const onHidden = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', onHidden)
    return () => {
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', onHidden)
      window.clearTimeout(saveTimer.current)
    }
  }, [])

  /** 用云端快照整体替换本地状态（登录后同步） */
  const replaceState = useCallback((next: PersistedState) => {
    setState(next)
  }, [])

  const setTitle = useCallback((title: string) => {
    setState((s) => ({ ...s, title: title.trim().slice(0, 12) || '每日打卡' }))
  }, [])

  const checkin = useCallback((taskId: string) => {
    setState((s) => {
      const key = todayKey()
      const done = s.checkins[key] ?? []
      const existing = done.find((e) => e.id === taskId)
      if (existing) {
        // un-check: 退回当前积分余额（累计获得积分为派生值，随记录自动重算）
        const newPoints = Math.max(0, s.points - existing.points)
        return {
          ...s,
          points: newPoints,
          checkins: { ...s.checkins, [key]: done.filter((e) => e.id !== taskId) },
          pointLogs: appendPointLog(s.pointLogs, newPoints, -existing.points, 'checkin', `取消打卡 · ${existing.name}`),
        }
      }
      const task = s.tasks.find((t) => t.id === taskId)
      if (!task || !isTaskDueOn(task)) return s
      const now = new Date()
      const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
      const newPoints = s.points + task.points
      return {
        ...s,
        points: newPoints,
        checkins: {
          ...s.checkins,
          [key]: [...done, { id: task.id, name: task.name, icon: task.icon, points: task.points, time }],
        },
        pointLogs: appendPointLog(s.pointLogs, newPoints, task.points, 'checkin', `打卡 · ${task.name}`),
      }
    })
  }, [])

  /** 补卡：给过去 7 天内的某一天补登某任务（未来日期与已打卡的忽略），积分照常发放并标记「补卡」 */
  const backfillCheckin = useCallback((taskId: string, dateKey: string) => {
    setState((s) => {
      if (!MONEY_DATE_RE.test(dateKey) || dateKey > todayKey()) return s
      const weekAgo = new Date()
      weekAgo.setDate(weekAgo.getDate() - 7)
      if (dateKey < todayKey(weekAgo)) return s
      const task = s.tasks.find((t) => t.id === taskId)
      if (!task) return s
      const [y, m, d] = dateKey.split('-').map((v) => parseInt(v, 10))
      if (!isTaskDueOn(task, new Date(y, m - 1, d, 12))) return s
      const done = s.checkins[dateKey] ?? []
      if (done.some((e) => e.id === taskId)) return s
      const newPoints = s.points + task.points
      return {
        ...s,
        points: newPoints,
        checkins: {
          ...s.checkins,
          [dateKey]: [
            ...done,
            { id: task.id, name: task.name, icon: task.icon, points: task.points, backfilled: true },
          ],
        },
        pointLogs: appendPointLog(s.pointLogs, newPoints, task.points, 'checkin', `补卡 · ${task.name}`),
      }
    })
  }, [])

  const addTask = useCallback(() => {
    setState((s) => ({
      ...s,
      tasks: [
        ...s.tasks,
        {
          id: `t${Date.now()}`,
          name: '新习惯',
          icon: TASK_ICONS[s.tasks.length % TASK_ICONS.length],
          points: 2,
          repeat: 'daily',
        },
      ],
    }))
  }, [])

  const updateTask = useCallback((id: string, patch: Partial<Task>) => {
    setState((s) => {
      const old = s.tasks.find((t) => t.id === id)
      if (!old) return s
      const next = { ...old, ...patch }
      if (patch.points !== undefined) next.points = clampTaskPoints(patch.points)
      // 保持日期区间有效：结束日期不早于开始日期（以用户本次改动的一端为准）
      if (next.startDate && next.endDate && next.endDate < next.startDate) {
        if (patch.startDate !== undefined) next.endDate = next.startDate
        else next.startDate = next.endDate
      }
      const key = todayKey()
      const done = s.checkins[key] ?? []
      const entry = done.find((e) => e.id === id)
      // if already checked in today, keep balance in sync with the new point value
      let points = s.points
      let checkins = s.checkins
      if (entry && next.points !== entry.points) {
        const delta = next.points - entry.points
        points = Math.max(0, s.points + delta)
        checkins = {
          ...s.checkins,
          [key]: done.map((e) =>
            e.id === id ? { ...e, points: next.points, name: next.name, icon: next.icon } : e,
          ),
        }
      }
      return {
        ...s,
        points,
        checkins,
        tasks: s.tasks.map((t) => (t.id === id ? next : t)),
      }
    })
  }, [])

  const removeTask = useCallback((id: string) => {
    setState((s) => {
      const key = todayKey()
      const done = s.checkins[key] ?? []
      const entry = done.find((e) => e.id === id)
      // deleting a task that was checked today refunds its points（累计获得积分随现存项目自动重算）
      const refund = entry?.points ?? 0
      const newPoints = Math.max(0, s.points - refund)
      return {
        ...s,
        points: newPoints,
        checkins: { ...s.checkins, [key]: done.filter((e) => e.id !== id) },
        tasks: s.tasks.filter((t) => t.id !== id),
        pointLogs:
          refund > 0
            ? appendPointLog(s.pointLogs, newPoints, -refund, 'checkin', `删除已打卡项目 · ${entry!.name}`)
            : (s.pointLogs ?? []),
      }
    })
  }, [])

  /** 每周愿景：达成 / 取消，积分随动（累计获得积分为派生值，随记录自动重算） */
  const toggleVision = useCallback((id: string) => {
    setState((s) => {
      const vision = s.visions.find((v) => v.id === id)
      if (!vision) return s
      if (vision.doneAt != null) {
        const newPoints = Math.max(0, s.points - vision.points)
        return {
          ...s,
          points: newPoints,
          visions: s.visions.map((v) => (v.id === id ? { ...v, doneAt: undefined } : v)),
          pointLogs: appendPointLog(s.pointLogs, newPoints, -vision.points, 'vision', `取消达成愿景 · ${vision.name}`),
        }
      }
      const newPoints = s.points + vision.points
      return {
        ...s,
        points: newPoints,
        visions: s.visions.map((v) => (v.id === id ? { ...v, doneAt: Date.now(), failedAt: undefined } : v)),
        pointLogs: appendPointLog(s.pointLogs, newPoints, vision.points, 'vision', `达成愿景 · ${vision.name}`),
      }
    })
  }, [])

  /** 手动标记「未达成」：当场按其积分扣分（已达成/已标记的不重复处理） */
  const failVision = useCallback((id: string) => {
    setState((s) => {
      const vision = s.visions.find((v) => v.id === id)
      if (!vision || vision.doneAt != null || vision.failedAt != null) return s
      const newPoints = Math.max(0, s.points - vision.points)
      return {
        ...s,
        points: newPoints,
        visions: s.visions.map((v) => (v.id === id ? { ...v, failedAt: Date.now() } : v)),
        pointLogs: appendPointLog(s.pointLogs, newPoints, -vision.points, 'penalty', `愿景未达成 · ${vision.name}`),
      }
    })
  }, [])

  /** 撤销「未达成」：退回当场扣掉的积分 */
  const unfailVision = useCallback((id: string) => {
    setState((s) => {
      const vision = s.visions.find((v) => v.id === id)
      if (!vision || vision.failedAt == null) return s
      const newPoints = s.points + vision.points
      return {
        ...s,
        points: newPoints,
        visions: s.visions.map((v) => (v.id === id ? { ...v, failedAt: undefined } : v)),
        pointLogs: appendPointLog(s.pointLogs, newPoints, vision.points, 'vision', `撤销未达成 · ${vision.name}`),
      }
    })
  }, [])

  const addVision = useCallback(() => {
    setState((s) => ({
      ...s,
      visions: [
        ...s.visions,
        {
          id: `wv${Date.now()}`,
          name: '新愿景',
          icon: VISION_ICONS[s.visions.length % VISION_ICONS.length],
          points: 5,
          createdAt: Date.now(),
        },
      ],
    }))
  }, [])

  const updateVision = useCallback((id: string, patch: Partial<WeeklyVision>) => {
    setState((s) => {
      const old = s.visions.find((v) => v.id === id)
      if (!old) return s
      const next = { ...old, ...patch }
      next.name = next.name.slice(0, 50)
      if (patch.points !== undefined) next.points = clampVisionPoints(patch.points)
      // 已达成的愿景改了积分：余额同步
      let points = s.points
      let pointLogs = s.pointLogs ?? []
      if (old.doneAt != null && next.points !== old.points) {
        const delta = next.points - old.points
        points = Math.max(0, s.points + delta)
        pointLogs = appendPointLog(pointLogs, points, delta, 'vision', `调整愿景积分 · ${next.name}`)
      }
      return {
        ...s,
        points,
        pointLogs,
        visions: s.visions.map((v) => (v.id === id ? next : v)),
      }
    })
  }, [])

  const removeVision = useCallback((id: string) => {
    setState((s) => {
      // 删除已达成的愿景：退回其积分（累计获得积分随现存愿景自动重算）
      const vision = s.visions.find((v) => v.id === id)
      const refund = vision?.doneAt != null ? vision.points : 0
      const newPoints = Math.max(0, s.points - refund)
      return {
        ...s,
        points: newPoints,
        visions: s.visions.filter((v) => v.id !== id),
        pointLogs:
          refund > 0
            ? appendPointLog(s.pointLogs, newPoints, -refund, 'vision', `删除已达成愿景 · ${vision!.name}`)
            : (s.pointLogs ?? []),
      }
    })
  }, [])

  const addWish = useCallback(() => {
    setState((s) => ({
      ...s,
      wishes: [
        ...s.wishes,
        {
          id: `w${Date.now()}`,
          name: '新心愿',
          icon: WISH_ICONS[s.wishes.length % WISH_ICONS.length],
          cost: 50,
        },
      ],
    }))
  }, [])

  const updateWish = useCallback((id: string, patch: Partial<Wish>) => {
    // 所需积分只支持正整数
    if (patch.cost !== undefined) {
      patch = { ...patch, cost: Math.max(1, Math.round(patch.cost)) }
    }
    setState((s) => ({
      ...s,
      wishes: s.wishes.map((w) => (w.id === id ? { ...w, ...patch } : w)),
    }))
  }, [])

  const removeWish = useCallback((id: string) => {
    setState((s) => ({ ...s, wishes: s.wishes.filter((w) => w.id !== id) }))
  }, [])

  /** 长按拖动排序：按传入的 id 顺序重排心愿（未包含的保持相对顺序附后） */
  const reorderWishes = useCallback((ids: string[]) => {
    setState((s) => {
      const byId = new Map(s.wishes.map((w) => [w.id, w]))
      const next = ids.map((id) => byId.get(id)).filter((w): w is Wish => !!w)
      for (const w of s.wishes) if (!ids.includes(w.id)) next.push(w)
      return { ...s, wishes: next }
    })
  }, [])

  const setVision = useCallback((vision: string) => {
    setState((s) => ({ ...s, vision: vision.slice(0, 200) }))
  }, [])

  const setAntiVision = useCallback((antiVision: string) => {
    setState((s) => ({ ...s, antiVision: antiVision.slice(0, 200) }))
  }, [])

  /** 切换 OS 页查看/编辑的年份：当前年份的数据收进存档，目标年份从存档取出（没写过则是空白新一年）。
   *  每年数据完全独立，互不影响。 */
  const setOsYear = useCallback((year: number) => {
    setState((s) => {
      const y = Math.round(year)
      if (y === s.osYear || y < 1900 || y > 2200) return s
      const archive = { ...s.osArchive }
      const curKey = String(s.osYear)
      // 当前年份入档：空年不留存档条目，避免备份文件里堆空壳
      if (s.vision || s.antiVision || s.domains.length > 0) {
        archive[curKey] = { vision: s.vision, antiVision: s.antiVision, domains: s.domains }
      } else {
        delete archive[curKey]
      }
      const next = archive[String(y)]
      delete archive[String(y)]
      return {
        ...s,
        osYear: y,
        vision: next?.vision ?? '',
        antiVision: next?.antiVision ?? '',
        domains: next?.domains ?? [],
        osArchive: archive,
      }
    })
  }, [])

  const addDomain = useCallback(() => {
    setState((s) => ({
      ...s,
      domains: [
        ...s.domains,
        {
          id: `d${Date.now()}`,
          name: '新板块',
          icon: '🎯',
          color: DOMAIN_COLORS[s.domains.length % DOMAIN_COLORS.length],
          subs: [],
        },
      ],
    }))
  }, [])

  const updateDomain = useCallback((id: string, patch: Partial<Pick<GoalDomain, 'name' | 'icon' | 'color'>>) => {
    setState((s) => ({
      ...s,
      domains: s.domains.map((d) =>
        d.id === id
          ? {
              ...d,
              ...(patch.name !== undefined ? { name: patch.name.slice(0, 12) } : {}),
              ...(patch.icon !== undefined ? { icon: patch.icon } : {}),
              ...(patch.color !== undefined && /^#[0-9a-fA-F]{6}$/.test(patch.color)
                ? { color: patch.color }
                : {}),
            }
          : d,
      ),
    }))
  }, [])

  /** 一键添加模板板块（含示例子目标），用于空状态引导 */
  const addDomainTemplate = useCallback(
    (preset: { name: string; icon: string; color: string; subs: { name: string; target: number }[] }) => {
      setState((s) => ({
        ...s,
        domains: [
          ...s.domains,
          {
            id: `d${Date.now()}`,
            name: preset.name.slice(0, 12),
            icon: preset.icon,
            color: preset.color,
            subs: preset.subs.map((sub, i) => ({
              id: `s${Date.now()}${i}`,
              name: sub.name.slice(0, 20),
              target: Math.max(1, Math.round(sub.target)),
              current: 0,
            })),
          },
        ],
      }))
    },
    [],
  )

  const removeDomain = useCallback((id: string) => {
    setState((s) => ({ ...s, domains: s.domains.filter((d) => d.id !== id) }))
  }, [])

  /** 调整一级板块顺序：dir=-1 上移，+1 下移，越界不动 */
  const moveDomain = useCallback((id: string, dir: -1 | 1) => {
    setState((s) => {
      const i = s.domains.findIndex((d) => d.id === id)
      const j = i + dir
      if (i < 0 || j < 0 || j >= s.domains.length) return s
      const domains = [...s.domains]
      ;[domains[i], domains[j]] = [domains[j], domains[i]]
      return { ...s, domains }
    })
  }, [])

  const addSub = useCallback((domainId: string) => {
    // 返回新建子目标 id：调用方可以紧接着打开它的编辑面板
    const id = `s${Date.now()}`
    setState((s) => ({
      ...s,
      domains: s.domains.map((d) =>
        d.id === domainId
          ? {
              ...d,
              subs: [...d.subs, { id, name: '新目标', target: 100, current: 0 }],
            }
          : d,
      ),
    }))
    return id
  }, [])

  const updateSub = useCallback((domainId: string, subId: string, patch: Partial<Omit<GoalSub, 'id'>>) => {
    setState((s) => ({
      ...s,
      domains: s.domains.map((d) => {
        if (d.id !== domainId) return d
        return {
          ...d,
          subs: d.subs.map((sub) => {
            if (sub.id !== subId) return sub
            const next = { ...sub, ...patch }
            next.name = next.name.slice(0, 20)
            next.target = Math.max(1, Math.round(next.target))
            next.current = Math.max(0, Math.round(next.current))
            next.points = clampGoalPoints(next.points ?? 0)
            // 打卡联动多选：taskId 始终同步为第一项（兼容旧读取方）
            if (patch.taskIds !== undefined) next.taskId = next.taskIds?.[0]
            // 保持时间段有效：结束日期不早于开始日期（以本次改动的一端为准）
            if (next.startDate && next.endDate && next.endDate < next.startDate) {
              if (patch.startDate !== undefined) next.endDate = next.startDate
              else next.startDate = next.endDate
            }
            return next
          }),
        }
      }),
    }))
  }, [])

  const removeSub = useCallback((domainId: string, subId: string) => {
    setState((s) => ({
      ...s,
      domains: s.domains.map((d) =>
        d.id === domainId ? { ...d, subs: d.subs.filter((sub) => sub.id !== subId) } : d,
      ),
    }))
  }, [])

  /** 调整子目标在所属板块内的顺序：dir=-1 上移，+1 下移，越界不动 */
  const moveSub = useCallback((domainId: string, subId: string, dir: -1 | 1) => {
    setState((s) => ({
      ...s,
      domains: s.domains.map((d) => {
        if (d.id !== domainId) return d
        const i = d.subs.findIndex((x) => x.id === subId)
        const j = i + dir
        if (i < 0 || j < 0 || j >= d.subs.length) return d
        const subs = [...d.subs]
        ;[subs[i], subs[j]] = [subs[j], subs[i]]
        return { ...d, subs }
      }),
    }))
  }, [])

  /* ---------- 财产模块 ---------- */

  const patchFinances = useCallback((patch: (f: Finances) => Finances) => {
    setState((s) => ({ ...s, finances: patch(s.finances) }))
  }, [])

  /** 重命名一层级模块（全部资产 / 预算 / 收入 / 支出 / 储蓄 / 负债），空名回退默认 */
  const renameFinanceModule = useCallback(
    (key: keyof FinanceNames, name: string) => {
      patchFinances((f) => ({
        ...f,
        names: { ...f.names, [key]: name.trim().slice(0, 12) || DEFAULT_FINANCE_NAMES[key] },
      }))
    },
    [patchFinances],
  )

  /** 重新分配预算：已确认看板（及 alsoFixed 指定的看板）金额固定，
   * 剩余额度在其余未确认看板间均分，最后一个吸收分位误差，保证 Σ子预算 = 总预算 */
  const distribute = (boards: BudgetBoard[], total: number, alsoFixed: Set<string> = new Set()) => {
    const isFlex = (b: BudgetBoard) => !b.confirmed && !alsoFixed.has(b.id)
    const flexCount = boards.filter(isFlex).length
    if (flexCount === 0) return boards
    const fixedSum = boards.reduce((s, b) => s + (isFlex(b) ? 0 : b.amount), 0)
    const remainder = Math.max(0, Math.round((total - fixedSum) * 100) / 100)
    const share = Math.floor((remainder / flexCount) * 100) / 100
    let seen = 0
    return boards.map((b) => {
      if (!isFlex(b)) return b
      seen += 1
      const amount =
        seen < flexCount ? share : Math.round((remainder - share * (flexCount - 1)) * 100) / 100
      return { ...b, amount }
    })
  }

  /** 新增预算看板：未确认、额度 0，加入后与既有未确认看板一起均分剩余额度 */
  const addBudget = useCallback(() => {
    patchFinances((f) => ({
      ...f,
      // 看板名称来自分类列表：默认取第一个分类，没有分类时兜底「新预算」
      budgets: distribute(
        [...f.budgets, { id: `b${Date.now()}`, name: f.categories[0]?.name ?? '新预算', amount: 0 }],
        f.totalBudget,
      ),
    }))
  }, [patchFinances])

  const updateBudget = useCallback(
    (id: string, patch: Partial<Pick<BudgetBoard, 'name'>>) => {
      patchFinances((f) => ({
        ...f,
        budgets: f.budgets.map((b) =>
          b.id === id
            ? { ...b, ...(patch.name !== undefined ? { name: patch.name.slice(0, 12) } : {}) }
            : b,
        ),
      }))
    },
    [patchFinances],
  )

  /** 设置预算看板额度：已确认看板固定不可改；未确认看板改后，其余未确认看板自动加减补足总预算 */
  const setBudgetAmount = useCallback(
    (id: string, amount: number) => {
      patchFinances((f) => {
        const target = f.budgets.find((b) => b.id === id)
        if (!target || target.confirmed) return f
        const v = Math.max(0, Math.round(amount * 100) / 100 || 0)
        const boards = f.budgets.map((b) => (b.id === id ? { ...b, amount: v } : b))
        const otherFlex = f.budgets.filter((b) => b.id !== id && !b.confirmed)
        if (otherFlex.length === 0) {
          // 没有其他未确认看板：总预算跟随这次修改
          const fixedSum = boards.reduce((s, b) => s + (b.confirmed ? b.amount : 0), 0)
          return { ...f, budgets: boards, totalBudget: Math.round((fixedSum + v) * 100) / 100 }
        }
        return { ...f, budgets: distribute(boards, f.totalBudget, new Set([id])) }
      })
    },
    [patchFinances],
  )

  /** 删除预算看板：它占的额度回到池里，由剩余未确认看板均分 */
  const removeBudget = useCallback(
    (id: string) => {
      patchFinances((f) => ({
        ...f,
        budgets: distribute(f.budgets.filter((b) => b.id !== id), f.totalBudget),
      }))
    },
    [patchFinances],
  )

  /** 设置总预算池：未确认看板自动均分「总预算 − 已确认合计」 */
  const setTotalBudget = useCallback(
    (amount: number) => {
      patchFinances((f) => {
        const v = Math.max(0, Math.round(amount * 100) / 100 || 0)
        return { ...f, totalBudget: v, budgets: distribute(f.budgets, v) }
      })
    },
    [patchFinances],
  )

  /** 总预算「+」加钱：计入总预算池，未确认看板自动增加 */
  const addBudgetMoney = useCallback(
    (delta: number) => {
      patchFinances((f) => {
        const d = Math.max(0, Math.round(delta * 100) / 100 || 0)
        if (d <= 0) return f
        const v = Math.round((f.totalBudget + d) * 100) / 100
        return { ...f, totalBudget: v, budgets: distribute(f.budgets, v) }
      })
    },
    [patchFinances],
  )

  /** 确认 / 取消确认看板：确认后金额固定；取消确认后重新参与自动分配 */
  const setBudgetConfirmed = useCallback(
    (id: string, confirmed: boolean) => {
      patchFinances((f) => ({
        ...f,
        budgets: distribute(
          f.budgets.map((b) => (b.id === id ? { ...b, confirmed } : b)),
          f.totalBudget,
        ),
      }))
    },
    [patchFinances],
  )

  /* ---------- 分类管理：预算与支出共用的分类列表 ---------- */

  /** 添加分类：重名/空名直接忽略，返回新分类 id（重复时返回已存在的 id） */
  const addCategory = useCallback(
    (name = '新分类') => {
      const n = name.trim().slice(0, 8) || '新分类'
      let id = `cat${Date.now()}`
      patchFinances((f) => {
        const dup = f.categories.find((c) => c.name === n)
        if (dup) {
          id = dup.id
          return f
        }
        return { ...f, categories: [...f.categories, { id, name: n }] }
      })
      return id
    },
    [patchFinances],
  )

  /** 重命名分类：级联更新同名预算看板和支出记录的分类，保持联动不断 */
  const renameCategory = useCallback(
    (id: string, name: string) => {
      const n = name.trim().slice(0, 8)
      patchFinances((f) => {
        const cur = f.categories.find((c) => c.id === id)
        if (!cur || !n || n === cur.name) return f
        // 目标名已被其他分类占用：不改，避免两个分类合并
        if (f.categories.some((c) => c.id !== id && c.name === n)) return f
        const old = cur.name
        return {
          ...f,
          categories: f.categories.map((c) => (c.id === id ? { ...c, name: n } : c)),
          budgets: f.budgets.map((b) => (b.name === old ? { ...b, name: n } : b)),
          expenses: f.expenses.map((e) => (e.category === old ? { ...e, category: n } : e)),
        }
      })
    },
    [patchFinances],
  )

  /** 删除分类：只移出列表，预算看板和支出记录保留原名（联动自然断开，不丢数据） */
  const removeCategory = useCallback(
    (id: string) => {
      patchFinances((f) => ({ ...f, categories: f.categories.filter((c) => c.id !== id) }))
    },
    [patchFinances],
  )

  const addIncome = useCallback(() => {
    const id = `in${Date.now()}`
    patchFinances((f) => ({
      ...f,
      incomes: [...f.incomes, { id, name: '新收入', amount: 0, date: todayKey() }],
    }))
    return id
  }, [patchFinances])

  const updateIncome = useCallback(
    (id: string, patch: Partial<Omit<MoneyBoard, 'id'>>) => {
      patchFinances((f) => ({
        ...f,
        incomes: f.incomes.map((b) => (b.id === id ? applyMoneyPatch(b, patch) : b)),
      }))
    },
    [patchFinances],
  )

  const removeIncome = useCallback(
    (id: string) => {
      patchFinances((f) => ({ ...f, incomes: f.incomes.filter((b) => b.id !== id) }))
    },
    [patchFinances],
  )

  const addExpense = useCallback(() => {
    const id = `ex${Date.now()}`
    patchFinances((f) => ({
      ...f,
      expenses: [...f.expenses, { id, name: '新支出', amount: 0, date: todayKey() }],
    }))
    return id
  }, [patchFinances])

  const updateExpense = useCallback(
    (id: string, patch: Partial<Omit<MoneyBoard, 'id'>>) => {
      patchFinances((f) => ({
        ...f,
        expenses: f.expenses.map((b) => (b.id === id ? applyMoneyPatch(b, patch) : b)),
      }))
    },
    [patchFinances],
  )

  const removeExpense = useCallback(
    (id: string) => {
      patchFinances((f) => ({ ...f, expenses: f.expenses.filter((b) => b.id !== id) }))
    },
    [patchFinances],
  )

  const addSaving = useCallback(() => {
    patchFinances((f) => ({
      ...f,
      savings: [...f.savings, { id: `sv${Date.now()}`, name: '新储蓄', amount: 0, date: todayKey() }],
    }))
  }, [patchFinances])

  const updateSaving = useCallback(
    (id: string, patch: Partial<Omit<MoneyBoard, 'id'>>) => {
      patchFinances((f) => ({
        ...f,
        savings: f.savings.map((g) => (g.id === id ? applyMoneyPatch(g, patch) : g)),
      }))
    },
    [patchFinances],
  )

  const removeSaving = useCallback(
    (id: string) => {
      patchFinances((f) => ({ ...f, savings: f.savings.filter((g) => g.id !== id) }))
    },
    [patchFinances],
  )

  const addDebt = useCallback(() => {
    patchFinances((f) => ({
      ...f,
      debts: [...f.debts, { id: `debt${Date.now()}`, name: '新负债', amount: 0 }],
    }))
  }, [patchFinances])

  const updateDebt = useCallback(
    (id: string, patch: Partial<Omit<DebtItem, 'id'>>) => {
      patchFinances((f) => ({
        ...f,
        debts: f.debts.map((d) =>
          d.id === id
            ? {
                ...d,
                ...(patch.name !== undefined ? { name: patch.name.slice(0, 12) } : {}),
                ...(patch.amount !== undefined
                  ? { amount: Math.max(0, Math.round(patch.amount * 100) / 100 || 0) }
                  : {}),
                ...(patch.dueDate !== undefined
                  ? {
                      dueDate:
                        typeof patch.dueDate === 'string' && MONEY_DATE_RE.test(patch.dueDate)
                          ? patch.dueDate
                          : undefined,
                    }
                  : {}),
              }
            : d,
        ),
      }))
    },
    [patchFinances],
  )

  const removeDebt = useCallback(
    (id: string) => {
      patchFinances((f) => ({ ...f, debts: f.debts.filter((d) => d.id !== id) }))
    },
    [patchFinances],
  )

  /** 新建日记：默认今天、默认 1 分；空白草稿不发放，写入内容后按所选分值计入 */
  const addDiary = useCallback(() => {
    const id = `diary${Date.now()}`
    setState((s) => ({
      ...s,
      diaries: [
        {
          id,
          date: todayKey(),
          weather: '',
          mood: '',
          text: '',
          points: MIN_DIARY_POINTS,
          pointsAwarded: false,
          pinned: false,
          createdAt: Date.now(),
        },
        ...s.diaries,
      ],
    }))
    return id
  }, [])

  const updateDiary = useCallback(
    (id: string, patch: Partial<Omit<DiaryEntry, 'id' | 'createdAt'>>) => {
      setState((s) => {
        let pointDelta = 0
        let updated: DiaryEntry | undefined
        const diaries = s.diaries.map((d) => {
          if (d.id !== id) return d
          const next: DiaryEntry = {
            ...d,
            ...(patch.date !== undefined && MONEY_DATE_RE.test(patch.date)
              ? { date: patch.date }
              : {}),
            ...(patch.weather !== undefined ? { weather: patch.weather.slice(0, 8) } : {}),
            ...(patch.mood !== undefined ? { mood: patch.mood.slice(0, 8) } : {}),
            ...(patch.text !== undefined ? { text: patch.text.slice(0, 2000) } : {}),
            // 配图：只接受图片 dataURL，最多 9 张
            ...(patch.images !== undefined
              ? {
                  images: (Array.isArray(patch.images) ? patch.images : [])
                    .filter((x): x is string => typeof x === 'string' && x.startsWith('data:image/'))
                    .slice(0, 9),
                }
              : {}),
            ...(patch.points !== undefined ? { points: clampDiaryPoints(patch.points) } : {}),
            ...(patch.pinned !== undefined ? { pinned: patch.pinned === true } : {}),
            // 密码锁：locked/lockPass 成对更新；上锁必须带密码
            ...(patch.locked !== undefined || patch.lockPass !== undefined
              ? (() => {
                  const nextPass =
                    patch.lockPass !== undefined ? patch.lockPass : (d.lockPass ?? '')
                  const pass = typeof nextPass === 'string' ? nextPass.slice(0, 32) : ''
                  const wantLocked = patch.locked ?? d.locked === true
                  const locked = wantLocked && pass !== ''
                  return {
                    locked,
                    // 解锁时连密码一起清掉，避免旧密码残留
                    lockPass: locked ? pass : undefined,
                  }
                })()
              : {}),
          }
          // 积分结算：首次写入内容时发放；已发放后改 1–3 分按差额增减；空白草稿不计分
          const before = d.pointsAwarded === true ? d.points : 0
          next.pointsAwarded = d.pointsAwarded === true || next.text.trim().length > 0
          const after = next.pointsAwarded === true ? next.points : 0
          pointDelta = after - before
          updated = next
          return next
        })
        if (!updated) return s
        const points = Math.max(0, s.points + pointDelta)
        const actualDelta = points - s.points
        return {
          ...s,
          points,
          diaries,
          pointLogs:
            actualDelta !== 0
              ? appendPointLog(
                  s.pointLogs,
                  points,
                  actualDelta,
                  'diary',
                  actualDelta > 0 ? '写日记' : '调整日记积分',
                )
              : s.pointLogs,
        }
      })
    },
    [],
  )

  const removeDiary = useCallback((id: string) => {
    setState((s) => {
      const diary = s.diaries.find((d) => d.id === id)
      if (!diary) return s
      const reclaim = diary.pointsAwarded === true ? diary.points : 0
      const points = Math.max(0, s.points - reclaim)
      const actualDelta = points - s.points
      return {
        ...s,
        points,
        diaries: s.diaries.filter((d) => d.id !== id),
        pointLogs:
          actualDelta !== 0
            ? appendPointLog(s.pointLogs, points, actualDelta, 'diary', '删除日记')
            : s.pointLogs,
      }
    })
  }, [])

  const redeem = useCallback((wishId: string) => {
    let ok = false
    setState((s) => {
      const wish = s.wishes.find((w) => w.id === wishId)
      if (!wish || s.points < wish.cost) return s
      ok = true
      const newPoints = s.points - wish.cost
      return {
        ...s,
        points: newPoints,
        wishes: s.wishes.map((w) => (w.id === wishId ? { ...w, achieved: true } : w)),
        redeems: [
          { id: `r${Date.now()}`, wishId: wish.id, name: wish.name, icon: wish.icon, cost: wish.cost, date: todayKey() },
          ...s.redeems,
        ],
        pointLogs: appendPointLog(s.pointLogs, newPoints, -wish.cost, 'redeem', `兑换心愿 · ${wish.name}`),
      }
    })
    return ok
  }, [])

  /** 重置所有数据：清空打卡、心愿、目标板块、积分、日记与历史，只留空框架（保留主题与金额隐藏偏好） */
  const resetAll = useCallback(() => {
    setState((s) => ({
      title: '每日打卡',
      points: 0,
      tasks: [],
      wishes: [],
      checkins: {},
      visions: [],
      redeems: [],
      theme: s.theme,
      vision: '',
      antiVision: '',
      domains: [],
      osYear: new Date().getFullYear(),
      osArchive: {},
      finances: EMPTY_FINANCES,
      diaries: [],
      hideAmounts: s.hideAmounts,
      pointLogs: [],
    }))
  }, [])

  /** 按导航分区清除内容数据：只清该分区的内容，积分余额与流水保持不变（与删除单条记录同一语义） */
  const resetSection = useCallback((key: ResetSection) => {
    setState((s) => {
      switch (key) {
        case 'tasks':
          return { ...s, tasks: [], checkins: {}, visions: [] }
        case 'os':
          // 所有年份的 OS 数据一并清空，年份回到今年
          return {
            ...s,
            vision: '',
            antiVision: '',
            domains: [],
            osArchive: {},
            osYear: new Date().getFullYear(),
          }
        case 'assets':
          return { ...s, finances: EMPTY_FINANCES, linkedBudgetId: undefined }
        case 'diary':
          return { ...s, diaries: [] }
        case 'wishes':
          return { ...s, wishes: [], redeems: [] }
      }
    })
  }, [])

  const setHideAmounts = useCallback((hide: boolean) => {
    setState((s) => ({ ...s, hideAmounts: hide }))
  }, [])

  /** 设置/取消心愿页积分预算右侧联动的预算项目 */
  const setLinkedBudget = useCallback((id?: string) => {
    setState((s) => ({ ...s, linkedBudgetId: id }))
  }, [])

  /** 目标奖励结算（幂等）：进度 100% 的二级目标一次性发放奖励积分 */
  const settleGoals = useCallback((): { name: string; points: number }[] => {
    const r = settleGoalRewards(state)
    if (r.state !== state) setState(r.state)
    return r.awards
  }, [state])

  /** 扣分结算（幂等）：先按天结算漏打卡，再按各愿景的「截止周几」逐日结算，串行基于同一状态推进 */
  const settlePenalties = useCallback((): {
    missedDeducted: number
    missedCount: number
    visionDeducted: number
    visionCount: number
  } => {
    const r1 = settleMissedDays(state)
    const r2 = settleVisionsWeekly(r1.state)
    if (r2.state !== state) setState(r2.state)
    return {
      missedDeducted: r1.deducted,
      missedCount: r1.missed,
      visionDeducted: r2.deducted,
      visionCount: r2.missed,
    }
  }, [state])

  return {
    state,
    replaceState,
    resetAll,
    resetSection,
    setTitle,
    setHideAmounts,
    setLinkedBudget,
    settlePenalties,
    settleGoals,
    checkin,
    backfillCheckin,
    addTask,
    updateTask,
    removeTask,
    toggleVision,
    failVision,
    unfailVision,
    addVision,
    updateVision,
    removeVision,
    addWish,
    updateWish,
    removeWish,
    reorderWishes,
    setVision,
    setAntiVision,
    setOsYear,
    addDomain,
    addDomainTemplate,
    updateDomain,
    removeDomain,
    moveDomain,
    addSub,
    updateSub,
    removeSub,
    moveSub,
    renameFinanceModule,
    addBudget,
    updateBudget,
    setBudgetAmount,
    removeBudget,
    setTotalBudget,
    addBudgetMoney,
    setBudgetConfirmed,
    addCategory,
    renameCategory,
    removeCategory,
    addIncome,
    updateIncome,
    removeIncome,
    addExpense,
    updateExpense,
    removeExpense,
    addSaving,
    updateSaving,
    removeSaving,
    addDebt,
    updateDebt,
    removeDebt,
    addDiary,
    updateDiary,
    removeDiary,
    redeem,
  }
}

/** consecutive days (ending today or yesterday) with at least one check-in */
export function calcStreak(checkins: Record<string, CheckinEntry[]>): number {
  let streak = 0
  const cursor = new Date()
  // if today has nothing yet, allow streak to count from yesterday
  if (!(checkins[todayKey(cursor)]?.length > 0)) {
    cursor.setDate(cursor.getDate() - 1)
  }
  while (checkins[todayKey(cursor)]?.length > 0) {
    streak += 1
    cursor.setDate(cursor.getDate() - 1)
  }
  return streak
}
