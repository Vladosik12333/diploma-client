import { differenceInCalendarDays, format, isSameYear, parseISO } from 'date-fns'

/** Formats an ISO date (yyyy-MM-dd) or timestamp with a date-fns pattern, in the user's local timezone. */
export const formatDate = (date: string, pattern = 'd MMM yyyy') => format(parseISO(date), pattern)

/** "9 Nov 2026, 18:42" in the user's local timezone. */
export const formatDateTime = (timestamp: string) => formatDate(timestamp, 'd MMM yyyy, HH:mm')

/** Calendar days from today until `date`, in the user's local timezone. Negative when in the past. */
export const daysUntil = (date: string) => differenceInCalendarDays(parseISO(date), new Date())

/** A trip is past only once its end date (and therefore its start date) is behind us. */
export const isPast = (endDate: string) => daysUntil(endDate) < 0

export function countdownLabel(startDate: string, endDate: string) {
  if (isPast(endDate)) return 'Past'
  const days = daysUntil(startDate)
  if (days <= 0) return 'Ongoing'
  if (days === 1) return 'Tomorrow'
  return `in ${days} days`
}

/** "14 May – 16 May 2027", or "28 Dec 2026 – 2 Jan 2027" across years. */
export function formatDateRange(startDate: string, endDate: string) {
  const start = parseISO(startDate)
  const end = parseISO(endDate)
  const startPattern = isSameYear(start, end) ? 'd MMM' : 'd MMM yyyy'
  return `${format(start, startPattern)} – ${format(end, 'd MMM yyyy')}`
}

/** "09:30" from a backend local time ("09:30:00"). */
export const formatTime = (time: string) => time.slice(0, 5)
