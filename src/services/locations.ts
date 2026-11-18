import { tripApiUrl, type ApiResponse } from './api.ts'

export interface LocationSuggestion {
  geonameId: number
  city: string
  country: string
}

export const formatLocation = ({ city, country }: LocationSuggestion) => `${city}, ${country}`

export async function autocompleteLocations(userInput: string): Promise<LocationSuggestion[]> {
  const params = new URLSearchParams({ userInput })
  const response = await fetch(`${tripApiUrl}/locations/autocomplete?${params}`)

  if (!response.ok) {
    throw new Error(`Could not search locations (${response.status}).`)
  }

  const body = await response.json() as ApiResponse<LocationSuggestion[]>

  if (!body.success) throw new Error(body.message || 'Could not search locations.')

  return body.data
}
