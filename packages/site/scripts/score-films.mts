// Lays each screening film's own score under the site's silent trace film, so the hero's play control and the board wall play with sound.
// The timeline is compiled exactly as scripts/render-strobe.sh compiles it (scripts/film-props.mts), so the score lands on the film's own events.
// Only audio is made here; the picture is the approved film, copied. Run from the repo root after site-films.sh: npx tsx packages/site/scripts/score-films.mts
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { compileTimeline } from '@silk-reel/choreo'
import { parseKicadPcb } from '@silk-reel/ingest'
import { loadPartBodies } from '../../render-api/src/models'
import { encodeWav, scoreAudio } from '../../render-api/src/score-audio'
import { parseCliArgs } from '../../cli/src/args'
import { boards } from '../src/data/site'

// the films the hero's play control and the wall open; each is the approved 16:9 film, Glasgow also at 9:16 for a portrait screen
const screened = [['glasgow', '16:9'], ['glasgow', '9:16'], ['StickHub', '16:9'], ['kit-dev-coldfire-xilinx_5213', '16:9'], ['icebreaker', '16:9']] as const
const films = screened.map(([id, aspect]) => {
  const title = boards.find((b) => b.id === id)?.title
  return { id, aspect, args: title ? ['--title', title.name, ...(title.version ? ['--version', title.version] : [])] : [] }
})

for (const film of films) {
  const input = `fixtures/boards/${film.id}.kicad_pcb`
  const { config, models } = parseCliArgs([input, ...film.args, '--style', 'trace', '--aspect', film.aspect, '-o', '/dev/null'])
  const board = parseKicadPcb(readFileSync(input, 'utf8'), path.basename(input))
  const loaded = models === undefined ? undefined : await loadPartBodies(board, { boardDir: path.dirname(path.resolve(input)), dirs: models })
  const timeline = compileTimeline(board, config, loaded?.bodies)
  const { left, right, sampleRate } = scoreAudio(timeline)
  const video = `packages/site/public/films/trace/${film.id}-${film.aspect.replace(':', 'x')}.mp4`
  const wav = `${video}.score.wav`
  const muxed = `${video}.muxed.mp4`
  writeFileSync(wav, encodeWav(left, right, sampleRate))
  try {
    execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', video, '-i', wav, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-af', 'apad', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', muxed])
    renameSync(muxed, video)
  } finally {
    rmSync(wav, { force: true })
    rmSync(muxed, { force: true })
  }
  console.log(`${video}: ${String(timeline.totalFrames)}f with its score`)
}
