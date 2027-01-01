import { useEffect, useRef, useState } from 'react'
import { NotStored } from './boardFile'
import { editSystem, type BoardChange } from './changes'
import type { System } from './types'

/** What the file holds now instead of the system that the form started from, or null when it is deleted there. */
export type EditConflict = { other: System | null }

type Options = {
  /** The system as the owner last saw it, or null for a new one. */
  seen: System | null
  initial: System
  conflict?: EditConflict
  store: (change: BoardChange, isOpen: () => boolean) => Promise<void>
}

/** The write of the form of one system, and what the file held at the last look. */
export function useStoredSystem({ seen, initial, conflict: openedWith, store }: Options) {
  // The next write starts from these, possibly before React renders.
  const base = useRef(seen ?? initial)
  const unconfirmed = useRef<System[]>([])
  // Why no write goes out until the owner chooses a version.
  const blocked = useRef<NotStored | null>(null)
  const conflicted = useRef(Boolean(openedWith))
  const open = useRef(true)
  const [shown, setShown] = useState(seen ?? initial)
  const [conflict, setConflict] = useState(openedWith)

  useEffect(() => {
    open.current = true
    return () => {
      open.current = false
    }
  }, [])

  function remember(system: System) {
    base.current = system
    unconfirmed.current = []
    setShown(system)
  }

  function showConflict(problem: NotStored, other: System | null) {
    blocked.current = problem
    conflicted.current = true
    if (other) remember(other)
    setConflict({ other })
  }

  /** Rejects when the draft is not stored. */
  async function write({ draft }: { draft: System }) {
    if (blocked.current) throw blocked.current
    const edit = editSystem(base.current, draft, [...unconfirmed.current])
    let written = base.current
    const change: BoardChange = (systems) => {
      const result = edit(systems)
      if ('systems' in result) written = result.systems.find((item) => !systems.includes(item)) ?? written
      return result
    }
    unconfirmed.current.push(draft)
    try {
      await store(change, () => open.current)
    } catch (problem) {
      if (open.current && problem instanceof NotStored && problem.conflict?.kind === 'edit') {
        showConflict(problem, problem.conflict.other)
      }
      throw problem
    }
    remember(written)
  }

  return {
    write,
    shown,
    conflict,
    seen: () => base.current,
    hadConflict: () => conflicted.current,
    isBlocked: () => blocked.current !== null,
    /** The owner takes the own version. The next write replaces the one that the conflict showed. */
    resolveConflict() {
      blocked.current = null
      setConflict(undefined)
    },
  }
}
