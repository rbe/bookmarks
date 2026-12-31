// id: ADR-2026-12-30-7xt
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { Readable } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createStore } from './dashboard-api.mjs'
import { handleSystemRoute, isSystemRoute } from './system-routes.mjs'

const BASE = '/api/dashboard/systems'
const BOARD = `<!-- local dashboard data; not for git -->

Ask Kim before a change.

# Mail

Text of the subject.

## Webmail
id: webmail
summary: Read mail
tags: mail, daily
env: prod
region: eu

- [Roundcube](https://mail.example.org/) role=mail

Password is in the safe.

# Travel

## Trains
id: trains
pinned: true

- [Tickets](https://trains.example.org/)
`

let folder
let store

beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), 'dashboard-systems-'))
  store = createStore(path.join(folder, 'dashboard.md'))
  store.write(BOARD)
})

afterEach(() => {
  vi.restoreAllMocks()
  rmSync(folder, { recursive: true, force: true })
})

async function call(method, url, body, { type = 'application/json', useStore = store } = {}) {
  const raw = typeof body === 'string' ? body : JSON.stringify(body ?? '')
  const req = Object.assign(Readable.from([Buffer.from(raw)]), { method, url, headers: { 'content-type': type } })
  const res = {
    setHeader() {},
    end(text) {
      this.body = text && JSON.parse(text)
    },
  }
  await handleSystemRoute(req, res, useStore, url.split('?')[0])
  return { status: res.statusCode, body: res.body }
}

describe('the list of systems', () => {
  it('answers each system without its empty fields', async () => {
    const { status, body } = await call('GET', BASE)
    expect(status).toBe(200)
    expect(body).toEqual({
      total: 2,
      next: null,
      systems: [
        {
          id: 'webmail',
          name: 'Webmail',
          subject: 'Mail',
          summary: 'Read mail',
          tags: ['mail', 'daily'],
          fields: { env: 'prod', region: 'eu' },
          links: [{ label: 'Roundcube', href: 'https://mail.example.org/', role: 'mail' }],
          text: 'Password is in the safe.',
        },
        {
          id: 'trains',
          name: 'Trains',
          subject: 'Travel',
          pinned: true,
          links: [{ label: 'Tickets', href: 'https://trains.example.org/' }],
        },
      ],
    })
  })

  it('narrows by a text in any field or link, and by the subject', async () => {
    const ids = async (query) => (await call('GET', `${BASE}?${query}`)).body.systems.map((system) => system.id)
    expect(await ids('text=TRAINS.example')).toEqual(['trains'])
    expect(await ids('text=safe')).toEqual(['webmail'])
    expect(await ids('subject=Travel')).toEqual(['trains'])
    expect(await ids('text=nothing')).toEqual([])
  })

  it('stays below the answer limit of OrgMe and says where the next part starts', async () => {
    const systems = Array.from({ length: 60 }, (_, n) => `## System ${n}\nid: s${n}\nnote: ${'x'.repeat(900)}\n`)
    store.write(`# Many\n\n${systems.join('\n')}`)
    const seen = []
    let offset = 0
    while (offset !== null) {
      const { body } = await call('GET', `${BASE}?offset=${offset}`)
      expect(JSON.stringify(body).length).toBeLessThan(20_000)
      seen.push(...body.systems.map((system) => system.id))
      offset = body.next
    }
    expect(seen).toEqual(systems.map((_, n) => `s${n}`))
  })

  it('refuses an offset that is no whole number', async () => {
    expect((await call('GET', `${BASE}?offset=-1`)).status).toBe(400)
  })
})

describe('a change of one system', () => {
  it('adds a system with its own id below its subject', async () => {
    const input = {
      name: 'Webmail',
      subject: 'Mail',
      links: [{ href: 'https://new.example.org/' }],
      fields: { Env: 'test' },
    }
    const { status, body } = await call('POST', BASE, input)
    expect(status).toBe(201)
    expect(body).toEqual({
      id: 'webmail-2',
      name: 'Webmail',
      subject: 'Mail',
      fields: { env: 'test' },
      links: [{ label: 'https://new.example.org/', href: 'https://new.example.org/' }],
    })
    expect((await call('GET', BASE)).body.total).toBe(3)
  })

  it('changes only the given fields and keeps the text by hand', async () => {
    const { status, body } = await call('PUT', `${BASE}/webmail`, { summary: '', fields: { env: 'test', region: '' } })
    expect(status).toBe(200)
    expect(body).toMatchObject({ name: 'Webmail', tags: ['mail', 'daily'], fields: { env: 'test' } })
    expect(body).not.toHaveProperty('summary')
    const file = readFileSync(store.file, 'utf8')
    for (const text of ['Ask Kim before a change.', 'Text of the subject.', 'Password is in the safe.', 'role=mail'])
      expect(file).toContain(text)
  })

  it('writes no second system from a line break in a field', async () => {
    const text = 'a\n## Fake\nid: fake'
    const input = { name: text, subject: text, note: text, tags: [text], fields: { env: text } }
    expect((await call('PUT', `${BASE}/webmail`, input)).status).toBe(200)
    expect((await call('GET', BASE)).body.systems.map((system) => system.id).sort()).toEqual(['trains', 'webmail'])
  })

  it('keeps the tags when one holds a Unicode line separator', async () => {
    const changed = await call('PUT', `${BASE}/webmail`, { tags: ['a\u2028b', 'c'] })
    expect(changed.body.tags).toEqual(['a', 'b', 'c'])
    expect((await call('GET', BASE)).body.systems.find((system) => system.id === 'webmail').tags).toEqual([
      'a',
      'b',
      'c',
    ])
  })

  it('deletes one system and keeps the other', async () => {
    expect(await call('DELETE', `${BASE}/webmail`)).toEqual({ status: 204, body: undefined })
    expect((await call('GET', BASE)).body.systems.map((system) => system.id)).toEqual(['trains'])
    expect(readFileSync(store.file, 'utf8')).toContain('Text of the subject.')
  })

  it('answers 404 for an unknown id and changes nothing', async () => {
    expect((await call('PUT', `${BASE}/other`, { note: 'x' })).status).toBe(404)
    expect((await call('DELETE', `${BASE}/%E0%A4%A`)).status).toBe(404)
    expect(readFileSync(store.file, 'utf8')).toBe(BOARD)
  })

  it.each([
    ['no name', { subject: 'Mail' }, /name/],
    ['an empty name', { name: ' ' }, /name is empty/],
    ['a script address', { name: 'A', links: [{ href: 'javascript:alert(1)' }] }, /not an http or https address/],
    ['an unknown field', { name: 'A', text: 'x' }, /unexpected text/],
    ['a key of the format', { name: 'A', fields: { id: 'x' } }, /cannot be a key/],
    ['a field that is no text', { name: 'A', fields: { env: 1 } }, /fields.env must be a string/],
    ['tags that are no list', { name: 'A', tags: 'x' }, /tags must be a list/],
    ['a board over the limit', { name: 'A', note: 'x'.repeat(1_000_000) }, /too-large/],
    ['text that is no JSON', '{', /not valid JSON/],
  ])('refuses %s and changes nothing', async (_, input, text) => {
    const { status, body } = await call('POST', BASE, input)
    expect(status).toBe(400)
    expect(body.error).toMatch(text)
    expect(readFileSync(store.file, 'utf8')).toBe(BOARD)
  })

  it('refuses a body that a page of another origin can send without a question', async () => {
    expect((await call('POST', BASE, { name: 'A' }, { type: 'text/plain' })).status).toBe(400)
  })

  it('names no path of the machine when the disk refuses', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    writeFileSync(path.join(folder, 'file'), '')
    const useStore = createStore(path.join(folder, 'file', 'dashboard.md'))
    const { status, body } = await call('GET', BASE, undefined, { useStore })
    expect(status).toBe(500)
    expect(JSON.stringify([body, log.mock.calls])).not.toContain(folder)
  })
})

it('knows its paths and refuses another method', async () => {
  expect([BASE, `${BASE}/a`].map(isSystemRoute)).toEqual([true, true])
  expect(['/api/dashboard', `${BASE}/`, `${BASE}/a/b`].map(isSystemRoute)).toEqual([false, false, false])
  expect(await call('PATCH', `${BASE}/webmail`)).toEqual({ status: 405, body: { error: 'method' } })
})
