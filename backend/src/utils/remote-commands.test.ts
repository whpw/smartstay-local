import { observable, runInAction } from 'mobx'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { getDeviceController } from '../devices/index.ts'
import { getResDetails } from '../reservations/index.ts'
import { pushRemoteGuestAction } from './remote-guest-actions.ts'
import {
  processRemoteCommands,
  settleRemoteCommands,
  takeCommandResults,
  type RemoteCommand,
} from './remote-commands.ts'

// Keep physical devices, Hotres and the panel out of the test.
vi.mock('../devices/index.ts', () => ({ getDeviceController: vi.fn() }))
vi.mock('../reservations/index.ts', () => ({ getResDetails: vi.fn() }))
vi.mock('./remote-guest-actions.ts', () => ({
  pushRemoteGuestAction: vi.fn(() => Promise.resolve(true)),
}))
vi.mock('./logger.ts', () => ({
  logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}))

const res = { number: '123', balanceDue: false }

const start: RemoteCommand = {
  id: 'cmd-1',
  deviceId: 'jac-1',
  actionType: 'START',
  actionValue: null,
  reservationNumber: '123',
  guestLastName: 'Kowalska',
}

function fakeDevice(invokeAction: ReturnType<typeof vi.fn>) {
  return {
    name: 'Jacuzzi',
    type: 'jacuzzi',
    logger: { info: vi.fn() },
    invokeAction,
  } as unknown as ReturnType<typeof getDeviceController>
}

describe('processRemoteCommands', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    takeCommandResults()
  })

  it('runs the action as the guest of the reservation and reports ok', async () => {
    const invokeAction = vi.fn().mockResolvedValue({ state: 'active' })
    vi.mocked(getResDetails).mockResolvedValue(res as never)
    vi.mocked(getDeviceController).mockReturnValue(fakeDevice(invokeAction))

    await processRemoteCommands([{ ...start, id: 'ok-1' }])

    expect(getResDetails).toHaveBeenCalledWith('123', 'Kowalska')
    expect(invokeAction).toHaveBeenCalledWith(
      { type: 'START', value: undefined },
      res,
    )
    expect(takeCommandResults()).toEqual([{ id: 'ok-1', ok: true }])
    expect(pushRemoteGuestAction).toHaveBeenCalledWith(
      expect.objectContaining({ actionType: 'START', ok: true }),
    )
  })

  it('reports the guest-facing error, e.g. unpaid balance', async () => {
    const invokeAction = vi.fn().mockResolvedValue({ error: 'PAYMENT_DUE' })
    vi.mocked(getResDetails).mockResolvedValue(res as never)
    vi.mocked(getDeviceController).mockReturnValue(fakeDevice(invokeAction))

    await processRemoteCommands([{ ...start, id: 'due-1' }])

    expect(takeCommandResults()).toEqual([
      { id: 'due-1', ok: false, error: 'PAYMENT_DUE' },
    ])
  })

  it('reports a failed reservation lookup without touching the device', async () => {
    const invokeAction = vi.fn()
    vi.mocked(getResDetails).mockRejectedValue({ code: 'login.error' })
    vi.mocked(getDeviceController).mockReturnValue(fakeDevice(invokeAction))

    await processRemoteCommands([{ ...start, id: 'login-1' }])

    expect(invokeAction).not.toHaveBeenCalled()
    expect(takeCommandResults()).toEqual([
      { id: 'login-1', ok: false, error: 'login.error' },
    ])
  })

  it('passes day/night temperatures to the heating device', async () => {
    const invokeAction = vi.fn().mockResolvedValue({ state: 'active' })
    vi.mocked(getResDetails).mockResolvedValue(res as never)
    vi.mocked(getDeviceController).mockReturnValue(fakeDevice(invokeAction))

    await processRemoteCommands([
      {
        ...start,
        id: 'temp-1',
        deviceId: 'heat-1',
        actionType: 'SET_TARGET_TEMP',
        actionValue: { dayTemp: 23, nightTemp: 18 },
      },
    ])

    expect(invokeAction).toHaveBeenCalledWith(
      { type: 'SET_TARGET_TEMP', value: { dayTemp: 23, nightTemp: 18 } },
      res,
    )
  })

  it('never runs the same command id twice', async () => {
    const invokeAction = vi.fn().mockResolvedValue({ state: 'active' })
    vi.mocked(getResDetails).mockResolvedValue(res as never)
    vi.mocked(getDeviceController).mockReturnValue(fakeDevice(invokeAction))

    await processRemoteCommands([{ ...start, id: 'dup-1' }])
    await processRemoteCommands([{ ...start, id: 'dup-1' }])

    expect(invokeAction).toHaveBeenCalledTimes(1)
  })

  it('waits for the device to finish initializing before acting', async () => {
    const invokeAction = vi.fn().mockResolvedValue({ state: 'active' })
    const device = observable({
      state: 'initializing',
      name: 'Jacuzzi',
      type: 'jacuzzi',
      logger: { info: vi.fn() },
      invokeAction,
    })
    vi.mocked(getResDetails).mockResolvedValue(res as never)
    vi.mocked(getDeviceController).mockReturnValue(
      device as unknown as ReturnType<typeof getDeviceController>,
    )

    const done = processRemoteCommands([{ ...start, id: 'init-1' }])
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(invokeAction).not.toHaveBeenCalled()

    runInAction(() => {
      device.state = 'idle'
    })
    await done

    expect(invokeAction).toHaveBeenCalledTimes(1)
    expect(takeCommandResults()).toEqual([{ id: 'init-1', ok: true }])
  })

  it('settleRemoteCommands resolves only after the commands finished', async () => {
    let release!: () => void
    const invokeAction = vi.fn(
      () => new Promise((resolve) => (release = () => resolve({}))),
    )
    vi.mocked(getResDetails).mockResolvedValue(res as never)
    vi.mocked(getDeviceController).mockReturnValue(fakeDevice(invokeAction))

    void processRemoteCommands([{ ...start, id: 'settle-1' }])
    let settled = false
    void settleRemoteCommands().then(() => (settled = true))
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(settled).toBe(false)

    release()
    await settleRemoteCommands()
    expect(settled).toBe(true)
    expect(takeCommandResults()).toEqual([{ id: 'settle-1', ok: true }])
  })

  it('stops a jacuzzi session and sets its temperature as a number', async () => {
    const invokeAction = vi.fn().mockResolvedValue({ state: 'active' })
    vi.mocked(getResDetails).mockResolvedValue(res as never)
    vi.mocked(getDeviceController).mockReturnValue(fakeDevice(invokeAction))

    await processRemoteCommands([
      { ...start, id: 'stop-1', actionType: 'STOP' },
      {
        ...start,
        id: 'jt-1',
        actionType: 'SET_TARGET_TEMP',
        actionValue: 36.5,
      },
    ])

    expect(invokeAction).toHaveBeenNthCalledWith(
      1,
      { type: 'STOP', value: undefined },
      res,
    )
    expect(invokeAction).toHaveBeenNthCalledWith(
      2,
      { type: 'SET_TARGET_TEMP', value: 36.5 },
      res,
    )
    expect(takeCommandResults()).toEqual([
      { id: 'stop-1', ok: true },
      { id: 'jt-1', ok: true },
    ])
  })
})
