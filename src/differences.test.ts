// id: ADR-0001
import { expect, it } from 'vitest'
import { differences } from './differences'
import { MESSAGES } from './i18n'
import { blankSystem } from './markdown'

it('lists only the fields that differ, with the text of the other version', () => {
  const draft = { ...blankSystem(), name: 'Mail', note: 'mine', links: [] }
  const other = {
    ...draft,
    note: '',
    pinned: true,
    fields: { site: 'home', env: 'prod' },
    links: [{ label: 'Console', href: 'https://mail.example/', role: 'console' }],
  }
  expect(differences(draft, other, MESSAGES.en)).toEqual([
    { label: 'Note', other: 'Unset' },
    { label: 'Pinned', other: 'Yes' },
    { label: 'Extra fields', other: 'env: prod\nsite: home' },
    { label: 'Links', other: 'Console https://mail.example/ console' },
  ])
})
