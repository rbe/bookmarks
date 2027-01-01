// id: ADR-0006
import fs from 'node:fs'
import path from 'node:path'
import { expect, it } from 'vitest'

const root = path.resolve(import.meta.dirname, '..')
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8')

/** The file and each file of this project that it imports. */
function importsOf(file, found = new Set()) {
  if (found.has(file)) return found
  found.add(file)
  for (const [, target] of read(file).matchAll(/from '(\.[^']+\.mjs)'/g)) {
    importsOf(path.join(path.dirname(file), target), found)
  }
  return found
}

it('ships each server file that the command needs, in the package and in the image', () => {
  const needed = [...importsOf('server/bin/bookmarks.mjs')].filter((file) => file.startsWith('server/'))
  const { files } = JSON.parse(read('package.json'))
  expect(needed.filter((file) => !files.includes(file))).toEqual([])
  expect(needed.filter((file) => !read('Makefile').includes(`${file} `))).toEqual([])
})
