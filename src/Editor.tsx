import { DoneButtons, leaveWhenStored, SaveState, useAutosave } from '@rbe/orgme-ui'
import { useEffect, useId, useRef, useState } from 'react'
import { NotStored } from './boardFile'
import type { BoardChange } from './changes'
import { differences } from './differences'
import type { Messages } from './i18n'
import { draftOf, toForm, type FormState } from './systemForm'
import { useStoredSystem, type EditConflict } from './systemStore'
import type { System } from './types'

/** Says what happened to the system outside this window, and what that version holds. */
function ConflictNotice({ draft, other, t }: { draft: System; other: System | null; t: Messages }) {
  if (!other) {
    return (
      <p className="conflict" role="alert">
        {t.editDeleted}
      </p>
    )
  }
  return (
    <div className="conflict" role="alert">
      <p>{t.editConflict}</p>
      <h3>{t.otherVersion}</h3>
      <dl>
        {differences(draft, other, t).map((field) => (
          <div key={field.label}>
            <dt>{field.label}</dt>
            <dd>{field.other}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

export function Editor({
  initial,
  seen,
  conflict: openedWith,
  systems,
  t,
  store,
  onCreate,
  onDelete,
  onClose,
}: {
  initial: System
  /** The system as the owner last saw it, or null for a new one. */
  seen: System | null
  /** Set when `initial` could not be saved and no dialog was open any more. */
  conflict?: EditConflict
  systems: System[]
  t: Messages
  store: (change: BoardChange, isOpen: () => boolean) => Promise<void>
  onCreate: (system: System) => void
  onDelete: (seen: System) => void
  onClose: (hadConflict: boolean) => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const formId = useId()
  const [form, setForm] = useState<FormState>(() => toForm(initial))
  const [attempted, setAttempted] = useState(false)
  const [confirming, setConfirming] = useState(false)
  // Counts the choices for the own version, so that the draft goes out also when it did not change since.
  const [round, setRound] = useState(0)
  const gone = useRef(false)
  const stored = useStoredSystem({ seen, initial, conflict: openedWith, store })
  const { conflict } = stored
  // A system that is gone from the file is a new one again.
  const creating = seen === null || conflict?.other === null
  const { draft, error } = draftOf(form, initial)
  const value = creating || conflict || !draft ? null : { draft, round }
  const save = useAutosave(value, stored.write, { typed: form })
  const { flush } = save
  // After the choice, the last error is still the conflict until the own version is stored.
  const chosen = !conflict && save.error instanceof NotStored && save.error.conflict !== null

  useEffect(() => {
    // The own version goes out at once, and not after the quiet time.
    if (round > 0) void flush()
  }, [round, flush])

  function close() {
    // The first call wins. A second one would close the dialog that waits behind this one.
    if (gone.current) return
    gone.current = true
    onClose(stored.hadConflict())
  }

  /** Escape and a click beside the dialog. In a conflict, only a button decides. */
  function dismiss() {
    if (creating && !conflict) close()
    else if (!conflict) void leaveWhenStored(save, close)
  }

  function submit() {
    if (!creating) {
      if (!conflict) void leaveWhenStored(save, close)
      return
    }
    setAttempted(true)
    if (draft) onCreate({ ...draft, id: '', text: stored.shown.text })
  }

  function useMine() {
    stored.resolveConflict()
    setRound((current) => current + 1)
    dialogRef.current?.querySelector('input')?.focus()
  }

  async function remove() {
    // A change on its way goes first, so that the deletion does not count it as one of another window.
    if (!conflict && !(await save.flush())) {
      // The write found a change of another window. The owner reads it before a deletion.
      if (stored.isBlocked()) return setConfirming(false)
      save.discard()
    }
    gone.current = true
    onDelete(stored.seen())
  }

  function invalidText() {
    if (conflict) return t.choose
    return error ? t[error] : undefined
  }

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (!dialog.open) dialog.showModal()
    dialog.querySelector('input')?.focus()
    return () => {
      if (dialog.open) dialog.close()
    }
  }, [])

  const subjects = [...new Set(systems.map((system) => system.subject).filter(Boolean))]
  const tasks = [...new Set(systems.map((system) => system.task).filter(Boolean))]

  return (
    <dialog
      ref={dialogRef}
      className="ui-modal"
      aria-labelledby={`${formId}-title`}
      onCancel={(event) => {
        event.preventDefault()
        dismiss()
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) dismiss()
      }}
    >
      <form
        onBlur={save.onBlur}
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <header className="dialog-head">
          <h2 id={`${formId}-title`}>{creating ? t.add : stored.shown.name}</h2>
          {initial.id ? <code>{initial.id}</code> : null}
        </header>
        <div className="dialog-body">
          {conflict ? <ConflictNotice draft={draft ?? initial} other={conflict.other} t={t} /> : null}
          <label className="field">
            {t.name}
            <input
              value={form.name}
              autoComplete="off"
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
          </label>
          <div className="split">
            <label className="field">
              {t.subject}
              <input
                value={form.subject}
                list={`${formId}-subjects`}
                autoComplete="off"
                onChange={(event) => setForm({ ...form, subject: event.target.value })}
              />
              <datalist id={`${formId}-subjects`}>
                {subjects.map((subject) => (
                  <option key={subject} value={subject} />
                ))}
              </datalist>
            </label>
            <label className="field">
              {t.task}
              <input
                value={form.task}
                list={`${formId}-tasks`}
                autoComplete="off"
                onChange={(event) => setForm({ ...form, task: event.target.value })}
              />
              <datalist id={`${formId}-tasks`}>
                {tasks.map((task) => (
                  <option key={task} value={task} />
                ))}
              </datalist>
            </label>
          </div>
          <label className="field">
            {t.summary}
            <input
              value={form.summary}
              autoComplete="off"
              onChange={(event) => setForm({ ...form, summary: event.target.value })}
            />
          </label>
          <label className="field">
            {t.note}
            <input
              value={form.note}
              autoComplete="off"
              onChange={(event) => setForm({ ...form, note: event.target.value })}
            />
          </label>
          <label className="field">
            {t.tags}
            <input
              value={form.tags}
              autoComplete="off"
              placeholder={t.tagsExample}
              onChange={(event) => setForm({ ...form, tags: event.target.value })}
            />
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={form.pinned}
              onChange={(event) => setForm({ ...form, pinned: event.target.checked })}
            />
            {t.pinnedLabel}
          </label>

          <div className="block-head">
            <h3>{t.fields}</h3>
            <button
              type="button"
              className="ui-btn ui-btn--secondary ui-btn--sm"
              onClick={() => setForm({ ...form, fields: [...form.fields, { key: '', value: '' }] })}
            >
              {t.addField}
            </button>
          </div>
          <p className="hint">{t.fieldHint}</p>
          {form.fields.map((field, index) => (
            <div className="triple" key={index}>
              <input
                aria-label={t.fields}
                value={field.key}
                placeholder={t.fieldExample}
                autoComplete="off"
                onChange={(event) => {
                  const fields = form.fields.slice()
                  fields[index] = { ...field, key: event.target.value }
                  setForm({ ...form, fields })
                }}
              />
              <input
                aria-label={t.summary}
                value={field.value}
                autoComplete="off"
                onChange={(event) => {
                  const fields = form.fields.slice()
                  fields[index] = { ...field, value: event.target.value }
                  setForm({ ...form, fields })
                }}
              />
              <button
                type="button"
                className="ui-btn ui-btn--secondary ui-btn--sm"
                onClick={() => setForm({ ...form, fields: form.fields.filter((_, item) => item !== index) })}
              >
                {t.remove}
              </button>
            </div>
          ))}

          <div className="block-head">
            <h3>{t.links}</h3>
            <button
              type="button"
              className="ui-btn ui-btn--secondary ui-btn--sm"
              onClick={() => setForm({ ...form, links: [...form.links, { label: '', href: '', role: '' }] })}
            >
              {t.addLink}
            </button>
          </div>
          {form.links.map((link, index) => (
            <div className="triple links-edit" key={index}>
              <input
                aria-label={t.label}
                value={link.label}
                placeholder={t.label}
                autoComplete="off"
                onChange={(event) => {
                  const links = form.links.slice()
                  links[index] = { ...link, label: event.target.value }
                  setForm({ ...form, links })
                }}
              />
              <input
                aria-label={t.url}
                value={link.href}
                placeholder={t.urlExample}
                autoComplete="off"
                onChange={(event) => {
                  const links = form.links.slice()
                  links[index] = { ...link, href: event.target.value }
                  setForm({ ...form, links })
                }}
              />
              <input
                aria-label={t.role}
                value={link.role}
                placeholder={t.role}
                list={`${formId}-roles`}
                autoComplete="off"
                onChange={(event) => {
                  const links = form.links.slice()
                  links[index] = { ...link, role: event.target.value }
                  setForm({ ...form, links })
                }}
              />
              <button
                type="button"
                className="ui-btn ui-btn--secondary ui-btn--sm"
                onClick={() => setForm({ ...form, links: form.links.filter((_, item) => item !== index) })}
              >
                {t.remove}
              </button>
            </div>
          ))}
          <datalist id={`${formId}-roles`}>
            {['console', 'status', 'docs', 'admin', 'mail'].map((role) => (
              <option key={role} value={role} />
            ))}
          </datalist>
          {stored.shown.text ? (
            <section className="other-text">
              <h3 id={`${formId}-other`}>{t.otherText}</h3>
              <p className="hint">{creating ? t.otherTextAgain : t.otherTextHint}</p>
              <pre className="ui-source" tabIndex={0} role="region" aria-labelledby={`${formId}-other`}>
                {stored.shown.text}
              </pre>
            </section>
          ) : null}
          {creating && attempted && error ? <p className="error">{t[error]}</p> : null}
          {creating ? null : (
            <SaveState
              save={chosen ? { ...save, phase: 'saving', stuck: false } : save}
              labels={t.saveLabels}
              invalid={invalidText()}
              problemText={() => t.notStored}
            />
          )}
        </div>
        <footer className="ui-modal-actions">
          {seen === null || conflict?.other === null ? null : (
            <button
              type="button"
              className="ui-btn ui-btn--secondary danger"
              onClick={() => {
                if (!confirming) {
                  setConfirming(true)
                  return
                }
                void remove()
              }}
            >
              {confirming ? t.confirmDelete : t.delete}
            </button>
          )}
          {creating || conflict ? (
            <>
              <button type="button" className="ui-btn ui-btn--secondary" onClick={close}>
                {t.cancel}
              </button>
              {creating ? (
                <button type="submit" className="ui-btn ui-btn--primary">
                  {t.create}
                </button>
              ) : (
                <button type="button" className="ui-btn ui-btn--primary" onClick={useMine}>
                  {t.useMine}
                </button>
              )}
            </>
          ) : (
            <DoneButtons save={save} labels={t.saveLabels} onDone={close} submit />
          )}
        </footer>
      </form>
    </dialog>
  )
}
