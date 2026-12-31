// id: ADR-0006
import { afterEach, describe, expect, it, vi } from 'vitest'
import { dashboardUrl, loadDashboard, saveDashboard } from '../api'
import { dashboardUi, navGroup, navGroups, routes } from './index'

describe('UI package of the dashboard', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('exports the board as its one route and one group for the sidebar', () => {
    expect(routes.map((route) => route.path)).toEqual([''])
    expect(navGroup).toEqual({
      id: 'dashboard',
      title: 'Dashboard',
      items: [{ id: 'dashboard-board', label: 'Board', href: '' }],
    })
  })

  it('exports the group in each language with the ids and hrefs of the one group', () => {
    const places = (group: typeof navGroup) => [group.id, group.items.map((item) => [item.id, item.href])]
    for (const group of [navGroups.de, navGroups.en]) expect(places(group)).toEqual(places(navGroup))
    expect(dashboardUi.navGroups).toBe(navGroups)
  })

  it('calls the API under apiBase and never at a fixed origin', async () => {
    expect(dashboardUrl('')).toBe('/api/dashboard')
    expect(dashboardUrl('/api/subsystems/dashboard/')).toBe('/api/subsystems/dashboard/api/dashboard')
    const fetchMock = vi.fn<(input: string) => Promise<Response>>(
      async () => new Response(JSON.stringify({ path: '/data/dashboard.md', revision: '0a', markdown: '' })),
    )
    vi.stubGlobal('fetch', fetchMock)
    await loadDashboard('/api/subsystems/dashboard')
    await saveDashboard('/api/subsystems/dashboard', '# Links\n', '0a')
    expect(fetchMock.mock.calls.map((call) => call[0])).toEqual([
      '/api/subsystems/dashboard/api/dashboard',
      '/api/subsystems/dashboard/api/dashboard',
    ])
  })
})
