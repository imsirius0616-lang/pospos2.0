/** 顶行通栏标题条：与时间切换条同一视觉语言，用于无时间维度的页面 */
export function HeaderTitleBar({ title }: { title: string }) {
  return (
    <div className="flex w-full items-center justify-center rounded-full bg-[hsl(var(--stepper))] px-4 py-2 shadow-[0_1px_2px_hsl(var(--ink)/0.06)]">
      <span className="text-[15px] font-bold text-[hsl(var(--ink))]">{title}</span>
    </div>
  )
}
