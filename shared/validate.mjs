import spec from './openapi.json' with { type: 'json' }

const BOARD = '/api/dashboard'

export class ResponseContractError extends Error {
  constructor(problem) {
    super(`Response does not match the OpenAPI spec: ${problem}`)
    this.name = 'ResponseContractError'
  }
}

function resolve(schema) {
  if (!schema.$ref) return schema
  const prefix = '#/components/schemas/'
  if (!schema.$ref.startsWith(prefix)) throw new Error(`Unsupported $ref: ${schema.$ref}`)
  const resolved = spec.components.schemas[schema.$ref.slice(prefix.length)]
  if (!resolved) throw new Error(`Missing schema: ${schema.$ref}`)
  return resolved
}

/** The schema with each `$ref` replaced, for a reader that has no other part of the contract. */
export function inlined(schema) {
  if (Array.isArray(schema)) return schema.map(inlined)
  if (schema === null || typeof schema !== 'object') return schema
  if (schema.$ref) return inlined(resolve(schema))
  return Object.fromEntries(Object.entries(schema).map(([key, value]) => [key, inlined(value)]))
}

function same(left, right) {
  return left === right
}

function checkItems(schema, values, at) {
  for (const [index, value] of values.entries()) {
    const problem = check(schema, value, `${at}[${index}]`)
    if (problem) return problem
  }
  return null
}

/** The properties of `value` that the schema does not name: refused, or each one checked. */
function checkOtherProperties({ properties = {}, additionalProperties }, value, at) {
  const others = Object.keys(value).filter((key) => !Object.hasOwn(properties, key))
  if (additionalProperties === false && others.length > 0) return `${at} has unexpected ${others[0]}`
  if (typeof additionalProperties !== 'object') return null
  for (const key of others) {
    const problem = check(additionalProperties, value[key], `${at}.${key}`)
    if (problem) return problem
  }
  return null
}

function check(schema, value, at) {
  const node = resolve(schema)
  if (value === null && node.nullable) return null
  if (node.enum && !node.enum.some((item) => same(item, value))) {
    return `${at} is not an allowed value`
  }
  if (node.type === 'object') {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) return `${at} must be an object`
    for (const key of node.required || []) {
      if (value[key] === undefined) return `${at} is missing ${key}`
    }
    const properties = node.properties || {}
    for (const [key, property] of Object.entries(properties)) {
      if (value[key] !== undefined) {
        const problem = check(property, value[key], `${at}.${key}`)
        if (problem) return problem
      }
    }
    return checkOtherProperties(node, value, at)
  }
  if (node.type === 'array') {
    return Array.isArray(value) ? checkItems(node.items, value, at) : `${at} must be a list`
  }
  if (node.type === 'integer') {
    return Number.isInteger(value) ? null : `${at} must be a whole number`
  }
  if (node.type === 'string') {
    if (typeof value !== 'string') return `${at} must be a string`
    if (node.minLength != null && value.length < node.minLength) return `${at} is empty`
    if (node.maxLength != null && value.length > node.maxLength) return `${at} is too long`
    return null
  }
  if (node.type === 'boolean') {
    if (typeof value !== 'boolean') return `${at} must be a boolean`
    return null
  }
  return `${at} has an unsupported schema`
}

function operationOf(route, method) {
  return spec.paths[route]?.[String(method).toLowerCase()]
}

/** What is wrong with the body of a request to a route of the contract, or null. */
export function requestProblem(route, method, body) {
  const operation = operationOf(route, method)
  if (!operation) return `${method} is not an operation`
  const schema = operation.requestBody?.content?.['application/json']?.schema
  if (!schema) return body == null ? null : `${method} does not take a body`
  return check(schema, body, 'request')
}

/** What is wrong with the body of an answer of a route of the contract, or null. */
export function responseProblem(route, method, status, body) {
  if (status === 405) return check(spec.components.schemas.MethodNotAllowed, body, 'response')
  const operation = operationOf(route, method)
  if (!operation) return `${method} is not an operation`
  const schema = operation.responses[String(status)]?.content?.['application/json']?.schema
  if (!schema) return `${method} ${status} is not in the spec`
  return check(schema, body, 'response')
}

export function validateRequest(method, body) {
  return requestProblem(BOARD, method, body)
}

export function validateResponse(method, status, body) {
  return responseProblem(BOARD, method, status, body)
}

export function assertResponse(method, status, body) {
  const problem = validateResponse(method, status, body)
  if (problem) throw new ResponseContractError(problem)
}

export { spec }
