import { describe, expect, it } from 'vitest'
import { parseRepo } from './repo'

describe('parseRepo', () => {
  it('reads a bare repo, a link, and a link to one file', () => {
    expect(parseRepo('you/board')).toEqual({ owner: 'you', name: 'board', ref: 'HEAD', path: '' })
    expect(parseRepo(' https://github.com/GlasgowEmbedded/glasgow/ ')).toEqual({ owner: 'GlasgowEmbedded', name: 'glasgow', ref: 'HEAD', path: '' })
    expect(parseRepo('github.com/a/b.git')).toEqual({ owner: 'a', name: 'b', ref: 'HEAD', path: '' })
    expect(parseRepo('https://github.com/a/b/blob/main/hw/rev%20C/b.kicad_pcb?plain=1')).toEqual({ owner: 'a', name: 'b', ref: 'main', path: 'hw/rev C/b.kicad_pcb' })
    expect(parseRepo('a/b/hw/b.kicad_pcb')).toEqual({ owner: 'a', name: 'b', ref: 'HEAD', path: 'hw/b.kicad_pcb' })
  })
  it('refuses anything that is not a GitHub repo', () => {
    expect(parseRepo('https://gitlab.com/a/b')).toBeNull()
    expect(parseRepo('glasgow')).toBeNull()
    expect(parseRepo('')).toBeNull()
  })
})
