// id: ADR-0006
import { expect, it } from 'vitest'
import { SHELL_LABELS } from './App.texts'
import { MESSAGES } from './i18n'

// Words that are the same in German and in English, and examples of values.
const SAME = ['title', 'tag', 'name', 'tags', 'links', 'url', 'tagsExample', 'fieldExample', 'urlExample', 'navigation']

it.each([
  ['the page', MESSAGES],
  ['the shell', SHELL_LABELS],
])('has each text of %s in both languages, and no German text is the English one', (_part, texts) => {
  const de: Record<string, unknown> = { ...texts.de }
  const en: Record<string, unknown> = { ...texts.en }
  expect(Object.keys(de).sort()).toEqual(Object.keys(en).sort())
  const shown = (text: unknown) => (typeof text === 'function' ? String(text(2, 3)) : text)
  const same = Object.keys(de).filter((key) => shown(de[key]) === shown(en[key]))
  expect(same.filter((key) => !SAME.includes(key))).toEqual([])
})
