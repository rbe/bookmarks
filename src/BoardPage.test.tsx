// @vitest-environment happy-dom
// id: ADR-0001 ADR-2027-01-01-n4s
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BoardPage } from './BoardPage'

/** The board file with its revision, as the server answers it. */
let markdown: string
let revision: number
let saveFails: boolean
let windows = 0
let roots: Root[]

function changeFile(next: string) {
  markdown = next
  revision += 1
}

async function answer(_url: string, init?: RequestInit): Promise<Response> {
  if (init?.method !== 'PUT') return Response.json({ path: '/board.md', revision: String(revision), markdown })
  if (saveFails) return Response.json({ error: 'write-failed' }, { status: 500 })
  const body = JSON.parse(String(init.body)) as { revision: string; markdown: string }
  if (body.revision !== String(revision)) return Response.json({ error: 'conflict' }, { status: 409 })
  changeFile(body.markdown)
  return Response.json({ ok: true, revision: String(revision) })
}

/** One window with the board. */
class BoardWindow {
  readonly page = document.body.appendChild(document.createElement('div'))

  // The page keeps one board file for each apiBase, so an own apiBase makes an own window.
  private readonly apiBase = `/window-${(windows += 1)}`
  private root: Root | null = null

  static async open(): Promise<BoardWindow> {
    const opened = new BoardWindow()
    await opened.enter()
    await opened.sees('Local file')
    return opened
  }

  async enter() {
    const root = createRoot(this.page)
    this.root = root
    roots.push(root)
    await act(async () => root.render(<BoardPage apiBase={this.apiBase} />))
  }

  /** Opens another page of the app in the same window. */
  async leave() {
    await act(async () => this.root?.unmount())
  }

  async sees(text: string) {
    // Each try has its own act, so that the page renders what a timer of the form started.
    await vi.waitFor(async () => {
      await act(async () => {})
      expect(this.page.textContent).toContain(text)
    })
  }

  async click(text: string) {
    const button = [...this.page.querySelectorAll('button')].find((item) => item.textContent === text)
    if (!button) throw new Error(`No button ${text}`)
    await act(async () => button.click())
  }

  async fill(label: string, value: string) {
    const input = this.input(label)
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }

  /** Presses Enter in the form, which is "Done" for a system and "Add" for a new one. */
  async submit() {
    await act(async () => {
      this.page.querySelector('dialog form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
  }

  async add(name: string) {
    await this.click('Add system')
    await this.fill('Name', name)
    await this.submit()
  }

  async editNote(note: string) {
    await this.click('Edit')
    await this.fill('Note', note)
    await this.submit()
  }

  async importFile(html: string) {
    const input = this.page.querySelector<HTMLInputElement>('input[type=file]')
    if (!input) throw new Error('No file input')
    Object.defineProperty(input, 'files', { value: [new File([html], 'bookmarks.html')] })
    await act(async () => input.dispatchEvent(new Event('change', { bubbles: true })))
  }

  input(label: string) {
    const field = [...this.page.querySelectorAll('dialog label')].find((item) => item.textContent === label)
    const input = field?.querySelector('input')
    if (!input) throw new Error(`No field ${label}`)
    return input
  }

  has(text: string) {
    return [...this.page.querySelectorAll('button')].some((item) => item.textContent === text)
  }

  get message() {
    return this.page.querySelector('.status, .error.inline')?.textContent
  }

  get dialog() {
    return this.page.querySelector('dialog')
  }
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('fetch', vi.fn(answer))
  vi.spyOn(console, 'error').mockImplementation(() => {})
  markdown = '# Office\n\n## Mail\nid: mail\nnote: old\n'
  revision = 1
  saveFails = false
  roots = []
})

afterEach(async () => {
  await act(async () => roots.forEach((root) => root.unmount()))
  document.body.replaceChildren()
  localStorage.clear()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('text that the owner wrote into the file by hand', () => {
  it('stays in the file when the page saves another change', async () => {
    markdown =
      '<!-- mine -->\n\n# Ideas\n\n# Office\n\nAsk Anna\n\n## Mail\nid: mail\nCall Anna first\n- [Shell](ssh://mail.example)\n'
    const page = await BoardWindow.open()
    await page.add('Wiki')
    await page.sees('Saved')
    for (const line of ['<!-- mine -->', '# Ideas', 'Ask Anna', 'Call Anna first', '- [Shell](ssh://mail.example)']) {
      expect(markdown.split('\n')).toContain(line)
    }
  })

  it('shows in the form of its system, and stays when the owner saves the form', async () => {
    markdown = '# Office\n\n## Mail\nid: mail\nCall Anna first\n'
    const page = await BoardWindow.open()
    await page.click('Edit')
    expect(page.dialog?.querySelector('pre')?.textContent).toBe('Call Anna first')
    await page.fill('Note', 'new')
    await page.submit()
    await page.sees('Saved')
    expect(markdown).toMatch(/note: new\n\nCall Anna first\n$/)
  })

  it('stays when it came into the file while the form was open', async () => {
    const page = await BoardWindow.open()
    await page.click('Edit')
    changeFile('# Office\n\nAsk Anna\n\n## Mail\nid: mail\nnote: old\nCall Anna first\n')
    await page.fill('Note', 'new')
    await page.submit()
    await page.sees('Saved. The board was changed outside this window.')
    expect(markdown).toContain('# Office\n\nAsk Anna\n\n## Mail\nid: mail\nnote: new\n\nCall Anna first\n')
  })

  it('hides no system when a note holds a comment sign', async () => {
    markdown += '\n## Wiki\nid: wiki\n'
    const page = await BoardWindow.open()
    await page.editNote('use <!-- here')
    await page.sees('Saved')
    await page.click('Reload file')
    await page.sees('2 systems')
    await page.sees('use <!-- here')
  })
})

describe('the board in two windows', () => {
  it('keeps the systems that both windows added, and says so', async () => {
    const [first, second] = [await BoardWindow.open(), await BoardWindow.open()]
    await first.add('Wiki')
    await second.add('Calendar')
    await second.sees('Saved. The board was changed outside this window.')
    await second.sees('Wiki')
    expect(markdown).toMatch(/## Mail[^]*## Wiki[^]*## Calendar/)
  })

  it('asks before it replaces a version of the same system, and Cancel keeps that version', async () => {
    const [first, second] = [await BoardWindow.open(), await BoardWindow.open()]
    await first.editNote('from the first')
    await second.editNote('from the second')
    await second.sees('This system was changed outside this window while you edited it.')
    expect(second.dialog?.querySelector('dl')?.textContent).toBe('Notefrom the first')
    expect(markdown).toContain('note: from the first')
    await second.click('Cancel')
    expect(second.dialog).toBeNull()
    expect(document.activeElement).toBe(second.page.querySelector('.search input'))
    await second.sees('from the first')
    expect(markdown).toContain('note: from the first')
  })

  it('replaces the other version when the owner takes the own one', async () => {
    const [first, second] = [await BoardWindow.open(), await BoardWindow.open()]
    await first.editNote('from the first')
    await second.editNote('from the second')
    await second.sees('The other version')
    await second.click('Use my version')
    await second.sees('Saved')
    expect(markdown).toContain('note: from the second')
  })

  it('adds a system again that the other window deleted, when the owner adds it', async () => {
    markdown += 'Call Anna first\n'
    const [first, second] = [await BoardWindow.open(), await BoardWindow.open()]
    await first.click('Edit')
    await first.click('Delete')
    await first.click('Delete system')
    await first.sees('Saved')
    expect(markdown).not.toContain('Mail')
    await second.editNote('still needed')
    await second.sees('This system was deleted outside this window')
    await second.sees('Add writes this text into the file again.')
    await second.submit()
    await second.sees('Saved')
    expect(markdown).toContain('note: still needed\n\nCall Anna first\n')
  })

  it('does not delete a system that the other window changed', async () => {
    const [first, second] = [await BoardWindow.open(), await BoardWindow.open()]
    await first.editNote('from the first')
    await second.click('Edit')
    await second.click('Delete')
    await second.click('Delete system')
    await second.sees('“Mail” was changed outside this window, so it was not deleted.')
    await second.sees('from the first')
    expect(markdown).toContain('note: from the first')
  })

  it('does not replace a changed board with the sample', async () => {
    vi.stubGlobal('confirm', () => true)
    const [first, second] = [await BoardWindow.open(), await BoardWindow.open()]
    await first.add('Wiki')
    await second.click('Load sample')
    await second.sees('so the sample did not replace it')
    expect(markdown).toContain('## Wiki')
  })

  it('imports bookmarks into the newer board and says both', async () => {
    const [first, second] = [await BoardWindow.open(), await BoardWindow.open()]
    await first.add('Wiki')
    await second.importFile('<dl><dt><a href="https://news.example/">News</a></dt></dl>')
    await second.sees('Imported 1. Skipped 0 already on the board. The board was changed outside this window.')
    expect(markdown).toMatch(/## Wiki[^]*## News/)
  })

  it('stops with a message when the file changes before each try', async () => {
    const board = await BoardWindow.open()
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') changeFile(markdown)
      return answer(url, init)
    })
    await board.add('Wiki')
    await board.sees('Could not save the local file.')
    await board.sees('Wiki')
  })
})

describe('the board in one window', () => {
  it('saves one change after the other without a message about another window', async () => {
    const board = await BoardWindow.open()
    await board.add('Wiki')
    await board.add('Calendar')
    await board.sees('Saved')
    expect(board.page.textContent).not.toContain('outside this window')
    expect(markdown).toMatch(/## Wiki[^]*## Calendar/)
  })

  it('saves a change that failed together with the next change', async () => {
    const board = await BoardWindow.open()
    saveFails = true
    await board.add('Wiki')
    await board.sees('Could not save the local file.')
    await board.sees('Wiki')
    saveFails = false
    await board.add('Calendar')
    await board.sees('Saved')
    expect(markdown).toMatch(/## Wiki[^]*## Calendar/)
  })

  it('shows no board of a server that names no revision', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ path: '/board.md', markdown }))
    const page = document.body.appendChild(document.createElement('div'))
    roots.push(createRoot(page))
    await act(async () => roots[0].render(<BoardPage apiBase="/old-server" />))
    expect(page.textContent).toContain('The Bookmarks server is older than this page.')
    expect(page.textContent).not.toContain('Mail')
  })
})

/** Holds each save until the test lets it go. */
function holdSaves() {
  const held: (() => void)[] = []
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (init?.method === 'PUT') await new Promise<void>((resolve) => held.push(resolve))
    return answer(url, init)
  })
  return async () => {
    await act(async () => vi.waitFor(() => expect(held.length).toBeGreaterThan(0)))
    await act(async () => held.shift()?.())
  }
}

describe('a save that is slow or fails', () => {
  it('keeps a change that is being saved when the owner reloads the file', async () => {
    const board = await BoardWindow.open()
    const letSaveGo = holdSaves()
    saveFails = true
    await board.add('Wiki')
    await board.click('Reload file')
    await letSaveGo()
    await board.sees('Could not save the local file.')
    await board.sees('Wiki')
  })

  it('drops a failed change when the owner reloads the file', async () => {
    const board = await BoardWindow.open()
    saveFails = true
    await board.add('Wiki')
    await board.sees('Could not save the local file.')
    await board.click('Reload file')
    await act(async () => vi.waitFor(() => expect(board.page.textContent).not.toContain('Wiki')))
    expect(board.message).toBeUndefined()
  })

  it('takes the message about a failed save away when the change is saved', async () => {
    const board = await BoardWindow.open()
    const letSaveGo = holdSaves()
    saveFails = true
    await board.add('Wiki')
    await board.add('Calendar')
    await letSaveGo()
    await board.sees('Could not save the local file.')
    saveFails = false
    await letSaveGo()
    await letSaveGo()
    await act(async () => vi.waitFor(() => expect(board.message).toBe('Saved')))
    expect(markdown).toMatch(/## Wiki[^]*## Calendar/)
  })

  it('names the changes from outside after the last of two quick changes', async () => {
    const [first, second] = [await BoardWindow.open(), await BoardWindow.open()]
    await first.add('Wiki')
    const letSaveGo = holdSaves()
    await second.add('Calendar')
    await second.add('Docs')
    for (let save = 0; save < 3; save += 1) await letSaveGo()
    await act(async () => vi.waitFor(() => expect(markdown).toContain('## Docs')))
    expect(second.message).toContain('The board was changed outside this window.')
  })

  it('adds a system once when the answer to the save got lost', async () => {
    const board = await BoardWindow.open()
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      const response = await answer(url, init)
      if (init?.method === 'PUT') throw new TypeError('connection lost')
      return response
    })
    await board.add('Wiki')
    await board.sees('Could not save the local file.')
    vi.stubGlobal('fetch', answer)
    await board.add('Calendar')
    await act(async () => vi.waitFor(() => expect(board.message).toBe('Saved')))
    expect(markdown.match(/## Wiki/g)).toHaveLength(1)
    expect(markdown).toContain('## Calendar')
  })

  it('changes its own system and not the one of the other window that took the id', async () => {
    markdown = ''
    const [first, second] = [await BoardWindow.open(), await BoardWindow.open()]
    saveFails = true
    await second.add('Wiki')
    await second.sees('Could not save the local file.')
    saveFails = false
    await first.add('Wiki')
    await first.add('Calendar')
    await second.click('Edit')
    await second.fill('Note', 'of the second')
    await second.submit()
    await second.sees('Saved')
    expect(markdown).toMatch(/id: wiki\n\n[^]*id: wiki-2\nnote: of the second/)
  })

  it('shows a conflict to the owner who left the page during the save', async () => {
    const [first, second] = [await BoardWindow.open(), await BoardWindow.open()]
    await first.editNote('from the first')
    const letSaveGo = holdSaves()
    await second.editNote('from the second')
    await second.leave()
    await letSaveGo()
    await second.enter()
    await second.sees('This system was changed outside this window while you edited it.')
  })

  it('shows a failed change again to the owner who left the page', async () => {
    const board = await BoardWindow.open()
    saveFails = true
    await board.add('Wiki')
    await board.leave()
    await board.enter()
    await board.sees('Could not save the local file.')
    await board.sees('Wiki')
  })
})

/** Longer than the quiet time after which the form saves. */
const quiet = () => act(async () => new Promise((resolve) => setTimeout(resolve, 800)))

describe('the form of a system, which has no save button', () => {
  it('stores a change by itself and stays open with the focus and the text', async () => {
    const board = await BoardWindow.open()
    await board.click('Edit')
    const dialog = board.dialog
    board.input('Note').focus()
    await board.fill('Note', 'typed ')
    await board.sees('Saved.')
    expect(markdown).toContain('note: typed')
    expect(board.dialog).toBe(dialog)
    expect(document.activeElement).toBe(board.input('Note'))
    expect(board.input('Note').value).toBe('typed ')
    expect(board.has('Save')).toBe(false)
  })

  it('stores two changes after each other without a conflict with itself', async () => {
    const board = await BoardWindow.open()
    await board.click('Edit')
    await board.fill('Note', 'one')
    await board.sees('Saved.')
    await board.fill('Note', 'two')
    await act(async () => vi.waitFor(() => expect(markdown).toContain('note: two')))
    expect(board.page.textContent).not.toContain('outside this window')
  })

  it('does not store an invalid value, names the field, and closes without it', async () => {
    const board = await BoardWindow.open()
    await board.click('Edit')
    await board.fill('Name', '')
    await board.sees('A name is required.')
    await quiet()
    await board.click('Done')
    expect(board.dialog).not.toBeNull()
    expect(revision).toBe(1)
    await board.click('Close without saving')
    expect(board.dialog).toBeNull()
    expect(revision).toBe(1)
  })

  it('keeps the text of a failed write, and closes without it for good', async () => {
    const board = await BoardWindow.open()
    saveFails = true
    await board.click('Edit')
    await board.fill('Note', 'lost?')
    await board.click('Done')
    await board.sees('Not saved. Could not save the local file.')
    expect(board.input('Note').value).toBe('lost?')
    saveFails = false
    await board.click('Close without saving')
    expect(board.dialog).toBeNull()
    await board.add('Wiki')
    await board.sees('Saved')
    expect(markdown).toContain('note: old')
  })

  it('stores the text of a failed write on another try', async () => {
    const board = await BoardWindow.open()
    saveFails = true
    await board.click('Edit')
    await board.fill('Note', 'again')
    await board.sees('Not saved.')
    saveFails = false
    await board.click('Try to save again')
    await board.sees('Saved.')
    expect(markdown).toContain('note: again')
  })

  it('keeps a failed change of an owner who leaves the page', async () => {
    const board = await BoardWindow.open()
    saveFails = true
    await board.click('Edit')
    await board.fill('Note', 'kept')
    await board.leave()
    await board.enter()
    await board.sees('Could not save the local file.')
    await board.sees('kept')
  })

  it('counts the own save whose answer got lost as no change from outside', async () => {
    const board = await BoardWindow.open()
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      const response = await answer(url, init)
      if (init?.method === 'PUT') throw new TypeError('connection lost')
      return response
    })
    await board.click('Edit')
    await board.fill('Note', 'first')
    await board.sees('Not saved.')
    vi.stubGlobal('fetch', answer)
    await board.fill('Note', 'second')
    await board.click('Done')
    await act(async () => vi.waitFor(() => expect(board.dialog).toBeNull()))
    expect(markdown).toContain('note: second')
    expect(board.page.textContent).not.toContain('outside this window')
  })

  it('writes nothing over the other window before the owner chooses, and keeps what is typed', async () => {
    const [first, second] = [await BoardWindow.open(), await BoardWindow.open()]
    await second.click('Edit')
    await first.editNote('from the first')
    await second.fill('Note', 'from the second')
    await second.sees('The other version')
    await second.fill('Note', 'from the second, and more')
    await quiet()
    await second.submit()
    expect(second.input('Note').value).toBe('from the second, and more')
    expect(markdown).toContain('note: from the first')
    await second.click('Use my version')
    await second.sees('Saved.')
    expect(markdown).toContain('note: from the second, and more')
  })

  it('deletes a system right after a change of it', async () => {
    const board = await BoardWindow.open()
    await board.click('Edit')
    await board.fill('Note', 'new')
    await board.click('Delete')
    await board.click('Delete system')
    await act(async () => vi.waitFor(() => expect(markdown).not.toContain('Mail')))
    expect(board.page.textContent).not.toContain('was not deleted')
  })

  it('does not delete when the change on its way finds a change of the other window', async () => {
    const [first, second] = [await BoardWindow.open(), await BoardWindow.open()]
    await second.click('Edit')
    await first.editNote('from the first')
    await second.fill('Note', 'from the second')
    await second.click('Delete')
    await second.click('Delete system')
    await second.sees('The other version')
    expect(second.input('Note').value).toBe('from the second')
    expect(markdown).toContain('note: from the first')
  })

  it('stores a new system only with the button that adds it', async () => {
    const board = await BoardWindow.open()
    await board.click('Add system')
    await board.fill('Name', 'Wiki')
    await quiet()
    expect(revision).toBe(1)
    await board.click('Add')
    await board.sees('Saved')
    expect(markdown).toContain('## Wiki')
  })
})
