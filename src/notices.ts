import type { Outcome } from './boardFile'
import type { Messages } from './i18n'

// The page keeps what happened and not the finished text, so that a notice
// changes with the language.

export type Status = { kind: 'saving' } | { kind: 'nothingImported' } | Extract<Outcome, { kind: 'saved' }>

/** Why a change was not made. */
export type Refusal = { kind: 'notDeleted'; name: string } | { kind: 'notReplaced' }

export type LoadFailure = 'outdatedServer' | 'loadFailed'

function savedText({ imported, merged }: Extract<Outcome, { kind: 'saved' }>, t: Messages): string {
  if (!imported) return merged ? t.savedMerged : t.saved
  const describe = merged ? t.importedMerged : t.imported
  return describe(imported.added, imported.skipped)
}

export function statusText(status: Status | null, t: Messages): string {
  if (!status) return ''
  return status.kind === 'saved' ? savedText(status, t) : t[status.kind]
}

function refusalText(refusal: Refusal | null, t: Messages): string {
  if (!refusal) return ''
  return refusal.kind === 'notDeleted' ? t.notDeleted(refusal.name) : t.notReplaced
}

export function problemText(saveFailed: boolean, refusal: Refusal | null, t: Messages): string {
  return [saveFailed ? t.saveFailed : '', refusalText(refusal, t)].filter(Boolean).join(' ')
}
