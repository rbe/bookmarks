// id: ADR-2026-12-30-7xt
import { toolListProblems } from '@rbe/orgme-contract'
import { describe, expect, it } from 'vitest'
import { responseProblem } from '../shared/validate.mjs'
import { assistantTools } from './assistant-tools.mjs'

const tool = (name) => assistantTools.find((item) => item.name === name)

describe('the tools for the assistant', () => {
  it('follow rule 17 of the contract and the schema of GET /tools', () => {
    expect(toolListProblems({ tools: assistantTools })).toEqual([])
    expect(responseProblem('/tools', 'GET', 200, { tools: assistantTools })).toBeNull()
  })

  it('say what the method does to the board, and reach no other host', () => {
    expect(assistantTools.map(({ name, method, kind, external }) => [name, method, kind, external])).toEqual([
      ['list_systems', 'GET', 'read', false],
      ['add_system', 'POST', 'write', false],
      ['change_system', 'PUT', 'write', false],
      ['delete_system', 'DELETE', 'delete', false],
    ])
  })

  it('hold the whole input without a reference into the contract', () => {
    expect(JSON.stringify(assistantTools)).not.toContain('$ref')
    expect(tool('list_systems').input.required).toEqual([])
    expect(tool('add_system').input.required).toEqual(['name'])
    expect(tool('change_system').input.required).toEqual(['id'])
    expect(tool('change_system').input.properties.links.items.required).toEqual(['href'])
  })
})
