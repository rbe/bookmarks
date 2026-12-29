export type DashboardFile = {
  path: string
  /** Names the content of the file. Each save sends the revision that it changes. */
  revision: string
  markdown: string
}

/** The file changed since the revision that the save names. */
export class ConflictError extends Error {}

/** The server is older than this page and answers without a revision, so a save could remove other changes. */
export class OutdatedServerError extends Error {}

/** The URL of the board route under apiBase, the start of the URL of the dashboard API. */
export function dashboardUrl(apiBase: string): string {
  return `${apiBase.replace(/\/+$/, '')}/api/dashboard`
}

export async function loadDashboard(apiBase: string): Promise<DashboardFile> {
  const response = await fetch(dashboardUrl(apiBase))
  if (!response.ok) throw new Error('load-failed')
  const file = (await response.json()) as DashboardFile
  if (typeof file.revision !== 'string') throw new OutdatedServerError()
  return file
}

/** Replaces the board and returns its new revision. Rejects with ConflictError when the file is not at `revision`. */
export async function saveDashboard(apiBase: string, markdown: string, revision: string): Promise<string> {
  const response = await fetch(dashboardUrl(apiBase), {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ revision, markdown }),
  })
  if (response.status === 409) throw new ConflictError()
  if (!response.ok) throw new Error('save-failed')
  const saved = (await response.json()) as { revision: string }
  return saved.revision
}
