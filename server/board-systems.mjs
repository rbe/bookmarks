import { blankSystem, isFieldKey, parseDashboard, sanitizeHref, serializeDashboard, uniqueId } from '../src/markdown.ts'
import { DashboardInputError, revisionOf } from './dashboard-api.mjs'

// One system of the board at a time (docs/adr/ADR-2026-12-30-7xt.md). The page changes the whole file.

// OrgMe passes at most 20,000 characters of an answer to the model.
const MAX_PAGE_CHARS = 18_000

// No system of the board has the id.
export class UnknownSystemError extends Error {}

function isEmpty(value) {
  return value === '' || value === false || Object.keys(value).length === 0
}

/** The system without its empty fields, so that more systems fit an answer. */
function shortSystem(system) {
  const filled = Object.entries(system).filter(([, value]) => value !== true && !isEmpty(value))
  const links = system.links.map(({ role, ...link }) => (role ? { ...link, role } : link))
  return { ...Object.fromEntries(filled), ...(system.pinned && { pinned: true }), ...(links.length > 0 && { links }) }
}

/** The systems from `offset` on that fit one answer, at least one. `next` is the next offset, or null at the end. */
function pageOf(systems, offset) {
  const page = []
  let size = 0
  for (const system of systems.slice(offset)) {
    size += JSON.stringify(system).length + 1
    if (page.length > 0 && size > MAX_PAGE_CHARS) break
    page.push(system)
  }
  const next = offset + page.length
  return { total: systems.length, next: next < systems.length ? next : null, systems: page }
}

function wordsOf(system) {
  return [
    ...[system.name, system.subject, system.summary, system.note, system.task, system.text],
    ...system.tags,
    ...Object.entries(system.fields).flat(),
    ...system.links.flatMap((link) => [link.label, link.href, link.role]),
  ]
}

function holdsText(system, text) {
  return wordsOf(system).some((word) => word.toLowerCase().includes(text.toLowerCase()))
}

function readBoard(store) {
  const markdown = store.read()
  return { board: parseDashboard(markdown), revision: revisionOf(markdown) }
}

/** Writes the systems and returns the board as the file now holds it. */
function writeSystems(store, { board, revision }, systems) {
  const markdown = serializeDashboard({ ...board, systems })
  store.replace(markdown, revision)
  return parseDashboard(markdown)
}

function systemOf(board, id) {
  const system = board.systems.find((item) => item.id === id)
  if (!system) throw new UnknownSystemError(`no system has the id ${id}`)
  return system
}

function checkedLink(link) {
  if (!sanitizeHref(link.href)) {
    throw new DashboardInputError(`the address ${link.href} is not an http or https address without a login`)
  }
  return { label: '', role: '', ...link }
}

/** The fields of the system with the given ones changed. An empty value removes a key. */
function mergedFields(before, given) {
  const keys = Object.keys(given)
  const wrong = keys.find((key) => !isFieldKey(key))
  if (wrong !== undefined) throw new DashboardInputError(`${wrong} cannot be a key of fields`)
  return { ...before, ...Object.fromEntries(keys.map((key) => [key.toLowerCase(), given[key]])) }
}

/** The file holds each tag on one line, with a comma between two tags. */
function checkedTags(tags) {
  return tags.flatMap((tag) => tag.split(/[,\r\n\u2028\u2029]/)).filter((tag) => tag.trim())
}

/** The system with each given field changed. Every other field stays. */
function withInput(system, input) {
  if (input.name !== undefined && !input.name.trim()) throw new DashboardInputError('the name is empty')
  return {
    ...system,
    ...input,
    ...(input.fields && { fields: mergedFields(system.fields, input.fields) }),
    ...(input.links && { links: input.links.map(checkedLink) }),
    ...(input.tags && { tags: checkedTags(input.tags) }),
  }
}

/** The systems that fit each given filter, in the order of the file. */
export function listSystems(store, { text = '', subject, offset = 0 }) {
  const systems = readBoard(store)
    .board.systems.filter((system) => subject === undefined || system.subject === subject)
    .filter((system) => holdsText(system, text))
  return pageOf(systems.map(shortSystem), offset)
}

export function addSystem(store, input) {
  const read = readBoard(store)
  const { systems } = read.board
  const added = { ...withInput({ ...blankSystem(), links: [] }, input), id: uniqueId(input.name, systems) }
  return shortSystem(systemOf(writeSystems(store, read, [...systems, added]), added.id))
}

export function changeSystem(store, id, input) {
  const read = readBoard(store)
  const before = systemOf(read.board, id)
  const changed = withInput(before, input)
  const systems = read.board.systems.map((system) => (system === before ? changed : system))
  return shortSystem(systemOf(writeSystems(store, read, systems), id))
}

/** Deletes the system with its links and the text below it. */
export function deleteSystem(store, id) {
  const read = readBoard(store)
  const gone = systemOf(read.board, id)
  writeSystems(
    store,
    read,
    read.board.systems.filter((system) => system !== gone),
  )
}
