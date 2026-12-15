import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Trash2 } from 'lucide-react'

interface EditSheetProps {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  /** 传入则内容底部显示红色删除按钮，点击后弹二次确认 */
  onDelete?: () => void
  /** 删除按钮文字，默认「删除」 */
  deleteLabel?: string
  /** 删除二次确认的说明文字，默认「删除后不可恢复？」 */
  deleteConfirmTitle?: string
  /** 加高面板：内容区更高，适合字段较多的编辑表单 */
  tall?: boolean
  /** 传入则「完成」按钮改为调用它（用于草稿式表单：点完成才提交）；缺省等同 onClose */
  onDone?: () => void
}

/**
 * 统一的底部编辑面板：点卡片弹出，字段宽松排布，删除收在面板底部。
 * portal 到 body（避开缩放舞台的 fixed 陷阱）；ActionSheet 为 z-90，删除确认浮在面板之上。
 */
export function EditSheet({
  open,
  onClose,
  title,
  children,
  onDelete,
  deleteLabel = '删除',
  deleteConfirmTitle = '删除后不可恢复，确定删除？',
  tall = false,
  onDone,
}: EditSheetProps) {
  const [confirming, setConfirming] = useState(false)

  // 面板关闭时复位确认态
  useEffect(() => {
    if (!open) setConfirming(false)
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  return (
    <>
      {createPortal(
        <AnimatePresence>
          {open && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                onClick={onClose}
                className="fixed inset-0 z-50 bg-black/35"
                aria-hidden
              />
              <motion.div
                role="dialog"
                aria-modal="true"
                aria-label={title}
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
                className={`fixed inset-x-0 bottom-0 z-50 mx-auto max-w-md rounded-t-[32px] border-t border-[hsl(var(--hairline)/0.5)] bg-white px-5 pb-[calc(env(safe-area-inset-bottom)+20px)] pt-3 shadow-[0_-12px_48px_hsl(var(--ink)/0.28)] ${tall ? 'flex h-[85vh] flex-col' : ''}`}
              >
                <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-[hsl(var(--hairline))]" />
                <div className="flex items-center justify-between">
                  <h3 className="text-[20px] font-bold tracking-tight text-[hsl(var(--ink))]">
                    {title}
                  </h3>
                  <button
                    type="button"
                    onClick={onDone ?? onClose}
                    aria-label="完成编辑"
                    className="ios-press-sm cursor-pointer rounded-full bg-[hsl(var(--btn))] px-4 py-1.5 text-[14px] font-bold text-[hsl(var(--on-btn))]"
                  >
                    完成
                  </button>
                </div>

                {/* 字段区可滚动；删除按钮固定在滚动区外，内容再多也始终可见可点 */}
                <div
                  className={`no-scrollbar mt-4 overflow-y-auto ${tall ? 'min-h-0 flex-1' : 'max-h-[62vh]'}`}
                >
                  {children}
                </div>

                {onDelete && (
                  <button
                    type="button"
                    onClick={() => setConfirming(true)}
                    className="ios-press mt-3 flex min-h-12 w-full shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-[24px] bg-[hsl(var(--red)/0.1)] py-3 text-[16px] font-semibold text-[hsl(var(--red))]"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                    {deleteLabel}
                  </button>
                )}
              </motion.div>
            </>
          )}
        </AnimatePresence>,
        document.body,
      )}

      {/* 删除二次确认：应用同款底部弹板（z-90，浮在编辑面板之上） */}
      {onDelete &&
        createPortal(
          <AnimatePresence>
            {confirming && (
              <>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  onClick={() => setConfirming(false)}
                  className="fixed inset-0 z-[90] bg-black/35"
                  aria-hidden
                />
                <motion.div
                  role="alertdialog"
                  aria-modal="true"
                  aria-label={deleteConfirmTitle}
                  initial={{ y: '100%' }}
                  animate={{ y: 0 }}
                  exit={{ y: '100%', transition: { duration: 0.18, ease: [0.32, 0.72, 0, 1] } }}
                  transition={{ type: 'spring', stiffness: 380, damping: 38 }}
                  className="fixed inset-x-0 bottom-0 z-[90] mx-auto max-w-md rounded-t-[32px] bg-white px-6 pb-[calc(env(safe-area-inset-bottom)+20px)] pt-3 shadow-[0_-12px_48px_hsl(var(--ink)/0.28)]"
                >
                  <div className="mx-auto mb-5 h-1.5 w-10 rounded-full bg-[hsl(var(--hairline))]" />
                  <div className="flex flex-col items-center text-center">
                    <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[hsl(var(--red)/0.1)]">
                      <Trash2 className="h-7 w-7 text-[hsl(var(--red))]" aria-hidden />
                    </span>
                    <p className="mt-4 text-[20px] font-bold tracking-tight text-[hsl(var(--ink))]">
                      {deleteConfirmTitle}
                    </p>
                    <p className="mt-2 text-[14px] font-medium text-[hsl(var(--ink-faint))]">
                      删除后不可恢复
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.vibrate?.(10)
                      onDelete()
                      onClose()
                    }}
                    className="ios-press mt-6 flex min-h-[52px] w-full cursor-pointer items-center justify-center rounded-full bg-[hsl(var(--red))] text-[16px] font-bold text-white"
                  >
                    {deleteLabel}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirming(false)}
                    className="ios-press mt-2.5 flex min-h-[52px] w-full cursor-pointer items-center justify-center rounded-full bg-[hsl(var(--fill))] text-[16px] font-semibold text-[hsl(var(--ink))]"
                  >
                    取消
                  </button>
                </motion.div>
              </>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  )
}
