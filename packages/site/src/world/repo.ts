const LINK = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:\/(?:blob|tree|raw)\/([^/]+)(?:\/(.+?))?)?\/?(?:[?#].*)?$/i
const BARE = /^([\w.-]+)\/([\w.-]+)((?:\/[^\s]+)?)$/
const SKIP = /(^|\/)(backups?|\.history)\/|-bak\.kicad_pcb$|_autosave-|-cache\.|(^|\/)(panel|panels|panelized|fab|gerbers?)\//i
const LIMIT = 40e6

export interface RepoBoard { file: File; repo: string; path: string; others: number }

interface Target { owner: string; name: string; ref: string; path: string }

export function parseRepo(text: string): Target | null {
  const t = text.trim()
  const link = LINK.exec(t)
  if (link) return { owner: link[1] ?? '', name: link[2] ?? '', ref: link[3] ?? 'HEAD', path: decodeURIComponent(link[4] ?? '') }
  const bare = BARE.exec(t)
  if (bare) return { owner: bare[1] ?? '', name: bare[2] ?? '', ref: 'HEAD', path: (bare[3] ?? '').slice(1) }
  return null
}

export const repoParam = (b: RepoBoard) => `${b.repo}/${b.path}`

const raw = (t: Target, path: string) => `https://raw.githubusercontent.com/${t.owner}/${t.name}/${t.ref}/${path.split('/').map(encodeURIComponent).join('/')}`

async function find(t: Target): Promise<{ path: string; others: number }> {
  const r = await fetch(`https://api.github.com/repos/${t.owner}/${t.name}/git/trees/${encodeURIComponent(t.ref)}?recursive=1`, { headers: { accept: 'application/vnd.github+json' } })
  if (r.status === 404) throw new Error('GitHub has no public repo at that link.')
  if (r.status === 403 || r.status === 429) throw new Error('GitHub is limiting reads from your network. Drop the file here, or try again in an hour.')
  if (!r.ok) throw new Error(`GitHub answered ${String(r.status)}.`)
  const { tree } = await r.json() as { tree: Array<{ path: string; type: string; size?: number }> }
  const under = t.path ? `${t.path.replace(/\/$/, '')}/` : ''
  const boards = tree.filter((f) => f.type === 'blob' && /\.kicad_pcb$/i.test(f.path) && f.path.startsWith(under) && !SKIP.test(f.path) && (f.size ?? 0) <= LIMIT)
  const best = boards.sort((a, b) => (b.size ?? 0) - (a.size ?? 0))[0]
  if (!best) throw new Error('That repo has no .kicad_pcb file.')
  return { path: best.path, others: boards.length - 1 }
}

export async function boardFromRepo(text: string): Promise<RepoBoard> {
  const t = parseRepo(text)
  if (!t) throw new Error('Paste a GitHub link, like github.com/you/board.')
  const found = /\.kicad_pcb$/i.test(t.path) ? { path: t.path, others: 0 } : await find(t)
  const r = await fetch(raw(t, found.path))
  if (r.status === 404) throw new Error('GitHub has no board file at that link.')
  if (!r.ok) throw new Error(`GitHub answered ${String(r.status)}.`)
  const blob = await r.blob()
  if (blob.size > LIMIT) throw new Error('That file is over 40 MB. Use the command.')
  return { file: new File([blob], found.path.split('/').pop() ?? 'board.kicad_pcb'), repo: `${t.owner}/${t.name}`, path: found.path, others: found.others }
}
