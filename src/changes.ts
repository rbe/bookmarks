import { importBookmarks } from './bookmarks'
import { moveWithinSubject } from './group'
import { serializeBoard, uniqueId } from './markdown'
import type { System } from './types'

/** A change that would remove what was changed outside this window. */
export type Conflict =
  /** `other` is the system as the file holds it, or null when it is deleted there. */
  { kind: 'edit'; draft: System; other: System | null } | { kind: 'delete'; name: string } | { kind: 'replace' }

export type ChangeResult = { systems: System[]; imported?: { added: number; skipped: number } } | { conflict: Conflict }

/** One change of the owner. It can be made again on a board that changed in the meantime. */
export type BoardChange = (systems: System[]) => ChangeResult

/** The id that a system of this window has now. It changes when another window took the id first. */
type AddedId = { id: string }

// The systems that this window added, as the page showed them.
const addedIds = new WeakMap<System, AddedId>()

function withAddedId(system: System, added: AddedId | undefined): System {
  if (added) addedIds.set(system, added)
  return system
}

/** The system that the owner saw, with the id that it has on the newest board. */
function withCurrentId(seen: System): System {
  return { ...seen, id: addedIds.get(seen)?.id ?? seen.id }
}

function sameBoard(left: System[], right: System[]): boolean {
  const written = (systems: System[]) => serializeBoard({ header: '', subjects: [], systems })
  return written(left) === written(right)
}

function sameSystem(left: System, right: System): boolean {
  return sameBoard([left], [right])
}

/** The form does not change the text of a system, so a new text in the file is no conflict. */
function sameFields(left: System, right: System): boolean {
  return sameSystem({ ...left, text: '' }, { ...right, text: '' })
}

export function addSystem(system: System): BoardChange {
  const added: AddedId = { id: '' }
  return (systems) => {
    added.id = uniqueId(system.name, systems)
    return { systems: [...systems, withAddedId({ ...system, id: added.id }, added)] }
  }
}

/**
 * Replaces the system `seen`, which the owner opened, with `draft`. `unconfirmed` holds the drafts of this
 * form whose save got no answer. The file can hold one of them, and that is no change of another window.
 */
export function editSystem(seen: System, draft: System, unconfirmed: System[] = []): BoardChange {
  return (systems) => {
    const before = withCurrentId(seen)
    const other = systems.find((item) => item.id === before.id) ?? null
    const text = (other ?? draft).text
    const next = withAddedId({ ...draft, id: before.id, text }, addedIds.get(seen))
    const own = [before, next, ...unconfirmed.map((sent) => ({ ...sent, id: before.id }))]
    if (!other || !own.some((known) => sameFields(other, known))) {
      return { conflict: { kind: 'edit', draft: next, other } }
    }
    return { systems: systems.map((item) => (item === other ? next : item)) }
  }
}

/** Deletes the system `seen`, which the owner opened. */
export function deleteSystem(seen: System): BoardChange {
  return (systems) => {
    const before = withCurrentId(seen)
    const other = systems.find((item) => item.id === before.id)
    if (other && !sameSystem(other, before)) return { conflict: { kind: 'delete', name: other.name } }
    return { systems: systems.filter((item) => item !== other) }
  }
}

export function moveSystem(seen: System, direction: -1 | 1): BoardChange {
  return (systems) => ({ systems: moveWithinSubject(systems, withCurrentId(seen).id, direction) })
}

export function addBookmarks(bookmarks: System[]): BoardChange {
  const added = new Map<string, AddedId>()
  return (systems) => {
    const result = importBookmarks(bookmarks, systems)
    for (const system of result.systems.slice(systems.length)) {
      const href = system.links[0].href
      const known = added.get(href) ?? { id: '' }
      known.id = system.id
      added.set(href, known)
      withAddedId(system, known)
    }
    return { systems: result.systems, imported: { added: result.added, skipped: result.skipped } }
  }
}

/** Replaces the whole board `seen`, which the owner agreed to replace. */
export function replaceBoard(seen: System[], next: System[]): BoardChange {
  return (systems) => (sameBoard(systems, seen) ? { systems: next } : { conflict: { kind: 'replace' } })
}
