import { useState, type FormEvent } from 'react'
import { motion } from 'framer-motion'
import { CalendarCheck2, Loader2 } from 'lucide-react'
import { trpc } from '@/providers/trpc'

/** 登录 / 注册页：上栏账号名，下栏密码 */
export default function Login() {
  const utils = trpc.useUtils()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  const loginMut = trpc.auth.login.useMutation()
  const registerMut = trpc.auth.register.useMutation()

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (pending) return
    setError(null)
    const name = username.trim()
    if (!name || !password) {
      setError('请输入账号名和密码')
      return
    }
    setPending(true)
    try {
      if (mode === 'login') {
        await loginMut.mutateAsync({ username: name, password })
      } else {
        await registerMut.mutateAsync({ username: name, password })
      }
      await utils.auth.me.invalidate()
    } catch (err) {
      setError(err instanceof Error ? err.message : '网络异常，请稍后再试')
      setPending(false)
    }
  }

  return (
    <div className="mx-auto flex min-h-lvh w-full max-w-md flex-col justify-center px-6 pb-16">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.2, 1, 0.2, 1] }}
      >
        <div className="mb-8 flex flex-col items-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[hsl(var(--btn))]">
            <CalendarCheck2 className="h-8 w-8 text-[hsl(var(--on-btn))]" aria-hidden />
          </div>
          <h1 className="mt-4 text-[32px] font-black tracking-tight text-[hsl(var(--ink))]">
            Personal OS
          </h1>
          <p className="mt-1 text-[14px] font-medium text-[hsl(var(--ink-soft))]">
            登录后，打卡记录跟着账号走
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-[24px] bg-white p-5 shadow-[0_1px_2px_hsl(var(--ink)/0.06)]"
        >
          {/* 上栏：账号名 / 下栏：密码 */}
          <div className="overflow-hidden rounded-[20px] bg-[hsl(var(--fill))]">
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="账号名"
              autoComplete="username"
              autoFocus
              maxLength={32}
              aria-label="账号名"
              className="w-full bg-transparent px-4 py-3.5 text-[17px] text-[hsl(var(--ink))] outline-none placeholder:text-[hsl(var(--ink-faint))]"
            />
            <div className="mx-4 h-px bg-[hsl(var(--hairline))]" />
            <input
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="密码"
              type="password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              maxLength={64}
              aria-label="密码"
              className="w-full bg-transparent px-4 py-3.5 text-[17px] text-[hsl(var(--ink))] outline-none placeholder:text-[hsl(var(--ink-faint))]"
            />
          </div>

          {error && (
            <p role="alert" className="mt-3 text-[14px] font-medium text-[hsl(var(--red))]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={pending}
            className="ios-press mt-4 flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[hsl(var(--btn))] py-3 text-[17px] font-semibold text-[hsl(var(--on-btn))] disabled:opacity-50"
          >
            {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            {mode === 'login' ? '登录' : '注册并登录'}
          </button>

          <button
            type="button"
            onClick={() => {
              setMode((m) => (m === 'login' ? 'register' : 'login'))
              setError(null)
            }}
            className="ios-press-text mt-3 w-full cursor-pointer py-1 text-center text-[15px] font-medium text-[hsl(var(--ink))]"
          >
            {mode === 'login' ? '没有账号？注册一个' : '已有账号？直接登录'}
          </button>
        </form>
      </motion.div>
    </div>
  )
}
