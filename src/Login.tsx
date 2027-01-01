import { useEffect, useState } from 'react'
import { SIGNED_OUT_EVENT } from './api'
import type { Language } from './language'

const TEXTS = {
  de: {
    signOut: 'Abmelden',
    ended: 'Deine Anmeldung ist beendet. Nicht gespeicherte Änderungen bleiben in diesem Fenster.',
    signIn: 'In einem neuen Tab anmelden',
    after: 'Danach speichert die nächste Änderung alles.',
  },
  en: {
    signOut: 'Sign out',
    ended: 'Your sign-in ended. Changes that are not saved stay in this window.',
    signIn: 'Sign in in a new tab',
    after: 'After that, the next change saves everything.',
  },
}

/** The address of the login service. The server writes it into the page when it uses one. */
function loginService(): string | null {
  return document.querySelector<HTMLMetaElement>('meta[name="login-service"]')?.content ?? null
}

/** The link to the page where the owner signs out of this browser or of all browsers. */
export function SignOutLink({ language }: { language: Language }) {
  const address = loginService()
  return address ? <a href={address}>{TEXTS[language].signOut}</a> : null
}

/** Says that the sign-in ended while the board is open, so that no change gets lost. */
export function SignedOutNotice({ language }: { language: Language }) {
  const [signedOut, setSignedOut] = useState(false)
  useEffect(() => {
    const show = () => setSignedOut(true)
    window.addEventListener(SIGNED_OUT_EVENT, show)
    return () => window.removeEventListener(SIGNED_OUT_EVENT, show)
  }, [])
  if (!signedOut || !loginService()) return null
  const t = TEXTS[language]
  return (
    <p role="alert">
      {t.ended}{' '}
      <a href="/login" target="_blank" rel="noopener" onClick={() => setSignedOut(false)}>
        {t.signIn}
      </a>
      {'. '}
      {t.after}
    </p>
  )
}
