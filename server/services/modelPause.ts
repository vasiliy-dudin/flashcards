/** Remembers that a model is unavailable, so requests skip it for a while instead of failing on it again. */
export class ModelPause {
  private pausedUntil = 0

  constructor(private readonly durationMs: number) {}

  /** Returns true while the model should be skipped. */
  isActive(): boolean {
    return Date.now() < this.pausedUntil
  }

  start(): void {
    this.pausedUntil = Date.now() + this.durationMs
  }

  reset(): void {
    this.pausedUntil = 0
  }
}

export const CLASSIFY_MODEL_PAUSE_MS = 10 * 60_000

export const classifyModelPause = new ModelPause(CLASSIFY_MODEL_PAUSE_MS)
