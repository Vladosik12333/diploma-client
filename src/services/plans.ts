import { planApiUrl, type ApiResponse } from './api.ts'

export type GenerationStatus = 'PENDING' | 'GENERATING' | 'OPTIMIZING' | 'REVIEWING' | 'DONE' | 'FAILED'

export type LlmProvider = 'OPENAI' | 'ANTHROPIC'

export type PlanVariantType = 'INITIAL' | 'OPTIMIZED'

export type PlanItemIssue = 'NOT_FOUND' | 'CLOSED_AT_VISIT_TIME' | 'OVER_CAPACITY'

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
  dayDate: string
  position: number
  name: string
  googlePlaceId: string | null
  category: string | null
  estimatedDurationMin: number | null
  latitude: number | null
  longitude: number | null
  address: string | null
  startTime: string | null
  endTime: string | null
  estimatedCost: number | null
  openTime: string | null
  closeTime: string | null
  issue: PlanItemIssue | null
}

export interface PlanReview {
  provider: LlmProvider
  model: string
  preferenceFit: number
  variety: number
  pacing: number
  coherence: number
  budgetFit: number
  overallScore: number
  summary: string
}

export interface PlanVariant {
  id: number
  type: PlanVariantType
  items: PlanItem[]
  review: PlanReview | null
}

export interface PlanDetails extends PlanSummary {
  initial: PlanVariant | null
  optimized: PlanVariant | null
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
  provider: LlmProvider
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
