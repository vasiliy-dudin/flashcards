const BASE_DELAY_MS = 2000
const MAX_JITTER_MS = 250

export interface RetryOptions {
  maxAttempts: number
  isRetryable: (error: unknown) => boolean
  /** No retry starts later than this after the first attempt started */
  latestRetryStartMs?: number
}

function backoffDelay(attempt: number): number {
  const exponential = BASE_DELAY_MS * 2 ** (attempt - 1)
  const jitter = Math.random() * MAX_JITTER_MS
  return exponential + jitter
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export async function retryWithBackoff<T>(fn: () => Promise<T>, options: RetryOptions): Promise<T> {
  const { maxAttempts, isRetryable, latestRetryStartMs = Infinity } = options
  if (maxAttempts < 1) {
    throw new Error('retryWithBackoff: maxAttempts must be at least 1')
  }
  const startedAt = Date.now()
  let lastError: unknown
  let attempt = 1

  for (; ; attempt++) {
    try {
      return await fn()
    } catch (error) {
      lastError = error
      const retryDelay = backoffDelay(attempt)
      const isTooLate = Date.now() - startedAt + retryDelay > latestRetryStartMs
      if (attempt === maxAttempts || !isRetryable(error) || isTooLate) {
        break
      }
      await delay(retryDelay)
    }
  }

  const lastMessage = lastError instanceof Error ? lastError.message : String(lastError)
  throw new Error(`retryWithBackoff: failed after ${attempt} attempts: ${lastMessage}`, { cause: lastError })
}
