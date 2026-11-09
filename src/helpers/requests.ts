import { onBeforeUnmount } from 'vue'

/**
 * Keeps only the latest request alive: each `next()` aborts the previous one, and the last one is aborted on unmount.
 * Check `signal.aborted` after awaiting to skip updating state for a request that was replaced.
 */
export function useLatestRequest() {
  let controller: AbortController | undefined

  onBeforeUnmount(() => controller?.abort())

  return {
    next(): AbortSignal {
      controller?.abort()
      controller = new AbortController()
      return controller.signal
    },
  }
}
