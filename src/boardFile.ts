import { ConflictError, loadDashboard, saveDashboard } from './api'
import type { BoardChange, ChangeResult, Conflict } from './changes'
import { parseDashboard, serializeDashboard } from './markdown'
import type { System } from './types'

/** What became of one change. */
export type Outcome =
  /** `merged` says that the file also held changes from outside this window. */
  | { kind: 'saved'; merged: boolean; imported?: { added: number; skipped: number } }
  | { kind: 'conflict'; conflict: Conflict }
  | { kind: 'failed' }

export type BoardView = { path: string; systems: System[] }

// Another writer can win the race again and again. After this many tries the save fails with a message.
const MAX_TRIES = 5

/**
 * The board file as this window knows it, and the changes that wait for their
 * save. A save names the revision that this window read. When the file is
 * newer, the change is made again on the newer board, so nothing of the other
 * window gets lost (docs/adr/ADR-0001.md).
 */
export class BoardFile {
  private path = ''
  private revision = ''
  private saved: System[] = []
  private waiting: BoardChange[] = []
  private queue: Promise<void> = Promise.resolve()

  constructor(
    private readonly apiBase: string,
    private readonly show: (view: BoardView) => void,
    private readonly report: (outcome: Outcome) => void,
  ) {}

  /** Reads the file again. A change whose save failed before this call is dropped. */
  reload(): Promise<void> {
    const before = [...this.waiting]
    const loaded = this.queue.then(async () => {
      await this.load()
      this.waiting = this.waiting.filter((change) => !before.includes(change))
      this.showBoard()
    })
    this.queue = loaded.catch(() => {})
    return loaded
  }

  /** Shows the change at once and saves it after the changes before it. */
  change(change: BoardChange): Promise<void> {
    this.waiting.push(change)
    this.showBoard()
    this.queue = this.queue.then(() => this.saveWaiting())
    return this.queue
  }

  private async load(): Promise<void> {
    const file = await loadDashboard(this.apiBase)
    this.path = file.path
    this.revision = file.revision
    this.saved = parseDashboard(file.markdown)
  }

  private showBoard(): void {
    const systems = this.waiting.reduce((board, change) => {
      const result = change(board)
      return 'conflict' in result ? board : result.systems
    }, this.saved)
    this.show({ path: this.path, systems })
  }

  private async saveWaiting(): Promise<void> {
    while (this.waiting.length > 0) {
      const outcome = await this.save(this.waiting[0]).catch((): Outcome => ({ kind: 'failed' }))
      if (outcome.kind !== 'failed') this.waiting.shift()
      this.showBoard()
      this.report(outcome)
      if (outcome.kind === 'failed') return
    }
  }

  private async save(change: BoardChange): Promise<Outcome> {
    for (let tries = 0; tries < MAX_TRIES; tries += 1) {
      const result = change(this.saved)
      if ('conflict' in result) return { kind: 'conflict', conflict: result.conflict }
      if (await this.write(result)) return { kind: 'saved', merged: tries > 0, imported: result.imported }
      await this.load()
    }
    return { kind: 'failed' }
  }

  /** Returns false when the file is newer than the board of this window. */
  private async write({ systems }: Extract<ChangeResult, { systems: System[] }>): Promise<boolean> {
    try {
      this.revision = await saveDashboard(this.apiBase, serializeDashboard(systems), this.revision)
    } catch (error) {
      if (error instanceof ConflictError) return false
      throw error
    }
    this.saved = systems
    return true
  }
}
