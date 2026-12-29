import type { Board, Link, SubjectHeading, System } from './types'

export const RESERVED_FIELDS = new Set(['id', 'summary', 'note', 'task', 'tags', 'pinned', 'subject', 'name'])

const HEADER = '<!-- local dashboard data; not for git -->'
const COMMENT_START = '<!--'
const COMMENT_END = '-->'

const FIELD_KEY = /^[A-Za-z][A-Za-z0-9_-]*$/

export function slug(name: string): string {
  const value = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return value || 'system'
}

export function uniqueId(name: string, systems: System[]): string {
  const base = slug(name)
  const taken = new Set(systems.map((system) => system.id))
  let id = base
  let n = 2
  while (taken.has(id)) {
    id = `${base}-${n}`
    n += 1
  }
  return id
}

export function sanitizeHref(href: string): string | null {
  const trimmed = href.trim()
  if (!trimmed || /[\s<>]/.test(trimmed)) return null
  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  if (url.username || url.password) return null
  return trimmed
}

export function blankSystem(): System {
  return {
    id: '',
    name: '',
    subject: '',
    summary: '',
    note: '',
    task: '',
    tags: [],
    pinned: false,
    fields: {},
    links: [{ label: '', href: '', role: '' }],
    text: '',
  }
}

function emptySystem(name: string, subject: string): System {
  return {
    id: '',
    name,
    subject,
    summary: '',
    note: '',
    task: '',
    tags: [],
    pinned: false,
    fields: {},
    links: [],
    text: '',
  }
}

function parseTags(value: string): string[] {
  const tags: string[] = []
  const seen = new Set<string>()
  for (const part of value.split(',')) {
    const tag = part.trim()
    if (!tag) continue
    const key = tag.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    tags.push(tag)
  }
  return tags
}

function oneLine(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

function subjectOf(system: System): string {
  return oneLine(system.subject) || 'General'
}

function parseLink(line: string): Link | null {
  const open = line.indexOf('](')
  if (!line.startsWith('- [') || open < 3) return null
  const target = line.slice(open + 2).match(/^\s*(\S+?)\s*\)(?:\s+role=(\S+))?$/)
  const href = target && sanitizeHref(target[1])
  if (!href) return null
  return { label: line.slice(3, open).trim() || href, href, role: target[2] ?? '' }
}

/** Puts the values of a repeated key into one value, so no line of it gets lost. */
function joinValues(first: string | undefined, next: string): string {
  if (!first || first === next) return next
  return `${first}; ${next}`
}

/** Returns false when the page has no place for the line. */
function applyMeta(system: System, key: string, value: string): boolean {
  if (!value || key === 'subject' || key === 'name') return false
  if (key === 'id') {
    if (system.id) return false
    system.id = slug(value)
  } else if (key === 'summary' || key === 'note' || key === 'task') {
    system[key] = joinValues(system[key], value)
  } else if (key === 'tags') {
    system.tags = parseTags([...system.tags, value].join(','))
  } else if (key === 'pinned') {
    if (!/^(true|yes|1|false|no|0)$/i.test(value)) return false
    system.pinned = /^(true|yes|1)$/i.test(value)
  } else {
    system.fields[key] = joinValues(system.fields[key], value)
  }
  return true
}

/** Returns false when the line is neither a link nor a `key: value` that the page knows. */
function applyLine(system: System, line: string): boolean {
  const link = parseLink(line)
  if (link) {
    system.links.push(link)
    return true
  }
  // `https://example.com` is an address and not the key `https`.
  const meta = line.match(/^([A-Za-z][A-Za-z0-9_-]*):(?!\/\/)\s*(.*)$/)
  return meta ? applyMeta(system, meta[1].toLowerCase(), meta[2].trim()) : false
}

function startsComment(line: string): boolean {
  return line.trimStart().startsWith(COMMENT_START)
}

/**
 * Splits the file into lines, and keeps a comment of several lines as one item.
 * A comment starts at the start of a line, so `<!--` inside a note is plain text.
 * A comment without an end gets one, so it hides nothing behind it.
 */
function splitItems(markdown: string): string[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n')
  const lastEnd = lines.map((line) => line.includes(COMMENT_END)).lastIndexOf(true)
  const items: string[] = []
  for (let index = 0; index < lines.length; index += 1) {
    const start = index
    if (startsComment(lines[start])) {
      if (start > lastEnd) lines[start] = `${lines[start].trimEnd()} ${COMMENT_END}`
      while (!lines[index].includes(COMMENT_END)) index += 1
    }
    items.push(lines.slice(start, index + 1).join('\n'))
  }
  return items
}

/** Adds an item to the text that the page does not know. One empty line between two items stays. */
function addText(owner: { text: string }, item: string) {
  if (!item.trim() && (!owner.text || owner.text.endsWith('\n\n'))) return
  owner.text += `${item.trim() ? item : ''}\n`
}

function withUniqueIds(systems: System[]): System[] {
  const seen = new Set<string>()
  return systems.map((system) => {
    const base = system.id || slug(system.name)
    let id = base
    let n = 2
    while (seen.has(id)) {
      id = `${base}-${n}`
      n += 1
    }
    seen.add(id)
    return { ...system, id }
  })
}

function withTrimmedText<T extends { text: string }>(owner: T): T {
  return { ...owner, text: owner.text.trimEnd() }
}

/** Reads the board file. A line that the page does not know stays as text beside the systems. */
export function parseDashboard(markdown: string): Board {
  const header = { text: '' }
  const subjects = new Map<string, SubjectHeading>()
  const systems: System[] = []
  let subject: SubjectHeading | null = null
  let current: System | null = null

  const openSubject = (name: string): SubjectHeading => {
    const opened = subjects.get(name) ?? { name, text: '', unused: true }
    subjects.set(name, opened)
    return opened
  }

  for (const item of splitItems(markdown)) {
    const line = item.trim()
    if (startsComment(item)) {
      if (line !== HEADER) addText(current ?? subject ?? header, item)
    } else if (line.startsWith('# ')) {
      subject = openSubject(oneLine(line.slice(2)))
      current = null
    } else if (line.startsWith('## ')) {
      subject ??= openSubject('General')
      subject.unused = false
      current = emptySystem(line.slice(3).trim(), subject.name)
      systems.push(current)
    } else if (!line || !current || !applyLine(current, line)) {
      addText(current ?? subject ?? header, item)
    }
  }

  return {
    header: header.text.trimEnd(),
    subjects: [...subjects.values()].map(withTrimmedText),
    systems: withUniqueIds(systems.map(withTrimmedText)),
  }
}

export function isFieldKey(key: string): boolean {
  return FIELD_KEY.test(key) && !RESERVED_FIELDS.has(key.toLowerCase())
}

function metaLines(system: System): string[] {
  const lines = [`## ${oneLine(system.name) || 'Untitled'}`, `id: ${system.id || slug(system.name)}`]
  for (const key of ['summary', 'note', 'task'] as const) {
    if (system[key].trim()) lines.push(`${key}: ${oneLine(system[key])}`)
  }
  if (system.tags.length) lines.push(`tags: ${system.tags.join(', ')}`)
  if (system.pinned) lines.push('pinned: true')
  for (const key of Object.keys(system.fields).sort()) {
    const value = oneLine(system.fields[key] ?? '')
    if (value && isFieldKey(key)) lines.push(`${key.toLowerCase()}: ${value}`)
  }
  return lines
}

function linkLine(link: Link): string | null {
  const href = sanitizeHref(link.href)
  if (!href) return null
  // `](` ends the label, so a label cannot hold it.
  const label = oneLine(link.label.replace(/\]+(?=\()/g, '')) || href
  const role = link.role.replace(/\s+/g, '')
  return role ? `- [${label}](${href}) role=${role}` : `- [${label}](${href})`
}

function systemBlocks(system: System): string[] {
  const links = system.links.map(linkLine).filter((line) => line !== null)
  return [metaLines(system).join('\n'), links.join('\n'), system.text]
}

/** The subjects of the systems, and between them each heading without a system that the owner wrote. */
function subjectOrder({ subjects, systems }: Board): string[] {
  const order = [...new Set(systems.map(subjectOf))]
  subjects.forEach(({ name, text, unused }, index) => {
    if (order.includes(name) || !(text || unused)) return
    const before = subjects
      .slice(0, index)
      .filter((item) => order.includes(item.name))
      .at(-1)
    order.splice(before ? order.indexOf(before.name) + 1 : 0, 0, name)
  })
  return order
}

export function serializeDashboard(board: Board): string {
  const blocks = [HEADER, board.header]
  for (const subject of subjectOrder(board)) {
    blocks.push(`# ${subject}`, board.subjects.find(({ name }) => name === subject)?.text ?? '')
    blocks.push(...board.systems.filter((system) => subjectOf(system) === subject).flatMap(systemBlocks))
  }
  return `${blocks.filter(Boolean).join('\n\n')}\n`
}
