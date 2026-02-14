/**
 * Experiment Context
 *
 * Global state for the currently selected experiment.
 * Shared across all tabs so users don't have to re-select when switching tabs.
 * Persisted in sessionStorage to survive page navigation.
 */

import { createContext, useContext, useState, useCallback, useEffect } from 'react'

const ExperimentContext = createContext(null)

const STORAGE_KEY = 'selectedExperimentId'

export function ExperimentProvider({ children }) {
  // Initialize from sessionStorage if available
  const [selectedExperimentId, setSelectedExperimentId] = useState(() => {
    try {
      const stored = sessionStorage.getItem(STORAGE_KEY)
      return stored || ''
    } catch {
      return ''
    }
  })

  // Persist to sessionStorage whenever selection changes
  useEffect(() => {
    try {
      if (selectedExperimentId) {
        sessionStorage.setItem(STORAGE_KEY, selectedExperimentId)
      } else {
        sessionStorage.removeItem(STORAGE_KEY)
      }
    } catch {
      // Ignore storage errors (e.g., in private browsing mode)
    }
  }, [selectedExperimentId])

  const selectExperiment = useCallback((experimentId) => {
    // Always convert to string for consistent comparison
    setSelectedExperimentId(experimentId ? String(experimentId) : '')
  }, [])

  const clearSelection = useCallback(() => {
    setSelectedExperimentId('')
  }, [])

  const value = {
    selectedExperimentId,
    selectExperiment,
    clearSelection,
  }

  return (
    <ExperimentContext.Provider value={value}>
      {children}
    </ExperimentContext.Provider>
  )
}

export function useExperiment() {
  const context = useContext(ExperimentContext)
  if (!context) {
    throw new Error('useExperiment must be used within ExperimentProvider')
  }
  return context
}
