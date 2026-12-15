/** 统一进度条规范：8px 高、全圆角轨道、单色填充、文字永远在填充层之外 */
export function ProgressBar({
  value,
  color,
  track,
  className = '',
  ariaLabel,
}: {
  /** 0–100 */
  value: number
  /** 填充色：缺省生机绿 */
  color?: string
  /** 轨道色：缺省 --fill；深色图底/渐层卡片上可传半透明白 */
  track?: string
  className?: string
  ariaLabel?: string
}) {
  const pct = Math.min(100, Math.max(0, value))
  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={ariaLabel}
      className={`h-2 w-full overflow-hidden rounded-full ${className}`}
      style={{ backgroundColor: track ?? 'hsl(var(--fill))' }}
    >
      <div
        className="h-full rounded-full transition-[width] duration-500 ease-out"
        style={{ width: `${pct}%`, backgroundColor: color ?? 'hsl(var(--green-bright))' }}
      />
    </div>
  )
}
