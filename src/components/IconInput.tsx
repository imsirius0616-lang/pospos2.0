/**
 * 图标输入框：替代原来的表情选择器，可自由输入任意 emoji 或字符。
 * 聚焦时全选，键入即整体替换；按「字位」（grapheme）截断，最多保留 2 个完整字形——
 * 不会把一个 emoji（如 ❤️、🇨🇳、👨‍👩‍👧）从中间切断而产生乱码残字。
 */
const segmenter =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? new Intl.Segmenter('zh', { granularity: 'grapheme' })
    : null

/** 取末尾 n 个完整字形；环境不支持 Segmenter 时退化为码点切分 */
function tailGraphemes(v: string, n: number): string {
  const parts = segmenter
    ? [...segmenter.segment(v)].map((s) => s.segment)
    : [...v]
  return parts.length > n ? parts.slice(-n).join('') : v
}

export function IconInput({
  value,
  onChange,
  ariaLabel,
  size = 'md',
}: {
  value: string
  onChange: (v: string) => void
  /** 无障碍标签，建议带上所属对象，如「项目图标」 */
  ariaLabel: string
  /** md = 44px（打卡/愿景/板块），lg = 48px（心愿） */
  size?: 'md' | 'lg'
}) {
  const cls =
    size === 'lg'
      ? 'h-12 w-12 rounded-xl text-[28px]'
      : 'h-11 w-11 rounded-lg text-[24px]'
  return (
    <input
      value={value}
      onFocus={(e) => e.target.select()}
      onChange={(e) => onChange(tailGraphemes(e.target.value, 2))}
      placeholder="😀"
      aria-label={ariaLabel}
      className={`${cls} shrink-0 cursor-text bg-[hsl(var(--fill))] text-center leading-none text-[hsl(var(--ink))] outline-none placeholder:text-[hsl(var(--ink-faint)/0.4)]`}
    />
  )
}
