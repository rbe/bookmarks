import { ConflictError, loadDashboard, saveDashboard } from './api'
import type { BoardChange, ChangeResult, Conflict } from './changes'
import { parseDashboard, serializeDashboard } from './markdown'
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
    const file = await loadDashboard(this.apiBase)
    this.path = file.path
    this.markdown = file.markdown
    this.revision = file.revision
    this.saved = parseDashboard(file.markdown)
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
      const outcome = await this.save(this.waiting[0]).catch((error: unknown): Outcome => {
        console.error('Dashboard: the save failed', error)
        return { kind: 'failed' }
      })
      if (outcome.kind !== 'failed') this.waiting.shift()
      this.showBoard()
      this.report(outcome)
      if (outcome.kind === 'failed') return
    }
    this.outsideChanges = false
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

  /** Reads the file when the last save of `change` got no answer. Without this, a new system would come twice. */
  private async saveThatArrived(change: BoardChange): Promise<Outcome | null> {
    const sent = this.unanswered
    if (sent?.change !== change) return null
    const { revision } = this
    await this.load()
    this.unanswered = null
    if (this.markdown === sent.markdown) return this.savedOutcome(sent.result)
    if (this.revision !== revision) this.outsideChanges = true
    return null
  }

  /** Returns false when the file is newer than the board of this window. */
  private async write(change: BoardChange, result: NextBoard): Promise<boolean> {
    const next = { ...this.saved, systems: result.systems }
    const markdown = serializeDashboard(next)
    try {
      this.revision = await saveDashboard(this.apiBase, markdown, this.revision)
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
