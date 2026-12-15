import confetti from 'canvas-confetti'

/** 莫奈《睡莲》配色（亮色）：雾蓝 / 莲叶绿 / 杏子橙 / 藕荷 / 陶土红 / 暖白 */
const COLORS_LIGHT = ['#F2594B', '#FFCB3E', '#FF8A3C', '#4E83E0', '#B494E8', '#62BE7B']
/** 暗色模式：提高明度，避免在黑底上发灰显脏 */
const COLORS_DARK = ['#F27D6B', '#FFD97A', '#FFA766', '#8FB0EE', '#CDB8EE', '#F6F2E8']

const isDark = () => document.documentElement.classList.contains('dark')

const defaults: confetti.Options = {
  spread: 70,
  ticks: 220,
  gravity: 1.1,
  decay: 0.92,
  startVelocity: 32,
  disableForReducedMotion: true,
  zIndex: 90,
}

/** small celebration burst fired from a pointer position */
export function burstAt(clientX: number, clientY: number, big = false) {
  const origin = {
    x: clientX / window.innerWidth,
    y: clientY / window.innerHeight,
  }
  confetti({
    ...defaults,
    colors: isDark() ? COLORS_DARK : COLORS_LIGHT,
    particleCount: big ? 90 : 45,
    spread: big ? 100 : 70,
    startVelocity: big ? 42 : 32,
    scalar: big ? 1.1 : 0.9,
    origin,
    shapes: ['circle', 'square'],
  })
  if (big) {
    // delayed second wave with star shapes
    setTimeout(() => {
      confetti({
        ...defaults,
        particleCount: 30,
        spread: 120,
        startVelocity: 26,
        scalar: 1.2,
        shapes: ['star'],
        origin,
      })
    }, 180)
  }
}

/** 每周愿景达成：以按压点为中心的全向烟花爆炸 + 双侧次级礼花 + 星星收尾 */
export function fireworksAt(clientX: number, clientY: number) {
  const colors = isDark() ? COLORS_DARK : COLORS_LIGHT
  const origin = {
    x: clientX / window.innerWidth,
    y: clientY / window.innerHeight,
  }
  // 主爆点：360° 全向炸开
  confetti({
    ...defaults,
    colors,
    particleCount: 110,
    spread: 360,
    startVelocity: 38,
    scalar: 1.05,
    origin,
    shapes: ['circle', 'square'],
  })
  // 双侧次级礼花
  setTimeout(() => {
    confetti({
      ...defaults,
      colors,
      particleCount: 45,
      spread: 90,
      startVelocity: 30,
      scalar: 0.9,
      origin: { x: Math.max(0.05, origin.x - 0.14), y: Math.max(0.05, origin.y - 0.06) },
    })
  }, 160)
  setTimeout(() => {
    confetti({
      ...defaults,
      colors,
      particleCount: 45,
      spread: 90,
      startVelocity: 30,
      scalar: 0.9,
      origin: { x: Math.min(0.95, origin.x + 0.14), y: Math.max(0.05, origin.y - 0.06) },
    })
  }, 320)
  // 星星收尾
  setTimeout(() => {
    confetti({
      ...defaults,
      colors,
      particleCount: 36,
      spread: 130,
      startVelocity: 24,
      scalar: 1.25,
      shapes: ['star'],
      origin,
    })
  }, 480)
}

/** full-screen celebration when all tasks are done */
export function celebrateAll() {
  const end = Date.now() + 900
  const frame = () => {
    confetti({
      ...defaults,
      colors: isDark() ? COLORS_DARK : COLORS_LIGHT,
      particleCount: 4,
      angle: 60,
      spread: 60,
      origin: { x: 0, y: 0.7 },
    })
    confetti({
      ...defaults,
      colors: isDark() ? COLORS_DARK : COLORS_LIGHT,
      particleCount: 4,
      angle: 120,
      spread: 60,
      origin: { x: 1, y: 0.7 },
    })
    if (Date.now() < end) requestAnimationFrame(frame)
  }
  frame()
}
