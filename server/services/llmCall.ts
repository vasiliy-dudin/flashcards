import { LlmHttpError } from './llm.js'
import { rateLimiter } from './rateLimiter.js'
import { incrementAndCheck } from './llmUsageTracker.js'
import { retryWithBackoff } from './retryWithBackoff.js'

// Free-tier Gemini models return 503 under load for tens of seconds; 5 attempts with
// exponential backoff (~30s total) ride that out instead of giving up on the request.
const MAX_RETRY_ATTEMPTS = 5
const RATE_LIMIT_STATUS = 429
const SERVER_ERROR_STATUS_THRESHOLD = 500

export const DAILY_LIMIT_MESSAGE = 'Daily generation limit reached'

function isRetryableLlmError(error: unknown): boolean {
  return error instanceof LlmHttpError && (error.status === RATE_LIMIT_STATUS || error.status >= SERVER_ERROR_STATUS_THRESHOLD)
}

/** Runs one LLM request within the per-minute and daily limits, retrying transient errors; returns its result. */
export async function callLlmWithLimits<T>(request: () => Promise<T>): Promise<T> {
  return retryWithBackoff(
    async () => {
      // Rate-limit and daily-cap gates must run on every attempt, not just the first —
      // a retry is still a real upstream request and must count against both limits.
      await rateLimiter.acquire()
      const { allowed } = incrementAndCheck()
      if (!allowed) {
        throw new Error(DAILY_LIMIT_MESSAGE)
      }
      return request()
    },
    { maxAttempts: MAX_RETRY_ATTEMPTS, isRetryable: isRetryableLlmError },
  )
}
