export type StoredBoard = {
  path: string
  /** Names the content of the file. Each save sends the revision that it changes. */
  revision: string
  markdown: string
}

/** The file changed since the revision that the save names. */
export class ConflictError extends Error {}

/** The server is older than this page and answers without a revision, so a save could remove other changes. */
export class OutdatedServerError extends Error {}

/** The page hears this event when the server refuses a request, because the sign-in ended. */
export const SIGNED_OUT_EVENT = 'bookmarks-signed-out'

async function ask(url: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(url, init)
  if (response.status === 401) window.dispatchEvent(new Event(SIGNED_OUT_EVENT))
  return response
}

/** The URL of the board route under apiBase, the start of the URL of the Bookmarks API. */
export function boardUrl(apiBase: string): string {
  return `${apiBase.replace(/\/+$/, '')}/api/board`
}

export async function loadBoard(apiBase: string): Promise<StoredBoard> {
  const response = await ask(boardUrl(apiBase))
  if (!response.ok) throw new Error('load-failed')
  const file = (await response.json()) as StoredBoard
  if (typeof file.revision !== 'string') throw new OutdatedServerError()
  return file
}

/** Replaces the board and returns its new revision. Rejects with ConflictError when the file is not at `revision`. */
export async function saveBoard(apiBase: string, markdown: string, revision: string): Promise<string> {
  const response = await ask(boardUrl(apiBase), {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ revision, markdown }),
  })
  if (response.status === 409) throw new ConflictError()
  if (!response.ok) throw new Error('save-failed')
  const saved = (await response.json()) as { revision: string }
  return saved.revision
}
