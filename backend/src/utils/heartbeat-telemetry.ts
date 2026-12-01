import { devices } from '@/devices'
import type { HeatingViewData, JacuzziViewData } from '@/models/ViewData'

export type JacuzziHeartbeatTelemetry = {
  id: string
  name: string
  type: 'jacuzzi'
  state: JacuzziViewData['state']
  currentTemp: number
  targetTemp: number
  session: JacuzziViewData['session']
  minTemp: number
  maxTemp: number
  defaultTemp: number
  pollingError: boolean
}

export type HeatingHeartbeatTelemetry = {
  id: string
  name: string
  type: 'heating'
  state: HeatingViewData['state']
  currentTemp: number
  targetTemp: number
  dayTemp: number
  nightTemp: number
  minTemp: number
  maxTemp: number
  pollingError: boolean
}

export type HeartbeatTelemetry = {
  devices: (JacuzziHeartbeatTelemetry | HeatingHeartbeatTelemetry)[]
}

/** Snapshot jacuzzi and heating view-data for the panel OTA heartbeat. */
export function collectHeartbeatTelemetry(): HeartbeatTelemetry {
  const snapshot: HeartbeatTelemetry['devices'] = []

  for (const [id, controller] of Object.entries(devices)) {
    if (controller.type === 'heating') {
      const view = controller.viewData as HeatingViewData
      snapshot.push({
        id,
        name: view.name,
        type: 'heating',
        state: view.state,
        currentTemp: view.currentTemp,
        targetTemp: view.targetTemp,
        dayTemp: view.dayTemp,
        nightTemp: view.nightTemp,
        minTemp: view.minTemp,
        maxTemp: view.maxTemp,
        pollingError: view.pollingError,
      })
      continue
    }

    if (controller.type !== 'jacuzzi') {
      continue
    }

    const view = controller.viewData as JacuzziViewData
    snapshot.push({
      id,
      name: view.name,
      type: 'jacuzzi',
      state: view.state,
      currentTemp: view.currentTemp,
      targetTemp: view.targetTemp,
      session: view.session,
      minTemp: view.minTemp,
      maxTemp: view.maxTemp,
      defaultTemp: view.defaultTemp,
      pollingError: view.pollingError,
    })
  }

  return { devices: snapshot }
}
