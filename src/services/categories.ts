import { tripApiUrl, type ApiResponse } from './api.ts'

export interface Category {
  id: number
  code: string
  name: string
  description: string
}

export async function getCategories(): Promise<Category[]> {
  const response = await fetch(`${tripApiUrl}/categories`)

  if (!response.ok) {
    throw new Error(`Could not load categories (${response.status}).`)
  }

  const body = await response.json() as ApiResponse<Category[]>
  if (!body.success) throw new Error(body.message || 'Could not load categories.')
  return body.data
}
