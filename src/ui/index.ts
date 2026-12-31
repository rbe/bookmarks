// The UI package of the dashboard (docs/adr/ADR-0006.md rule 5, rule 9 of
// the contract of rbe/orgme-contract). OrgMe imports "dashboard/ui". The
// consumer provides react, react-dom, @rbe/orgme-contract, and
// @rbe/orgme-ui. The package loads the colour variables of @rbe/orgme-ui.
// The fonts and the classes come with "@rbe/orgme-ui/styles.css" of the consumer.
import type { SubsystemLanguage, SubsystemNavGroup, SubsystemRoute, SubsystemUiPackage } from '@rbe/orgme-contract'
import { BoardPage } from '../BoardPage'
import { packagePage } from '../packagePage'
import '@rbe/orgme-ui/tokens.css'
import '../styles.css'

export type { BoardPageProps } from '../BoardPage'
export { BoardPage }

/** The pages of the dashboard. */
export const routes: SubsystemRoute[] = [{ path: '', Page: packagePage(BoardPage) }]

/** The group of the dashboard in the sidebar. Each href is relative to the mount place, as each route path is. */
function dashboardGroup(boardLabel: string): SubsystemNavGroup {
  return { id: 'dashboard', title: 'Dashboard', items: [{ id: 'dashboard-board', label: boardLabel, href: '' }] }
}

export const navGroups: Record<SubsystemLanguage, SubsystemNavGroup> = {
  de: dashboardGroup('Board'),
  en: dashboardGroup('Board'),
}

/** The group for a shell without languages. */
export const navGroup: SubsystemNavGroup = navGroups.de

/** The whole package, for a shell that takes the exports as one value. */
export const dashboardUi: SubsystemUiPackage = { navGroup, navGroups, routes }
