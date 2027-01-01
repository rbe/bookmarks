import { useEffect } from 'react'
import { Shell, Sidebar } from '@rbe/orgme-ui'
import { SHELL_LABELS } from './App.texts'
import { useOwnLanguage, type Language } from './language'
import { LanguageSwitch } from './LanguageSwitch'
import { SignedOutNotice, SignOutLink } from './Login'
import { navGroups, routes } from './ui'

const BoardRoute = routes[0].Page

/** The group of Bookmarks with links from the root of its own origin. */
function standaloneGroup(language: Language) {
  const group = navGroups[language]
  return { ...group, items: group.items.map((item) => ({ ...item, href: `/${item.href}` })) }
}

/**
 * The own application of Bookmarks: the bar of the design package with
 * only the Bookmarks group (ADR-0026 decision 6 of rbe/orgme), and the
 * board on its own origin.
 */
export function App() {
  const [language, choose] = useOwnLanguage()
  const group = standaloneGroup(language)

  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  return (
    <Shell
      title={group.title}
      labels={SHELL_LABELS[language]}
      sidebar={() => (
        <Sidebar
          brand={group.title}
          groups={[group]}
          currentId="bookmarks-board"
          footer={
            <>
              <SignOutLink language={language} />
              <LanguageSwitch language={language} choose={choose} />
            </>
          }
        />
      )}
    >
      <SignedOutNotice language={language} />
      <BoardRoute apiBase="" language={language} />
    </Shell>
  )
}
