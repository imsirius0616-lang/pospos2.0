import { useState, type ReactNode } from 'react'
import { motion, type PanInfo } from 'framer-motion'
import { Trash2 } from 'lucide-react'

interface SwipeRowProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onEdit: () => void
  /** 不传则只显示「编辑」按钮（如固定模块的重命名） */
  onDelete?: () => void
  children: ReactNode
}

/** iOS-style swipe-left row: reveals 编辑 / 删除 actions（纯图标圆钮，图标居中） */
export function SwipeRow({ open, onOpenChange, onEdit, onDelete, children }: SwipeRowProps) {
  // 拖动中或已展开时才显示操作层：闭合时隐藏，避免画布缩放下卡片边缘抗锯齿透出底色
  const [dragging, setDragging] = useState(false)

  const actionW = 44
  const gap = 10
  const inset = 10
  const btnCount = onDelete ? 2 : 1
  const revealW = actionW * btnCount + gap * (btnCount - 1) + inset * 2

  const handleDragEnd = (_: unknown, info: PanInfo) => {
    setDragging(false)
    if (info.offset.x < -revealW / 2 || info.velocity.x < -400) onOpenChange(true)
    else if (info.offset.x > revealW / 3 || info.velocity.x > 400) onOpenChange(false)
    else onOpenChange(open)
  }

  return (
    <div className="relative overflow-hidden rounded-[24px]">
      <div
        aria-hidden={!open && !dragging}
        className={`absolute inset-0 flex items-center justify-end gap-2.5 px-2.5 transition-opacity duration-150 ${
          open || dragging ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <button
          type="button"
          onClick={onEdit}
          aria-label="编辑"
          tabIndex={open ? 0 : -1}
          className="ios-press flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-[hsl(var(--fill))] text-[13px] font-semibold text-[hsl(var(--ink-soft))] shadow-sm active:brightness-95"
        >
          编辑
        </button>
        {onDelete && (
          <button
            type="button"
            onClick={onDelete}
            aria-label="删除"
            tabIndex={open ? 0 : -1}
            className="ios-press flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-[hsl(var(--red))] text-white shadow-sm active:brightness-90"
          >
            <Trash2 className="h-5 w-5" aria-hidden />
          </button>
        )}
      </div>
      <motion.div
        drag="x"
        dragDirectionLock
        dragConstraints={{ left: -revealW, right: 0 }}
        dragElastic={0.08}
        dragMomentum={false}
        animate={{ x: open ? -revealW : 0 }}
        onDragStart={() => setDragging(true)}
        onDragEnd={handleDragEnd}
        transition={{ type: 'spring', stiffness: 420, damping: 36 }}
        style={{ touchAction: 'pan-y' }}
        className="relative z-10"
      >
        {children}
      </motion.div>
    </div>
  )
}
