/**
 * Unit tests for scenario label utilities
 */

import { SCENARIO_LABELS, getScenarioLabel } from './scenarioLabels'

describe('SCENARIO_LABELS', () => {
  it('should have labels for scenarios 0-2', () => {
    expect(SCENARIO_LABELS[0]).toBe('Static Target')
    expect(SCENARIO_LABELS[1]).toBe('Moving Target')
    expect(SCENARIO_LABELS[2]).toBe('Static Obstacles')
  })
})

describe('getScenarioLabel', () => {
  it('should return correct label for scenario 0', () => {
    expect(getScenarioLabel(0)).toBe('Static Target')
  })

  it('should return correct label for scenario 1', () => {
    expect(getScenarioLabel(1)).toBe('Moving Target')
  })

  it('should return correct label for scenario 2', () => {
    expect(getScenarioLabel(2)).toBe('Static Obstacles')
  })

  it('should return "Not specified" for null', () => {
    expect(getScenarioLabel(null)).toBe('Not specified')
  })

  it('should return "Not specified" for undefined', () => {
    expect(getScenarioLabel(undefined)).toBe('Not specified')
  })

  it('should return fallback for unknown scenario level', () => {
    expect(getScenarioLabel(5)).toBe('Scenario 5')
  })

  it('should return fallback for negative scenario level', () => {
    expect(getScenarioLabel(-1)).toBe('Scenario -1')
  })
})
