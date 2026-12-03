import type { Timeline } from '@silk-reel/choreo'
import type { Preview } from '@silk-reel/render/preview'
import { canSaveMp4, download, saveMp4 } from '../world/save'
import { rollTo } from './site'

export interface Stock { src: string; poster: string; name: string; credit: string }

export interface Screening {
  open(film?: { tl: Timeline; name: string } | Stock): void
  close(): void
}

export function setupScreen(): Screening | undefined {
  const dialog = document.querySelector<HTMLDialogElement>('[data-screen]')
  const video = dialog?.querySelector<HTMLVideoElement>('[data-screen-film]')
  const canvas = dialog?.querySelector<HTMLCanvasElement>('[data-screen-canvas]')
  if (!dialog || !video || !canvas) return
  const play = dialog.querySelector<HTMLButtonElement>('[data-screen-play]')
  const seek = dialog.querySelector<HTMLInputElement>('[data-screen-seek]')
  const sound = dialog.querySelector<HTMLButtonElement>('[data-screen-sound]')
  const share = dialog.querySelector<HTMLButtonElement>('[data-screen-share]')
  const save = dialog.querySelector<HTMLButtonElement>('[data-screen-save]')
  const saveLabel = save?.querySelector<HTMLElement>('[data-roll]')
  const credit = dialog.querySelector<HTMLElement>('[data-screen-credit]')
  const stockCredit = credit?.textContent ?? ''

  let own: { tl: Timeline; name: string; frame: number; playing: boolean; at: number } | null = null
  let preview: Preview | null = null
  let saving = false

  const last = () => (own ? own.tl.totalFrames - 1 : 0)
  const paused = () => (own ? !own.playing : video.paused)
  const ended = () => (own ? !own.playing && own.frame >= last() : video.ended)
  const progress = () => (own ? own.frame / Math.max(1, last()) : video.duration ? video.currentTime / video.duration : 0)

  const paint = () => {
    play?.toggleAttribute('data-playing', !paused())
    play?.setAttribute('aria-label', paused() ? 'Play' : 'Pause')
    dialog.toggleAttribute('data-ended', ended())
  }
  const tick = (now: number) => {
    if (!dialog.open) return
    if (own && !saving) {
      const before = Math.floor(own.frame)
      if (own.playing) {
        own.frame = Math.min(last(), own.frame + (Math.min(100, now - own.at) / 1000) * own.tl.fps)
        if (own.frame >= last()) { own.playing = false; paint() }
      }
      own.at = now
      if (Math.floor(own.frame) !== before || canvas.width !== own.tl.width) preview?.draw(own.tl, Math.floor(own.frame))
    }
    if (seek && !seek.matches(':active')) {
      const v = progress()
      seek.value = String(Math.round(v * 1000))
      seek.style.setProperty('--v', v.toFixed(4))
    }
    requestAnimationFrame(tick)
  }
  const start = () => {
    if (own) { own.frame = 0; own.playing = true; paint(); return }
    video.currentTime = 0
    void video.play().catch(() => { paint() })
  }
  const toggle = () => {
    if (ended()) { start(); return }
    if (own) { own.playing = !own.playing; paint() } else if (video.paused) void video.play()
    else video.pause()
  }

  for (const e of ['play', 'pause', 'ended', 'seeked'] as const) video.addEventListener(e, paint)
  play?.addEventListener('click', toggle)
  video.addEventListener('click', toggle)
  canvas.addEventListener('click', toggle)
  seek?.addEventListener('input', () => {
    const v = Number(seek.value) / 1000
    seek.style.setProperty('--v', v.toFixed(4))
    if (own) { own.frame = v * last(); preview?.draw(own.tl, Math.floor(own.frame)); paint() } else if (video.duration) video.currentTime = v * video.duration * 0.999
  })
  sound?.addEventListener('click', () => {
    video.muted = !video.muted
    sound.setAttribute('aria-pressed', String(!video.muted))
    const label = sound.querySelector<HTMLElement>('[data-roll]')
    if (label) rollTo(label, video.muted ? 'Sound off' : 'Sound on')
  })
  share?.addEventListener('click', () => {
    const url = location.origin + location.pathname + location.search
    const label = share.querySelector<HTMLElement>('[data-roll]')
    if ('share' in navigator) void navigator.share({ title: document.title, url }).catch(() => undefined)
    else void (navigator as Navigator).clipboard.writeText(url).then(() => { if (label) { rollTo(label, 'Link copied'); setTimeout(() => { rollTo(label, 'Send to my laptop') }, 1600) } }, () => undefined)
  })
  save?.addEventListener('click', () => {
    if (!own || saving) return
    const film = own
    saving = true
    film.playing = false
    paint()
    save.toggleAttribute('data-busy', true)
    saveMp4(film.tl, (p) => { if (saveLabel) saveLabel.textContent = `Saving ${String(Math.round(p * 100))}%` }).then((blob) => {
      download(blob, `${film.name}.mp4`)
      if (saveLabel) rollTo(saveLabel, 'Saved')
    }, (err: unknown) => {
      if (saveLabel) rollTo(saveLabel, 'Could not save')
      if (credit) credit.textContent = `${err instanceof Error ? err.message : String(err)} Use the command for this board.`
    }).finally(() => {
      saving = false
      save.toggleAttribute('data-busy', false)
      setTimeout(() => { if (saveLabel && !saving) rollTo(saveLabel, 'Save MP4') }, 2400)
    })
  })
  dialog.querySelector('[data-screen-replay]')?.addEventListener('click', start)
  dialog.addEventListener('click', (e) => { if (e.target === dialog || (e.target as Element).closest('[data-screen-close]')) dialog.close() })
  dialog.addEventListener('close', () => { video.pause(); if (own) own.playing = false })

  return {
    open(film) {
      const slug = innerHeight > innerWidth * 1.15 ? '9x16' : '16x9'
      const stock = film && 'src' in film ? film : { src: `/films/trace/glasgow-${slug}.mp4`, poster: `/films/trace/glasgow-${slug}-poster.webp`, name: 'Glasgow', credit: stockCredit }
      own = film && 'tl' in film ? { ...film, frame: 0, playing: false, at: performance.now() } : null
      dialog.toggleAttribute('data-own', own !== null)
      dialog.setAttribute('aria-label', `The ${own?.name ?? stock.name} film`)
      if (credit) credit.textContent = own ? 'A draft from your browser. The command renders the full film with its sound.' : stock.credit
      if (own) {
        const tl = own.tl
        if (save) { save.hidden = true; void canSaveMp4(tl).then((ok) => { save.hidden = !ok }) }
        void import('@silk-reel/render/preview').then(async ({ createPreview }) => {
          preview ??= createPreview(canvas)
          await document.fonts.load('16px "SilkMono"')
          if (own?.tl === tl) { preview.draw(tl, 0); start() }
        })
      } else {
        if (!video.src.endsWith(stock.src)) { video.poster = stock.poster; video.src = stock.src }
        video.muted = false
        sound?.setAttribute('aria-pressed', 'true')
      }
      dialog.showModal()
      if (!own) start()
      requestAnimationFrame(tick)
    },
    close() { dialog.close() }
  }
}
