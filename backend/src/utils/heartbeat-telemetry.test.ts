import { test, vi } from 'vitest'

import assert from 'node:assert/strict'
import { collectHeartbeatTelemetry } from './heartbeat-telemetry.ts'
import { devices } from '../devices/index.ts'

// Keep the physical device controllers out of the test.
vi.mock('../devices/index.ts', () => ({ devices: {} }))

test('heartbeat-telemetry regression checks', () => {
  devices['jac-1'] = {
    type: 'jacuzzi',
    viewData: {
      name: 'Jacuzzi',
      state: 'active',
      currentTemp: 36.5,
      targetTemp: 37,
      session: {
        targetTemp: 37,
        startTime: 1_000,
        endTime: 2_000,
      },
      pollingError: false,
      defaultTemp: 37,
      minTemp: 30,
      maxTemp: 39,
      sessionDuration: 150,
    },
  } as (typeof devices)[string]

  devices['heat-1'] = {
    type: 'heating',
    viewData: {
      name: 'Łazienka',
      state: 'active',
      currentTemp: 21,
      targetTemp: 22,
      dayTemp: 22,
      nightTemp: 19,
      minTemp: 16,
      maxTemp: 26,
      pollingError: false,
      dayStart: 7,
      nightStart: 22,
    },
  } as (typeof devices)[string]

  devices['light-1'] = {
    type: 'light-switch',
    viewData: { name: 'Światło', state: 'idle' },
  } as (typeof devices)[string]

  const telemetry = collectHeartbeatTelemetry()

  assert.equal(telemetry.devices.length, 2)
  assert.equal(telemetry.devices[0]?.id, 'jac-1')
  assert.equal(telemetry.devices[0]?.type, 'jacuzzi')
  assert.equal(telemetry.devices[0]?.currentTemp, 36.5)
  assert.equal(telemetry.devices[0]?.session?.targetTemp, 37)
  assert.deepEqual(
    [
      (telemetry.devices[0] as { minTemp: number }).minTemp,
      (telemetry.devices[0] as { maxTemp: number }).maxTemp,
      (telemetry.devices[0] as { defaultTemp: number }).defaultTemp,
    ],
    [30, 39, 37],
  )

  assert.deepEqual(telemetry.devices[1], {
    id: 'heat-1',
    name: 'Łazienka',
    type: 'heating',
    state: 'active',
    currentTemp: 21,
    targetTemp: 22,
    dayTemp: 22,
    nightTemp: 19,
    minTemp: 16,
    maxTemp: 26,
    pollingError: false,
  })
})
