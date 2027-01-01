// id: ADR-0001
// id: ADR-0002
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createStore, handleBoardApi, revisionOf } from './board-api.mjs'

function response() {
  return {
    statusCode: 0,
    body: '',
    headers: {},
    writableEnded: false,
    setHeader(key, value) {
      this.headers[key] = value
    },
    end(payload) {
      this.body = payload
      this.writableEnded = true
    },
  }
}

// id: ADR-0006
describe('the former board file dashboard.md', () => {
  let dir
  const inDir = (name) => path.join(dir, name)
  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'bookmarks-former-'))
    vi.spyOn(console, 'log').mockImplementation(() => {})
    writeFileSync(inDir('dashboard.md'), '# Mail\n')
  })
  afterEach(() => {
    vi.restoreAllMocks()
    rmSync(dir, { recursive: true })
  })

  it('gets the name board.md and keeps its text', () => {
    expect(createStore(inDir('board.md')).read()).toBe('# Mail\n')
    expect(readdirSync(dir)).toEqual(['board.md'])
    expect(console.log).toHaveBeenCalledWith(expect.stringContaining(inDir('dashboard.md')))
  })

  it('stays when board.md exists', () => {
    writeFileSync(inDir('board.md'), '# New\n')
    expect(createStore(inDir('board.md')).read()).toBe('# New\n')
    expect(readFileSync(inDir('dashboard.md'), 'utf8')).toBe('# Mail\n')
  })

  it('stays when the owner named a different file', () => {
    createStore(inDir('links.md')).read()
    expect(readFileSync(inDir('dashboard.md'), 'utf8')).toBe('# Mail\n')
  })
})

describe('local bookmarks store', () => {
  it('creates a private file and writes markdown in place', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'bookmarks-'))
    try {
      const file = path.join(dir, 'nested', 'board.md')
      const store = createStore(file)
      expect(store.read()).toContain('not for git')
      expect(statSync(file).mode & 0o777).toBe(0o600)
      store.write('# Mail\n\n## Box\nid: box\n')
      expect(readFileSync(file, 'utf8')).toContain('# Mail')
      expect(() => store.write(12)).toThrow(/invalid-markdown/)
      expect(() => store.write('x'.repeat(1_000_001))).toThrow(/too-large/)

      const res = response()
      handleBoardApi({ method: 'GET' }, res, store)
      expect(res.statusCode).toBe(200)
      expect(JSON.parse(res.body).path).toBe(file)

      const put = response()
      const payload = JSON.stringify({ revision: JSON.parse(res.body).revision, markdown: '# Reise\n' })
      handleBoardApi(
        {
          method: 'PUT',
          on(event, cb) {
            if (event === 'data') cb(Buffer.from(payload))
            if (event === 'end') cb()
          },
        },
        put,
        store,
      )
      await new Promise((resolve) => setTimeout(resolve, 20))
      expect(put.statusCode).toBe(200)
      expect(readFileSync(file, 'utf8')).toContain('# Reise')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

// id: ADR-0002
describe('a save that the disk refuses', () => {
  it('answers 500 with a fixed text and logs only the error code', async () => {
    const full = Object.assign(new Error('ENOSPC: no space left on device, write /home/kim/board.md.tmp'), {
      code: 'ENOSPC',
    })
    const store = {
      replace() {
        throw full
      },
    }
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const res = response()
      const payload = JSON.stringify({ revision: revisionOf(''), markdown: '# Reise\n' })
      handleBoardApi(
        {
          method: 'PUT',
          on(event, cb) {
            if (event === 'data') cb(Buffer.from(payload))
            if (event === 'end') cb()
          },
        },
        res,
        store,
      )
      await new Promise((resolve) => setTimeout(resolve, 20))
      expect([res.statusCode, JSON.parse(res.body)]).toEqual([500, { error: 'write-failed' }])
      expect(log.mock.calls).toEqual([['Bookmarks: write failed (ENOSPC)']])
    } finally {
      log.mockRestore()
    }
  })
})

// id: ADR-0001
describe('a save from a window with an older board', () => {
  const dirs = []
  afterEach(() => dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })))

  function boardFile(markdown) {
    dirs.push(mkdtempSync(path.join(tmpdir(), 'bookmarks-')))
    const store = createStore(path.join(dirs[0], 'board.md'))
    store.write(markdown)
    return store
  }

  async function call(store, method, body) {
    const res = response()
    const payload = JSON.stringify(body)
    const on = (event, cb) => {
      if (event === 'data') cb(Buffer.from(payload))
      if (event === 'end') cb()
    }
    handleBoardApi({ method, on }, res, store)
    await vi.waitFor(() => expect(res.writableEnded).toBe(true))
    return { status: res.statusCode, body: JSON.parse(res.body) }
  }

  it('answers 409 and keeps what the other window saved', async () => {
    const store = boardFile('# Start\n')
    const { revision } = (await call(store, 'GET')).body
    const first = await call(store, 'PUT', { revision, markdown: '# Window A\n' })
    expect(first.status).toBe(200)
    expect(await call(store, 'PUT', { revision, markdown: '# Window B\n' })).toEqual({
      status: 409,
      body: { error: 'conflict' },
    })
    expect(store.read()).toBe('# Window A\n')
    const next = await call(store, 'PUT', { revision: first.body.revision, markdown: '# Window A again' })
    expect(next.status).toBe(200)
    expect((await call(store, 'GET')).body.revision).toBe(next.body.revision)
  })

  it('answers 409 after a change of the file by hand', async () => {
    const store = boardFile('# Start\n')
    const { revision } = (await call(store, 'GET')).body
    writeFileSync(store.file, '# By hand\n')
    expect((await call(store, 'PUT', { revision, markdown: '# Window\n' })).status).toBe(409)
    expect(store.read()).toBe('# By hand\n')
  })

  it('answers 400 to a save that names no revision', async () => {
    const store = boardFile('# Start\n')
    expect(await call(store, 'PUT', { markdown: '# Old page\n' })).toEqual({
      status: 400,
      body: { error: 'invalid-revision' },
    })
    expect(await call(store, 'PUT', { revision: 'x' })).toEqual({ status: 400, body: { error: 'invalid-markdown' } })
    expect(store.read()).toBe('# Start\n')
  })
})
