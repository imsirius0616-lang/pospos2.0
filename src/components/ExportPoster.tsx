import { forwardRef } from 'react'
import { Coins, Lock, Pin } from 'lucide-react'
import {
  domainProgressWith,
  fmtPts,
  todayPointStats,
  type PersistedState,
  type SubLinkCtx,
} from '@/lib/store'

const fmtMoney = (n: number) =>
  n.toLocaleString('zh-CN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })

const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

/** '2026-11-20' -> '2026年11月20日 周五' */
const fmtDate = (d: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d)
  if (!m) return d
  const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return `${Number(m[1])}年${Number(m[2])}月${Number(m[3])}日 ${WEEK[dt.getDay()]}`
}

const WEATHER_EMOJI: Record<string, string> = {
  晴: '☀️', 多云: '⛅', 阴: '☁️', 小雨: '🌧️', 大雨: '⛈️', 雪: '❄️',
}
const MOOD_EMOJI: Record<string, string> = {
  开心: '😊', 平静: '😌', 疲惫: '😮‍💨', 焦虑: '😰', 难过: '😢', 兴奋: '🤩',
}

const CARD = 'rounded-[28px] bg-white p-7'
const GROUP_LABEL = 'px-2 text-[24px] font-extrabold tracking-tight text-[hsl(var(--ink))]'
const ROW = 'flex items-center gap-3 py-3'
const DIVIDE = 'divide-y divide-[hsl(var(--hairline)/0.6)]'

/**
 * 导出海报：离屏渲染的「全部内容」长图（逻辑宽 750，导出时 pixelRatio 2）。
 * 只在导出那一瞬间挂载到 body 左侧屏外，html-to-image 读取计算样式转 PNG。
 * 金额遵循「隐藏金额」设置；上锁日记只显示锁，正文不外泄。
 */
export const ExportPoster = forwardRef<HTMLDivElement, { state: PersistedState }>(
  function ExportPoster({ state }, ref) {
    const fm = (n: number) => (state.hideAmounts ? '¥＊＊＊' : `¥${fmtMoney(n)}`)
    const now = new Date()
    const dateLabel = `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日 ${WEEK[now.getDay()]}`
    const today = todayPointStats(state.pointLogs)
    const todayNet = today.earned - today.spent - today.consumed

    const linkCtx: SubLinkCtx = {
      checkins: state.checkins,
      savingsTotal: state.finances.savings.reduce((s, b) => s + b.amount, 0),
    }

    const fin = state.finances
    const income = fin.incomes.reduce((s, b) => s + b.amount, 0)
    const expense = fin.expenses.reduce((s, b) => s + b.amount, 0)
    const saving = fin.savings.reduce((s, b) => s + b.amount, 0)
    const debt = fin.debts.reduce((s, d) => s + d.amount, 0)
    const assets = income - expense - debt
    const hasFinance =
      fin.incomes.length + fin.expenses.length + fin.savings.length + fin.debts.length > 0 ||
      fin.totalBudget > 0 ||
      fin.budgets.length > 0

    const diaries = [...state.diaries].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
      if (a.date !== b.date) return b.date.localeCompare(a.date)
      return b.createdAt - a.createdAt
    })

    const isEmpty =
      state.tasks.length === 0 &&
      state.visions.length === 0 &&
      !state.vision &&
      !state.antiVision &&
      state.domains.length === 0 &&
      !hasFinance &&
      diaries.length === 0 &&
      state.wishes.length === 0 &&
      state.redeems.length === 0

    return (
      <div ref={ref} className="w-[750px] bg-[hsl(var(--bg))] p-8">
        {/* 头部：标题 + 日期 + 积分余额 */}
        <header className="rounded-[32px] bg-[hsl(var(--hero))] p-8">
          <div className="flex items-baseline justify-between">
            <p className="text-[30px] font-black tracking-tight text-[hsl(var(--hero-ink))]">
              {state.title || 'Personal OS'}
            </p>
            <p className="text-[20px] font-medium text-[hsl(var(--hero-ink)/0.55)]">{dateLabel}</p>
          </div>
          <div className="mt-6 flex items-end justify-between">
            <div>
              <p className="flex items-center gap-1.5 text-[20px] font-medium text-[hsl(var(--hero-ink)/0.72)]">
                <Coins className="h-5 w-5" aria-hidden />
                积分余额
              </p>
              <p className="font-num mt-1 text-[64px] font-black leading-none text-[hsl(var(--hero-ink))]">
                {fmtPts(state.points)}
              </p>
            </div>
            {todayNet !== 0 && (
              <span className="font-num rounded-full bg-[hsl(var(--lime))] px-4 py-1.5 text-[20px] font-bold text-[hsl(var(--lime-ink))]">
                今日 {todayNet > 0 ? '+' : ''}
                {fmtPts(todayNet)}
              </span>
            )}
          </div>
        </header>

        <div className="mt-6 space-y-6">
          {isEmpty && (
            <section className={CARD}>
              <p className="py-6 text-center text-[24px] font-medium text-[hsl(var(--ink-faint))]">
                还没有任何内容
              </p>
            </section>
          )}

          {/* 打卡：项目 + 每周愿景 */}
          {(state.tasks.length > 0 || state.visions.length > 0) && (
            <section>
              <h2 className={GROUP_LABEL}>打卡</h2>
              <div className={`${CARD} mt-2.5`}>
                {state.tasks.length > 0 && (
                  <div className={DIVIDE}>
                    {state.tasks.map((t) => (
                      <div key={t.id} className={ROW}>
                        <span className="text-[30px] leading-none">{t.icon}</span>
                        <span className="min-w-0 flex-1 truncate text-[25px] font-semibold text-[hsl(var(--ink))]">
                          {t.name}
                        </span>
                        <span className="font-num shrink-0 text-[22px] font-bold text-[hsl(var(--ink-soft))]">
                          +{t.points}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                {state.visions.length > 0 && (
                  <>
                    <h3 className="mt-5 text-[21px] font-bold text-[hsl(var(--ink-soft))]">每周愿景</h3>
                    <div className={`${DIVIDE} mt-1`}>
                      {state.visions.map((v) => (
                        <div key={v.id} className={ROW}>
                          <span className="text-[30px] leading-none">{v.icon}</span>
                          <span className="min-w-0 flex-1 truncate text-[25px] font-semibold text-[hsl(var(--ink))]">
                            {v.name}
                          </span>
                          <span
                            className={`shrink-0 rounded-full px-3 py-1 text-[19px] font-bold ${
                              v.doneAt
                                ? 'bg-[hsl(var(--lime))] text-[hsl(var(--lime-ink))]'
                                : 'bg-[hsl(var(--fill))] text-[hsl(var(--ink-soft))]'
                            }`}
                          >
                            {v.doneAt
                              ? '已达成'
                              : v.dueWeekday != null
                                ? `${['周日', '周一', '周二', '周三', '周四', '周五', '周六'][v.dueWeekday]}截止 · +${v.points}`
                                : `进行中 +${v.points}`}
                          </span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </section>
          )}

          {/* OS：愿景 / 反愿景 + 目标板块 */}
          {(state.vision || state.antiVision || state.domains.length > 0) && (
            <section>
              <h2 className={GROUP_LABEL}>OS · {state.osYear} 年</h2>
              <div className={`${CARD} mt-2.5 space-y-5`}>
                {state.vision && (
                  <div>
                    <p className="text-[20px] font-bold text-[hsl(var(--ink-soft))]">愿景</p>
                    <p className="mt-1 whitespace-pre-wrap break-words text-[24px] leading-relaxed text-[hsl(var(--ink))]">
                      {state.vision}
                    </p>
                  </div>
                )}
                {state.antiVision && (
                  <div>
                    <p className="text-[20px] font-bold text-[hsl(var(--ink-soft))]">反愿景</p>
                    <p className="mt-1 whitespace-pre-wrap break-words text-[24px] leading-relaxed text-[hsl(var(--ink))]">
                      {state.antiVision}
                    </p>
                  </div>
                )}
                {state.domains.map((d) => {
                  const pct = domainProgressWith(d, linkCtx)
                  return (
                    <div key={d.id}>
                      <div className="flex items-center gap-2.5">
                        <span className="text-[28px] leading-none">{d.icon}</span>
                        <span className="min-w-0 flex-1 truncate text-[24px] font-bold text-[hsl(var(--ink))]">
                          {d.name}
                        </span>
                        <span className="font-num shrink-0 text-[22px] font-bold text-[hsl(var(--ink-soft))]">
                          {pct}%
                        </span>
                      </div>
                      <div className="mt-2 h-3 overflow-hidden rounded-full bg-[hsl(var(--fill))]">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${pct}%`, backgroundColor: d.color }}
                        />
                      </div>
                      {d.subs.length > 0 && (
                        <p className="mt-1.5 truncate text-[19px] font-medium text-[hsl(var(--ink-faint))]">
                          {d.subs.map((s) => s.name).join(' · ')}
                        </p>
                      )}
                    </div>
                  )
                })}
              </div>
            </section>
          )}

          {/* 财产 */}
          {hasFinance && (
            <section>
              <h2 className={GROUP_LABEL}>财产</h2>
              <div className={`${CARD} mt-2.5`}>
                <p className="text-[20px] font-bold text-[hsl(var(--ink-soft))]">全部资产</p>
                <p className="font-num mt-1 text-[52px] font-black leading-none tracking-tight text-[hsl(var(--ink))]">
                  {fm(assets)}
                </p>
                <div className={`${DIVIDE} mt-5`}>
                  {[
                    { label: fin.names.income, value: income },
                    { label: fin.names.expense, value: expense },
                    { label: fin.names.saving, value: saving },
                    { label: fin.names.debt, value: debt },
                  ].map((r) => (
                    <div key={r.label} className={ROW}>
                      <span className="flex-1 text-[24px] font-semibold text-[hsl(var(--ink))]">
                        {r.label}
                      </span>
                      <span className="font-num text-[24px] font-bold text-[hsl(var(--ink))]">
                        {fm(r.value)}
                      </span>
                    </div>
                  ))}
                </div>
                {fin.totalBudget > 0 && (
                  <p className="mt-4 text-[20px] font-medium text-[hsl(var(--ink-faint))]">
                    月度预算 {fm(fin.totalBudget)}
                  </p>
                )}
              </div>
            </section>
          )}

          {/* 日记：每篇一张卡；上锁只显示锁 */}
          {diaries.length > 0 && (
            <section>
              <h2 className={GROUP_LABEL}>日记</h2>
              <div className="mt-2.5 space-y-4">
                {diaries.map((d) => (
                  <article key={d.id} className={CARD}>
                    <div className="flex items-center gap-2 text-[20px] font-medium text-[hsl(var(--ink-faint))]">
                      {d.pinned && <Pin className="h-4.5 w-4.5 text-[hsl(var(--ink))]" aria-hidden />}
                      <span className="min-w-0 flex-1 truncate">{fmtDate(d.date)}</span>
                      {!d.locked && d.weather && (
                        <span className="shrink-0">
                          {WEATHER_EMOJI[d.weather] ?? ''} {d.weather}
                        </span>
                      )}
                      {!d.locked && d.mood && (
                        <span className="shrink-0">
                          {MOOD_EMOJI[d.mood] ?? ''} {d.mood}
                        </span>
                      )}
                      {d.pointsAwarded && (
                        <span className="font-num shrink-0 rounded-full bg-[hsl(var(--lime))] px-2.5 py-0.5 text-[18px] font-bold text-[hsl(var(--lime-ink))]">
                          +{d.points} 分
                        </span>
                      )}
                    </div>
                    {d.locked ? (
                      <div className="mt-4 flex items-center gap-2 text-[22px] font-medium text-[hsl(var(--ink-faint))]">
                        <Lock className="h-5 w-5" aria-hidden />
                        已上锁
                      </div>
                    ) : (
                      <p className="mt-3 whitespace-pre-wrap break-words text-[24px] leading-[1.8] text-[hsl(var(--ink))]">
                        {d.text || '（没有写内容）'}
                      </p>
                    )}
                  </article>
                ))}
              </div>
            </section>
          )}

          {/* 心愿：清单 + 兑换记录 */}
          {(state.wishes.length > 0 || state.redeems.length > 0) && (
            <section>
              <h2 className={GROUP_LABEL}>心愿</h2>
              <div className={`${CARD} mt-2.5`}>
                {state.wishes.length > 0 && (
                  <div className={DIVIDE}>
                    {state.wishes.map((w) => (
                      <div key={w.id} className={ROW}>
                        <span className="text-[30px] leading-none">{w.icon}</span>
                        <span className="min-w-0 flex-1 truncate text-[25px] font-semibold text-[hsl(var(--ink))]">
                          {w.name}
                        </span>
                        {w.achieved && (
                          <span className="shrink-0 rounded-full bg-[hsl(var(--lime))] px-3 py-1 text-[19px] font-bold text-[hsl(var(--lime-ink))]">
                            已达成
                          </span>
                        )}
                        <span className="font-num shrink-0 text-[22px] font-bold text-[hsl(var(--ink-soft))]">
                          {w.cost} 分{w.price ? ` · ${fm(w.price)}` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                {state.redeems.length > 0 && (
                  <>
                    <h3 className="mt-5 text-[21px] font-bold text-[hsl(var(--ink-soft))]">兑换记录</h3>
                    <div className={`${DIVIDE} mt-1`}>
                      {state.redeems.map((r) => (
                        <div key={r.id} className={ROW}>
                          <span className="text-[26px] leading-none">{r.icon ?? '🎁'}</span>
                          <span className="min-w-0 flex-1 truncate text-[23px] font-medium text-[hsl(var(--ink))]">
                            {r.name}
                          </span>
                          <span className="font-num shrink-0 text-[20px] font-medium text-[hsl(var(--ink-faint))]">
                            {r.date} · -{r.cost} 分
                          </span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </section>
          )}
        </div>

        <footer className="mt-8 pb-2 text-center text-[19px] font-medium text-[hsl(var(--ink-faint))]">
          由 Personal OS 导出 · {dateLabel}
        </footer>
      </div>
    )
  },
)
