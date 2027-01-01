import type { Board, Link, SubjectHeading, System } from './types'

export const RESERVED_FIELDS = new Set(['id', 'summary', 'note', 'task', 'tags', 'pinned', 'subject', 'name'])

const HEADER = '<!-- local board data; not for git -->'
/** The first line of a board file from before version 4.0.0. The next save replaces it with `HEADER`. */
const FORMER_HEADER = '<!-- local dashboard data; not for git -->'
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

/** Reads only a field of the board, so the key `constructor` finds nothing that JavaScript put there. */
export function fieldValue(system: System, key: string): string {
  return Object.hasOwn(system.fields, key) ? system.fields[key] : ''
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
function joinValues(first: string, next: string): string {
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
    const tags = parseTags(value)
    if (tags.length === 0) return false
    system.tags = parseTags([...system.tags, ...tags].join(','))
  } else if (key === 'pinned') {
    if (!/^(true|yes|1|false|no|0)$/i.test(value)) return false
    const pinned = /^(true|yes|1)$/i.test(value)
    if (system.pinned && !pinned) return false
    system.pinned = pinned
  } else {
    system.fields[key] = joinValues(fieldValue(system, key), value)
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

/** An arrow inside a line, such as `mail --> print` in a note, ends no comment of an earlier line. */
function endsComment(line: string): boolean {
  const text = line.trim()
  return text.startsWith(COMMENT_END) || text.endsWith(COMMENT_END)
}

/**
 * Splits the file into lines, and keeps a comment of several lines as one item.
 * A comment starts at the start of a line, so `<!--` inside a note is plain text.
 * A comment without an end gets one, so it hides nothing behind it.
 */
function splitItems(markdown: string): string[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n')
  const lastEnd = lines.map((line) => endsComment(line)).lastIndexOf(true)
  const items: string[] = []
  for (let index = 0; index < lines.length; index += 1) {
    const start = index
    if (startsComment(lines[start]) && !lines[start].includes(COMMENT_END)) {
      if (start > lastEnd) lines[start] = `${lines[start].trimEnd()} ${COMMENT_END}`
      while (!endsComment(lines[index])) index += 1
    }
    items.push(lines.slice(start, index + 1).join('\n'))
  }
  return items
}

/** The items that the page does not know, for each system, each subject heading, and the top of the file. */
class UnknownText {
  private readonly items = new Map<{ text: string }, string[]>()

  /** One empty line between two items stays. */
  add(owner: { text: string }, item: string) {
    const items = this.items.get(owner) ?? []
    const line = item.trim() ? item : ''
    if (!line && !items.at(-1)) return
    items.push(line)
    this.items.set(owner, items)
  }

  withText<T extends { text: string }>(owner: T): T {
    return { ...owner, text: (this.items.get(owner) ?? []).join('\n').trimEnd() }
  }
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

/** Reads the board file. A line that the page does not know stays as text beside the systems. */
export function parseBoard(markdown: string): Board {
  const unknown = new UnknownText()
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
      if (line !== HEADER && line !== FORMER_HEADER) unknown.add(current ?? subject ?? header, item)
    } else if (line.startsWith('# ')) {
      subject = openSubject(oneLine(line.slice(2)))
      current = null
    } else if (line.startsWith('## ')) {
      subject ??= openSubject('General')
      subject.unused = false
      current = emptySystem(line.slice(3).trim(), subject.name)
      systems.push(current)
    } else if (!line || !current || !applyLine(current, line)) {
      unknown.add(current ?? subject ?? header, item)
    }
  }

  return {
    header: unknown.withText(header).text,
    subjects: [...subjects.values()].map((owner) => unknown.withText(owner)),
    systems: withUniqueIds(systems.map((owner) => unknown.withText(owner))),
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
  const label = oneLine(link.label.replace(/\]+\(?/g, (match) => (match.endsWith('(') ? '(' : match))) || href
  const role = link.role.replace(/\s+/g, '')
  return role ? `- [${label}](${href}) role=${role}` : `- [${label}](${href})`
}

function systemBlocks(system: System): string[] {
  const links = system.links.map(linkLine).filter((line) => line !== null)
  return [metaLines(system).join('\n'), links.join('\n'), system.text]
}

/** The subjects of the systems, and between them each heading without a system that the owner wrote. */
function subjectOrder(used: string[], subjects: SubjectHeading[]): string[] {
  const usedNames = new Set(used)
  const first: string[] = []
  const followers = new Map(used.map((name): [string, string[]] => [name, []]))
  let group = first
  for (const { name, text, unused } of subjects) {
    if (usedNames.has(name)) group = followers.get(name) ?? first
    else if (text || unused) group.push(name)
  }
  return [...first, ...used.flatMap((name) => [name, ...(followers.get(name) ?? [])])]
}

function systemsBySubject(systems: System[]): Map<string, System[]> {
  const grouped = new Map<string, System[]>()
  for (const system of systems) {
    const subject = subjectOf(system)
    const group = grouped.get(subject)
    if (group) group.push(system)
    else grouped.set(subject, [system])
  }
  return grouped
}

export function serializeBoard({ header, subjects, systems }: Board): string {
  const grouped = systemsBySubject(systems)
  const texts = new Map(subjects.map(({ name, text }) => [name, text]))
  const blocks = [HEADER, header]
  for (const subject of subjectOrder([...grouped.keys()], subjects)) {
    blocks.push(`# ${subject}`, texts.get(subject) ?? '', ...(grouped.get(subject) ?? []).flatMap(systemBlocks))
  }
  return `${blocks.filter(Boolean).join('\n\n')}\n`
}
