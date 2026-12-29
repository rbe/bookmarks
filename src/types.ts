export type Link = {
  label: string
  href: string
  role: string
}

export type System = {
  id: string
  name: string
  subject: string
  summary: string
  note: string
  task: string
  tags: string[]
  pinned: boolean
  fields: Record<string, string>
  links: Link[]
  /** The lines of the system that the page does not know, as the owner wrote them in the file. */
  text: string
}

/** A subject heading of the file, with the text below it that belongs to no system. */
export type SubjectHeading = {
  name: string
  text: string
  /** The file has no system below this heading. */
  unused: boolean
}

/** All that the board file holds. */
export type Board = {
  /** The text above the first heading. */
  header: string
  subjects: SubjectHeading[]
  systems: System[]
}

export type View = 'cards' | 'list' | 'collapse'
