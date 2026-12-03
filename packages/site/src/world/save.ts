import type { Timeline } from '@silk-reel/choreo'

/** true when this browser can encode the film as H.264 (WebCodecs) */
export const canSaveMp4 = (tl: Timeline): Promise<boolean> =>
  typeof VideoEncoder === 'undefined'
    ? Promise.resolve(false)
    : import('mediabunny').then((m) => m.canEncodeVideo('avc', { width: tl.width, height: tl.height, quality: new m.Quality('high') }), () => false)

/**
 * Encodes every frame of the film, end card included, as an H.264 MP4 in this tab, at render quality (5 subframes),
 * frame by frame rather than in real time. `finish` paints over each frame before it is encoded (the studio's opal ground).
 */
export async function saveMp4(tl: Timeline, onProgress: (p: number) => void, finish?: (canvas: HTMLCanvasElement) => void): Promise<Blob> {
  const [{ BufferTarget, CanvasSource, Mp4OutputFormat, Output, Quality }, { createPreview, filmFrames }] = await Promise.all([import('mediabunny'), import('@silk-reel/render/preview')])
  const canvas = document.createElement('canvas')
  const preview = createPreview(canvas, { subframes: 5, mapScale: 1.6 })
  const frames = filmFrames(tl)
  try {
    await document.fonts.load('16px "SilkMono"')
    const target = new BufferTarget()
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target })
    preview.draw(tl, 0)
    const source = new CanvasSource(canvas, { codec: 'avc', quality: new Quality('high'), keyFrameInterval: 2 })
    output.addVideoTrack(source, { frameRate: tl.fps })
    await output.start()
    for (let f = 0; f < frames; f++) {
      preview.draw(tl, f)
      finish?.(canvas)
      await source.add(f / tl.fps, 1 / tl.fps)
      onProgress((f + 1) / frames)
      if (f % 3 === 0) await new Promise((r) => { setTimeout(r) })
    }
    await output.finalize()
    if (!target.buffer) throw new Error('The encoder returned no file.')
    return new Blob([target.buffer], { type: 'video/mp4' })
  } finally {
    preview.dispose()
  }
}

export function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => { URL.revokeObjectURL(a.href) }, 4000)
}
