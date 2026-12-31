import { requestProblem, responseProblem } from '../shared/validate.mjs'
import { addSystem, changeSystem, deleteSystem, listSystems, UnknownSystemError } from './board-systems.mjs'
import { DashboardInputError, readBody } from './dashboard-api.mjs'

// The routes that read and change one system, for an assistant (docs/adr/ADR-2026-12-30-7xt.md).

const SYSTEMS = '/api/dashboard/systems'
const SYSTEM = `${SYSTEMS}/{id}`

function offsetOf(query) {
  const text = query.get('offset') ?? '0'
  if (!/^\d{1,6}$/.test(text)) throw new DashboardInputError('offset must be a whole number from 0')
  return Number(text)
}

const filterOf = (query) => ({
  text: query.get('text') ?? undefined,
  subject: query.get('subject') ?? undefined,
  offset: offsetOf(query),
})

const ROUTES = {
  [SYSTEMS]: {
    GET: (store, { query }) => ({ status: 200, body: listSystems(store, filterOf(query)) }),
    POST: (store, { body }) => ({ status: 201, body: addSystem(store, body) }),
  },
  [SYSTEM]: {
    PUT: (store, { id, body }) => ({ status: 200, body: changeSystem(store, id, body) }),
    DELETE: (store, { id }) => {
      deleteSystem(store, id)
      return { status: 204 }
    },
  },
}

export function isSystemRoute(pathname) {
  return pathname === SYSTEMS || new RegExp(`^${SYSTEMS}/[^/]+$`).test(pathname)
}

function idOf(pathname) {
  try {
    return decodeURIComponent(pathname.slice(SYSTEMS.length + 1))
  } catch {
    throw new UnknownSystemError('no system has this id')
  }
}

// A page of another origin can send a body without a question only with another content type.
function assertJsonContent(req) {
  const [type] = String(req.headers['content-type'] ?? '').split(';')
  if (type.trim().toLowerCase() !== 'application/json') {
    throw new DashboardInputError('the content type must be application/json')
  }
}

function parsedJson(raw) {
  try {
    return JSON.parse(raw)
  } catch {
    throw new DashboardInputError('the request is not valid JSON')
  }
}

async function checkedBody(req, route) {
  assertJsonContent(req)
  const raw = await readBody(req).catch(() => {
    throw new DashboardInputError('the request could not be read')
  })
  const body = parsedJson(raw)
  const problem = requestProblem(route, req.method, body)
  if (problem) throw new DashboardInputError(problem)
  return body
}

function failure(error) {
  if (error instanceof UnknownSystemError) return { status: 404, body: { error: error.message } }
  if (error instanceof DashboardInputError) return { status: 400, body: { error: error.message } }
  // The text of an fs error holds an absolute path, so only its code is logged.
  console.error(`Dashboard: a system route failed (${error.code ?? error.name})`)
  return { status: 500, body: { error: 'the board file could not be read or saved' } }
}

function checkedAnswer(route, method, answer) {
  if (answer.body === undefined) return answer
  const problem = responseProblem(route, method, answer.status, answer.body)
  if (!problem) return answer
  console.error(`Dashboard: the answer ${answer.status} of ${method} ${route} does not match the contract`)
  return { status: 500, body: { error: 'the answer does not match the contract' } }
}

function send(res, { status, body }) {
  res.statusCode = status
  res.setHeader('cache-control', 'no-store')
  res.setHeader('x-content-type-options', 'nosniff')
  if (body === undefined) {
    res.end()
    return
  }
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(body))
}

async function answerOf(req, store, pathname, route) {
  const operation = ROUTES[route][req.method]
  const query = new URL(req.url, 'https://dashboard').searchParams
  const id = route === SYSTEM ? idOf(pathname) : undefined
  const body = req.method === 'POST' || req.method === 'PUT' ? await checkedBody(req, route) : undefined
  return operation(store, { query, id, body })
}

export async function handleSystemRoute(req, res, store, pathname) {
  const route = pathname === SYSTEMS ? SYSTEMS : SYSTEM
  if (!Object.hasOwn(ROUTES[route], req.method)) {
    send(res, { status: 405, body: { error: 'method' } })
    return
  }
  const answer = await answerOf(req, store, pathname, route).catch(failure)
  send(res, checkedAnswer(route, req.method, answer))
}
