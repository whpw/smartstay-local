/** Continuous failure before the first alert (debounce brief network blips). */
export const UNREACHABLE_THRESHOLD_MS = 2 * 60 * 1000
/** Re-alert at most once per cooldown while still unreachable. */
export const UNREACHABLE_COOLDOWN_MS = 2 * 60 * 60 * 1000

export type UnreachableAlert = {
  /** e.g. `jacuzzi_unreachable`, `heating_unreachable`, `sauna_unreachable` */
  type: string
  ts: number
  durationMs: number
  durationMinutes: number
}

/**
 * Detects sustained device unreachability / polling failure.
 * Call markFailure on poll/discovery errors; markSuccess when the device responds.
 */
export class DeviceUnreachableMonitor {
  private failureStartedAt: number | null = null
  private lastAlertAt = 0
  private alerting = false

  private readonly alertType: string

  constructor(alertType: string) {
    this.alertType = alertType
  }

  markSuccess() {
    this.failureStartedAt = null
    this.alerting = false
  }

  markFailure(now = Date.now()): UnreachableAlert | null {
    if (this.failureStartedAt === null) {
      this.failureStartedAt = now
    }

    const durationMs = now - this.failureStartedAt
    if (durationMs < UNREACHABLE_THRESHOLD_MS) {
      return null
    }

    if (this.alerting && now - this.lastAlertAt < UNREACHABLE_COOLDOWN_MS) {
      return null
    }

    this.alerting = true
    this.lastAlertAt = now

    return {
      type: this.alertType,
      ts: now,
      durationMs,
      durationMinutes: Math.round(durationMs / 60_000),
    }
  }

  /** Test helper */
  reset() {
    this.failureStartedAt = null
    this.lastAlertAt = 0
    this.alerting = false
  }
}
