import { useRef, type PointerEvent } from 'react'

/**
 * 长按手势：按住 ms 毫秒且无明显位移即触发（用于「点按已有主操作」的卡片，
 * 如打卡卡片点按 = 打卡、长按 = 编辑）。
 *
 * 返回：
 * - handlers：直接铺到目标元素上的 pointer 事件
 * - suppressTap：长按触发后置为 true，紧接着的一次 tap/click 必须在业务
 *   tap 处理器里检查并吞掉（随后复位），避免长按抬起误触发主操作。
 */
export function useLongPress(onLongPress: () => void, ms = 480) {
  const timer = useRef<number | undefined>(undefined)
  const start = useRef<{ x: number; y: number } | null>(null)
  const suppressTap = useRef(false)

  const clear = () => {
    window.clearTimeout(timer.current)
    start.current = null
  }

  const handlers = {
    onPointerDown: (e: PointerEvent) => {
      // 新手势开始时清掉残留的吞点标记：长按后面板在指针下方弹出，
      // 抬起落在遮罩上时 tap 可能不触发，标记若不清除会误吞下一次正常点按
      suppressTap.current = false
      start.current = { x: e.clientX, y: e.clientY }
      timer.current = window.setTimeout(() => {
        suppressTap.current = true
        navigator.vibrate?.(10)
        onLongPress()
      }, ms)
    },
    onPointerMove: (e: PointerEvent) => {
      const s = start.current
      if (!s) return
      if (Math.hypot(e.clientX - s.x, e.clientY - s.y) > 8) clear()
    },
    onPointerUp: clear,
    onPointerCancel: clear,
  }

  /** 在 tap/click 处理器开头调用：返回 true 表示这次点按应被吞掉 */
  const swallowTap = () => {
    if (suppressTap.current) {
      suppressTap.current = false
      return true
    }
    return false
  }

  return { handlers, swallowTap }
}
