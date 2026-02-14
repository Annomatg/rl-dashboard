/**
 * Scenario label mappings for RL training
 */

export const SCENARIO_LABELS = {
  0: 'Static Target',
  1: 'Moving Target',
  2: 'Static Obstacles'
}

/**
 * Get human-readable label for a scenario level
 * @param {number|null|undefined} level - Scenario level (0-2)
 * @returns {string} Scenario label
 */
export const getScenarioLabel = (level) => {
  if (level === null || level === undefined) {
    return 'Not specified'
  }
  return SCENARIO_LABELS[level] ?? `Scenario ${level}`
}
