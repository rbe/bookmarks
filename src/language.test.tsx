// @vitest-environment happy-dom
// id: ADR-0006
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from './App'
import { MESSAGES } from './i18n'
import type { Language } from './language'
import { routes } from './ui'

const markdown = '# Office\n\n## Mail\nid: mail\npinned: yes\ntags: post\n'
const Page = routes[0].Page

let root: Root
let page: HTMLElement
let requests: number

async function answer(): Promise<Response> {
  requests += 1
  return Response.json({ path: '/board.md', revision: '1', markdown })
}

async function show(element: ReactNode) {
  await act(async () => root.render(element))
}

async function sees(text: string) {
  await act(async () => vi.waitFor(() => expect(page.textContent).toContain(text)))
}

async function click(text: string) {
  const button = [...page.querySelectorAll('button')].find((item) => item.textContent === text)
  if (!button) throw new Error(`No button ${text}`)
  await act(async () => button.click())
}

async function type(input: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

async function save() {
  await act(async () => {
    page.querySelector('dialog form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  })
}

function field(selector: string): HTMLInputElement {
  const input = page.querySelector<HTMLInputElement>(selector)
  if (!input) throw new Error(`No field ${selector}`)
  return input
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('fetch', vi.fn(answer))
  requests = 0
  page = document.body.appendChild(document.createElement('div'))
  root = createRoot(page)
})

afterEach(async () => {
  await act(async () => root.unmount())
  document.body.replaceChildren()
  localStorage.clear()
  vi.unstubAllGlobals()
})

describe('the language of the page', () => {
  // The page keeps one board file for each apiBase, so each test names its own.
  const boardPage = (language: Language, apiBase: string) => <Page apiBase={apiBase} language={language} />

  it('shows German texts when the shell passes German', async () => {
    await show(boardPage('de', '/german'))
    await sees('Lokale Datei')
    for (const text of ['System hinzufügen', 'Gruppieren nach', 'Angeheftet', 'Bearbeiten', '1 System']) {
      expect(page.textContent).toContain(text)
    }
    expect(page.querySelector('[aria-label="Nach oben"]')).not.toBeNull()
    expect(page.querySelector('pre')?.textContent).toContain('summary: Wofür es da ist')
    expect(page.textContent).not.toContain('Add system')
  })

  it('keeps the search text and the open dialog, and asks the server for nothing new', async () => {
    await show(boardPage('en', '/keeps'))
    await sees('Local file')
    await type(field('.search input'), 'Mai')
    await click('Edit')
    await type(field('dialog input'), 'Mail server')
    const dialog = page.querySelector('dialog')
    await show(boardPage('de', '/keeps'))
    expect(page.querySelector('dialog')).toBe(dialog)
    expect(dialog?.textContent).toContain('Speichern')
    expect(field('dialog input').value).toBe('Mail server')
    expect(field('.search input').value).toBe('Mai')
    expect(requests).toBe(1)
  })

  it('changes a shown error with the language', async () => {
    await show(boardPage('en', '/error'))
    await sees('Local file')
    await click('Edit')
    await type(field('dialog input'), '')
    await save()
    await sees(MESSAGES.en.required)
    await show(boardPage('de', '/error'))
    expect(page.textContent).toContain(MESSAGES.de.required)
  })

  it('switches in the own application and stores the choice', async () => {
    localStorage.setItem('bookmarks.language', 'en')
    await show(<App />)
    await sees('Local file')
    await click('Deutsch')
    await sees('Lokale Datei')
    expect(page.textContent).toContain('Menü öffnen')
    expect(document.documentElement.lang).toBe('de')
    expect(localStorage.getItem('bookmarks.language')).toBe('de')
    expect(requests).toBe(1)
  })
})
