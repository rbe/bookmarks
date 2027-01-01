import { SAVE_LABELS } from '@rbe/orgme-ui'
import type { Language } from './language'

const number = (value: number, locale: string) => value.toLocaleString(locale)

const de = {
  title: 'Bookmarks',
  subtitle: 'Lokale Übersicht',
  search: 'Systeme, Tags, URLs suchen',
  view: 'Ansicht',
  cards: 'Karten',
  list: 'Liste',
  collapse: 'Einklappbar',
  groupBy: 'Gruppieren nach',
  subject: 'Bereich',
  task: 'Aufgabe',
  tag: 'Tag',
  add: 'System hinzufügen',
  importBookmarks: 'Lesezeichen importieren',
  sample: 'Beispiel laden',
  reload: 'Datei neu laden',
  loadAgain: 'Neu laden',
  saved: 'Gespeichert',
  saving: 'Speichert …',
  saveFailed:
    'Die lokale Datei ließ sich nicht speichern. Die nächste Änderung speichert auch diese. „Datei neu laden“ verwirft sie.',
  savedMerged: 'Gespeichert. Das Board wurde außerhalb dieses Fensters geändert. Es zeigt jetzt auch diese Änderungen.',
  importedMerged: (added: number, skipped: number) =>
    `${number(added, 'de-DE')} importiert. ${number(skipped, 'de-DE')} übersprungen, weil schon auf dem Board. Das Board wurde außerhalb dieses Fensters geändert. Es zeigt jetzt auch diese Änderungen.`,
  notDeleted: (name: string) =>
    `„${name}“ wurde außerhalb dieses Fensters geändert und deshalb nicht gelöscht. Lies das System und lösche es erneut, wenn du das noch willst.`,
  notReplaced:
    'Das Board wurde außerhalb dieses Fensters geändert, deshalb hat das Beispiel es nicht ersetzt. Lies das Board und lade das Beispiel erneut, wenn du das noch willst.',
  editConflict:
    'Dieses System wurde außerhalb dieses Fensters geändert, während du es bearbeitet hast. Das Formular enthält deine Fassung. Noch ist nichts ersetzt. „Meine Fassung übernehmen“ ersetzt die andere Fassung. „Abbrechen“ behält die andere Fassung.',
  editDeleted:
    'Dieses System wurde außerhalb dieses Fensters gelöscht, während du es bearbeitet hast. Das Formular enthält deine Fassung. „Anlegen“ fügt es wieder hinzu. „Abbrechen“ lässt es gelöscht.',
  otherVersion: 'Die andere Fassung',
  outdatedServer: 'Der Bookmarks-Server ist älter als diese Seite. Aktualisiere ihn und starte ihn neu.',
  loadFailed:
    'Die lokale Datei ließ sich nicht lesen. Starte die App mit make dev oder make run, damit sie lokal schreiben kann.',
  pinned: 'Angeheftet',
  edit: 'Bearbeiten',
  create: 'Anlegen',
  useMine: 'Meine Fassung übernehmen',
  notStored: 'Nicht gespeichert. Die lokale Datei ließ sich nicht speichern.',
  choose: 'Noch nicht gespeichert. Wähle zuerst eine Fassung.',
  saveLabels: SAVE_LABELS.de,
  cancel: 'Abbrechen',
  delete: 'Löschen',
  confirmDelete: 'System löschen',
  name: 'Name',
  summary: 'Zusammenfassung',
  note: 'Notiz',
  tags: 'Tags',
  links: 'Links',
  label: 'Bezeichnung',
  url: 'URL',
  role: 'Rolle',
  addLink: 'Link hinzufügen',
  addField: 'Feld hinzufügen',
  fields: 'Zusätzliche Felder',
  fieldHint:
    'Zusätzliche Felder sind ein weiterer Weg zum Gruppieren. env, customer, site – jeder Name, den du dir ausdenkst.',
  otherText: 'Anderer Text in der Datei',
  otherTextHint: 'Die Seite behält diesen Text. Ändere ihn in der Datei. „Löschen“ entfernt ihn auch.',
  otherTextAgain: '„Anlegen“ schreibt diesen Text wieder in die Datei.',
  pinnedLabel: 'Oben anheften',
  noLinks: 'Keine Links',
  emptyTitle: 'Ein Board für die Systeme, die du wirklich nutzt',
  emptyBody:
    'Füge ein System hinzu, importiere einen Export als bookmarks.html oder lade das Beispiel. Die Links liegen in einer lokalen Markdown-Datei und werden nicht in Git eingetragen.',
  noMatches: 'Zu dieser Suche passt nichts.',
  imported: (added: number, skipped: number) =>
    `${number(added, 'de-DE')} importiert. ${number(skipped, 'de-DE')} übersprungen, weil schon auf dem Board.`,
  nothingImported: 'In dieser Datei wurden keine http(s)-Lesezeichen gefunden.',
  replaceSample: 'Alle Systeme des lokalen Boards durch das Beispiel ersetzen?',
  file: 'Lokale Datei',
  gitignored: 'Git ignoriert diese Datei. Nur das Programm liegt im Repository.',
  handEdit: 'Du kannst die Markdown-Datei von Hand ändern. Lade sie neu, um die Änderungen zu sehen.',
  format: 'Markdown-Format',
  formatExample: `# Bereich

## Name des Systems
id: system-name
summary: Wofür es da ist
note: Freiwillige private Notiz
task: Freiwillige Aufgabe
tags: eins, zwei
env: prod

- [Konsole](https://example.com) role=console`,
  up: 'Nach oben',
  down: 'Nach unten',
  yes: 'Ja',
  no: 'Nein',
  noTask: 'Keine Aufgabe',
  untagged: 'Ohne Tag',
  unset: 'Nicht gesetzt',
  required: 'Ein Name ist nötig.',
  badUrl: 'Nimm eine http- oder https-URL ohne Passwort darin.',
  badField: 'Feldnamen beginnen mit einem Buchstaben und bestehen aus Buchstaben, Zahlen, _ oder -.',
  reservedField: 'Dieser Feldname ist reserviert.',
  duplicateField: 'Jeder Feldname darf nur einmal vorkommen.',
  remove: 'Entfernen',
  count: (n: number) => (n === 1 ? '1 System' : `${number(n, 'de-DE')} Systeme`),
  noteOnCard: 'Notiz',
  close: 'Schließen',
  tagsExample: 'ci, mail',
  fieldExample: 'env',
  urlExample: 'https://',
}

export type Messages = typeof de

const en: Messages = {
  title: 'Bookmarks',
  subtitle: 'Local overview',
  search: 'Search systems, tags, URLs',
  view: 'View',
  cards: 'Cards',
  list: 'List',
  collapse: 'Collapse',
  groupBy: 'Group by',
  subject: 'Subject',
  task: 'Task',
  tag: 'Tag',
  add: 'Add system',
  importBookmarks: 'Import bookmarks',
  sample: 'Load sample',
  reload: 'Reload file',
  loadAgain: 'Load again',
  saved: 'Saved',
  saving: 'Saving…',
  saveFailed: 'Could not save the local file. The next change saves this one too. Reload file drops it.',
  savedMerged: 'Saved. The board was changed outside this window. It now shows those changes too.',
  importedMerged: (added: number, skipped: number) =>
    `Imported ${number(added, 'en-GB')}. Skipped ${number(skipped, 'en-GB')} already on the board. The board was changed outside this window. It now shows those changes too.`,
  notDeleted: (name: string) =>
    `“${name}” was changed outside this window, so it was not deleted. Read it, and delete it again if you still want to.`,
  notReplaced:
    'The board was changed outside this window, so the sample did not replace it. Read the board, and load the sample again if you still want to.',
  editConflict:
    'This system was changed outside this window while you edited it. The form holds your version. Nothing is replaced yet. “Use my version” replaces the other version. Cancel keeps the other version.',
  editDeleted:
    'This system was deleted outside this window while you edited it. The form holds your version. Add puts it back. Cancel leaves it deleted.',
  otherVersion: 'The other version',
  outdatedServer: 'The Bookmarks server is older than this page. Update it and start it again.',
  loadFailed: 'Could not read the local file. Start the app with make dev or make run so it can write locally.',
  pinned: 'Pinned',
  edit: 'Edit',
  create: 'Add',
  useMine: 'Use my version',
  notStored: 'Not saved. Could not save the local file.',
  choose: 'Not saved yet. Choose a version first.',
  saveLabels: SAVE_LABELS.en,
  cancel: 'Cancel',
  delete: 'Delete',
  confirmDelete: 'Delete system',
  name: 'Name',
  summary: 'Summary',
  note: 'Note',
  tags: 'Tags',
  links: 'Links',
  label: 'Label',
  url: 'URL',
  role: 'Role',
  addLink: 'Add link',
  addField: 'Add field',
  fields: 'Extra fields',
  fieldHint: 'Extra fields are another way to group. env, customer, site — any name you invent.',
  otherText: 'Other text in the file',
  otherTextHint: 'The page keeps this text. Change it in the file. Delete also removes it.',
  otherTextAgain: 'Add writes this text into the file again.',
  pinnedLabel: 'Pin to the top',
  noLinks: 'No links',
  emptyTitle: 'A board for the systems you actually use',
  emptyBody:
    'Add a system, import a bookmarks.html export, or load the sample. Links live in a local Markdown file and are not committed to git.',
  noMatches: 'Nothing matches this search.',
  imported: (added: number, skipped: number) =>
    `Imported ${number(added, 'en-GB')}. Skipped ${number(skipped, 'en-GB')} already on the board.`,
  nothingImported: 'No http(s) bookmarks found in that file.',
  replaceSample: 'Replace all systems of the local board with the sample?',
  file: 'Local file',
  gitignored: 'Git ignores this file. Only the program is in the repository.',
  handEdit: 'You can edit the Markdown by hand. Reload to pick up those edits.',
  format: 'Markdown format',
  formatExample: `# Subject

## System name
id: system-name
summary: What this is for
note: Optional private note
task: Optional task
tags: one, two
env: prod

- [Console](https://example.com) role=console`,
  up: 'Move up',
  down: 'Move down',
  yes: 'Yes',
  no: 'No',
  noTask: 'No task',
  untagged: 'Untagged',
  unset: 'Unset',
  required: 'A name is required.',
  badUrl: 'Use an http or https URL, without a password in it.',
  badField: 'Field names start with a letter and use letters, numbers, _ or -.',
  reservedField: 'That field name is reserved.',
  duplicateField: 'Field names have to be unique.',
  remove: 'Remove',
  count: (n: number) => (n === 1 ? '1 system' : `${number(n, 'en-GB')} systems`),
  noteOnCard: 'Note',
  close: 'Close',
  tagsExample: 'ci, mail',
  fieldExample: 'env',
  urlExample: 'https://',
}

export const MESSAGES: Record<Language, Messages> = { de, en }
