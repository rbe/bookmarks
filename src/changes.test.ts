// @vitest-environment happy-dom
// id: ADR-0001 ADR-2027-01-01-n4s
import { describe, expect, it } from 'vitest'
import { parseBookmarks } from './bookmarks'
import { addBookmarks, addSystem, editSystem, moveSystem } from './changes'
import { blankSystem } from './markdown'
import type { System } from './types'

function system(name: string, more: Partial<System> = {}): System {
  return { ...blankSystem(), id: name.toLowerCase(), name, subject: 'Office', links: [], ...more }
}

describe('a change made again on a newer board', () => {
  it('gives a new system an id that the newer board does not use', () => {
    const result = addSystem(system('Mail', { id: '' }))([system('Mail')])
    expect(result).toMatchObject({ systems: [{ id: 'mail' }, { id: 'mail-2' }] })
  })

  it('counts two equal edits as no conflict', () => {
    const draft = system('Mail', { note: 'same' })
    expect(editSystem(system('Mail'), draft)([draft])).toEqual({ systems: [draft] })
  })

  it('counts an own draft without an answer as no conflict, but another text as one', () => {
    const sent = system('Mail', { note: 'sent' })
    const draft = system('Mail', { note: 'next' })
    expect(editSystem(system('Mail'), draft, [sent])([sent])).toEqual({ systems: [draft] })
    const other = system('Mail', { note: 'other' })
    expect(editSystem(system('Mail'), draft, [sent])([other])).toMatchObject({ conflict: { other } })
  })

  it('moves a system among the systems of the newer board, and ignores a deleted one', () => {
    const board = [system('Mail'), system('Wiki'), system('Calendar')]
    expect(moveSystem(system('Calendar'), -1)(board)).toMatchObject({
      systems: [{ id: 'mail' }, { id: 'calendar' }, { id: 'wiki' }],
    })
    expect(moveSystem(system('Gone'), 1)(board)).toEqual({ systems: board })
  })

  it('imports only the bookmarks that the newer board lacks', () => {
    const html = '<dl><dt><a href="https://a.example/">A</a></dt><dt><a href="https://b.example/">B</a></dt></dl>'
    const other = system('Other', { links: [{ label: 'A', href: 'https://a.example/', role: '' }] })
    expect(addBookmarks(parseBookmarks(html))([other])).toMatchObject({
      systems: [{ id: 'other' }, { id: 'b' }],
      imported: { added: 1, skipped: 1 },
    })
  })
})
