import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { ResponseContractError, assertResponse, validateRequest } from '../shared/validate.mjs'

const MAX_CHARS = 1_000_000
const HEADER = '<!-- local dashboard data; not for git -->\n'

// An input that the store refuses.
export class DashboardInputError extends Error {}

// The file changed since the revision that the writer names.
export class DashboardConflictError extends Error {}

/** Names the content of the board file. */
export function revisionOf(markdown) {
  return createHash('sha256').update(markdown).digest('hex').slice(0, 16)
}

export function createStore(file) {
  return {
    file,
    read() {
      if (!fs.existsSync(file)) {
        fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 })
        fs.writeFileSync(file, HEADER, { encoding: 'utf8', mode: 0o600 })
      }
      return fs.readFileSync(file, 'utf8')
    },
    write(markdown) {
      if (typeof markdown !== 'string') throw new DashboardInputError('invalid-markdown')
      if (markdown.length > MAX_CHARS) throw new DashboardInputError('too-large')
      fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 })
      const text = markdown.endsWith('\n') ? markdown : `${markdown}\n`
      const tmp = `${file}.tmp`
      fs.writeFileSync(tmp, text, { encoding: 'utf8', mode: 0o600 })
      fs.renameSync(tmp, file)
      fs.chmodSync(file, 0o600)
      return revisionOf(text)
    },
    /** Writes only when the file still has `revision`. Nothing runs between the check and the write. */
    replace(markdown, revision) {
      if (revision !== revisionOf(this.read())) throw new DashboardConflictError('conflict')
      return this.write(markdown)
    },
  }
}

export const store = createStore(
  process.env.DASHBOARD_FILE ? path.resolve(process.env.DASHBOARD_FILE) : path.resolve('data/dashboard.md'),
)

function send(res, method, code, body) {
  assertResponse(method, code, body)
  res.statusCode = code
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.setHeader('x-content-type-options', 'nosniff')
  res.end(JSON.stringify(body))
}

function invalidRequest(payload) {
  if (!validateRequest('PUT', payload)) return null
  const lacksOnlyRevision = typeof payload?.markdown === 'string' && typeof payload.revision !== 'string'
  return lacksOnlyRevision ? 'invalid-revision' : 'invalid-markdown'
}

function putResult(raw, activeStore) {
  let payload
  try {
    payload = JSON.parse(raw)
  } catch {
    return { status: 400, body: { error: 'invalid-json' } }
  }
  const invalid = invalidRequest(payload)
  if (invalid) return { status: 400, body: { error: invalid } }
  try {
    return { status: 200, body: { ok: true, revision: activeStore.replace(payload.markdown, payload.revision) } }
  } catch (error) {
    if (error instanceof DashboardConflictError) return { status: 409, body: { error: 'conflict' } }
    if (error instanceof DashboardInputError) return { status: 400, body: { error: 'invalid-markdown' } }
    // The text of an fs error holds an absolute path, so only its code is logged.
    console.error(`Dashboard: write failed (${error.code ?? error.name})`)
    return { status: 500, body: { error: 'write-failed' } }
  }
}

export function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_CHARS + 100_000) {
        reject(new Error('too-large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

export function handleDashboardApi(req, res, activeStore = store) {
  if (req.method === 'GET') {
    let body
    try {
      const markdown = activeStore.read()
      body = { path: activeStore.file, revision: revisionOf(markdown), markdown }
    } catch {
      send(res, 'GET', 500, { error: 'read-failed' })
      return
    }
    send(res, 'GET', 200, body)
    return
  }
  if (req.method === 'PUT') {
    readBody(req)
      .then((raw) => putResult(raw, activeStore))
      .then((result) => send(res, 'PUT', result.status, result.body))
      .catch((error) => {
        if (res.writableEnded) return
        if (error instanceof ResponseContractError) {
          res.statusCode = 500
          res.setHeader('content-type', 'text/plain; charset=utf-8')
          res.end(error.message)
          return
        }
        send(res, 'PUT', 400, { error: 'invalid-body' })
      })
    return
  }
  send(res, req.method, 405, { error: 'method' })
}
