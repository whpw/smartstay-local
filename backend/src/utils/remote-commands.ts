import { getDeviceController } from '@/devices'
import { getResDetails } from '@/reservations'
import { logger } from '@/utils/logger'
import { waitUntilReady } from '@/utils/waitUntilReady'
import { pushRemoteGuestAction } from '@/utils/remote-guest-actions'

/** Owner command from the panel, run as the current guest would run it. */
export type RemoteCommand = {
  id: string
  deviceId: string
  actionType: 'START' | 'STOP' | 'SET_TARGET_TEMP'
  actionValue: number | string | { dayTemp: number; nightTemp: number } | null
  reservationNumber: string
  guestLastName: string
}

export type RemoteCommandResult = { id: string; ok: boolean; error?: string }

const MAX_RESULTS = 20

let results: RemoteCommandResult[] = []
let running: Promise<void> = Promise.resolve()
const handledIds = new Set<string>()

/** Results waiting to be reported to the panel with the next heartbeat. */
export function takeCommandResults(): RemoteCommandResult[] {
  const taken = results
  results = []
  return taken
}

/** Put results back when the heartbeat carrying them failed. */
export function restoreCommandResults(taken: RemoteCommandResult[]) {
  results = [...taken, ...results].slice(-MAX_RESULTS)
}

function errorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) {
    return String((error as { code: unknown }).code)
  }
  return error instanceof Error ? error.message : 'UNKNOWN_ERROR'
}

export async function runRemoteCommand(
  command: RemoteCommand,
): Promise<RemoteCommandResult> {
  const device = (() => {
    try {
      return getDeviceController(command.deviceId)
    } catch {
      return undefined
    }
  })()

  let outcome: RemoteCommandResult
  try {
    // Same lookup as the guest login: validates stay window and last name,
    // and carries the unpaid-balance flag that limits sessions.
    const res = await getResDetails(
      command.reservationNumber,
      command.guestLastName,
    )
    if (!device) {
      throw new Error('DEVICE_NOT_FOUND')
    }

    // Controllers register before hardware discovery ends; acting earlier
    // would consume the guest's quota and then fail (as the queue handlers,
    // wait for the device first).
    await waitUntilReady(
      () => (device as { state?: string }).state !== 'initializing',
    )

    const action = {
      type: command.actionType,
      value: command.actionValue ?? undefined,
    }
    device.logger.info('Owner action:', action)
    const result = await device.invokeAction(action, res)
    const error =
      result != null &&
      typeof result === 'object' &&
      'error' in result &&
      typeof (result as { error?: unknown }).error === 'string'
        ? (result as { error: string }).error
        : undefined
    outcome = error
      ? { id: command.id, ok: false, error }
      : { id: command.id, ok: true }
  } catch (error) {
    logger.error('Owner command failed:', command.id, error)
    outcome = { id: command.id, ok: false, error: errorCode(error) }
  }

  void pushRemoteGuestAction({
    ts: Date.now(),
    reservationNumber: command.reservationNumber,
    kind: 'device',
    deviceId: command.deviceId,
    deviceName: device?.name,
    deviceType: device?.type,
    actionType: command.actionType,
    actionValue: command.actionValue,
    ok: outcome.ok,
    ...(outcome.error ? { error: outcome.error } : {}),
  })

  return outcome
}

/**
 * Runs commands from a heartbeat response one after another. A command id is
 * run at most once per process, so a repeated delivery cannot double-start.
 */
export function processRemoteCommands(commands: RemoteCommand[]) {
  running = running.then(() => runAll(commands))
  return running
}

/** Resolves once every command handed out so far has finished. */
export function settleRemoteCommands() {
  return running
}

async function runAll(commands: RemoteCommand[]) {
  for (const command of commands) {
    if (handledIds.has(command.id)) {
      continue
    }
    handledIds.add(command.id)
    const outcome = await runRemoteCommand(command)
    results = [...results, outcome].slice(-MAX_RESULTS)
  }
}
