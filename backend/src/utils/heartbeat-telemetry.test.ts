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

  devices['sauna-1'] = {
    type: 'sauna',
    viewData: {
      name: 'Sauna',
      state: 'idle',
      session: null,
      currentTemp: 25,
      targetTemp: 0,
      defaultTemp: 80,
      minTemp: 50,
      maxTemp: 100,
      sessionDuration: 90,
      pollingError: false,
      thermostat: 'saunabox',
    },
  } as (typeof devices)[string]

  devices['light-1'] = {
    type: 'light-switch',
    viewData: { name: 'Światło', state: 'idle' },
  } as (typeof devices)[string]

  const telemetry = collectHeartbeatTelemetry()

  assert.equal(telemetry.devices.length, 3)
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

  assert.deepEqual(telemetry.devices[2], {
    id: 'sauna-1',
    name: 'Sauna',
    type: 'sauna',
    state: 'idle',
    currentTemp: 25,
    targetTemp: 0,
    session: null,
    minTemp: 50,
    maxTemp: 100,
    defaultTemp: 80,
    thermostat: 'saunabox',
    pollingError: false,
  })
})
