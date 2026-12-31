import { inlined, spec } from '../shared/validate.mjs'

// The tools of the board for the assistant and /mcp of OrgMe (rule 17 of ADR-0001 of rbe/orgme-contract,
// docs/adr/ADR-2026-12-30-7xt.md). The input of a tool is what shared/openapi.json says about its route.
// No tool reaches a host outside the machine, so none is external.

const SYSTEMS = '/api/dashboard/systems'

/** Each tool: name, kind, operation, and what it does and answers. */
const TOOLS = [
  [
    'list_systems',
    'read',
    `GET ${SYSTEMS}`,
    'Lists the systems of the link board of the owner: applications and sites with their links, notes, and tags, under ' +
      'subjects. Every filter narrows the list. Empty fields are left out. When next is not null, there are more: ask ' +
      'again with it as offset.',
  ],
  [
    'add_system',
    'write',
    `POST ${SYSTEMS}`,
    'Adds a system to the board. Fill only what the user said, and never invent an address. Answers it with its id.',
  ],
  [
    'change_system',
    'write',
    `PUT ${SYSTEMS}/{id}`,
    'Changes the given fields of a system. Every other field stays. links and tags replace the stored list, so send each ' +
      'one that stays. An empty text clears a field.',
  ],
  [
    'delete_system',
    'delete',
    `DELETE ${SYSTEMS}/{id}`,
    'Deletes a system with its links and the text that the owner wrote below it.',
  ],
]

function parameterSchema({ schema, description }) {
  return { ...schema, ...(description && { description }) }
}

/** The arguments of an operation: its parameters and the fields of its body. */
function inputOf({ parameters = [], requestBody }) {
  const body = requestBody ? inlined(requestBody.content['application/json'].schema) : {}
  return {
    type: 'object',
    properties: {
      ...Object.fromEntries(parameters.map((parameter) => [parameter.name, parameterSchema(parameter)])),
      ...body.properties,
    },
    required: [...parameters.filter((p) => p.required).map((p) => p.name), ...(body.required ?? [])],
  }
}

function toolOf([name, kind, operation, description]) {
  const [method, path] = operation.split(' ')
  const input = inputOf(spec.paths[path][method.toLowerCase()])
  return { name, description, input, method, path, kind, external: false }
}

/** The list of `GET /tools`. */
export const assistantTools = TOOLS.map(toolOf)
