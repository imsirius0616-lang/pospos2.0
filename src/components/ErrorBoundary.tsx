import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}
interface State {
  hasError: boolean
}

/** 全局错误边界：任一组件抛错时兜底展示重试界面，避免整页白屏 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary]', error, info)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-lvh flex-col items-center justify-center gap-4 px-8 text-center">
          <p className="text-[40px]" aria-hidden>
            😵
          </p>
          <p className="text-[16px] font-semibold text-[hsl(var(--ink))]">出了点问题</p>
          <p className="text-[14px] text-[hsl(var(--ink-soft))]">
            页面遇到意外错误，你的数据都保存在本地，重试即可恢复
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="ios-press mt-1 cursor-pointer rounded-full bg-[hsl(var(--btn))] px-6 py-2.5 text-[15px] font-semibold text-[hsl(var(--on-btn))]"
          >
            点击重试
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
