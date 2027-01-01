import { Card, EmptyState, ErrorState, PageHead } from '@rbe/orgme-ui'
import { useEffect, useMemo, useRef, useState } from 'react'
import sampleMarkdown from '../examples/board.example.md?raw'
import { OutdatedServerError } from './api'
import { groupLabel, SystemCard, SystemFold, SystemRow } from './board'
import { boardFileOf, type Outcome } from './boardFile'
import { parseBookmarks } from './bookmarks'
import { addBookmarks, addSystem, deleteSystem, moveSystem, replaceBoard } from './changes'
import type { BoardChange, Conflict } from './changes'
import { Editor } from './Editor'
import { fieldKeys, groupSystems, matches } from './group'
import { MESSAGES } from './i18n'
import { useTexts } from './language'
import { blankSystem, parseBoard } from './markdown'
import { problemText, statusText, type LoadFailure, type Refusal, type Status } from './notices'
import type { System, View } from './types'

function useStored(key: string, fallback: string) {
  const [value, setValue] = useState(() => localStorage.getItem(key) || fallback)
  useEffect(() => {
    localStorage.setItem(key, value)
  }, [key, value])
  return [value, setValue] as const
}

/** A system in the dialog. */
type OpenSystem = {
  key: number
  /** The system as the owner last saw it, or null for a new one. */
  seen: System | null
  draft: System
  conflict?: { other: System | null }
}

let lastKey = 0

function openSystem(seen: System | null, draft: System, conflict?: OpenSystem['conflict']): OpenSystem {
  lastKey += 1
  return { key: lastKey, seen, draft, conflict }
}

/** The draft that could not be saved, open again on the version that the file holds now. */
function openConflict({ draft, other }: Extract<Conflict, { kind: 'edit' }>): OpenSystem {
  return openSystem(other, other ? draft : { ...draft, id: '' }, { other })
}

export type BoardPageProps = {
  /** The start of the URL of the Bookmarks API (rule 9 of the contract). Empty on its own origin. */
  apiBase: string
}

/** The board: one page of the UI package and of the own application (docs/adr/ADR-0006.md). */
export function BoardPage({ apiBase }: BoardPageProps) {
  const [view, setView] = useStored('bookmarks.view', 'cards')
  const [groupBy, setGroupBy] = useStored('bookmarks.groupBy', 'subject')
  const [closed, setClosed] = useState<string[]>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem('bookmarks.closed') || '[]')
      return Array.isArray(raw) ? raw.filter((item) => typeof item === 'string') : []
    } catch {
      return []
    }
  })
  const [systems, setSystems] = useState<System[] | null>(null)
  const [filePath, setFilePath] = useState('')
  const [query, setQuery] = useState('')
  const [tag, setTag] = useState<string | null>(null)
  // The dialog shows the first one. A draft that could not be saved waits behind an open one.
  const [open, setOpen] = useState<OpenSystem[]>([])
  const [status, setStatus] = useState<Status | null>(null)
  const [saveFailed, setSaveFailed] = useState(false)
  // Why a change was not made. It stays until the next change, also when a waiting change is saved.
  const [refusal, setRefusal] = useState<Refusal | null>(null)
  const [loadError, setLoadError] = useState<LoadFailure | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const conflictClosed = useRef(false)
  const t = useTexts(MESSAGES)
  const board = boardFileOf(apiBase)
  const editor = open.at(0)
  const problem = problemText(saveFailed, refusal, t)
  const notice = problem || statusText(status, t)
  const activeView: View = view === 'list' || view === 'collapse' ? view : 'cards'

  useEffect(() => {
    localStorage.setItem('bookmarks.closed', JSON.stringify(closed))
  }, [closed])

  useEffect(() => {
    const disconnect = board.connect({
      show: (shown) => {
        setFilePath(shown.path)
        setSystems(shown.systems)
      },
      report: showOutcome,
    })
    // The file is only read once at startup. Reload is explicit after that.
    void showLoad(board.open())
    return disconnect
  }, [board])

  useEffect(() => {
    // The page opened the dialog of a conflict, so no control gets the focus back.
    if (editor || !conflictClosed.current) return
    conflictClosed.current = false
    searchRef.current?.focus()
  }, [editor])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target
      const typing =
        target instanceof HTMLElement &&
        (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
      if (event.key === '/' && !typing) {
        event.preventDefault()
        searchRef.current?.focus()
      }
      if ((event.key === 'n' || event.key === 'N') && !typing && !editor) {
        event.preventDefault()
        setOpen([openSystem(null, blankSystem())])
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editor])

  function reload() {
    setSaveFailed(false)
    setRefusal(null)
    void showLoad(board.reload())
  }

  async function showLoad(loaded: Promise<void>) {
    try {
      await loaded
      setLoadError(null)
    } catch (problem) {
      setLoadError(problem instanceof OutdatedServerError ? 'outdatedServer' : 'loadFailed')
    }
  }

  function showOutcome(outcome: Outcome) {
    setStatus(outcome.kind === 'saved' ? outcome : null)
    setSaveFailed(outcome.kind === 'failed')
    if (outcome.kind === 'conflict') showConflict(outcome.conflict)
  }

  function showConflict(conflict: Conflict) {
    if (conflict.kind === 'edit') enqueue(openConflict(conflict))
    if (conflict.kind === 'delete') setRefusal({ kind: 'notDeleted', name: conflict.name })
    if (conflict.kind === 'replace') setRefusal({ kind: 'notReplaced' })
  }

  function persist(change: BoardChange) {
    setStatus({ kind: 'saving' })
    setRefusal(null)
    void board.change(change)
  }

  function enqueue(next: OpenSystem) {
    setOpen((current) => [...current, next])
  }

  function openEditor(seen: System | null, draft: System) {
    enqueue(openSystem(seen, draft))
  }

  function closeEditor(hadConflict = false) {
    conflictClosed.current = hadConflict || Boolean(editor?.conflict)
    setOpen((current) => current.slice(1))
  }

  /** Saves a change of the open dialog, which shows a problem itself. */
  async function storeFromDialog(change: BoardChange, isOpen: () => boolean) {
    setStatus({ kind: 'saving' })
    setRefusal(null)
    try {
      await board.store(change, isOpen)
    } catch (problem) {
      setStatus(null)
      throw problem
    }
  }

  const visible = useMemo(() => (systems ?? []).filter((system) => matches(system, query, tag)), [systems, query, tag])
  const pinned = visible.filter((system) => system.pinned)
  const options = fieldKeys(systems ?? [])
  const groupOptions = ['subject', 'task', 'tag', ...options]
  const activeGroup = groupOptions.includes(groupBy) ? groupBy : 'subject'
  const groups = groupSystems(visible, activeGroup)

  const actions = {
    groupBy: activeGroup,
    activeTag: tag,
    showMove: activeGroup === 'subject',
    onEdit: (system: System) => openEditor(system, system),
    onMove: (system: System, direction: -1 | 1) => {
      persist(moveSystem(system, direction))
    },
    onTag: (next: string) => setTag((current) => (current?.toLowerCase() === next.toLowerCase() ? null : next)),
  }

  function renderSystem(system: System) {
    if (activeView === 'list') return <SystemRow key={system.id} system={system} actions={actions} t={t} />
    if (activeView === 'collapse') return <SystemFold key={system.id} system={system} actions={actions} t={t} />
    return <SystemCard key={system.id} system={system} actions={actions} t={t} />
  }

  return (
    <div className="bookmarks-ui">
      <PageHead
        title={t.title}
        sub={
          <>
            {t.subtitle}
            {systems ? <span> · {t.count(systems.length)}</span> : null}
          </>
        }
      />
      <label className="search">
        <span className="ui-visually-hidden">{t.search}</span>
        <input
          ref={searchRef}
          value={query}
          placeholder={`${t.search}  /`}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <div className="controls">
        <div className="ui-chips" role="group" aria-label={t.view}>
          {(['cards', 'list', 'collapse'] as const).map((item) => (
            <button
              key={item}
              type="button"
              className="ui-chip"
              aria-pressed={activeView === item}
              onClick={() => setView(item)}
            >
              {t[item]}
            </button>
          ))}
        </div>
        <label className="select">
          {t.groupBy}
          <select value={activeGroup} onChange={(event) => setGroupBy(event.target.value)}>
            {groupOptions.map((option) => (
              <option key={option} value={option}>
                {option === 'subject' ? t.subject : option === 'task' ? t.task : option === 'tag' ? t.tag : option}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="ui-btn ui-btn--secondary"
          disabled={!systems}
          onClick={() => fileRef.current?.click()}
        >
          {t.importBookmarks}
        </button>
        <button
          type="button"
          className="ui-btn ui-btn--secondary"
          disabled={!systems}
          onClick={() => {
            if ((systems?.length ?? 0) > 0 && !window.confirm(t.replaceSample)) return
            if (systems) persist(replaceBoard(systems, parseBoard(sampleMarkdown).systems))
          }}
        >
          {t.sample}
        </button>
        <button
          type="button"
          className="ui-btn ui-btn--primary"
          disabled={!systems}
          onClick={() => openEditor(null, blankSystem())}
        >
          {t.add}
        </button>
        <input
          ref={fileRef}
          className="ui-visually-hidden"
          type="file"
          accept=".html,text/html"
          onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (!file || !systems) return
            void file.text().then((html) => {
              const bookmarks = parseBookmarks(html)
              if (bookmarks.length === 0) {
                setStatus({ kind: 'nothingImported' })
                return
              }
              persist(addBookmarks(bookmarks))
            })
          }}
        />
      </div>
      {tag ? (
        <div className="ui-chips">
          <button type="button" className="ui-chip" aria-pressed="true" onClick={() => setTag(null)}>
            {tag} ×
          </button>
        </div>
      ) : null}
      {notice ? (
        <p className={problem ? 'error inline' : 'status'} role={problem ? 'alert' : 'status'}>
          {notice}
        </p>
      ) : null}
      <div className="board">
        {loadError && !systems ? (
          <ErrorState onRetry={reload} retryLabel={t.loadAgain}>
            {t[loadError]}
          </ErrorState>
        ) : null}
        {systems && systems.length === 0 ? (
          <Card title={t.emptyTitle}>
            <EmptyState>{t.emptyBody}</EmptyState>
          </Card>
        ) : null}
        {systems && systems.length > 0 && groups.length === 0 ? <EmptyState>{t.noMatches}</EmptyState> : null}
        {pinned.length > 0 ? (
          <section className="group">
            <h2 className="ui-section-title">{t.pinned}</h2>
            <div className="cards">
              {pinned.map((system) => (
                <SystemCard key={system.id} system={system} actions={{ ...actions, showMove: false }} t={t} compact />
              ))}
            </div>
          </section>
        ) : null}
        {groups.map((group) => {
          const id = `${activeGroup}\u0000${group.key}`
          const isClosed = closed.includes(id)
          const label = groupLabel(activeGroup, group.key, t)
          return (
            <section className="group" key={id}>
              <button
                type="button"
                className="group-toggle"
                aria-expanded={!isClosed}
                onClick={() =>
                  setClosed((current) =>
                    current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
                  )
                }
              >
                <span className={isClosed ? 'chevron' : 'chevron open'} aria-hidden="true" />
                <span className="ui-section-title group-label">{label}</span>
                <span className="count">{group.systems.length}</span>
              </button>
              {isClosed ? null : (
                <div className={activeView === 'cards' ? 'cards' : 'stack'}>{group.systems.map(renderSystem)}</div>
              )}
            </section>
          )
        })}
      </div>
      <footer className="foot">
        {filePath ? (
          <p>
            <span className="muted">{t.file}</span> <code title={filePath}>{filePath}</code>
          </p>
        ) : null}
        <p className="muted">{t.gitignored}</p>
        <div className="muted hand">
          {t.handEdit}{' '}
          <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm" onClick={reload}>
            {t.reload}
          </button>
        </div>
        <details>
          <summary>{t.format}</summary>
          <pre className="ui-source">{t.formatExample}</pre>
        </details>
      </footer>
      {editor && systems ? (
        <Editor
          key={editor.key}
          initial={editor.draft}
          seen={editor.seen}
          conflict={editor.conflict}
          systems={systems}
          t={t}
          store={storeFromDialog}
          onCreate={(draft) => {
            closeEditor()
            persist(addSystem(draft))
          }}
          onDelete={(seen) => {
            closeEditor()
            persist(deleteSystem(seen))
          }}
          onClose={closeEditor}
        />
      ) : null}
    </div>
  )
}
