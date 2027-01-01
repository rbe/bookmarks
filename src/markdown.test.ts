// id: ADR-0001
import { describe, expect, it } from 'vitest'
import sample from '../examples/board.example.md?raw'
import { blankSystem, parseBoard, sanitizeHref, serializeBoard } from './markdown'

describe('the Markdown of the board file', () => {
  it('reads the sample into systems with subjects, tasks, tags, and links', () => {
    const { systems } = parseBoard(sample)
    expect(systems.map((system) => system.id)).toEqual(['teamcity', 'sonar', 'webmail', 'bahn'])
    const teamcity = systems[0]
    expect(teamcity.subject).toBe('Development')
    expect(teamcity.task).toBe('Operate')
    expect(teamcity.tags).toEqual(['ci', 'aoc'])
    expect(teamcity.pinned).toBe(true)
    expect(teamcity.fields.env).toBe('prod')
    expect(teamcity.links).toHaveLength(2)
    expect(teamcity.links[1].role).toBe('docs')
    expect(systems[3].subject).toBe('Reise')
  })

  it('reads a board file with the former first line and saves it with the new one', () => {
    const former = '<!-- local dashboard data; not for git -->\n\n# Mail\n\n## Box\n'
    const saved = serializeBoard(parseBoard(former))
    expect(saved).toMatch(/^<!-- local board data; not for git -->\n\n# Mail\n\n## Box\n/)
    expect(saved).not.toContain('dashboard')
  })

  it('round-trips without dropping fields', () => {
    const board = parseBoard(sample)
    expect(parseBoard(serializeBoard(board))).toEqual(board)
  })

  it('shows no system of a comment and no unsafe link', () => {
    const { systems } = parseBoard(`
<!--
# Hidden
## Secret
-->
# Mail

## Admin
id: admin
summary: stays

- [Ok](https://example.com/admin)
- [Script](javascript:alert(1))
- [Password](https://user:secret@example.com)
`)
    expect(systems).toHaveLength(1)
    expect(systems[0].links.map((link) => link.href)).toEqual(['https://example.com/admin'])
  })

  it('rejects passwords and non-http urls', () => {
    expect(sanitizeHref('https://example.com/a')).toBe('https://example.com/a')
    expect(sanitizeHref('javascript:alert(1)')).toBeNull()
    expect(sanitizeHref('https://user:pw@example.com')).toBeNull()
  })

  it('keeps parentheses inside urls', () => {
    const { systems } = parseBoard(`
# Docs

## Wiki
id: wiki

- [Foo](https://en.wikipedia.org/wiki/Foo_(bar)) role=docs
`)
    expect(systems[0].links[0].href).toBe('https://en.wikipedia.org/wiki/Foo_(bar)')
  })
})

const HAND_WRITTEN = `Moved from the wiki.

<!-- two lines

# Hidden
-->

# Office <!-- my desk -->

Ask Anna for access.

## Mail
https://mail.example/help
Call Anna first
id: mail
note: old
NOTE: also this
name: another name
pinned: maybe
env:

- [Shell](ssh://mail.example)
- [Web](https://mail.example) only from the office
  - with VPN

| a | b |

### Details
<!-- one line -->

# Ideas

# Travel

## Rail

# Later

buy a map
`

describe('text that the page does not know', () => {
  it('keeps each hand-written line when the page saves the board', () => {
    const saved = serializeBoard(parseBoard(HAND_WRITTEN))
    const rewritten = ['note: old', 'NOTE: also this']
    for (const line of HAND_WRITTEN.split('\n').filter((item) => !rewritten.includes(item))) {
      expect(saved.split('\n')).toContain(line)
    }
    expect(saved).toContain('note: old; also this')
  })

  it('leaves the text where it belongs, and changes nothing at the next save', () => {
    const board = parseBoard(HAND_WRITTEN)
    expect(board.systems.map((system) => system.name)).toEqual(['Mail', 'Rail'])
    expect(board.header).toMatch(/^Moved from the wiki\.\n\n<!-- two lines\n\n# Hidden\n-->$/)
    expect(board.subjects.map(({ name, text }) => [name, text])).toEqual([
      ['Office <!-- my desk -->', 'Ask Anna for access.'],
      ['Ideas', ''],
      ['Travel', ''],
      ['Later', 'buy a map'],
    ])
    const saved = serializeBoard(board)
    expect(saved.match(/^# .*/gm)).toEqual(['# Hidden', '# Office <!-- my desk -->', '# Ideas', '# Travel', '# Later'])
    expect(serializeBoard(parseBoard(saved))).toBe(saved)
  })

  it('writes a heading that lost its last system only when it has text', () => {
    const board = parseBoard('# A\n\nkeep\n\n## One\n\n# B\n\n## Two\n')
    expect(serializeBoard({ ...board, systems: [] })).toMatch(/-->\n\n# A\n\nkeep\n$/)
  })

  it('hides no system behind a comment sign in a typed text', () => {
    const text = 'use <!-- here'
    const typed = {
      ...blankSystem(),
      id: 'mail',
      name: text,
      subject: text,
      summary: text,
      note: text,
      task: text,
      tags: [text],
      fields: { env: text },
      links: [{ label: text, href: 'https://mail.example/!--', role: '<!--' }],
    }
    const wiki = { ...blankSystem(), id: 'wiki', name: 'Wiki', subject: 'Office', links: [] }
    const { systems } = parseBoard(serializeBoard({ header: '', subjects: [], systems: [typed, wiki] }))
    expect(systems).toEqual([typed, wiki])
  })

  it('ends a comment that has no end, so the systems behind it stay visible', () => {
    const board = parseBoard('# Office\n\n## Mail\n<!-- call Anna\n\n## Wiki\n')
    expect(board.systems.map((system) => [system.name, system.text])).toEqual([
      ['Mail', '<!-- call Anna -->'],
      ['Wiki', ''],
    ])
  })

  it('hides no system between an open comment and an arrow in a note', () => {
    const board = parseBoard('## Mail\n<!-- call Anna\n\n## Wiki\n\n## Print\nnote: mail --> print\n')
    expect(board.systems.map((system) => system.name)).toEqual(['Mail', 'Wiki', 'Print'])
  })

  it('keeps a value that says nothing or says the opposite, and a field named constructor', () => {
    const saved = serializeBoard(parseBoard('## Mail\npinned: yes\npinned: no\ntags: ,\nconstructor: Acme\n'))
    expect(saved).toContain('pinned: true\nconstructor: Acme\n\npinned: no\ntags: ,\n')
    expect(serializeBoard(parseBoard(saved))).toBe(saved)
  })

  it('reads a label with brackets or a role sign as it was typed', () => {
    const links = ['a [b]', 'docs role=x', 'a](b'].map((label) => ({ label, href: 'https://a.example/', role: '' }))
    const system = { ...blankSystem(), id: 'a', name: 'A', subject: 'S', links }
    const { systems } = parseBoard(serializeBoard({ header: '', subjects: [], systems: [system] }))
    expect(systems[0].links.map((link) => link.label)).toEqual(['a [b]', 'docs role=x', 'a(b'])
  })
})
