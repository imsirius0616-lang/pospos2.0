import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { BottomNav, type TabKey } from '@/components/BottomNav'
import { SettingsSheet } from '@/components/SettingsSheet'
import { PointLogSheet } from '@/components/PointLogSheet'
import { Header } from '@/sections/Header'
import { YearBadge } from '@/components/YearBadge'
import { OsPanel } from '@/sections/OsPanel'
import { TaskList } from '@/sections/TaskList'
import { WeeklyVisionList } from '@/sections/WeeklyVisionList'
import { WishList } from '@/sections/WishList'
import { AssetsPanel } from '@/sections/AssetsPanel'
import { DiaryPanel } from '@/sections/DiaryPanel'
import { HistoryCalendar } from '@/sections/HistoryCalendar'
import {
  calcStreak,
  calcTotalEarned,
  isTaskDueOn,
  todayKey,
  todayPointStats,
  useCheckinStore,
} from '@/lib/store'
import { celebrateAll } from '@/lib/confetti'

/** 固定设计宽度：界面不随断点重排，只按屏幕宽度等比缩放 */
const DESIGN_WIDTH = 390

function useFixedStageScale(): number {
  const [scale, setScale] = useState(1)
  useEffect(() => {
    const update = () => setScale(Math.min(1, window.innerWidth / DESIGN_WIDTH))
    update()
    window.addEventListener('resize', update)
    window.addEventListener('orientationchange', update)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('orientationchange', update)
    }
  }, [])
  return scale
}

// GitHub Pages 静态版本：不依赖服务端登录，直接使用浏览器本地存储。
export default function Home() {
  return <AuthedHome />
}

function AuthedHome() {
  const {
    state,
    replaceState,
    resetAll,
    resetSection,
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
    addCategory,
    renameCategory,
    removeCategory,
    addDiary,
    updateDiary,
    removeDiary,
    redeem,
  } = useCheckinStore()

  const [tab, setTab] = useState<TabKey>('tasks')
  /** OS 页当前查看/编辑的年份：每年数据独立（持久化在 store，切年自动存档/取出） */
  const osYear = state.osYear
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [pointsOpen, setPointsOpen] = useState(false)
  const [penaltyToast, setPenaltyToast] = useState<string | null>(null)
  const [rewardToast, setRewardToast] = useState<string | null>(null)

  // 扣分结算：启动时与回到前台时各结算一次（幂等，历史不追溯）
  // —— 每日漏打卡按天结算；每周愿景按各自「截止周几」逐日结算
  const settleRef = useRef(settlePenalties)
  settleRef.current = settlePenalties
  useEffect(() => {
    const run = () => {
      const r = settleRef.current()
      const parts: string[] = []
      if (r.missedDeducted > 0) parts.push(`漏打卡 ${r.missedCount} 项扣 ${r.missedDeducted} 积分`)
      if (r.visionDeducted > 0) parts.push(`${r.visionCount} 个愿景未达成扣 ${r.visionDeducted} 积分`)
      if (parts.length > 0) setPenaltyToast(parts.join('，'))
    }
    run()
    const onVisible = () => {
      if (document.visibilityState === 'visible') run()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  // 目标奖励结算：进度 100% 的二级目标一次性发放积分
  const rewardRef = useRef(settleGoals)
  rewardRef.current = settleGoals
  useEffect(() => {
    const awards = rewardRef.current()
    if (awards.length > 0) {
      const total = awards.reduce((n, a) => n + a.points, 0)
      setRewardToast(
        awards.length === 1
          ? `达成目标「${awards[0].name}」 +${awards[0].points} 积分`
          : `达成 ${awards.length} 个目标，共 +${total} 积分`,
      )
    }
  }, [state.domains, state.checkins, state.finances.savings])

  // 扣分提示自动消失
  useEffect(() => {
    if (!penaltyToast) return
    const t = setTimeout(() => setPenaltyToast(null), 4000)
    return () => clearTimeout(t)
  }, [penaltyToast])

  // 奖励提示自动消失
  useEffect(() => {
    if (!rewardToast) return
    const t = setTimeout(() => setRewardToast(null), 4000)
    return () => clearTimeout(t)
  }, [rewardToast])

  // 切换标签页时回到顶部，避免带着上一页的滚动位置
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [tab])

  const stageScale = useFixedStageScale()
  const todayTasks = state.tasks.filter((task) => isTaskDueOn(task))
  const todayTaskIds = new Set(todayTasks.map((task) => task.id))
  const doneIds = (state.checkins[todayKey()] ?? [])
    .map((e) => e.id)
    .filter((id) => todayTaskIds.has(id))
  const streak = calcStreak(state.checkins)
  const allDone = todayTasks.length > 0 && doneIds.length === todayTasks.length
  const savingsTotal = state.finances.savings.reduce((n, s) => n + s.amount, 0)
  // 今日已得积分：心愿页余额卡的正反馈（与积分明细同一口径：全类型、对冲净额）
  const todayEarned = todayPointStats(state.pointLogs).earned

  // fire full-screen celebration once when the day becomes fully checked
  const prevAllDone = useRef(allDone)
  useEffect(() => {
    if (allDone && !prevAllDone.current) celebrateAll()
    prevAllDone.current = allDone
  }, [allDone])

  const stageLeft = `calc(50vw - ${(DESIGN_WIDTH * stageScale) / 2}px)`

  return (
    <div className="min-h-lvh overflow-x-hidden">
      <div
        style={{
          width: DESIGN_WIDTH,
          marginLeft: stageLeft,
          // 缩放为 1（屏幕宽 ≥390px，如 iPhone 15/16 Pro）时不挂 transform：
          // 有 transform 时整页被迫走合成层渲染路径，iOS 滚动与动画持续缴税
          ...(stageScale < 1
            ? { transform: `scale(${stageScale})`, transformOrigin: 'top left' }
            : {}),
        }}
        className="min-h-lvh px-3 pb-32"
      >

        <Header
          title={
            tab === 'os'
              ? '年度目标'
              : tab === 'tasks'
                ? state.title
                : tab === 'assets'
                  ? '财务'
                  : tab === 'diary'
                    ? '日记'
                    : '心愿'
          }
          titleExtra={
            tab === 'os' ? (
              <YearBadge year={osYear} onChange={setOsYear} ariaLabel="选择目标年份" />
            ) : undefined
          }
          subtitle={
            tab === 'os'
              ? '愿景驱动的一年'
              : tab === 'tasks'
                ? streak > 0
                  ? `已连续打卡 ${streak} 天，继续保持`
                  : '今天，从第一项开始'
                : tab === 'assets'
                  ? '资产 · 预算 · 收支 · 储蓄 · 负债'
                  : tab === 'diary'
                    ? `共 ${state.diaries.length} 篇`
                    : '打卡攒积分，兑换小心愿'
          }
          points={state.points}
          streak={streak}
          tasks={todayTasks}
          doneIds={doneIds}
          compact={tab !== 'tasks'}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenPoints={() => setPointsOpen(true)}
        />

        {/* 模块切换不做任何过渡动画，直接渲染 */}
        {tab === 'os' ? (
          <div className="mt-4">
            <OsPanel
              year={osYear}
              vision={state.vision}
              antiVision={state.antiVision}
              domains={state.domains}
              tasks={state.tasks}
              linkCtx={{ checkins: state.checkins, savingsTotal }}
              onVision={setVision}
              onAntiVision={setAntiVision}
              onAddDomain={addDomain}
              onAddTemplate={addDomainTemplate}
              onUpdateDomain={updateDomain}
              onRemoveDomain={removeDomain}
              onAddSub={addSub}
              onUpdateSub={updateSub}
              onRemoveSub={removeSub}
              onMoveDomain={moveDomain}
              onMoveSub={moveSub}
            />
          </div>
        ) : tab === 'tasks' ? (
          <div className="mt-4">
            <TaskList
              tasks={state.tasks}
              doneIds={doneIds}
              checkins={state.checkins}
              onCheckin={checkin}
              onAdd={addTask}
              onUpdate={updateTask}
              onRemove={removeTask}
            />
            <div className="mt-8">
              <WeeklyVisionList
                visions={state.visions}
                doneIds={state.visions.filter((v) => v.doneAt != null).map((v) => v.id)}
                failedIds={state.visions.filter((v) => v.failedAt != null).map((v) => v.id)}
                onToggle={toggleVision}
                onFail={failVision}
                onUnfail={unfailVision}
                onAdd={addVision}
                onUpdate={updateVision}
                onRemove={removeVision}
              />
            </div>
            <HistoryCalendar
              checkins={state.checkins}
              totalEarned={calcTotalEarned(state.checkins, state.tasks, state.visions)}
              tasks={state.tasks}
              onBackfill={backfillCheckin}
            />
          </div>
        ) : tab === 'assets' ? (
          <div className="mt-4">
            <AssetsPanel
              finances={state.finances}
              hideAmounts={state.hideAmounts}
              onRenameModule={renameFinanceModule}
              onAddBudget={addBudget}
              onUpdateBudget={updateBudget}
              onSetBudgetAmount={setBudgetAmount}
              onRemoveBudget={removeBudget}
              onSetTotalBudget={setTotalBudget}
              onAddBudgetMoney={addBudgetMoney}
              onSetBudgetConfirmed={setBudgetConfirmed}
              onAddIncome={addIncome}
              onUpdateIncome={updateIncome}
              onRemoveIncome={removeIncome}
              onAddExpense={addExpense}
              onUpdateExpense={updateExpense}
              onRemoveExpense={removeExpense}
              onAddSaving={addSaving}
              onUpdateSaving={updateSaving}
              onRemoveSaving={removeSaving}
              onAddDebt={addDebt}
              onUpdateDebt={updateDebt}
              onRemoveDebt={removeDebt}
              onAddCategory={addCategory}
              onRenameCategory={renameCategory}
              onRemoveCategory={removeCategory}
              stageScale={stageScale}
            />
          </div>
        ) : tab === 'diary' ? (
          <div className="mt-4">
            <DiaryPanel
              diaries={state.diaries}
              todayCheckins={state.checkins[todayKey()] ?? []}
              onAdd={addDiary}
              onUpdate={updateDiary}
              onRemove={removeDiary}
              stageScale={stageScale}
            />
          </div>
        ) : (
          <div className="mt-4">
            <WishList
              wishes={state.wishes}
              redeems={state.redeems}
              points={state.points}
              todayEarned={todayEarned}
              onRedeem={redeem}
              onAdd={addWish}
              onUpdate={updateWish}
              onRemove={removeWish}
              onReorder={reorderWishes}
              onOpenPoints={() => setPointsOpen(true)}
              finances={state.finances}
              linkedBudgetId={state.linkedBudgetId}
              onLinkBudget={setLinkedBudget}
              onGoAssets={() => setTab('assets')}
              hideAmounts={state.hideAmounts}
            />
          </div>
        )}

        <SettingsSheet
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          state={state}
          onResetAll={() => {
            resetAll()
            setSettingsOpen(false)
          }}
          onResetSection={resetSection}
          onImport={replaceState}
        />

        <PointLogSheet
          open={pointsOpen}
          onClose={() => setPointsOpen(false)}
          balance={state.points}
          logs={state.pointLogs}
        />
      </div>

      <BottomNav tab={tab} onChange={setTab} scale={stageScale} designWidth={DESIGN_WIDTH} />

      {/* 漏打卡扣分提示：portal 到 body，避免受舞台缩放影响 */}
      {createPortal(
        <AnimatePresence>
          {penaltyToast && (
            <motion.div
              role="status"
              initial={{ opacity: 0, y: -16, x: '-50%' }}
              animate={{ opacity: 1, y: 0, x: '-50%' }}
              exit={{ opacity: 0, y: -12, x: '-50%' }}
              transition={{ duration: 0.25, ease: [0.2, 1, 0.2, 1] }}
              className="fixed left-1/2 top-[calc(env(safe-area-inset-top)+14px)] z-[70] flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[hsl(var(--ink)/0.92)] px-4 py-2 text-[14px] font-semibold text-[hsl(var(--bg))] shadow-lg"
            >
              <MinusCircle className="h-4 w-4 text-[hsl(var(--red))]" aria-hidden />
              {penaltyToast}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}

      {/* 目标达成奖励提示 */}
      {createPortal(
        <AnimatePresence>
          {rewardToast && (
            <motion.div
              role="status"
              initial={{ opacity: 0, y: -16, x: '-50%' }}
              animate={{ opacity: 1, y: 0, x: '-50%' }}
              exit={{ opacity: 0, y: -12, x: '-50%' }}
              transition={{ duration: 0.25, ease: [0.2, 1, 0.2, 1] }}
              className="fixed left-1/2 top-[calc(env(safe-area-inset-top)+14px)] z-[70] flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[hsl(var(--ink)/0.92)] px-4 py-2 text-[14px] font-semibold text-[hsl(var(--bg))] shadow-lg"
            >
              <Trophy className="h-4 w-4 text-[hsl(var(--green-bright))]" aria-hidden />
              {rewardToast}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </div>
  )
}
