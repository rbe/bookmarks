import type { Messages } from './i18n'
import type { System } from './types'

export type Difference = { label: string; other: string }

function fieldTexts(system: System, t: Messages): Difference[] {
  return [
    { label: t.name, other: system.name },
    { label: t.subject, other: system.subject },
    { label: t.task, other: system.task },
    { label: t.summary, other: system.summary },
    { label: t.note, other: system.note },
    { label: t.tags, other: system.tags.join(', ') },
    { label: t.pinned, other: system.pinned ? t.yes : t.no },
    {
      label: t.fields,
      other: Object.keys(system.fields)
        .sort()
        .map((key) => `${key}: ${system.fields[key]}`)
        .join('\n'),
    },
    {
      label: t.links,
      other: system.links.map((link) => [link.label, link.href, link.role].filter(Boolean).join(' ')).join('\n'),
    },
  ]
}

/** The fields in which `other` differs from `draft`, with the text that `other` holds. */
export function differences(draft: System, other: System, t: Messages): Difference[] {
  const own = fieldTexts(draft, t)
  return fieldTexts(other, t)
    .filter((field, index) => field.other !== own[index].other)
    .map((field) => ({ ...field, other: field.other || t.unset }))
}
