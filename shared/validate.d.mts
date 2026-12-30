export class ResponseContractError extends Error {}

export function validateRequest(method: string, body: unknown): string | null

export function validateResponse(method: string, status: number, body: unknown): string | null

export function assertResponse(method: string, status: number, body: unknown): void

export function requestProblem(route: string, method: string, body: unknown): string | null

export function responseProblem(route: string, method: string, status: number, body: unknown): string | null

export function inlined(schema: unknown): unknown

export const spec: { paths: Record<string, unknown>; components: { schemas: Record<string, unknown> } }
