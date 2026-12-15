import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'framer-motion'
import {
  BadgeCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  CirclePlus,
  CreditCard,
  PieChart,
  PiggyBank,
  Plus,
  Tags,
  TrendingDown,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { EditSheet } from '@/components/EditSheet'
import { ProgressBar } from '@/components/ProgressBar'
import { SegmentedControl } from '@/components/SegmentedControl'
import { YearBadge } from '@/components/YearBadge'
import { useLongPress } from '@/lib/useLongPress'
import {
  DOMAIN_COLORS,
  INCOME_CATEGORIES,
  moneyCategoryColor,
  todayKey,
  type BudgetBoard,
  type DebtItem,
  type Finances,
  type MoneyBoard,
  type MoneyCategory,
} from '@/lib/store'

const fmtMoney = (n: number) =>
  n.toLocaleString('zh-CN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })

type DetailView =
  | 'assets'
  | 'budget'
  | 'income'
  | 'expense'
  | 'saving'
  | 'debt'
  | 'category'
  | 'flowIncome'
  | 'flowExpense'

interface AssetsPanelProps {
  finances: Finances
  /** 隐藏金额：所有 ¥ 数字显示为 ¥＊＊＊ */
  hideAmounts: boolean
  onRenameModule: (key: keyof Finances['names'], name: string) => void
  onAddBudget: () => void
  onUpdateBudget: (id: string, patch: Partial<Pick<BudgetBoard, 'name'>>) => void
  onSetBudgetAmount: (id: string, amount: number) => void
  onRemoveBudget: (id: string) => void
  /** 设置总预算池：未确认看板自动均分剩余额度 */
  onSetTotalBudget: (amount: number) => void
  /** 总预算「+」加钱：计入总预算池 */
  onAddBudgetMoney: (delta: number) => void
  /** 确认 / 取消确认看板：确认后金额固定 */
  onSetBudgetConfirmed: (id: string, confirmed: boolean) => void
  onAddIncome: () => string
  onUpdateIncome: (id: string, patch: Partial<Omit<MoneyBoard, 'id'>>) => void
  onRemoveIncome: (id: string) => void
  onAddExpense: () => string
  onUpdateExpense: (id: string, patch: Partial<Omit<MoneyBoard, 'id'>>) => void
  onRemoveExpense: (id: string) => void
  onAddSaving: () => void
  onUpdateSaving: (id: string, patch: Partial<Omit<MoneyBoard, 'id'>>) => void
  onRemoveSaving: (id: string) => void
  onAddDebt: () => void
  onUpdateDebt: (id: string, patch: Partial<Omit<DebtItem, 'id'>>) => void
  onRemoveDebt: (id: string) => void
  /** 分类管理：返回新分类 id（重名时返回已存在分类的 id） */
  onAddCategory: (name?: string) => string
  onRenameCategory: (id: string, name: string) => void
  onRemoveCategory: (id: string) => void
  /** 舞台缩放比：悬浮按钮定位要与舞台右缘对齐 */
  stageScale?: number
}

const CARD = 'rounded-[18px] bg-white p-5 border border-[hsl(var(--hairline)/0.8)]'

/** 顶行居中插槽：把月份/年份步进器传送到 Header 的 #header-extra 位置 */
function HeaderExtra({ children }: { children: React.ReactNode }) {
  const [el, setEl] = useState<HTMLElement | null>(null)
  useEffect(() => {
    setEl(document.getElementById('header-extra'))
  }, [])
  return el ? createPortal(children, el) : null
}

export function AssetsPanel({
  finances,
  hideAmounts,
  onRenameModule,
  onAddBudget,
  onUpdateBudget,
  onSetBudgetAmount,
  onRemoveBudget,
  onSetTotalBudget,
  onAddBudgetMoney,
  onSetBudgetConfirmed,
  onAddIncome,
  onUpdateIncome,
  onRemoveIncome,
  onAddExpense,
  onUpdateExpense,
  onRemoveExpense,
  onAddSaving,
  onUpdateSaving,
  onRemoveSaving,
  onAddDebt,
  onUpdateDebt,
  onRemoveDebt,
  onAddCategory,
  onRenameCategory,
  onRemoveCategory,
  stageScale = 1,
}: AssetsPanelProps) {
  const names = finances.names
  const [view, setView] = useState<'home' | DetailView>('home')
  /** 长按模块卡：重命名面板 */
  const [renameKey, setRenameKey] = useState<DetailView | null>(null)
  /** 点按预算卡 / 记账条目 / 分类：编辑面板 */
  const [editBudgetId, setEditBudgetId] = useState<string | null>(null)
  const [editRecordId, setEditRecordId] = useState<string | null>(null)
  const [editCategoryId, setEditCategoryId] = useState<string | null>(null)
  /** 快捷记账悬浮按钮：展开状态 + 本次快捷新建的记录 id（关闭面板时若金额为 0 自动清理） */
  const [fabOpen, setFabOpen] = useState(false)
  const [quickAddId, setQuickAddId] = useState<string | null>(null)
  /** 总预算「+」：给总预算池加钱的面板 */
  const [addMoneyOpen, setAddMoneyOpen] = useState(false)
  /** 总预算编辑面板：直接修改总预算池 */
  const [totalBudgetOpen, setTotalBudgetOpen] = useState(false)
  /** 财产全局共享的时间状态：口径（月度/年度）+ 所选月份，年份从月份推导。
   * 年月同源、永远一致：月份选择器跨年、年份角标切换都会带动另一方；
   * 首页口径、二级页月份/年份、全部资产总览全部联动，任何一处切换其他板块跟随 */
  const [amtMode, setAmtMode] = useState<'month' | 'year'>('month')
  const [selMonth, setSelMonth] = useState(() => todayKey().slice(0, 7))
  /** 收支速览卡的时间范围：今日 / 本周（周一起）/ 本月 */
  const [flowRange, setFlowRange] = useState<'today' | 'week' | 'month'>('today')
  /** 年份与月份同源：selYear 由 selMonth 推导；年份角标只换年、保留月 */
  const selYear = parseInt(selMonth.slice(0, 4), 10)
  const setSelYear = (y: number) => setSelMonth(`${y}-${selMonth.slice(5, 7)}`)

  const sumAll = (list: MoneyBoard[]) => list.reduce((s, b) => s + b.amount, 0)
  const sumInMonth = (list: MoneyBoard[], prefix: string) =>
    list.reduce((s, b) => s + (b.date.startsWith(prefix) ? b.amount : 0), 0)
  /** 收支速览：按所选范围（今日/本周/本月）过滤记录 */
  const listInFlowRange = (list: MoneyBoard[]) => {
    const t = todayKey()
    if (flowRange === 'today') return list.filter((b) => b.date === t)
    if (flowRange === 'month') return list.filter((b) => b.date.startsWith(t.slice(0, 7)))
    const now = new Date()
    const monday = todayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)))
    return list.filter((b) => b.date >= monday && b.date <= t)
  }
  /** 收支速览：按所选范围（今日/本周/本月）合计 */
  const sumInFlowRange = (list: MoneyBoard[]) => sumAll(listInFlowRange(list))
  const FLOW_RANGE_LABEL = { today: '今日', week: '本周', month: '本月' } as const
  const sumInYear = (list: MoneyBoard[], year: number) =>
    list.reduce((s, b) => s + (b.date.startsWith(String(year)) ? b.amount : 0), 0)

  const totalIncome = sumAll(finances.incomes)
  const totalExpense = sumAll(finances.expenses)
  const totalSaving = sumAll(finances.savings)
  /** 支出分类取色基准：分类模块列表的顺序 */
  const expenseCatOrder = finances.categories.map((c) => c.name)
  const totalDebt = finances.debts.reduce((s, d) => s + d.amount, 0)
  // 全部资产 = 收入 − 支出 − 负债
  const totalAssets = totalIncome - totalExpense - totalDebt

  /** 金额展示：隐藏金额时统一打码 */
  const fm = (n: number) => (hideAmounts ? '¥＊＊＊' : `¥${fmtMoney(n)}`)

  /** 正在编辑的收支/储蓄记录：不限于当前二级页（首页悬浮按钮快捷记账也会打开），
   *  按 id 前缀跨三个列表查找并带回类型，驱动编辑面板 */
  const editingRecord = (() => {
    if (!editRecordId) return undefined
    const inc = finances.incomes.find((b) => b.id === editRecordId)
    if (inc) return { board: inc, kind: 'income' as const }
    const exp = finances.expenses.find((b) => b.id === editRecordId)
    if (exp) return { board: exp, kind: 'expense' as const }
    const sav = finances.savings.find((b) => b.id === editRecordId)
    if (sav) return { board: sav, kind: 'saving' as const }
    return undefined
  })()

  /** 快捷记账：新建记录并直接弹出编辑面板；关闭时若金额仍是 0 视为放弃，自动清掉空记录 */
  const quickAdd = (kind: 'income' | 'expense') => {
    navigator.vibrate?.(8)
    const id = kind === 'income' ? onAddIncome() : onAddExpense()
    setQuickAddId(id)
    setEditRecordId(id)
    setFabOpen(false)
  }
  const closeRecordSheet = () => {
    if (quickAddId && editingRecord && editingRecord.board.amount === 0) {
      if (editingRecord.kind === 'income') onRemoveIncome(editingRecord.board.id)
      else if (editingRecord.kind === 'expense') onRemoveExpense(editingRecord.board.id)
      else onRemoveSaving(editingRecord.board.id)
    }
    setQuickAddId(null)
    setEditRecordId(null)
  }

  /** 所选月份支出按分类合计（与预算看板按名称打通） */
  const monthExpenseByCategory = (cat: string, prefix: string) =>
    finances.expenses.reduce(
      (s, b) => s + (b.date.startsWith(prefix) && (b.category ?? '') === cat ? b.amount : 0),
      0,
    )

  const go = (v: 'home' | DetailView) => {
    // 时间状态不重置：各板块共享同一份口径/月份/年份，来回切换保持同步
    setView(v)
    setEditBudgetId(null)
    setEditRecordId(null)
    setEditCategoryId(null)
    setRenameKey(null)
  }

  const editingCategory = finances.categories.find((c) => c.id === editCategoryId)

  // 首页模块卡与二级页、全部资产总览共享同一份时间选择：口径（月度/年度）、
  // 所选月份、所选年份全部联动，任何一处切换其他板块跟随。预算是每月额度池
  // （年度 = 月度 × 12）；收支储取所选期间合计；负债没有发生日期，取「期间内到期 + 未设还款日」的合计
  const periodTag =
    amtMode === 'month' ? `${parseInt(selMonth.slice(5, 7), 10)}月` : `${selYear}年`
  const debtIn = (prefix: string) =>
    finances.debts.reduce((s, d) => s + (!d.dueDate || d.dueDate.startsWith(prefix) ? d.amount : 0), 0)
  const sumBy = (list: MoneyBoard[]) =>
    amtMode === 'month' ? sumInMonth(list, selMonth) : sumInYear(list, selYear)
  const debtBy = amtMode === 'month' ? debtIn(selMonth) : debtIn(String(selYear))
  const budgetBy =
    amtMode === 'year' ? Math.round(finances.totalBudget * 12 * 100) / 100 : finances.totalBudget
  const modules: { key: DetailView; name: string; Icon: LucideIcon; tint: string; pastel: string; summary: string }[] = [
    { key: 'budget', name: names.budget, Icon: PieChart, tint: '256 65% 52%', pastel: 'var(--p-lav)', summary: `${periodTag} ${fm(budgetBy)}` },
    { key: 'income', name: names.income, Icon: TrendingUp, tint: '165 70% 32%', pastel: 'var(--p-mint)', summary: `${periodTag} ${fm(sumBy(finances.incomes))}` },
    { key: 'expense', name: names.expense, Icon: TrendingDown, tint: '26 85% 45%', pastel: 'var(--p-peach)', summary: `${periodTag} ${fm(sumBy(finances.expenses))}` },
    { key: 'saving', name: names.saving, Icon: PiggyBank, tint: '205 75% 45%', pastel: 'var(--p-sky)', summary: `${periodTag} ${fm(sumBy(finances.savings))}` },
    { key: 'debt', name: names.debt, Icon: CreditCard, tint: '344 70% 48%', pastel: 'var(--p-pink)', summary: `${periodTag} ${fm(debtBy)}` },
    { key: 'category', name: names.category, Icon: Tags, tint: '52 96% 40%', pastel: 'var(--stepper)', summary: `${finances.categories.length} 个` },
  ]

  const homeView = (
    <div className="space-y-3">
      {/* 时间切换统一在面板根部传送（见 return 顶部） */}
      <div
        role="button"
        tabIndex={0}
        aria-label={`查看${names.assets}的月度与年度数据`}
        onClick={() => go('assets')}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            go('assets')
          }
        }}
        data-hero
        className="cursor-pointer rounded-[18px] bg-[hsl(var(--hero))] p-5 border border-[hsl(var(--hairline)/0.8)]"
      >
        <div className="flex items-center gap-2">
          <span
            className="flex h-8 w-8 items-center justify-center rounded-full"
            style={{ backgroundColor: 'hsl(var(--hero-ink) / 0.16)', color: 'hsl(var(--hero-ink))' }}
          >
            <Wallet className="h-4 w-4" strokeWidth={2.2} />
          </span>
          <p className="min-w-0 flex-1 text-[14px] font-medium text-[hsl(var(--hero-ink)/0.72)]">{names.assets}</p>
          <ChevronRight className="h-4 w-4 shrink-0 text-[hsl(var(--hero-ink)/0.5)]" strokeWidth={2.4} />
        </div>
        <p className="font-num mt-2 text-[40px] font-black tracking-tight text-[hsl(var(--hero-ink))]">
          {fm(totalAssets)}
        </p>
        <p className="mt-1.5 text-[13px] tabular-nums text-[hsl(var(--hero-ink)/0.72)]">
          {periodTag}
          {names.income} {fm(sumBy(finances.incomes))} · {periodTag}
          {names.expense} {fm(sumBy(finances.expenses))}
        </p>
        <p className="mt-0.5 text-[12px] text-[hsl(var(--hero-ink)/0.5)]">
          全部收入 = {names.income} − {names.expense} − {names.debt}
        </p>
      </div>
      {/* 收支速览：今日 / 本周 / 本月一键切换，快速看当期花了多少、进了多少 */}
      <div className={`${CARD} !p-4`}>
        <div className="flex items-center justify-between gap-2">
          <p className="shrink-0 text-[13px] font-semibold text-[hsl(var(--ink-soft))]">收支速览</p>
          <SegmentedControl
            value={flowRange}
            onChange={setFlowRange}
            options={[
              { value: 'today', label: '今日' },
              { value: 'week', label: '本周' },
              { value: 'month', label: '本月' },
            ]}
            ariaLabel="收支速览时间范围"
            className="w-44 shrink-0"
          />
        </div>
        <div className="mt-2.5 grid grid-cols-2 gap-2.5">
          {/* 点进去看该时间范围的明细 + 分类构成圆环 */}
          <div
            role="button"
            tabIndex={0}
            aria-label={`查看${FLOW_RANGE_LABEL[flowRange]}${names.income}明细`}
            onClick={() => go('flowIncome')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                go('flowIncome')
              }
            }}
            className="ios-press-sm cursor-pointer rounded-2xl bg-[hsl(var(--green-bright)/0.14)] px-3.5 py-2.5"
          >
            <p className="flex items-center gap-0.5 text-[12px] font-medium text-[hsl(var(--green))]">
              <span className="min-w-0 flex-1 truncate">
                {FLOW_RANGE_LABEL[flowRange]}{names.income}
              </span>
              <ChevronRight className="h-3 w-3 shrink-0" strokeWidth={2.6} aria-hidden />
            </p>
            <p className="font-num mt-0.5 text-[20px] font-bold tracking-tight text-[hsl(var(--green))]">
              +{fm(sumInFlowRange(finances.incomes))}
            </p>
          </div>
          <div
            role="button"
            tabIndex={0}
            aria-label={`查看${FLOW_RANGE_LABEL[flowRange]}${names.expense}明细`}
            onClick={() => go('flowExpense')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                go('flowExpense')
              }
            }}
            className="ios-press-sm cursor-pointer rounded-2xl bg-[hsl(var(--red)/0.1)] px-3.5 py-2.5"
          >
            <p className="flex items-center gap-0.5 text-[12px] font-medium text-[hsl(var(--red))]">
              <span className="min-w-0 flex-1 truncate">
                {FLOW_RANGE_LABEL[flowRange]}{names.expense}
              </span>
              <ChevronRight className="h-3 w-3 shrink-0" strokeWidth={2.6} aria-hidden />
            </p>
            <p className="font-num mt-0.5 text-[20px] font-bold tracking-tight text-[hsl(var(--red))]">
              −{fm(sumInFlowRange(finances.expenses))}
            </p>
          </div>
        </div>
      </div>
      {/* 额度口径切换：月度 / 年度 两段选择，与总览及各二级页联动 */}
      <SegmentedControl
        value={amtMode}
        onChange={setAmtMode}
        options={[
          { value: 'month', label: '月度' },
          { value: 'year', label: '年度' },
        ]}
        ariaLabel="额度口径（月度/年度）"
      />
      {modules.map((m) => (
        <ModuleCard
          key={m.key}
          name={m.name}
          Icon={m.Icon}
          pastel={m.pastel}
          summary={m.summary}
          onOpen={() => go(m.key)}
          onRename={() => setRenameKey(m.key)}
        />
      ))}

      {/* 全新用户引导：所有模块都为空时给出第一步建议 */}
      {finances.incomes.length === 0 &&
        finances.expenses.length === 0 &&
        finances.savings.length === 0 &&
        finances.debts.length === 0 &&
        finances.budgets.length === 0 && (
          <p className="px-1 text-center text-[13px] leading-relaxed text-[hsl(var(--ink-faint))]">
            从「{names.income}」记一笔开始，财产页就会活起来
          </p>
        )}
    </div>
  )

  const detailHeader = (key: DetailView, Icon: LucideIcon, tint: string, extra?: React.ReactNode) => (
    <div className="mb-3">
      <button
        onClick={() => go('home')}
        aria-label="返回财产首页"
        className="ios-press-sm flex shrink-0 cursor-pointer items-center gap-0.5 rounded-full bg-[hsl(var(--stepper))] py-1.5 pl-2 pr-3.5 text-[14px] font-bold text-[hsl(var(--ink))] border border-[hsl(var(--hairline)/0.8)]"
      >
        <ChevronLeft className="h-4 w-4" strokeWidth={2.8} />
        财产
      </button>
      <div className="mt-2 flex items-center gap-2.5 px-1">
        <span
          className="flex h-9 w-9 items-center justify-center rounded-xl"
          style={{ backgroundColor: `hsl(${tint} / 0.14)`, color: `hsl(${tint})` }}
        >
          <Icon className="h-[18px] w-[18px]" strokeWidth={2.2} />
        </span>
        <h2 className="text-[20px] font-bold tracking-tight">{names[key]}</h2>
        {extra && <span className="ml-auto">{extra}</span>}
      </div>
    </div>
  )

  const budgetDetail = (
    <div>
      {detailHeader('budget', PieChart, '256 65% 52%')}
      <TotalBudgetCard
        total={finances.totalBudget}
        confirmedSum={finances.budgets.reduce((n, b) => n + (b.confirmed ? b.amount : 0), 0)}
        flexCount={finances.budgets.filter((b) => !b.confirmed).length}
        fm={fm}
        onAdd={() => setAddMoneyOpen(true)}
        onEdit={() => setTotalBudgetOpen(true)}
      />
      <div className="mt-3 space-y-3">
        {finances.budgets.map((b, i) => {
          const color = DOMAIN_COLORS[i % DOMAIN_COLORS.length]
          // 每月额度：手动输入的金额
          const quota = b.amount
          // 所选月份已用：支出记录中分类与看板同名的合计
          const spent = monthExpenseByCategory(b.name, selMonth)
          const usedPct = quota > 0 ? Math.min(100, (spent / quota) * 100) : spent > 0 ? 100 : 0
          const over = spent > quota && quota > 0
          return (
            <div
              key={b.id}
              role="button"
              tabIndex={0}
              aria-label={`编辑${b.name}预算`}
              onClick={() => setEditBudgetId(b.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  setEditBudgetId(b.id)
                }
              }}
              className="relative w-full cursor-pointer rounded-[18px] bg-white px-4 py-3.5 border border-[hsl(var(--hairline)/0.8)]"
              style={{
                // 彩色叠在不透明卡片底色上，避免半透明块透出背景（马力欧主题下会透出蓝天）
                backgroundImage: `linear-gradient(${color}1A, ${color}1A)`,
              }}
            >
              <div className="flex items-center gap-3">
                <span className="min-w-0 flex-1 truncate text-[16px] font-semibold">
                  {b.name}
                  {b.confirmed && (
                    <span className="ml-1.5 inline-flex -translate-y-px items-center gap-0.5 rounded-full bg-[hsl(var(--fill))] px-1.5 py-px align-middle text-[10px] font-semibold text-[hsl(var(--ink))]">
                      <BadgeCheck className="h-3 w-3" strokeWidth={2.4} aria-hidden />
                      已确认
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-[17px] font-bold tabular-nums" style={{ color }}>
                  {fm(quota)}
                </span>
              </div>
              {/* 本月实际支出 vs 预算额度：统一 ProgressBar 规范 */}
              <ProgressBar
                value={usedPct}
                color={over ? 'hsl(var(--red))' : color}
                track="hsl(var(--card)/0.7)"
                ariaLabel={`${b.name} 预算使用`}
                className="mt-2"
              />
              <p
                className={`mt-1 text-[12px] font-medium tabular-nums ${
                  over ? 'text-[hsl(var(--red))]' : 'text-[hsl(var(--ink-soft))]'
                }`}
              >
                {parseInt(selMonth.slice(5, 7), 10)}月已用 {fm(spent)}
                {over ? ` · 超支 ${fm(spent - quota)}` : quota > 0 ? ` · 剩余 ${fm(Math.max(0, quota - spent))}` : ''}
              </p>
            </div>
          )
        })}
        {finances.budgets.length === 0 && <EmptyHint text={`还没有${names.budget}看板，点下面添加一个吧`} />}
        {finances.budgets.length > 0 && (
          <p className="px-1 text-[12px] leading-relaxed text-[hsl(var(--ink-faint))]">
            提示：支出记录选择与看板同名的分类，即可自动计入「本月已用」
          </p>
        )}
      </div>
      <AddButton label={`添加${names.budget}`} onClick={onAddBudget} />
    </div>
  )

  const moneyDetail = (kind: 'income' | 'expense' | 'saving') => {
    const list = kind === 'income' ? finances.incomes : kind === 'expense' ? finances.expenses : finances.savings
    const name = names[kind]
    const Icon = kind === 'income' ? TrendingUp : kind === 'expense' ? TrendingDown : PiggyBank
    const tint = kind === 'income' ? '165 70% 32%' : kind === 'expense' ? '26 85% 45%' : '205 75% 45%'
    const onAdd = kind === 'income' ? onAddIncome : kind === 'expense' ? onAddExpense : onAddSaving
    const onUpdate = kind === 'income' ? onUpdateIncome : kind === 'expense' ? onUpdateExpense : onUpdateSaving
    const onRemove = kind === 'income' ? onRemoveIncome : kind === 'expense' ? onRemoveExpense : onRemoveSaving
    const monthList = list.filter((b) => b.date.startsWith(selMonth))
    const sorted = [...monthList].sort((a, b) => b.date.localeCompare(a.date))
    /* 分类分组（收入/支出）：同一类聚在一块，每类一个固定颜色；
     * 颜色跟随分类来源列表的位次（支出=分类模块列表，收入=预设列表），列表外的历史名字按名称散列取色 */
    const groupable = kind !== 'saving'
    const catOrder =
      kind === 'expense' ? finances.categories.map((c) => c.name) : INCOME_CATEGORIES
    const colorOfCategory = (cat: string) => moneyCategoryColor(cat, catOrder)
    const groups: { cat: string; color: string; total: number; items: MoneyBoard[] }[] = []
    if (groupable) {
      const byCat = new Map<string, MoneyBoard[]>()
      for (const b of sorted) {
        const cat = b.category?.trim() || '未分类'
        byCat.set(cat, [...(byCat.get(cat) ?? []), b])
      }
      const keys = [...byCat.keys()].sort((a, b) => {
        const ia = catOrder.indexOf(a)
        const ib = catOrder.indexOf(b)
        if (a === '未分类') return 1
        if (b === '未分类') return -1
        if (ia >= 0 && ib >= 0) return ia - ib
        if (ia >= 0) return -1
        if (ib >= 0) return 1
        return a.localeCompare(b, 'zh-CN')
      })
      for (const cat of keys) {
        const items = byCat.get(cat)!
        groups.push({
          cat,
          color: cat === '未分类' ? '#9B948A' : colorOfCategory(cat),
          total: items.reduce((n, b) => n + b.amount, 0),
          items,
        })
      }
    }
    return (
      <div>
        {detailHeader(kind, Icon, tint)}
        <div
          data-hero
          className="rounded-[18px] bg-[hsl(var(--hero))] p-5 border border-[hsl(var(--hairline)/0.8)]"
        >
          <p className="text-[14px] font-medium text-[hsl(var(--hero-ink)/0.72)]">全部{name}</p>
          <p className="mt-1 text-[36px] font-black tracking-tight text-[hsl(var(--hero-ink))]">
            {fm(sumAll(list))}
          </p>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <StatDuo
            label={`${parseInt(selMonth.slice(5, 7), 10)}月${name}`}
            amount={sumInMonth(list, selMonth)}
            fm={fm}
          />
          <StatDuo label={`${selYear}年${name}`} amount={sumInYear(list, selYear)} fm={fm} />
        </div>
        <div className="mt-3 space-y-3">
          {groupable
            ? groups.map((g) => (
                <div key={g.cat}>
                  {/* 分类组头：色点 + 类名 + 该类合计，颜色与该类的记录角标一致 */}
                  <div className="mb-1.5 flex items-center gap-2 px-1">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: g.color }}
                      aria-hidden
                    />
                    <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-[hsl(var(--ink-soft))]">
                      {g.cat}
                    </span>
                    <span
                      className="font-num shrink-0 text-[13px] font-semibold tabular-nums"
                      style={{ color: g.color }}
                    >
                      {fm(g.total)}
                    </span>
                  </div>
                  <div className="space-y-3">
                    {g.items.map((b) => (
                      <MoneyCard
                        key={b.id}
                        name={b.name}
                        amount={b.amount}
                        date={b.date}
                        category={b.category}
                        categoryColor={g.cat === '未分类' ? undefined : g.color}
                        tint={tint}
                        fm={fm}
                        onEdit={() => setEditRecordId(b.id)}
                      />
                    ))}
                  </div>
                </div>
              ))
            : sorted.map((b) => (
                <MoneyCard
                  key={b.id}
                  name={b.name}
                  amount={b.amount}
                  date={b.date}
                  category={b.category}
                  tint={tint}
                  fm={fm}
                  onEdit={() => setEditRecordId(b.id)}
                />
              ))}
          {list.length === 0 && <EmptyHint text={`还没有${name}记录，点下面添加一条吧`} />}
          {list.length > 0 && monthList.length === 0 && (
            <EmptyHint text={`${parseInt(selMonth.slice(5, 7), 10)}月没有${name}记录`} />
          )}
        </div>
        <AddButton label={`添加${name}`} onClick={onAdd} />
        {/* 支出页额外显示分类构成（收在具体项目下方） */}
        {kind === 'expense' && (
          <div className="mt-3">
            <CategoryBreakdown
              list={finances.expenses}
              prefix={selMonth}
              title={`${parseInt(selMonth.slice(5, 7), 10)}月${name}构成`}
              fm={fm}
              colorOf={colorOfCategory}
            />
          </div>
        )}
      </div>
    )
  }

  const debtDetail = (
    <div>
      {detailHeader('debt', CreditCard, '344 70% 48%')}
      <div
        data-hero
        className="rounded-[18px] bg-[hsl(var(--hero))] p-5 border border-[hsl(var(--hairline)/0.8)]"
      >
        <p className="text-[14px] font-medium text-[hsl(var(--hero-ink)/0.72)]">全部{names.debt}</p>
        <p className="mt-1 text-[36px] font-black tracking-tight text-[hsl(var(--hero-ink))]">
          {fm(totalDebt)}
        </p>
      </div>
      <div className="mt-3 space-y-3">
        {finances.debts.map((d) => (
          <MoneyCard
            key={d.id}
            name={d.name}
            amount={d.amount}
            dueDate={d.dueDate}
            fm={fm}
            onEdit={() => setEditRecordId(d.id)}
          />
        ))}
        {finances.debts.length === 0 && <EmptyHint text={`还没有${names.debt}记录，点下面添加一条吧`} />}
      </div>
      <AddButton label={`添加${names.debt}`} onClick={onAddDebt} />
    </div>
  )

  /* 收支速览明细：今日 / 本周 / 本月的收入或支出，含分类构成圆环与分类分组明细；
   * 时间范围与首页速览卡同源（flowRange），在这里切换返回后口径保持 */
  const flowDetail = (kind: 'income' | 'expense') => {
    const list = kind === 'income' ? finances.incomes : finances.expenses
    const name = kind === 'income' ? names.income : names.expense
    const Icon = kind === 'income' ? TrendingUp : TrendingDown
    const tint = kind === 'income' ? '165 70% 32%' : '26 85% 45%'
    const catOrder = kind === 'expense' ? expenseCatOrder : INCOME_CATEGORIES
    const colorOfCategory = (cat: string) => moneyCategoryColor(cat, catOrder)
    const rangeLabel = FLOW_RANGE_LABEL[flowRange]
    const inRange = [...listInFlowRange(list)].sort((a, b) => b.date.localeCompare(a.date))
    // 分类分组：与二级页同一套取色与排序规则，圆环、组头、记录卡三者同色
    const byCat = new Map<string, MoneyBoard[]>()
    for (const b of inRange) {
      const cat = b.category?.trim() || '未分类'
      byCat.set(cat, [...(byCat.get(cat) ?? []), b])
    }
    const keys = [...byCat.keys()].sort((a, b) => {
      const ia = catOrder.indexOf(a)
      const ib = catOrder.indexOf(b)
      if (a === '未分类') return 1
      if (b === '未分类') return -1
      if (ia >= 0 && ib >= 0) return ia - ib
      if (ia >= 0) return -1
      if (ib >= 0) return 1
      return a.localeCompare(b, 'zh-CN')
    })
    const groups = keys.map((cat) => {
      const items = byCat.get(cat)!
      return {
        cat,
        color: cat === '未分类' ? '#9B948A' : colorOfCategory(cat),
        total: items.reduce((n, b) => n + b.amount, 0),
        items,
      }
    })
    const rangeTotal = inRange.reduce((n, b) => n + b.amount, 0)
    return (
      <div>
        {detailHeader(kind, Icon, tint)}
        <SegmentedControl
          value={flowRange}
          onChange={setFlowRange}
          options={[
            { value: 'today', label: '今日' },
            { value: 'week', label: '本周' },
            { value: 'month', label: '本月' },
          ]}
          ariaLabel="收支明细时间范围"
        />
        <div
          data-hero
          className="mt-3 rounded-[18px] bg-[hsl(var(--hero))] p-5 border border-[hsl(var(--hairline)/0.8)]"
        >
          <p className="text-[14px] font-medium text-[hsl(var(--hero-ink)/0.72)]">
            {rangeLabel}{name}
          </p>
          <p className="mt-1 text-[36px] font-black tracking-tight text-[hsl(var(--hero-ink))]">
            {fm(rangeTotal)}
          </p>
          <p className="mt-1 text-[12px] font-medium text-[hsl(var(--hero-ink)/0.5)]">
            共 {inRange.length} 笔
          </p>
        </div>
        {/* 分类构成圆环：与下方分组明细同色 */}
        <CategoryBreakdown
          list={inRange}
          prefix=""
          title={`${rangeLabel}${name}构成`}
          fm={fm}
          colorOf={colorOfCategory}
        />
        <div className="mt-3 space-y-3">
          {groups.map((g) => (
            <div key={g.cat}>
              <div className="mb-1.5 flex items-center gap-2 px-1">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: g.color }}
                  aria-hidden
                />
                <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-[hsl(var(--ink-soft))]">
                  {g.cat}
                </span>
                <span
                  className="font-num shrink-0 text-[13px] font-semibold tabular-nums"
                  style={{ color: g.color }}
                >
                  {fm(g.total)}
                </span>
              </div>
              <div className="space-y-3">
                {g.items.map((b) => (
                  <MoneyCard
                    key={b.id}
                    name={b.name}
                    amount={b.amount}
                    date={b.date}
                    category={b.category}
                    categoryColor={g.cat === '未分类' ? undefined : g.color}
                    tint={tint}
                    fm={fm}
                    onEdit={() => setEditRecordId(b.id)}
                  />
                ))}
              </div>
            </div>
          ))}
          {inRange.length === 0 && <EmptyHint text={`${rangeLabel}还没有${name}记录`} />}
        </div>
        <AddButton label={`添加${name}`} onClick={kind === 'income' ? onAddIncome : onAddExpense} />
      </div>
    )
  }

  /* 全部资产总览：点首页资产卡进入，月度 / 年度各项数据 + 分类构成 + 明细；
   * 口径、月份、年份全部来自共享的 amtMode / selMonth / selYear，与其他板块实时同步 */
  const assetsOverview = (() => {
    const boardMode = amtMode
    const prefix = boardMode === 'month' ? selMonth : String(selYear)
    const inPeriod = (list: MoneyBoard[]) => list.filter((b) => b.date.startsWith(prefix))
    const periodLabel =
      boardMode === 'month'
        ? `${selMonth.slice(0, 4)}年${parseInt(selMonth.slice(5, 7), 10)}月`
        : `${selYear}年`
    const sections = [
      { key: 'income' as const, label: names.income, list: inPeriod(finances.incomes) },
      { key: 'expense' as const, label: names.expense, list: inPeriod(finances.expenses) },
      { key: 'saving' as const, label: names.saving, list: inPeriod(finances.savings) },
    ]
    return (
      <div>
        {detailHeader('assets', Wallet, 'var(--ink)')}
        <SegmentedControl
          value={amtMode}
          onChange={setAmtMode}
          options={[
            { value: 'month', label: '月度' },
            { value: 'year', label: '年度' },
          ]}
          ariaLabel="切换月度或年度数据"
        />
        {/* 具体时间切换已提升到一级页面（全部资产卡片上方），此处不再重复 */}
        {/* 各项数据汇总 */}
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          {sections.map((s) => (
            <StatDuo key={s.key} label={`${s.label} · ${periodLabel}`} amount={sumAll(s.list)} fm={fm} />
          ))}
          <StatDuo label={`当前${names.debt}`} amount={totalDebt} fm={fm} />
        </div>
        {/* 分类构成（细分）：圆环颜色与二级页分类列表同源，同类同色 */}
        <CategoryBreakdown
          list={inPeriod(finances.expenses)}
          prefix={prefix}
          title={`${names.expense}构成 · ${periodLabel}`}
          fm={fm}
          colorOf={(c) => moneyCategoryColor(c, expenseCatOrder)}
        />
        <CategoryBreakdown
          list={inPeriod(finances.incomes)}
          prefix={prefix}
          title={`${names.income}构成 · ${periodLabel}`}
          fm={fm}
          colorOf={(c) => moneyCategoryColor(c, INCOME_CATEGORIES)}
        />
        {/* 无收支数据时不再显示空提示条 */}
      </div>
    )
  })()

  /* 分类管理：预算看板与支出记录共用的分类来源；分类只能在这里添加 */
  const categoryDetail = (
    <div>
      {detailHeader('category', Tags, '52 96% 40%')}
      <p className="mb-3 px-1 text-[13px] leading-relaxed text-[hsl(var(--ink-faint))]">
        {names.budget}看板和{names.expense}记录的分类从这里选择，不能随意自行添加
      </p>
      <div className="space-y-3">
        {finances.categories.map((c) => {
          const usedBy =
            finances.budgets.filter((b) => b.name === c.name).length +
            finances.expenses.filter((e) => e.category === c.name).length
          return (
            <div
              key={c.id}
              role="button"
              tabIndex={0}
              aria-label={`编辑分类 ${c.name}`}
              onClick={() => setEditCategoryId(c.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  setEditCategoryId(c.id)
                }
              }}
              className="flex w-full cursor-pointer items-center gap-3 rounded-[18px] bg-white px-4 py-3.5 border border-[hsl(var(--hairline)/0.8)]"
            >
              <span className="min-w-0 flex-1 truncate text-[16px] font-semibold">{c.name}</span>
              <span className="shrink-0 text-[13px] font-medium tabular-nums text-[hsl(var(--ink-faint))]">
                {usedBy > 0 ? `${usedBy} 处使用` : '未使用'}
              </span>
            </div>
          )
        })}
        {finances.categories.length === 0 && (
          <EmptyHint text={`还没有分类，点下面添加一个吧`} />
        )}
      </div>
      <AddButton
        label={`添加${names.category}`}
        onClick={() => setEditCategoryId(onAddCategory())}
      />
    </div>
  )

  return (
    <div className="space-y-3 pt-2 pb-4">
      {/* 时间切换统一传送到顶行居中（日期与设置之间）：一级/总览随口径（月度选月、年度选年），
       * 收支储与预算二级页恒为月份步进器（只保留年月），负债/分类无时间维度不显示 */}
      <HeaderExtra>
        {view === 'home' || view === 'assets' ? (
          amtMode === 'year' ? (
            <YearPickerBar year={selYear} onChange={setSelYear} />
          ) : (
            <MonthPickerBar month={selMonth} onChange={setSelMonth} />
          )
        ) : view === 'budget' || view === 'income' || view === 'expense' || view === 'saving' ? (
          <MonthPickerBar month={selMonth} onChange={setSelMonth} />
        ) : null}
      </HeaderExtra>
      {view === 'home' && homeView}
      {view === 'assets' && assetsOverview}
      {view === 'budget' && budgetDetail}
      {view === 'income' && moneyDetail('income')}
      {view === 'expense' && moneyDetail('expense')}
      {view === 'saving' && moneyDetail('saving')}
      {view === 'debt' && debtDetail}
      {view === 'category' && categoryDetail}
      {view === 'flowIncome' && flowDetail('income')}
      {view === 'flowExpense' && flowDetail('expense')}

      {/* 模块重命名面板：长按模块卡弹出 */}
      <EditSheet open={renameKey !== null} onClose={() => setRenameKey(null)} title="重命名模块">
        {renameKey && (
          <EditNameRow value={names[renameKey]} onChange={(v) => onRenameModule(renameKey, v)} />
        )}
      </EditSheet>

      {/* 预算看板编辑面板：点预算卡弹出 */}
      <BudgetEditSheet
        board={finances.budgets.find((b) => b.id === editBudgetId)}
        color={
          DOMAIN_COLORS[
            Math.max(0, finances.budgets.findIndex((b) => b.id === editBudgetId)) %
              DOMAIN_COLORS.length
          ]
        }
        categories={finances.categories}
        categoryName={names.category}
        onUpdate={onUpdateBudget}
        onSetAmount={onSetBudgetAmount}
        onSetConfirmed={onSetBudgetConfirmed}
        onRemove={onRemoveBudget}
        onClose={() => setEditBudgetId(null)}
      />

      {/* 分类编辑面板：点分类行弹出，重命名级联到预算和支出 */}
      <EditSheet
        open={!!editingCategory}
        onClose={() => setEditCategoryId(null)}
        title={`编辑${names.category}`}
        onDelete={
          editingCategory
            ? () => {
                onRemoveCategory(editingCategory.id)
                setEditCategoryId(null)
              }
            : undefined
        }
        deleteLabel={`删除${names.category}`}
        deleteConfirmTitle={`删除${names.category}「${editingCategory?.name ?? ''}」？已关联的预算看板和支出记录会保留原名，不再联动。`}
      >
        {editingCategory && (
          <EditNameRow
            value={editingCategory.name}
            onChange={(v) => onRenameCategory(editingCategory.id, v)}
          />
        )}
      </EditSheet>

      {/* 收支 / 储蓄记录编辑面板：点记录卡弹出；首页快捷记账新建的记录也走这里 */}
      <MoneyEditSheet
        board={editingRecord?.board}
        title={`编辑${editingRecord ? names[editingRecord.kind] : ''}记录`}
        withDate
        categories={
          editingRecord?.kind === 'income'
            ? INCOME_CATEGORIES
            : editingRecord?.kind === 'expense'
              ? finances.categories.map((c) => c.name)
              : undefined
        }
        categoryManaged={editingRecord?.kind === 'expense'}
        categoryModuleName={names.category}
        onUpdate={(patch) => {
          if (!editRecordId || !editingRecord) return
          if (editingRecord.kind === 'income') onUpdateIncome(editRecordId, patch)
          else if (editingRecord.kind === 'expense') onUpdateExpense(editRecordId, patch)
          else onUpdateSaving(editRecordId, patch)
        }}
        onRemove={() => {
          if (!editRecordId || !editingRecord) return
          if (editingRecord.kind === 'income') onRemoveIncome(editRecordId)
          else if (editingRecord.kind === 'expense') onRemoveExpense(editRecordId)
          else onRemoveSaving(editRecordId)
        }}
        onClose={closeRecordSheet}
      />

      {/* 总预算「+」：给总预算池加钱，未确认看板自动增加 */}
      <AddMoneySheet
        open={addMoneyOpen}
        total={finances.totalBudget}
        fm={fm}
        onAdd={(delta) => onAddBudgetMoney(delta)}
        onClose={() => setAddMoneyOpen(false)}
      />

      {/* 总预算编辑：直接修改总预算池 */}
      <EditSheet
        open={totalBudgetOpen}
        onClose={() => setTotalBudgetOpen(false)}
        title="编辑月度预算"
      >
        {totalBudgetOpen && (
          <div className="space-y-3" key={String(totalBudgetOpen)}>
            <label className="block">
              <span className="text-[12px] font-medium text-[hsl(var(--ink-soft))]">每月预算</span>
              <AmountInput
                value={finances.totalBudget}
                onCommit={(v) => onSetTotalBudget(v)}
                ariaLabel="每月预算"
              />
            </label>
            <p className="text-[12px] leading-relaxed text-[hsl(var(--ink-faint))]">
              各子预算总和始终等于月度预算：已确认的看板金额固定，其余未确认看板自动均分剩余额度
            </p>
          </div>
        )}
      </EditSheet>

      {/* 负债编辑面板：点负债卡弹出 */}
      <MoneyEditSheet
        board={
          view === 'debt'
            ? finances.debts
                .filter((d) => d.id === editRecordId)
                .map((d) => ({ id: d.id, name: d.name, amount: d.amount, date: '' }))[0]
            : undefined
        }
        title={`编辑${names.debt}`}
        withDueDate
        dueDate={finances.debts.find((d) => d.id === editRecordId)?.dueDate ?? ''}
        onUpdate={(patch) => {
          if (!editRecordId) return
          onUpdateDebt(editRecordId, { name: patch.name, amount: patch.amount, dueDate: patch.date })
        }}
        onRemove={() => {
          if (editRecordId) onRemoveDebt(editRecordId)
        }}
        onClose={() => setEditRecordId(null)}
        deleteConfirmTitle={`删除「${finances.debts.find((d) => d.id === editRecordId)?.name ?? ''}」？`}
      />

      {/* 快捷记账悬浮按钮：仅财产首页显示；点击展开「记支出 / 记收入」，选中即弹编辑面板。
          选项常驻 DOM、用 data-open 驱动纯 CSS 过渡（合成器执行），主按钮旋转也是 CSS：
          不用 JS 弹簧/WAAPI，避免 iOS 上动画提交帧闪一下。背板只是透明点击层，不做渐显。
          与底部导航同款定位数学：fixed 宽度 390（设计宽）+ 按舞台缩放，右缘对齐舞台 */}
      {view === 'home' &&
        createPortal(
          <>
            {fabOpen && (
              <div className="fixed inset-0 z-30" onClick={() => setFabOpen(false)} aria-hidden />
            )}
            <div
              className="pointer-events-none fixed bottom-0 z-40"
              style={{
                width: 390,
                left: `calc(50vw - ${(390 * stageScale) / 2}px)`,
                transform: `scale(${stageScale})`,
                transformOrigin: 'bottom left',
              }}
            >
              <div className="absolute bottom-[calc(env(safe-area-inset-bottom)+92px)] right-4 flex flex-col items-end gap-2.5">
                <button
                  type="button"
                  data-open={fabOpen}
                  onClick={() => quickAdd('expense')}
                  aria-label={`记一笔${names.expense}`}
                  aria-hidden={!fabOpen}
                  tabIndex={fabOpen ? 0 : -1}
                  className="fab-pill pointer-events-auto flex cursor-pointer items-center gap-2 rounded-full bg-white py-2.5 pl-3 pr-4 text-[15px] font-bold text-[hsl(var(--ink))] shadow-[0_6px_20px_hsl(var(--ink)/0.18)]"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[hsl(var(--red)/0.12)] text-[hsl(var(--red))]">
                    <TrendingDown className="h-4 w-4" strokeWidth={2.4} aria-hidden />
                  </span>
                  记{names.expense}
                </button>
                <button
                  type="button"
                  data-open={fabOpen}
                  onClick={() => quickAdd('income')}
                  aria-label={`记一笔${names.income}`}
                  aria-hidden={!fabOpen}
                  tabIndex={fabOpen ? 0 : -1}
                  className="fab-pill pointer-events-auto flex cursor-pointer items-center gap-2 rounded-full bg-white py-2.5 pl-3 pr-4 text-[15px] font-bold text-[hsl(var(--ink))] shadow-[0_6px_20px_hsl(var(--ink)/0.18)]"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[hsl(var(--green)/0.12)] text-[hsl(var(--green))]">
                    <TrendingUp className="h-4 w-4" strokeWidth={2.4} aria-hidden />
                  </span>
                  记{names.income}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    navigator.vibrate?.(6)
                    setFabOpen((v) => !v)
                  }}
                  aria-label={fabOpen ? '收起快捷记账' : '快捷记账'}
                  aria-expanded={fabOpen}
                  className="ios-press-sm pointer-events-auto flex h-14 w-14 cursor-pointer items-center justify-center rounded-full bg-[hsl(var(--btn))] text-[hsl(var(--on-btn))] shadow-[0_8px_24px_hsl(var(--ink)/0.3)]"
                >
                  <span className="fab-icon flex items-center justify-center" data-open={fabOpen}>
                    <Plus className="h-6 w-6" strokeWidth={2.6} aria-hidden />
                  </span>
                </button>
              </div>
            </div>
          </>,
          document.body,
        )}
    </div>
  )
}

function EmptyHint({ text }: { text: string }) {
  return (
    <div className="rounded-[18px] bg-white px-4 py-8 text-center text-[14px] font-medium text-[hsl(var(--ink-soft))] border border-[hsl(var(--hairline)/0.8)]">
      {text}
    </div>
  )
}

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="ios-press mt-3 flex min-h-14 w-full cursor-pointer items-center justify-center gap-1.5 rounded-[18px] bg-white py-4 text-[16px] font-medium text-[hsl(var(--ink))] border border-[hsl(var(--hairline)/0.8)]"
    >
      <CirclePlus className="h-5 w-5" aria-hidden />
      {label}
    </button>
  )
}

/** 月份选择器：居中纯文字步进器（无底框），‹ › 逐月切换，中间点按弹出系统月份选择器 */
function MonthPickerBar({
  month,
  onChange,
  className = '',
}: {
  month: string
  onChange: (m: string) => void
  className?: string
}) {
  const y = parseInt(month.slice(0, 4), 10)
  const m = parseInt(month.slice(5, 7), 10)
  const shift = (delta: number) => {
    const d = new Date(y, m - 1 + delta, 1)
    onChange(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
    navigator.vibrate?.(6)
  }
  const btn =
    'ios-press-sm flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[hsl(var(--ink)/0.5)] active:bg-[hsl(var(--ink)/0.08)] active:text-[hsl(var(--ink))]'
  return (
    <div
      className={`flex w-full items-center justify-between rounded-full bg-[hsl(var(--stepper))] p-1 border border-[hsl(var(--hairline)/0.8)] ${className}`}
    >
      <button type="button" onClick={() => shift(-1)} aria-label="上个月" className={btn}>
        <ChevronLeft className="h-4 w-4" strokeWidth={2.8} />
      </button>
      <span className="font-num relative flex flex-1 items-center justify-center gap-1 text-[15px] font-bold tabular-nums text-[hsl(var(--ink))]">
        {y}年{m}月
        <input
          type="month"
          value={month}
          onChange={(e) => e.target.value && onChange(e.target.value)}
          aria-label="选择月份"
          className="absolute inset-0 h-full w-full cursor-pointer text-[16px] opacity-0"
        />
      </span>
      <button type="button" onClick={() => shift(1)} aria-label="下个月" className={btn}>
        <ChevronRight className="h-4 w-4" strokeWidth={2.8} />
      </button>
    </div>
  )
}

/** 年份选择器：居中纯文字步进器（复用 YearBadge），‹ › 逐年切换 */
function YearPickerBar({
  year,
  onChange,
  className = '',
}: {
  year: number
  onChange: (y: number) => void
  className?: string
}) {
  return (
    <div className={`flex w-full ${className}`}>
      <YearBadge year={year} onChange={onChange} ariaLabel="选择年份" />
    </div>
  )
}

function StatDuo({ label, amount, fm }: { label: string; amount: number; fm: (n: number) => string }) {
  return (
    <div className="rounded-[18px] bg-white p-5 border border-[hsl(var(--hairline)/0.8)]">
      <p className="text-[12px] font-medium text-[hsl(var(--ink-soft))]">{label}</p>
      <p className="mt-0.5 text-[20px] font-bold tracking-tight tabular-nums text-[hsl(var(--ink))]">
        {fm(amount)}
      </p>
    </div>
  )
}

/** 还款日提示：临近 3 天橙色，逾期红色 */
function dueBadge(dueDate: string): { text: string; cls: string } | null {
  const [y, m, d] = dueDate.split('-').map((v) => parseInt(v, 10))
  if (!y || !m || !d) return null
  const days = Math.ceil((new Date(y, m - 1, d, 23, 59, 59).getTime() - Date.now()) / 86_400_000)
  const label = `${m}月${d}日还款`
  if (days < 0) return { text: `${label} · 已逾期 ${-days} 天`, cls: 'text-[hsl(var(--red))]' }
  if (days <= 3) return { text: `${label} · 剩 ${days} 天`, cls: 'text-[hsl(var(--orange))]' }
  return { text: label, cls: 'text-[hsl(var(--ink-soft))]' }
}

/** 模块卡：点按进入详情，长按弹出重命名面板 */
function ModuleCard({
  name,
  Icon,
  pastel,
  summary,
  onOpen,
  onRename,
}: {
  name: string
  Icon: LucideIcon
  pastel: string
  summary: string
  onOpen: () => void
  onRename: () => void
}) {
  const lp = useLongPress(onRename)
  return (
    <motion.div
      role="button"
      tabIndex={0}
      aria-label={`进入${name}，长按可重命名`}
      data-pastel
      {...lp.handlers}
      onTap={() => {
        if (!lp.swallowTap()) onOpen()
      }}
      style={{ backgroundColor: `hsl(${pastel})` }}
      className="flex w-full cursor-pointer items-center gap-3.5 rounded-[18px] px-5 py-5 text-left border border-[hsl(var(--hairline)/0.8)]"
    >
      <span
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
        style={{ backgroundColor: 'rgba(255,255,255,0.66)', color: 'hsl(var(--p-ink))' }}
      >
        <Icon className="h-5 w-5" strokeWidth={2.2} />
      </span>
      <span className="min-w-0 flex-1 truncate text-[17px] font-semibold">{name}</span>
      <span className="font-num shrink-0 text-[16px] font-semibold tabular-nums opacity-70">
        {summary}
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 opacity-45" strokeWidth={2.4} />
    </motion.div>
  )
}

function MoneyCard({
  name,
  amount,
  date,
  category,
  categoryColor,
  dueDate,
  tint,
  fm,
  onEdit,
}: {
  name: string
  amount: number
  date?: string
  category?: string
  /** 分类角标颜色（hex）：与分类组头色点一致，同类同色 */
  categoryColor?: string
  dueDate?: string
  tint?: string
  fm: (n: number) => string
  /** 点按卡片：打开编辑面板 */
  onEdit?: () => void
}) {
  const badge = dueDate ? dueBadge(dueDate) : null
  const colored = !!categoryColor
  return (
    <div
      role={onEdit ? 'button' : undefined}
      tabIndex={onEdit ? 0 : undefined}
      aria-label={onEdit ? `编辑${name}` : undefined}
      onClick={onEdit}
      onKeyDown={
        onEdit
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onEdit()
              }
            }
          : undefined
      }
      data-pastel={colored || undefined}
      style={colored ? { backgroundColor: categoryColor } : undefined}
      className={`relative flex w-full items-center gap-3 rounded-[18px] px-4 py-3.5 border border-[hsl(var(--hairline)/0.8)] ${
        colored ? '' : 'bg-white'
      } ${onEdit ? 'cursor-pointer' : ''}`}
    >
      <div className="min-w-0 flex-1">
        <p
          className="truncate text-[16px] font-semibold"
          style={colored ? { color: 'hsl(var(--p-ink))' } : undefined}
        >
          {name}
        </p>
        <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
          {date && (
            <span
              className={`text-[12px] tabular-nums ${
                colored ? '' : 'text-[hsl(var(--ink-soft))]'
              }`}
              style={colored ? { color: 'hsl(var(--p-ink) / 0.62)' } : undefined}
            >
              {date}
            </span>
          )}
          {category && (
            <span
              className={`rounded-full px-1.5 py-px text-[10px] font-medium ${
                colored ? '' : 'bg-[hsl(var(--fill))] text-[hsl(var(--ink-soft))]'
              }`}
              style={
                colored
                  ? { backgroundColor: 'rgba(255,255,255,0.5)', color: 'hsl(var(--p-ink))' }
                  : undefined
              }
            >
              {category}
            </span>
          )}
          {badge && <span className={`text-[12px] font-medium tabular-nums ${badge.cls}`}>{badge.text}</span>}
        </div>
      </div>
      <span
        className="shrink-0 text-[17px] font-bold tabular-nums"
        style={{ color: colored ? 'hsl(var(--p-ink))' : tint ? `hsl(${tint})` : 'hsl(var(--ink))' }}
      >
        {fm(amount)}
      </span>
    </div>
  )
}

function EditNameRow({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  // 草稿式输入：聚焦期间不被 store 回显打断（中文输入法组合、全选删除重输都需要草稿态），
  // 非空内容实时提交保持联动；失焦时草稿为空则还原
  const [draft, setDraft] = useState(value)
  const focusedRef = useRef(false)
  useEffect(() => {
    if (!focusedRef.current) setDraft(value)
  }, [value])
  return (
    <label className="block">
      <span className="text-[12px] font-medium text-[hsl(var(--ink-soft))]">名称</span>
      <input
        value={draft}
        onFocus={(e) => {
          focusedRef.current = true
          // 聚焦自动全选：点击后直接输入即可覆盖原文，无需手动删除
          e.currentTarget.select()
        }}
        onChange={(e) => {
          const v = e.target.value
          setDraft(v)
          if (v.trim()) onChange(v)
        }}
        onBlur={() => {
          focusedRef.current = false
          if (!draft.trim()) setDraft(value)
        }}
        maxLength={12}
        aria-label="名称"
        className="mt-1 w-full rounded-xl bg-[hsl(var(--fill))] px-3 py-2.5 text-[16px] font-semibold outline-none"
      />
    </label>
  )
}

/** 分类选择网格：收支记录与预算看板共用。两列等宽大按钮（半宽、52px 高、16px 字），
 *  整格可点，选中格加深色填充 + 对勾，比小胶囊好按得多 */
function CategoryPicker({
  options,
  value,
  onSelect,
}: {
  options: string[]
  value: string
  onSelect: (v: string) => void
}) {
  return (
    <div className="mt-2 grid grid-cols-2 gap-2.5">
      {options.map((c) => {
        const active = value === c
        return (
          <button
            key={c}
            type="button"
            onClick={() => {
              navigator.vibrate?.(6)
              onSelect(c)
            }}
            aria-pressed={active}
            className={`ios-press-sm flex min-h-[52px] cursor-pointer items-center justify-center gap-1.5 rounded-2xl px-3 py-3 text-[16px] font-semibold ${
              active
                ? 'bg-[hsl(var(--btn))] text-[hsl(var(--on-btn))] shadow-[0_2px_8px_hsl(var(--btn)/0.35)]'
                : 'bg-[hsl(var(--fill))] text-[hsl(var(--ink))]'
            }`}
          >
            {active && <Check className="h-[18px] w-[18px] shrink-0" strokeWidth={2.6} aria-hidden />}
            <span className="truncate">{c}</span>
          </button>
        )
      })}
    </div>
  )
}

/** 金额草稿输入：输入过程中保留原始字符串，合法时实时提交，失焦还原 */
function AmountInput({
  value,
  onCommit,
  big,
  ariaLabel = '金额',
}: {
  value: number
  onCommit: (v: number) => void
  big?: boolean
  ariaLabel?: string
}) {
  const [draft, setDraft] = useState(value === 0 ? '' : String(value))
  return (
    <input
      type="text"
      inputMode="decimal"
      value={draft}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => {
        setDraft(e.target.value)
        const v = parseFloat(e.target.value)
        if (Number.isFinite(v) && v >= 0) onCommit(v)
      }}
      onBlur={() => {
        const v = parseFloat(draft)
        if (Number.isFinite(v) && v >= 0) onCommit(v)
        else setDraft(value === 0 ? '' : String(value))
      }}
      placeholder="0"
      aria-label={ariaLabel}
      className={
        big
          ? 'w-full min-w-0 bg-transparent text-[30px] font-extrabold tabular-nums tracking-tight text-[hsl(var(--ink))] outline-none'
          : 'mt-1 w-full rounded-xl bg-[hsl(var(--fill))] px-3 py-2.5 text-[16px] font-semibold tabular-nums outline-none'
      }
    />
  )
}

/** 记账 / 负债编辑面板：点记录卡弹出，删除收在底部 */
function MoneyEditSheet({
  board,
  title,
  onUpdate,
  onRemove,
  onClose,
  withDate,
  withDueDate,
  dueDate,
  categories,
  categoryManaged,
  categoryModuleName = '分类',
  deleteConfirmTitle = '删除这条记录？',
}: {
  board: MoneyBoard | undefined
  title: string
  onUpdate: (patch: Partial<Omit<MoneyBoard, 'id'>>) => void
  onRemove: () => void
  onClose: () => void
  withDate?: boolean
  /** 负债专用：还款日（借 date 字段通道传出） */
  withDueDate?: boolean
  dueDate?: string
  /** 收支分类预设（可自由输入自定义分类） */
  categories?: string[]
  /** 分类受「分类」模块管理：只能从列表选择，不能自由输入 */
  categoryManaged?: boolean
  categoryModuleName?: string
  deleteConfirmTitle?: string
}) {
  return (
    <EditSheet
      open={!!board}
      onClose={onClose}
      title={title}
      onDelete={board ? onRemove : undefined}
      deleteLabel="删除记录"
      deleteConfirmTitle={deleteConfirmTitle}
    >
      {board && (
        <div className="space-y-3">
          <EditNameRow value={board.name} onChange={(v) => onUpdate({ name: v })} />
          <label className="block">
            <span className="text-[12px] font-medium text-[hsl(var(--ink-soft))]">金额</span>
            <AmountInput value={board.amount} onCommit={(v) => onUpdate({ amount: v })} />
          </label>
          {withDate && (
            <label className="block">
              <span className="text-[12px] font-medium text-[hsl(var(--ink-soft))]">日期</span>
              <input
                type="date"
                value={board.date}
                onChange={(e) => onUpdate({ date: e.target.value })}
                aria-label="日期"
                className="mt-1 w-full min-w-0 rounded-xl bg-[hsl(var(--fill))] px-3 py-2.5 text-[16px] font-semibold tabular-nums outline-none"
              />
            </label>
          )}
          {withDueDate && (
            <label className="block">
              <span className="text-[12px] font-medium text-[hsl(var(--ink-soft))]">还款日（可留空）</span>
              <input
                type="date"
                value={dueDate ?? ''}
                onChange={(e) => onUpdate({ date: e.target.value })}
                aria-label="还款日"
                className="mt-1 w-full min-w-0 rounded-xl bg-[hsl(var(--fill))] px-3 py-2.5 text-[16px] font-semibold tabular-nums outline-none"
              />
            </label>
          )}
          {categories && (
            <div>
              <span className="text-[12px] font-medium text-[hsl(var(--ink-soft))]">
                分类{categoryManaged ? '（在「' + categoryModuleName + '」模块中添加）' : ''}
              </span>
              <CategoryPicker
                options={categories}
                value={board.category ?? ''}
                onSelect={(v) => onUpdate({ category: v })}
              />
              {categoryManaged && categories.length === 0 && (
                <p className="mt-1 text-[12px] text-[hsl(var(--ink-faint))]">
                  还没有分类，先到「{categoryModuleName}」模块添加
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </EditSheet>
  )
}

/** 预算看板编辑面板：点预算卡弹出；看板从分类列表选择（分类联动预算和支出），删除收在底部 */
function BudgetEditSheet({
  board,
  color,
  categories,
  categoryName = '分类',
  onUpdate,
  onSetAmount,
  onSetConfirmed,
  onRemove,
  onClose,
}: {
  board: BudgetBoard | undefined
  color: string
  /** 分类模块管理的分类列表：看板只能从中选择 */
  categories: MoneyCategory[]
  categoryName?: string
  onUpdate: (id: string, patch: Partial<Pick<BudgetBoard, 'name'>>) => void
  onSetAmount: (id: string, amount: number) => void
  /** 确认分配：金额固定不变；取消确认后重新参与自动分配 */
  onSetConfirmed: (id: string, confirmed: boolean) => void
  onRemove: (id: string) => void
  onClose: () => void
}) {
  return (
    <EditSheet
      open={!!board}
      onClose={onClose}
      title="编辑预算看板"
      onDelete={board ? () => onRemove(board.id) : undefined}
      deleteLabel="删除看板"
      deleteConfirmTitle={`删除「${board?.name ?? ''}」？`}
    >
      {board && (
        <div className="space-y-3">
          <div>
            <span className="text-[12px] font-medium text-[hsl(var(--ink-soft))]">
              分类（在「{categoryName}」模块中添加）
            </span>
            <CategoryPicker
              options={categories.map((c) => c.name)}
              value={board.name}
              onSelect={(v) => onUpdate(board.id, { name: v })}
            />
            {categories.length === 0 && (
              <p className="mt-1 text-[12px] text-[hsl(var(--ink-faint))]">
                还没有分类，先到「{categoryName}」模块添加
              </p>
            )}
            {board.name && !categories.some((c) => c.name === board.name) && (
              <p className="mt-1 text-[12px] text-[hsl(var(--ink-faint))]">
                当前「{board.name}」不在分类列表中，选择上面的分类即可联动
              </p>
            )}
          </div>
          <div>
            <div className="mb-1 flex items-baseline justify-between">
              <span className="text-[12px] font-medium text-[hsl(var(--ink-soft))]">每月额度</span>
              <span className="text-[14px] font-bold tabular-nums" style={{ color }}>
                ¥{board.amount.toLocaleString('zh-CN', { maximumFractionDigits: 2 })}
              </span>
            </div>
            {board.confirmed ? (
              <div className="flex items-center justify-between rounded-xl bg-[hsl(var(--fill))] px-3 py-2.5">
                <span className="text-[15px] font-semibold tabular-nums">
                  ¥{board.amount.toLocaleString('zh-CN', { maximumFractionDigits: 2 })}
                </span>
                <span className="text-[12px] font-medium text-[hsl(var(--ink-faint))]">已固定</span>
              </div>
            ) : (
              <div className="flex items-center gap-1 rounded-xl bg-[hsl(var(--fill))] px-3">
                <span className="text-[16px] font-bold text-[hsl(var(--ink-faint))]">¥</span>
                <AmountInput
                  value={board.amount}
                  onCommit={(v) => onSetAmount(board.id, v)}
                  ariaLabel="每月额度"
                />
              </div>
            )}
            <p className="mt-1.5 text-[12px] text-[hsl(var(--ink-faint))]">
              {board.confirmed
                ? '已确认的预算金额固定，不会随月度预算变化'
                : '未确认的看板会随月度预算和其他看板的变化自动加减'}
            </p>
          </div>
          {/* 确认分配：固定金额，不参与自动加减 */}
          <button
            type="button"
            onClick={() => onSetConfirmed(board.id, !board.confirmed)}
            aria-pressed={board.confirmed}
            aria-label={board.confirmed ? `取消确认${board.name}预算` : `确认${board.name}预算分配`}
            className={`ios-press-sm flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2.5 text-[14px] font-semibold ${
              board.confirmed
                ? 'bg-[hsl(var(--fill))] text-[hsl(var(--ink))]'
                : 'bg-[hsl(var(--fill))] text-[hsl(var(--ink-soft))]'
            }`}
          >
            <BadgeCheck className="h-4 w-4" strokeWidth={2.2} aria-hidden />
            {board.confirmed ? '已确认 · 点击取消确认' : '确认分配，固定这个金额'}
          </button>
        </div>
      )}
    </EditSheet>
  )
}

/** 总预算：独立的每月预算池，Σ子预算恒等于它；右侧「✎」改总预算、「+」加钱 */
function TotalBudgetCard({
  total,
  confirmedSum,
  flexCount,
  fm,
  onAdd,
  onEdit,
}: {
  total: number
  confirmedSum: number
  flexCount: number
  fm: (n: number) => string
  onAdd: () => void
  onEdit: () => void
}) {
  const flexSum = Math.max(0, Math.round((total - confirmedSum) * 100) / 100)
  return (
    <div
      data-hero
      className="rounded-[18px] bg-[hsl(var(--hero))] p-5 border border-[hsl(var(--hairline)/0.8)]"
    >
      <div className="flex items-center justify-between">
        <p className="text-[14px] font-medium text-[hsl(var(--hero-ink)/0.72)]">月度预算</p>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onEdit}
            aria-label="编辑月度预算"
            className="ios-press-sm flex h-7 cursor-pointer items-center justify-center rounded-full bg-[hsl(var(--hero-ink)/0.15)] px-2.5 text-[12px] font-semibold text-[hsl(var(--hero-ink)/0.72)]"
          >
            编辑
          </button>
          <button
            type="button"
            onClick={onAdd}
            aria-label="添加预算金额"
            className="ios-press-sm flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-[hsl(var(--hero-ink)/0.15)] text-[hsl(var(--hero-ink))]"
          >
            <Plus className="h-4 w-4" strokeWidth={2.6} aria-hidden />
          </button>
        </div>
      </div>
      <p className="mt-1 text-[30px] font-extrabold tabular-nums tracking-tight text-[hsl(var(--hero-ink))]">
        {fm(total)}
      </p>
      <p className="mt-0.5 text-[12px] tabular-nums text-[hsl(var(--hero-ink)/0.5)]">
        已确认 {fm(confirmedSum)} · 灵活分配 {fm(flexSum)}
        {flexCount > 0 ? `（${flexCount} 个未确认看板）` : ''}
      </p>
    </div>
  )
}

/** 总预算「+」面板：输入金额计入总预算池，未确认看板自动均分增加 */
function AddMoneySheet({
  open,
  total,
  fm,
  onAdd,
  onClose,
}: {
  open: boolean
  total: number
  fm: (n: number) => string
  onAdd: (delta: number) => void
  onClose: () => void
}) {
  const [amount, setAmount] = useState(0)
  useEffect(() => {
    if (open) setAmount(0)
  }, [open])
  return (
    <EditSheet open={open} onClose={onClose} title="添加预算金额">
      {open && (
        <div className="space-y-3" key={String(open)}>
          <label className="block">
            <span className="text-[12px] font-medium text-[hsl(var(--ink-soft))]">添加金额</span>
            <AmountInput value={amount} onCommit={setAmount} ariaLabel="添加金额" />
          </label>
          <p className="text-[12px] tabular-nums text-[hsl(var(--ink-faint))]">
            计入月度预算：{fm(total)} → {fm(Math.round((total + amount) * 100) / 100)}
            ，未确认的看板会自动均分增加
          </p>
          <button
            type="button"
            disabled={amount <= 0}
            onClick={() => {
              if (amount <= 0) return
              navigator.vibrate?.(8)
              onAdd(amount)
              onClose()
            }}
            aria-label="确认添加金额"
            className="ios-press-sm flex h-12 w-full cursor-pointer items-center justify-center rounded-[18px] bg-[hsl(var(--btn))] text-[16px] font-semibold text-[hsl(var(--on-btn))] disabled:opacity-40"
          >
            添加
          </button>
        </div>
      )}
    </EditSheet>
  )
}

/* ---------- 统计图表：收在各自二级栏里 ---------- */

/** 环形构成图：给定记录在指定期间（月/年前缀，空串为全部）内的环形占比图 + 图例。
 * groupBy='category' 按分类聚合（构成分析），'name' 按记录名称聚合（明细环形图） */
function CategoryBreakdown({
  list,
  prefix,
  title,
  fm,
  groupBy = 'category',
  colorOf,
}: {
  list: MoneyBoard[]
  /** 期间前缀：'YYYY-MM' 或 'YYYY'，空串为全部 */
  prefix: string
  title: string
  fm: (n: number) => string
  groupBy?: 'category' | 'name'
  /** 按分类名取色：传入后圆环与下方分类列表同色；缺省按金额排名取色 */
  colorOf?: (key: string) => string
}) {
  const byKey = new Map<string, number>()
  for (const b of list) {
    if (!b.date.startsWith(prefix)) continue
    const key = groupBy === 'name' ? b.name.trim() || '未命名' : b.category?.trim() || '未分类'
    byKey.set(key, (byKey.get(key) ?? 0) + b.amount)
  }
  const sorted = [...byKey.entries()].sort((a, b) => b[1] - a[1])
  // 最多 5 个扇区，其余归为「其他」，保证环形完整
  const top = sorted.slice(0, 5)
  const rest = sorted.slice(5).reduce((n, [, v]) => n + v, 0)
  const rows = rest > 0 ? [...top, ['其他', rest] as [string, number]] : top
  const total = sorted.reduce((n, [, v]) => n + v, 0)
  if (rows.length === 0 || total <= 0) return null

  const R = 40
  const C = 2 * Math.PI * R
  let acc = 0
  const segs = rows.map(([cat, amount], i) => {
    const seg = {
      cat,
      amount,
      frac: amount / total,
      offset: acc,
      // 末位「其他」是混合扇区（rest>0 时才存在），用中性灰，避免与真实分类撞色
      color: i === rows.length - 1 && rest > 0 ? '#B9B2A6' : (colorOf?.(cat) ?? DOMAIN_COLORS[i % DOMAIN_COLORS.length]),
    }
    acc += amount / total
    return seg
  })

  return (
    <div className={`${CARD} mt-3`}>
      <p className="text-[14px] font-semibold text-[hsl(var(--ink-soft))]">{title}</p>
      <div className="mt-3 flex items-center gap-4">
        {/* 环形图：中心显示总额 */}
        <div className="relative h-28 w-28 shrink-0">
          <svg
            viewBox="0 0 100 100"
            className="h-full w-full -rotate-90"
            role="img"
            aria-label={`${title}环形图：${segs.map((s) => `${s.cat} ${Math.round(s.frac * 100)}%`).join('，')}`}
          >
            <circle
              cx="50"
              cy="50"
              r={R}
              fill="none"
              stroke="hsl(var(--fill))"
              strokeWidth="15"
            />
            {segs.map((s) => (
              <circle
                key={s.cat}
                cx="50"
                cy="50"
                r={R}
                fill="none"
                stroke={s.color}
                strokeWidth="15"
                strokeDasharray={`${Math.max(0, s.frac * C - 1.2)} ${C}`}
                strokeDashoffset={-s.offset * C}
              />
            ))}
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-[10px] font-medium text-[hsl(var(--ink-faint))]">总计</span>
            <span className="font-num text-[14px] font-bold tabular-nums text-[hsl(var(--ink))]">
              {fm(total)}
            </span>
          </div>
        </div>
        {/* 图例 */}
        <div className="min-w-0 flex-1 space-y-1.5">
          {segs.map((s) => (
            <div key={s.cat} className="flex items-center gap-1.5 text-[13px] font-medium">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: s.color }}
                aria-hidden
              />
              <span className="min-w-0 flex-1 truncate text-[hsl(var(--ink))]">{s.cat}</span>
              <span className="font-num shrink-0 tabular-nums text-[hsl(var(--ink-soft))]">
                {fm(s.amount)} · {Math.round(s.frac * 100)}%
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
