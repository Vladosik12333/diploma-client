import { apiBaseUrl, type ApiResponse } from './api.ts'

export interface LocationSuggestion {
  location: string
  googlePlaceId: string
}

export async function autocompleteLocations(userInput: string): Promise<LocationSuggestion[]> {
  const params = new URLSearchParams({ userInput })
  const response = await fetch(`${apiBaseUrl}/locations/autocomplete?${params}`)

  if (!response.ok) {
    throw new Error(`Could not search locations (${response.status}).`)
  }

  const body = await response.json() as ApiResponse<LocationSuggestion[]>

  if (!body.success) throw new Error(body.message || 'Could not search locations.')

  return body.data
}
