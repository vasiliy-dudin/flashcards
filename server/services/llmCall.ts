import { GEMINI_REQUEST_TIMEOUT_MS, isTemporaryLlmError } from './llm.js'
import { rateLimiter } from './rateLimiter.js'
import { incrementAndCheck } from './llmUsageTracker.js'
import { retryWithBackoff } from './retryWithBackoff.js'

// Free-tier Gemini models return 503 under load for tens of seconds; exponential backoff rides that out.
const MAX_RETRY_ATTEMPTS = 5
// nginx drops the client at 60 s, so the last attempt must be able to time out before that
const TOTAL_TIME_BUDGET_MS = 55_000
const LATEST_RETRY_START_MS = TOTAL_TIME_BUDGET_MS - GEMINI_REQUEST_TIMEOUT_MS

export const DAILY_LIMIT_MESSAGE = 'Daily generation limit reached'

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
    { maxAttempts: MAX_RETRY_ATTEMPTS, isRetryable: isTemporaryLlmError, latestRetryStartMs: LATEST_RETRY_START_MS },
  )
}
