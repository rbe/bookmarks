import { isFieldKey, RESERVED_FIELDS, sanitizeHref } from './markdown'
import type { System } from './types'

type FieldRow = { key: string; value: string }
type LinkRow = { label: string; href: string; role: string }

export type FormState = {
  name: string
  subject: string
  task: string
  summary: string
  note: string
  tags: string
  pinned: boolean
  fields: FieldRow[]
  links: LinkRow[]
}

export function toForm(system: System): FormState {
  const fields = Object.entries(system.fields).map(([key, value]) => ({ key, value }))
  return {
    name: system.name,
    subject: system.subject,
    task: system.task,
    summary: system.summary,
    note: system.note,
    tags: system.tags.join(', '),
    pinned: system.pinned,
    fields,
    links: system.links.length ? system.links.map((link) => ({ ...link })) : [{ label: '', href: '', role: '' }],
  }
}

export type FormError = 'required' | 'badUrl' | 'reservedField' | 'badField' | 'duplicateField'

/** The system that the form holds, or why it holds none that can be saved. */
export function draftOf(
  form: FormState,
  system: System,
): { draft: System; error?: never } | { draft?: never; error: FormError } {
  const name = form.name.trim()
  if (!name) return { error: 'required' }
  const links = []
  for (const link of form.links) {
    const href = link.href.trim()
    const label = link.label.trim()
    if (!href && !label) continue
    const safe = sanitizeHref(href)
    if (!safe) return { error: 'badUrl' }
    links.push({ label: label || safe, href: safe, role: link.role.trim().replace(/\s+/g, '') })
  }
  const fields: Record<string, string> = {}
  const seen = new Set<string>()
  for (const field of form.fields) {
    const key = field.key.trim().toLowerCase()
    const value = field.value.trim()
    if (!key && !value) continue
    if (!isFieldKey(key)) {
      return { error: RESERVED_FIELDS.has(key) ? 'reservedField' : 'badField' }
    }
    if (seen.has(key)) return { error: 'duplicateField' }
    seen.add(key)
    if (value) fields[key] = value
  }
  return {
    draft: {
      ...system,
      name,
      subject: form.subject.trim() || 'General',
      task: form.task.trim(),
      summary: form.summary.trim(),
      note: form.note.trim(),
      tags: form.tags
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean)
        .filter((tag, index, all) => all.findIndex((item) => item.toLowerCase() === tag.toLowerCase()) === index),
      pinned: form.pinned,
      fields,
      links,
    },
  }
}
