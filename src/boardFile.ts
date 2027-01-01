import { ConflictError, loadBoard, saveBoard } from './api'
import type { BoardChange, ChangeResult, Conflict } from './changes'
import { parseBoard, serializeBoard } from './markdown'
import type { Board, System } from './types'

/** What became of one change. */
export type Outcome =
  /** `merged` says that the file also held changes from outside this window. */
  | { kind: 'saved'; merged: boolean; imported?: { added: number; skipped: number } }
  | { kind: 'conflict'; conflict: Conflict }
  | { kind: 'failed' }

export type BoardView = { path: string; systems: System[] }

/** The page that shows the board. */
export type BoardListener = { show: (view: BoardView) => void; report: (outcome: Outcome) => void }

type NextBoard = Extract<ChangeResult, { systems: System[] }>

/** Why the change of an open form is not stored. `conflict` is null when the save failed. */
export class NotStored extends Error {
  constructor(readonly conflict: Conflict | null) {
    super('The change is not stored')
  }
}

/** An open form that waits for the save of its change. */
type Form = {
  /** Says whether the form is still there. It then keeps the typed text and shows the problem itself. */
  isOpen: () => boolean
  resolve: () => void
  reject: (problem: NotStored) => void
}

/** A save whose answer did not arrive. The server may have written it. */
type Unanswered = { change: BoardChange; markdown: string; result: NextBoard }

// Another writer can win the race again and again. After this many tries the save fails with a message.
const MAX_TRIES = 5

/**
 * The board file as this window knows it, and the changes that wait for their
 * save. A save names the revision that this window read. When the file is
 * newer, the change is made again on the newer board, so nothing of the other
 * window gets lost (docs/adr/ADR-0001.md).
 */
class BoardFile {
  private path = ''
  private markdown = ''
  private revision = ''
  private saved: Board = { header: '', subjects: [], systems: [] }
  private waiting: BoardChange[] = []
  private saves = 0
  private queue: Promise<void> = Promise.resolve()
  private outsideChanges = false
  private unanswered: Unanswered | null = null
  private listener: BoardListener | null = null
  private unreported: Outcome[] = []
  private readonly forms = new Map<BoardChange, Form>()

  constructor(private readonly apiBase: string) {}

  /** Gives the page the outcomes that no page saw yet. Returns the function that ends the connection. */
  connect(listener: BoardListener): () => void {
    this.listener = listener
    for (const outcome of this.unreported.splice(0)) listener.report(outcome)
    return () => {
      if (this.listener === listener) this.listener = null
    }
  }

  /** Reads the file and shows it with the changes that wait. */
  async open(): Promise<void> {
    await this.read([])
    if (this.saves === 0 && this.waiting.length > 0) this.report({ kind: 'failed' })
  }

  /** Reads the file again and drops the changes whose save failed. */
  reload(): Promise<void> {
    return this.read(this.saves === 0 ? [...this.waiting] : [])
  }

  /** Shows the change at once and saves it after the changes before it. */
  change(change: BoardChange): Promise<void> {
    this.waiting.push(change)
    this.showBoard()
    this.saves += 1
    this.queue = this.queue.then(async () => {
      await this.saveWaiting()
      this.saves -= 1
    })
    return this.queue
  }

  /**
   * As `change`, but rejects with `NotStored` when the change is not stored. While the form is open, such a
   * change is withdrawn and the page does not report it. A form that is gone gets the same as `change`.
   */
  store(change: BoardChange, isOpen: () => boolean): Promise<void> {
    const stored = new Promise<void>((resolve, reject) => this.forms.set(change, { isOpen, resolve, reject }))
    void this.change(change)
    return stored
  }

  private read(dropped: BoardChange[]): Promise<void> {
    const loaded = this.queue.then(async () => {
      await this.load()
      this.waiting = this.waiting.filter((change) => !dropped.includes(change))
      this.showBoard()
    })
    this.queue = loaded.catch(() => {})
    return loaded
  }

  private async load(): Promise<void> {
    const file = await loadBoard(this.apiBase)
    this.path = file.path
    this.markdown = file.markdown
    this.revision = file.revision
    this.saved = parseBoard(file.markdown)
  }

  private showBoard(): void {
    const systems = this.waiting.reduce((board, change) => {
      const result = change(board)
      return 'conflict' in result ? board : result.systems
    }, this.saved.systems)
    this.listener?.show({ path: this.path, systems })
  }

  private report(outcome: Outcome): void {
    if (this.listener) this.listener.report(outcome)
    else this.unreported.push(outcome)
  }

  private async saveWaiting(): Promise<void> {
    while (this.waiting.length > 0) {
      const change = this.waiting[0]
      const outcome = await this.save(change).catch((error: unknown): Outcome => {
        console.error('Bookmarks: the save failed', error)
        return { kind: 'failed' }
      })
      if (outcome.kind === 'failed') return this.stopAt(change)
      this.waiting.shift()
      this.showBoard()
      if (!this.answerForm(change, outcome)) this.report(outcome)
    }
    this.outsideChanges = false
  }

  /** Returns true when an open form takes the outcome, so the page must not report it. */
  private answerForm(change: BoardChange, outcome: Outcome): boolean {
    const form = this.forms.get(change)
    if (!form) return false
    this.forms.delete(change)
    if (outcome.kind === 'saved') {
      form.resolve()
      return false
    }
    form.reject(new NotStored(outcome.kind === 'conflict' ? outcome.conflict : null))
    return form.isOpen()
  }

  /** After a failed save no later change goes out, so each open form takes its change back. */
  private stopAt(failed: BoardChange): void {
    const taken = this.waiting.filter((change) => this.answerForm(change, { kind: 'failed' }))
    this.waiting = this.waiting.filter((change) => !taken.includes(change))
    this.showBoard()
    if (!taken.includes(failed)) this.report({ kind: 'failed' })
  }

  private async save(change: BoardChange): Promise<Outcome> {
    const arrived = await this.saveThatArrived(change)
    if (arrived) return arrived
    for (let tries = 0; tries < MAX_TRIES; tries += 1) {
      const result = change(this.saved.systems)
      if ('conflict' in result) return { kind: 'conflict', conflict: result.conflict }
      if (await this.write(change, result)) return this.savedOutcome(result)
      await this.load()
      this.outsideChanges = true
    }
    throw new Error(`The file changed before each of ${MAX_TRIES} tries`)
  }

  private savedOutcome({ imported }: NextBoard): Outcome {
    return { kind: 'saved', merged: this.outsideChanges, imported }
  }

  /**
   * Reads the file when the last save got no answer. Without this, a new system would come twice, and the own
   * save would count as a change from outside.
   */
  private async saveThatArrived(change: BoardChange): Promise<Outcome | null> {
    const sent = this.unanswered
    if (!sent) return null
    const { revision } = this
    await this.load()
    this.unanswered = null
    const arrived = this.markdown === sent.markdown
    if (!arrived && this.revision !== revision) this.outsideChanges = true
    return arrived && sent.change === change ? this.savedOutcome(sent.result) : null
  }

  /** Returns false when the file is newer than the board of this window. */
  private async write(change: BoardChange, result: NextBoard): Promise<boolean> {
    const next = { ...this.saved, systems: result.systems }
    const markdown = serializeBoard(next)
    try {
      this.revision = await saveBoard(this.apiBase, markdown, this.revision)
    } catch (error) {
      if (error instanceof ConflictError) return false
      this.unanswered = { change, markdown, result }
      throw error
    }
    this.saved = next
    return true
  }
}

const boardFiles = new Map<string, BoardFile>()

/** The one board file of this window for `apiBase`. It keeps its changes while the owner opens another page. */
export function boardFileOf(apiBase: string): BoardFile {
  const known = boardFiles.get(apiBase) ?? new BoardFile(apiBase)
  boardFiles.set(apiBase, known)
  return known
}
