import { importBookmarks } from './bookmarks'
import { moveWithinSubject } from './group'
import { serializeDashboard, uniqueId } from './markdown'
import type { System } from './types'

/** A change that would remove what was changed outside this window. */
export type Conflict =
  /** `other` is the system as the file holds it, or null when it is deleted there. */
  { kind: 'edit'; draft: System; other: System | null } | { kind: 'delete'; name: string } | { kind: 'replace' }

export type ChangeResult = { systems: System[]; imported?: { added: number; skipped: number } } | { conflict: Conflict }

/** One change of the owner. It can be made again on a board that changed in the meantime. */
export type BoardChange = (systems: System[]) => ChangeResult

function sameBoard(left: System[], right: System[]): boolean {
  return serializeDashboard(left) === serializeDashboard(right)
}

function sameSystem(left: System, right: System): boolean {
  return sameBoard([left], [right])
}

export function addSystem(system: System): BoardChange {
  return (systems) => ({ systems: [...systems, { ...system, id: uniqueId(system.name, systems) }] })
}

/** Replaces the system `seen`, which the owner opened, with `draft`. */
export function editSystem(seen: System, draft: System): BoardChange {
  return (systems) => {
    const other = systems.find((item) => item.id === seen.id) ?? null
    if (!other || !(sameSystem(other, seen) || sameSystem(other, draft))) {
      return { conflict: { kind: 'edit', draft, other } }
    }
    return { systems: systems.map((item) => (item === other ? draft : item)) }
  }
}

/** Deletes the system `seen`, which the owner opened. */
export function deleteSystem(seen: System): BoardChange {
  return (systems) => {
    const other = systems.find((item) => item.id === seen.id)
    if (other && !sameSystem(other, seen)) return { conflict: { kind: 'delete', name: other.name } }
    return { systems: systems.filter((item) => item !== other) }
  }
}

export function moveSystem(id: string, direction: -1 | 1): BoardChange {
  return (systems) => ({ systems: moveWithinSubject(systems, id, direction) })
}

export function addBookmarks(html: string): BoardChange {
  return (systems) => {
    const { systems: next, added, skipped } = importBookmarks(html, systems)
    return { systems: next, imported: { added, skipped } }
  }
}

/** Replaces the whole board `seen`, which the owner agreed to replace. */
export function replaceBoard(seen: System[], next: System[]): BoardChange {
  return (systems) => (sameBoard(systems, seen) ? { systems: next } : { conflict: { kind: 'replace' } })
}
