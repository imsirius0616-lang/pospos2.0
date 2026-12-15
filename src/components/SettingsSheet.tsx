import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { FileDown, FileUp, ImageDown, RotateCcw, Trash2 } from 'lucide-react'
import { ActionSheet } from '@/components/ActionSheet'
import { ExportPoster } from '@/components/ExportPoster'
import { migrateState, todayKey, type PersistedState, type ResetSection } from '@/lib/store'

interface SettingsSheetProps {
  open: boolean
  onClose: () => void
  /** 导出所需的完整状态 */
  state: PersistedState
  /** 一键清除所有数据 */
  onResetAll: () => void
  /** 按导航分区清除内容数据 */
  onResetSection: (key: ResetSection) => void
  /** 导入备份：用备份文件的完整状态覆盖当前状态 */
  onImport: (s: PersistedState) => void
}

/** 分区清除项：与底部导航一一对应 */
const SECTIONS: { key: ResetSection; label: string; desc: string }[] = [
  { key: 'tasks', label: '打卡', desc: '打卡项目、每周愿景与打卡历史' },
  { key: 'os', label: 'OS', desc: '所有年份的愿景、反愿景与目标板块' },
  { key: 'assets', label: '财产', desc: '预算、收支、储蓄、负债与分类' },
  { key: 'diary', label: '日记', desc: '全部日记（含上锁日记）' },
  { key: 'wishes', label: '心愿', desc: '心愿清单与兑换记录' },
]

/** 设置面板：导出全部内容为图片、数据备份导入导出、按分区清除数据、一键清除所有数据 */
export function SettingsSheet({ open, onClose, state, onResetAll, onResetSection, onImport }: SettingsSheetProps) {
  const [resetOpen, setResetOpen] = useState(false)
  const [clearTarget, setClearTarget] = useState<ResetSection | null>(null)
  const [exporting, setExporting] = useState(false)
  const [exportFailed, setExportFailed] = useState(false)
  const posterRef = useRef<HTMLDivElement>(null)
  // 数据备份：待确认的导入快照 / 文件格式错误 / 导入成功反馈
  const [importing, setImporting] = useState<PersistedState | null>(null)
  const [importFailed, setImportFailed] = useState(false)
  const [imported, setImported] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  /** 导出全部内容为一张长图：优先调起系统分享（可存相册），不支持则下载 PNG */
  const exportImage = async () => {
    if (exporting) return
    setExporting(true)
    setExportFailed(false)
    try {
      // 等海报挂载并渲染完成（两帧 + 一小段缓冲）
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      await new Promise((r) => setTimeout(r, 120))
      const node = posterRef.current
      if (!node) throw new Error('poster not mounted')
      const { toPng } = await import('html-to-image')
      const dataUrl = await toPng(node, { pixelRatio: 2, cacheBust: true })
      const blob = await (await fetch(dataUrl)).blob()
      const name = `personal-os-${todayKey()}.png`
      const file = new File([blob], name, { type: 'image/png' })
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Personal OS 导出' })
      } else {
        const a = document.createElement('a')
        a.href = dataUrl
        a.download = name
        a.click()
      }
    } catch (e) {
      // 用户取消分享不算失败
      if ((e as Error)?.name !== 'AbortError') {
        console.error('export image failed', e)
        setExportFailed(true)
      }
    } finally {
      setExporting(false)
    }
  }

  /** 导出数据备份：完整状态打包成 JSON 文件，优先调起系统分享（可存到"文件"），不支持则下载 */
  const exportData = async () => {
    const payload = JSON.stringify({
      app: 'personal-os-backup',
      version: 1,
      exportedAt: new Date().toISOString(),
      data: state,
    })
    const name = `personal-os-backup-${todayKey()}.json`
    const file = new File([payload], name, { type: 'application/json' })
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Personal OS 数据备份' })
      } else {
        const url = URL.createObjectURL(file)
        const a = document.createElement('a')
        a.href = url
        a.download = name
        a.click()
        setTimeout(() => URL.revokeObjectURL(url), 10_000)
      }
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') console.error('export data failed', e)
    }
  }

  /** 选择备份文件：解析 + 基本校验 + 迁移到最新结构，先存为待确认快照（点确认才覆盖） */
  const pickBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = '' // 允许重复选同一文件
    if (!f) return
    try {
      const parsed: unknown = JSON.parse(await f.text())
      // 兼容带包装（{app, data}）与裸状态两种格式
      const raw =
        parsed && typeof parsed === 'object' && 'data' in parsed
          ? (parsed as { data: unknown }).data
          : parsed
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('bad backup')
      if (!('tasks' in raw) && !('points' in raw) && !('diaries' in raw) && !('visions' in raw))
        throw new Error('bad backup')
      setImportFailed(false)
      setImported(false)
      setImporting(migrateState(raw as Partial<PersistedState>))
    } catch {
      setImportFailed(true)
    }
  }

  const clearMeta = SECTIONS.find((s) => s.key === clearTarget)

  const sheet = createPortal(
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
            aria-label="设置"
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
            className="fixed inset-x-0 bottom-0 z-50 mx-auto max-w-md rounded-t-[32px] border-t border-[hsl(var(--hairline)/0.5)] bg-white px-5 pb-[calc(env(safe-area-inset-bottom)+24px)] pt-3 shadow-[0_-12px_48px_hsl(var(--ink)/0.28)]"
          >
            <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-[hsl(var(--hairline))]" />
            <div className="flex items-center justify-between">
              <h3 className="text-[20px] font-bold tracking-tight text-[hsl(var(--ink))]">设置</h3>
              <button
                type="button"
                onClick={onClose}
                aria-label="完成设置"
                className="ios-press-sm cursor-pointer rounded-full bg-[hsl(var(--btn))] px-4 py-1.5 text-[14px] font-bold text-[hsl(var(--on-btn))]"
              >
                完成
              </button>
            </div>

            <div className="mt-4 max-h-[68vh] space-y-5 overflow-y-auto overscroll-contain">
              {/* 导出 */}
              <section>
                <p className="mb-2 px-1 text-[12px] font-semibold text-[hsl(var(--ink-faint))]">导出</p>
                <button
                  type="button"
                  onClick={exportImage}
                  disabled={exporting}
                  className="ios-press flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-[24px] bg-[hsl(var(--btn))] py-3.5 text-[15px] font-semibold text-[hsl(var(--on-btn))] disabled:opacity-50"
                >
                  <ImageDown className="h-4 w-4" aria-hidden />
                  {exporting ? '正在生成图片…' : '导出所有内容为图片'}
                </button>
                {exportFailed && (
                  <p className="mt-1.5 px-1 text-[12px] font-medium text-[hsl(var(--red))]" role="alert">
                    导出失败，请再试一次
                  </p>
                )}
              </section>

              {/* 数据备份：换设备 / 重装后迁移全部数据 */}
              <section>
                <p className="mb-2 px-1 text-[12px] font-semibold text-[hsl(var(--ink-faint))]">
                  数据备份（换设备 / 重装后恢复）
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={exportData}
                    className="ios-press flex min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[24px] bg-[hsl(var(--fill))] py-3.5 text-[15px] font-semibold text-[hsl(var(--ink))]"
                  >
                    <FileDown className="h-4 w-4 shrink-0" aria-hidden />
                    导出数据
                  </button>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="ios-press flex min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[24px] bg-[hsl(var(--fill))] py-3.5 text-[15px] font-semibold text-[hsl(var(--ink))]"
                  >
                    <FileUp className="h-4 w-4 shrink-0" aria-hidden />
                    导入数据
                  </button>
                </div>
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  aria-hidden
                  tabIndex={-1}
                  onChange={pickBackup}
                />
                {importFailed && (
                  <p className="mt-1.5 px-1 text-[12px] font-medium text-[hsl(var(--red))]" role="alert">
                    这个文件不是有效的备份，请选择「导出数据」生成的 .json 文件
                  </p>
                )}
                {imported && (
                  <p className="mt-1.5 px-1 text-[12px] font-medium text-[hsl(var(--green))]" role="status">
                    导入成功，数据已恢复
                  </p>
                )}
                <p className="mt-1.5 px-1 text-[12px] leading-relaxed text-[hsl(var(--ink-faint))]">
                  备份包含全部内容与积分（含上锁日记），请妥善保管备份文件
                </p>
              </section>

              {/* 分区清除 */}
              <section>
                <p className="mb-2 px-1 text-[12px] font-semibold text-[hsl(var(--ink-faint))]">
                  分别清除（积分余额不受影响）
                </p>
                <div className="divide-y divide-[hsl(var(--hairline)/0.6)] rounded-[24px] bg-[hsl(var(--fill)/0.6)] px-4">
                  {SECTIONS.map((s) => (
                    <div key={s.key} className="flex items-center gap-3 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-[15px] font-semibold text-[hsl(var(--ink))]">{s.label}</p>
                        <p className="truncate text-[12px] text-[hsl(var(--ink-faint))]">{s.desc}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setClearTarget(s.key)}
                        aria-label={`清除${s.label}数据`}
                        className="ios-press-sm flex shrink-0 cursor-pointer items-center gap-1 rounded-full bg-[hsl(var(--red)/0.1)] px-3 py-1.5 text-[13px] font-semibold text-[hsl(var(--red))]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden />
                        清除
                      </button>
                    </div>
                  ))}
                </div>
              </section>

              {/* 一键清除 */}
              <button
                type="button"
                onClick={() => setResetOpen(true)}
                className="ios-press flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-[24px] bg-[hsl(var(--red)/0.1)] py-3.5 text-[15px] font-semibold text-[hsl(var(--red))]"
              >
                <RotateCcw className="h-4 w-4" aria-hidden />
                一键清除所有数据
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body,
  )

  return (
    <>
      {sheet}
      {/* 导出海报：导出期间离屏挂载，截图后卸载 */}
      {exporting &&
        createPortal(
          <div style={{ position: 'fixed', left: -2000, top: 0 }} aria-hidden>
            <ExportPoster ref={posterRef} state={state} />
          </div>,
          document.body,
        )}
      <ActionSheet
        open={resetOpen}
        title="清除所有数据？打卡、心愿、愿景、目标板块、积分、日记与历史记录将全部清空，且不可恢复。"
        actions={[
          {
            label: '清除所有数据',
            destructive: true,
            onPress: () => {
              navigator.vibrate?.(10)
              onResetAll()
            },
          },
        ]}
        onClose={() => setResetOpen(false)}
      />
      <ActionSheet
        open={importing !== null}
        title="导入这份备份？当前全部数据（打卡、OS、财产、日记、心愿与积分）将被备份内容覆盖，且不可恢复。"
        actions={[
          {
            label: '覆盖并导入',
            destructive: true,
            onPress: () => {
              if (!importing) return
              navigator.vibrate?.(10)
              onImport(importing)
              setImporting(null)
              setImported(true)
            },
          },
        ]}
        onClose={() => setImporting(null)}
      />
      <ActionSheet
        open={clearTarget !== null}
        title={
          clearMeta
            ? `清除${clearMeta.label}数据？${clearMeta.desc}将全部清空，且不可恢复。`
            : undefined
        }
        actions={[
          {
            label: clearMeta ? `清除${clearMeta.label}` : '清除',
            destructive: true,
            onPress: () => {
              if (clearTarget) {
                navigator.vibrate?.(10)
                onResetSection(clearTarget)
              }
            },
          },
        ]}
        onClose={() => setClearTarget(null)}
      />
    </>
  )
}
