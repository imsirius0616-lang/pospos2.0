import { useEffect, useRef } from 'react'
import { trpc } from '@/providers/trpc'
import { migrateState, reportSyncStatus, setCloudSaver, type PersistedState } from '@/lib/store'

/**
 * 云端同步桥：
 * - 挂载时拉取账号的云端快照；云端有数据则覆盖本地，云端为空则把本地推上去
 *   （若拉取期间用户已在本地改动，则以本地为准推上云端，不用旧快照覆盖新改动）
 * - 之后每次状态变化（由 store 的持久化 effect 触发），防抖 800ms 保存到云端
 * - 页面隐藏/关闭时立即保存待写入的快照，避免防抖窗口内丢改动
 * - 卸载（退出登录）时注销保存钩子
 */
export function CloudSync({
  state,
  replaceState,
}: {
  state: PersistedState
  replaceState: (s: PersistedState) => void
}) {
  const utils = trpc.useUtils()
  const saveMut = trpc.state.save.useMutation()

  const stateRef = useRef(state)
  stateRef.current = state
  const replaceRef = useRef(replaceState)
  replaceRef.current = replaceState
  /** 挂载后本地是否发生过真实改动：首次拉取返回时据此决定以谁为准 */
  const dirtyRef = useRef(false)
  /** 挂载时刻的状态引用：store 持久化 effect 的挂载回声不算真实改动 */
  const mountStateRef = useRef(state)
  /** 防抖计时器与待保存快照 */
  const timer = useRef<number | undefined>(undefined)
  const pendingRef = useRef<PersistedState | null>(null)

  const saveNow = (s: PersistedState) => {
    pendingRef.current = null
    reportSyncStatus('saving')
    saveMut.mutate(
      { data: s as unknown as Record<string, unknown> },
      {
        onSuccess: () => reportSyncStatus('synced'),
        onError: () => reportSyncStatus('error'),
      },
    )
  }
  const saveNowRef = useRef(saveNow)
  saveNowRef.current = saveNow

  // 注册防抖云端保存
  useEffect(() => {
    setCloudSaver((s) => {
      if (s === mountStateRef.current) return // 挂载回声，非真实改动
      dirtyRef.current = true
      pendingRef.current = s
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => saveNowRef.current(s), 800)
    })
    return () => {
      setCloudSaver(null)
      window.clearTimeout(timer.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 页面隐藏/关闭时立即写入待保存快照，避免 800ms 防抖窗口内丢改动
  useEffect(() => {
    const flush = () => {
      const pending = pendingRef.current
      if (!pending) return
      window.clearTimeout(timer.current)
      saveNowRef.current(pending)
    }
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  // 首次拉取
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      reportSyncStatus('saving')
      try {
        const cloud = await utils.state.get.fetch()
        if (cancelled) return
        if (dirtyRef.current) {
          // 拉取期间本地已有改动：以本地为准推上云端
          saveNowRef.current(stateRef.current)
        } else if (cloud) {
          replaceRef.current(migrateState(cloud as Partial<PersistedState>))
          reportSyncStatus('synced')
        } else {
          // 云端还没有数据：把本地（可能来自未登录时代）的记录推上去
          saveNowRef.current(stateRef.current)
        }
      } catch {
        // 网络失败时保持本地数据，下次变更会再次尝试保存
        if (!cancelled) reportSyncStatus('error')
      }
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return null
}
