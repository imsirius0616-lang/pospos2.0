import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'

export interface ActionSheetAction {
  label: string
  destructive?: boolean
  onPress: () => void
}

interface ActionSheetProps {
  open: boolean
  /** 顶部说明文字，如「删除“护肤早”？」 */
  title?: ReactNode
  actions: ActionSheetAction[]
  onClose: () => void
}

/**
 * 操作菜单弹板：与应用主风格统一的底部弹板（圆角 32、抓手、胶囊按钮）。
 * 危险操作用实心红胶囊，普通操作用浅灰胶囊，取消收在最底部。
 * portal 到 body，z-90 可浮在编辑面板之上。
 */
export function ActionSheet({ open, title, actions, onClose }: ActionSheetProps) {
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[90]" role="alertdialog" aria-modal="true">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/35"
          />
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%', transition: { duration: 0.18, ease: [0.32, 0.72, 0, 1] } }}
            transition={{ type: 'spring', stiffness: 380, damping: 38 }}
            drag="y"
            dragConstraints={{ top: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 90) onClose()
            }}
            className="absolute inset-x-0 bottom-0 mx-auto w-full max-w-md rounded-t-[32px] border-t border-[hsl(var(--hairline)/0.5)] bg-white px-6 pb-[calc(env(safe-area-inset-bottom)+20px)] pt-3 shadow-[0_-12px_48px_hsl(var(--ink)/0.28)]"
          >
            <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-[hsl(var(--hairline))]" />
            {title && (
              <p className="mb-4 text-center text-[15px] font-semibold leading-snug text-[hsl(var(--ink-soft))]">
                {title}
              </p>
            )}
            <div className="flex flex-col gap-2.5">
              {actions.map((action) => (
                <button
                  key={action.label}
                  type="button"
                  onClick={() => {
                    action.onPress()
                    onClose()
                  }}
                  className={`ios-press flex min-h-[52px] w-full cursor-pointer items-center justify-center rounded-full text-[16px] ${
                    action.destructive
                      ? 'bg-[hsl(var(--red))] font-bold text-white'
                      : 'bg-[hsl(var(--fill))] font-semibold text-[hsl(var(--ink))]'
                  }`}
                >
                  {action.label}
                </button>
              ))}
              <button
                type="button"
                onClick={onClose}
                className="ios-press flex min-h-[52px] w-full cursor-pointer items-center justify-center rounded-full text-[16px] font-semibold text-[hsl(var(--ink-soft))]"
              >
                取消
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
