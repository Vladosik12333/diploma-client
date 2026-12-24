import { planApiUrl, type ApiResponse } from './api.ts'

export type GenerationStatus = 'PENDING' | 'GENERATING' | 'OPTIMIZING' | 'REVIEWING' | 'DONE' | 'FAILED'

export type LlmProvider = 'OPENAI'

export type PlanVariantType = 'INITIAL' | 'OPTIMIZED'

export type PlanFailureReason =
  | 'LLM_CALL_FAILED'
  | 'LLM_INVALID_RESPONSE'
  | 'PLACES_UNAVAILABLE'
  | 'INTERRUPTED'
  | 'INTERNAL'

/** `LLM` = suggested by the LLM; `SEARCH` = substitute found by the optimizer. */
export type PlanPlaceSource = 'LLM' | 'SEARCH'

export type PlanItemIssueType =
  | 'NOT_FOUND'
  | 'PERMANENTLY_CLOSED'
  | 'DUPLICATE'
  | 'CLOSED_AT_VISIT_TIME'
  | 'NOT_ENOUGH_TRAVEL_TIME'

/** `RETIMED` and `REPLACED` are on OPTIMIZED items; `DROPPED` is on the INITIAL item that has no slot left. */
export type PlanItemChangeType = 'RETIMED' | 'REPLACED' | 'DROPPED'

export interface PlanSummary {
  id: number
  tripId: number
  status: GenerationStatus
  provider: LlmProvider
  model: string
  createdAt: string
}

export interface PlanItem {
  id: number
  placeId: number
  dayDate: string
  name: string
  googlePlaceId: string | null
  importance: number | null
  source: PlanPlaceSource
  startTime: string | null
  endTime: string | null
  durationMinutes: number | null
  travelMinutes: number | null
  freeMinutes: number | null
  issues: PlanItemIssueType[]
  change: PlanItemChangeType | null
}

/** Scores are 1–5. */
export interface PlanReview {
  provider: LlmProvider
  model: string
  preferenceFit: number
  variety: number
  pacing: number
  coherence: number
  overall: number
}

export interface PlanVariant {
  id: number
  type: PlanVariantType
  items: PlanItem[]
  review: PlanReview | null
}

/**
 * `failedStatus` is the step a FAILED plan was at, `failureReason` why (both null for plans that failed before they
 * were recorded). `finishedAt` and `generationSeconds` are set once the plan is DONE or FAILED.
 */
export interface PlanDetails extends PlanSummary {
  failedStatus: GenerationStatus | null
  failureReason: PlanFailureReason | null
  initial: PlanVariant | null
  optimized: PlanVariant | null
  finishedAt: string | null
  generationSeconds: number | null
}

export async function getTripPlans(tripId: number, userId: number, signal?: AbortSignal): Promise<PlanSummary[]> {
  const params = new URLSearchParams({ tripId: String(tripId), userId: String(userId) })
  const response = await fetch(`${planApiUrl}/plans?${params}`, { signal })

  if (!response.ok) {
    throw new Error(`Could not load plans (${response.status}).`)
  }

  const body = await response.json() as ApiResponse<PlanSummary[]>
  if (!body.success) throw new Error(body.message || 'Could not load plans.')
  return body.data
}

export async function getPlan(id: number, userId: number, signal?: AbortSignal): Promise<PlanDetails> {
  const params = new URLSearchParams({ userId: String(userId) })
  const response = await fetch(`${planApiUrl}/plans/${id}?${params}`, { signal })

  if (!response.ok) {
    throw new Error(`Could not load plan (${response.status}).`)
  }

  const body = await response.json() as ApiResponse<PlanDetails>
  if (!body.success) throw new Error(body.message || 'Could not load plan.')
  return body.data
}

export interface GeneratePlanRequest {
  tripId: number
}

export const isFinalStatus = (status: GenerationStatus) => status === 'DONE' || status === 'FAILED'

export async function generatePlan(userId: number, request: GeneratePlanRequest): Promise<PlanSummary> {
  const params = new URLSearchParams({ userId: String(userId) })
  const response = await fetch(`${planApiUrl}/plans?${params}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  })

  if (response.status === 409) {
    throw new Error('A plan is already being generated for this trip.')
  }
  if (!response.ok) {
    throw new Error(`Could not start plan generation (${response.status}). Please try again.`)
  }

  const body = await response.json() as ApiResponse<PlanSummary>
  if (!body.success) throw new Error(body.message || 'Could not start plan generation.')
  return body.data
}
