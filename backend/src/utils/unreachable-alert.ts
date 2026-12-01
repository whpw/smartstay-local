import { appConfig } from '@/config'
import type { DeviceUnreachableMonitor } from '@/utils/device-unreachable-monitor'
import type { createLogger } from '@/utils/logger'
import { pushRemoteAlert } from '@/utils/remote-alerts'

type Logger = ReturnType<typeof createLogger>

/**
 * Feeds a failure into the monitor and, once the device has been unreachable
 * long enough, pushes an owner alert to the panel (rate-limited by the monitor).
 */
export function reportUnreachableFailure(
  monitor: DeviceUnreachableMonitor,
  device: { id: string; name: string },
  hardware: string,
  logger: Logger,
) {
  const alert = monitor.markFailure()
  if (!alert) {
    return
  }

  const room = appConfig.roomName?.trim() || appConfig.objectName?.trim() || ''
  const title = room
    ? `${room} · ${device.name}: unreachable`
    : `${device.name}: unreachable`
  const body =
    `${hardware} has been unreachable or failing to respond for ` +
    `${alert.durationMinutes} min (polling/discovery failures).`

  logger.warn(title, body)

  void pushRemoteAlert({
    ts: alert.ts,
    type: alert.type,
    deviceId: device.id,
    deviceName: device.name,
    title,
    body,
    data: {
      durationMs: alert.durationMs,
      durationMinutes: alert.durationMinutes,
      roomName: appConfig.roomName ?? null,
      objectName: appConfig.objectName,
    },
  })
}
