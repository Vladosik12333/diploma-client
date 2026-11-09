import { apiBaseUrl, type ApiResponse } from './api.ts'
import type { Category } from './categories.ts'

export const MAX_TRIP_CATEGORIES = 5

export const CURRENT_USER_ID = 1

export interface TripSummary {
  id: number
  title: string
  startDate: string
  city: string
  country: string
}

export interface TripDetails {
  id: number
  title: string
  startDate: string
  endDate: string
  budgetAmount: number
  currency: string
  location: {
    googlePlaceId: string
    city: string
    country: string
    latitude: number
    longitude: number
  }
  categories: Category[]
  createdAt: string
  updatedAt: string
}

/** One page of results; `page` is zero-based. */
export interface Page<T> {
  content: T[]
  page: number
  size: number
  totalElements: number
  totalPages: number
}

export interface TripsQuery {
  search?: string
  page?: number
  size?: number
}

export interface CreateTripRequest {
  userId: number
  title: string
  startDate: string
  endDate: string
  budgetAmount: number
  googlePlaceId: string
  categoryIds: number[]
}

export async function createTrip(trip: CreateTripRequest): Promise<void> {
  const response = await fetch(`${apiBaseUrl}/trips`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(trip),
  })

  if (!response.ok) {
    throw new Error(`Could not create trip (${response.status}). Please try again.`)
  }
}

export const TRIP_SEARCH_MAX_LENGTH = 100

export const TRIPS_PAGE_SIZE = 2

export async function getUserTrips(
  userId: number,
  { search = '', page = 0, size = TRIPS_PAGE_SIZE }: TripsQuery = {},
  signal?: AbortSignal,
): Promise<Page<TripSummary>> {
  const params = new URLSearchParams({ userId: String(userId), page: String(page), size: String(size) })
  if (search.trim()) params.set('search', search.trim())

  const response = await fetch(`${apiBaseUrl}/trips?${params}`, { signal })

  if (!response.ok) {
    throw new Error(`Could not load trips (${response.status}).`)
  }

  const body = await response.json() as ApiResponse<Page<TripSummary>>
  if (!body.success) throw new Error(body.message || 'Could not load trips.')
  return body.data
}

export async function getUserTrip(id: number, userId: number, signal?: AbortSignal): Promise<TripDetails | null> {
  const params = new URLSearchParams({ userId: String(userId) })
  const response = await fetch(`${apiBaseUrl}/trips/${id}?${params}`, { signal })

  if (response.status === 404) return null
  if (!response.ok) {
    throw new Error(`Could not load trip (${response.status}).`)
  }

  const body = await response.json() as ApiResponse<TripDetails>
  if (!body.success) throw new Error(body.message || 'Could not load trip.')
  return body.data
}
