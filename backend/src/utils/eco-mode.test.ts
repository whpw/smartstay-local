import { describe, expect, it } from 'vitest'

import { shouldReevaluateEco } from './eco-mode'

describe('shouldReevaluateEco', () => {
  it('re-evaluates when the next reservation is in the future', () => {
    expect(shouldReevaluateEco(5, 'idle')).toBe(true)
    expect(shouldReevaluateEco(30, 'eco')).toBe(true)
  })

  it('leaves eco when the reservation already started (gap 0)', () => {
    expect(shouldReevaluateEco(0, 'eco')).toBe(true)
  })

  it('does not touch an active or idle device during a stay (gap 0)', () => {
    expect(shouldReevaluateEco(0, 'active')).toBe(false)
    expect(shouldReevaluateEco(0, 'idle')).toBe(false)
  })
})
