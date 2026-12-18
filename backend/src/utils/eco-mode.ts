import type { GapInHours } from '@/devices/controller'

/**
 * Whether the hourly eco check should touch a device.
 *
 * A gap of 0 means the next reservation has already started (a stay is in
 * progress, or it was booked after its check-in hour). Such a gap normally
 * changes nothing, except when the device is still in eco mode: eco has to end,
 * otherwise the guest arrives to a cold jacuzzi / room until the stale
 * `stop-eco` message fires.
 */
export function shouldReevaluateEco(gap: GapInHours, state: string) {
  return gap > 0 || state === 'eco'
}
