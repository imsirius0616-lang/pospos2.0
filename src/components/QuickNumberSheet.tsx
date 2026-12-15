import { useEffect, type CSSProperties } from 'react'
import { Minus, Plus } from 'lucide-react'
import { EditSheet } from '@/components/EditSheet'

interface QuickNumberSheetProps {
  open: boolean
  onClose: () => void
  /** 面板标题，如「调整积分」 */
  title: string
  value: number
  min: number
  max: number
  step?: number
  /** 实时生效（与现有编辑一致：改动即写入） */
  onChange: (v: number) => void
  /** 底部说明文字 */
  hint?: string
  /** 大数字右侧的单位，如「分」 */
  unit?: string
}

/**
 * 数值快速调节：点卡片上的数字 chip 弹出，滑杆 + 步进器直接改，无需进入完整编辑。
 */
export function QuickNumberSheet({
  open,
  onClose,
  title,
  value,
  min,
  max,
  step = 1,
  onChange,
  hint,
  unit = '分',
}: QuickNumberSheetProps) {
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v / step) * step))
  const current = clamp(value)

  // 打开时把外部值夹到范围内，避免滑杆越界
  useEffect(() => {
    if (open && value !== current) onChange(current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const commit = (v: number) => {
    const next = clamp(v)
    if (next !== value) {
      navigator.vibrate?.(4)
      onChange(next)
    }
  }

  return (
    <EditSheet open={open} onClose={onClose} title={title}>
      <div className="flex items-center justify-center gap-4 py-2">
        <button
          type="button"
          aria-label="减少"
          onClick={() => commit(current - step)}
          disabled={current <= min}
          className="ios-press-sm flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-[hsl(var(--fill))] text-[hsl(var(--ink))] disabled:opacity-35"
        >
          <Minus className="h-5 w-5" aria-hidden />
        </button>
        <span className="font-num min-w-24 text-center text-[40px] font-bold leading-none tracking-tight text-[hsl(var(--ink))]">
          {current}
          <span className="ml-1 text-[17px] font-semibold text-[hsl(var(--ink-faint))]">{unit}</span>
        </span>
        <button
          type="button"
          aria-label="增加"
          onClick={() => commit(current + step)}
          disabled={current >= max}
          className="ios-press-sm flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-[hsl(var(--fill))] text-[hsl(var(--ink))] disabled:opacity-35"
        >
          <Plus className="h-5 w-5" aria-hidden />
        </button>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={current}
        onChange={(e) => commit(parseInt(e.target.value, 10))}
        aria-label={`${title}，${min} 到 ${max}`}
        style={{ '--p': `${((current - min) / Math.max(1, max - min)) * 100}%` } as CSSProperties}
        className="ios-slider mt-3 w-full cursor-pointer"
      />
      {hint && (
        <p className="mt-3 px-1 text-center text-[13px] leading-relaxed text-[hsl(var(--ink-faint))]">
          {hint}
        </p>
      )}
    </EditSheet>
  )
}
