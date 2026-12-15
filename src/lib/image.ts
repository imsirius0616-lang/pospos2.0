/** 图片压缩：等比缩放到最长边 1280px，JPEG 0.82 输出 dataURL。
 *  日记配图走 localStorage + 云快照同步，单张压到约 100–250KB 才不撑爆存储。 */
export async function compressImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file)
  try {
    const MAX_EDGE = 1280
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height))
    const w = Math.max(1, Math.round(bitmap.width * scale))
    const h = Math.max(1, Math.round(bitmap.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('canvas unsupported')
    ctx.drawImage(bitmap, 0, 0, w, h)
    return canvas.toDataURL('image/jpeg', 0.82)
  } finally {
    bitmap.close()
  }
}

/** 批量压缩；无法解码的格式（如部分 HEIC）跳过，不中断整体添加 */
export async function compressImages(files: Iterable<File>): Promise<string[]> {
  const out: string[] = []
  for (const f of files) {
    try {
      out.push(await compressImage(f))
    } catch {
      /* 跳过解码失败的文件 */
    }
  }
  return out
}
