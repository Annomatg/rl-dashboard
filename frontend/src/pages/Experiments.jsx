/**
 * Experiments List Page
 *
 * Shows all experiments with filtering and detail view.
 */

import { useState, useMemo, useEffect, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Search, X, Play, ChevronRight } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import Card from '../components/Card'
import Button from '../components/Button'
import LoadingSpinner from '../components/LoadingSpinner'
import EmptyState from '../components/EmptyState'
import ModelPathVisualizer from '../components/ModelPathVisualizer'
import { useExperiment } from '../context/ExperimentContext'
import { getExperiments } from '../api/client'
import { formatTimestamp } from '../utils/dateFormat'
import { getScenarioLabel } from '../utils/scenarioLabels'

function ExperimentDetailModal({ experiment, onClose, experiments, onNavigateToExperiment }) {
  if (!experiment) return null

  const { results, parameters } = experiment

  const handleNavigateToParent = () => {
    if (experiment.parent_id) {
      const parent = experiments.find(e => e.id === experiment.parent_id)
      if (parent) {
        onNavigateToExperiment(parent)
      }
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="relative bg-surface rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 flex items-center justify-between p-4 bg-surface border-b border-surface-light">
          <h2 className="font-semibold text-lg">Experiment Details</h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-surface-light rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* ID and Timestamp */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-text-secondary text-sm">Experiment ID</p>
              <p className="font-mono text-sm break-all">{experiment.id}</p>
            </div>
            <div>
              <p className="text-text-secondary text-sm">Timestamp</p>
              <p className="font-mono text-sm">
                {formatTimestamp(experiment.timestamp)}
              </p>
            </div>
          </div>

          {/* Refinement Info */}
          {experiment.parent_id && (
            <div className="p-4 bg-primary/10 border border-primary/20 rounded-lg">
              <div className="flex items-center gap-2 mb-2">
                <span className="text-sm font-semibold text-primary">Refinement</span>
              </div>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-text-secondary">Parent Experiment</p>
                  <button
                    onClick={handleNavigateToParent}
                    className="font-mono text-primary hover:text-primary-light hover:underline cursor-pointer"
                  >
                    ID: {experiment.parent_id}
                  </button>
                </div>
                {experiment.refinement_config && (
                  <>
                    <div>
                      <p className="text-text-secondary">Train Steps</p>
                      <p className="font-mono">
                        {experiment.refinement_config.train_steps?.toLocaleString() || 'N/A'}
                        {experiment.refinement_config.original_train_steps && (
                          <span className="text-text-secondary text-xs ml-1">
                            (was {experiment.refinement_config.original_train_steps.toLocaleString()})
                          </span>
                        )}
                      </p>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Results */}
          <div>
            <h3 className="font-semibold mb-3">Results</h3>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              <div className="p-3 bg-surface-light rounded-lg">
                <p className="text-text-secondary text-sm">Success Rate</p>
                <p className="font-mono text-lg text-success">
                  {((results?.success_rate || 0) * 100).toFixed(1)}%
                </p>
              </div>
              <div className="p-3 bg-surface-light rounded-lg">
                <p className="text-text-secondary text-sm">Avg Reward</p>
                <p className="font-mono text-lg">{(results?.avg_reward || 0).toFixed(2)}</p>
              </div>
              <div className="p-3 bg-surface-light rounded-lg">
                <p className="text-text-secondary text-sm">Std Reward</p>
                <p className="font-mono text-lg">{(results?.std_reward || 0).toFixed(2)}</p>
              </div>
              <div className="p-3 bg-surface-light rounded-lg">
                <p className="text-text-secondary text-sm">Episodes</p>
                <p className="font-mono text-lg">{results?.n_episodes || 0}</p>
              </div>
              <div className="p-3 bg-surface-light rounded-lg">
                <p className="text-text-secondary text-sm">Avg Length</p>
                <p className="font-mono text-lg">{(results?.avg_length || 0).toFixed(1)}</p>
              </div>
            </div>
          </div>

          {/* Model Path */}
          <div>
            <h3 className="font-semibold mb-3">Model Path</h3>
            <ModelPathVisualizer
              path={experiment.model_path}
              variant="card"
            />
          </div>

          {/* Scenario */}
          <div>
            <h3 className="font-semibold mb-3">Scenario</h3>
            <div className="p-3 bg-surface-light rounded-lg">
              <p className="font-mono text-sm">
                {getScenarioLabel(experiment.scenario_level)}
              </p>
            </div>
          </div>

          {/* Parameters */}
          {parameters && (
            <div>
              <h3 className="font-semibold mb-3">Parameters</h3>
              <div className="bg-surface-light rounded-lg p-4 overflow-x-auto">
                <pre className="text-sm font-mono whitespace-pre-wrap">
                  {JSON.stringify(parameters, null, 2)}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function Experiments() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { selectExperiment: setGlobalExperiment, selectedExperimentId } = useExperiment()
  const [minSuccessRate, setMinSuccessRate] = useState(0)
  const [selectedExperiment, setSelectedExperiment] = useState(null)
  const experimentRefs = useRef({})

  const {
    data: experiments = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: ['experiments'],
    queryFn: getExperiments,
  })

  // Handle deep linking to specific experiment
  useEffect(() => {
    const expId = searchParams.get('expId')
    if (expId && experiments.length > 0) {
      const experiment = experiments.find(exp => exp.id === parseInt(expId))
      if (experiment) {
        // Set as selected experiment
        setSelectedExperiment(experiment)

        // Scroll to the experiment row after a short delay to ensure rendering
        setTimeout(() => {
          const rowElement = experimentRefs.current[expId]
          if (rowElement) {
            rowElement.scrollIntoView({ behavior: 'smooth', block: 'center' })
          }
        }, 100)

        // Clear the URL parameter to clean up the URL
        setSearchParams({})
      }
    }
  }, [experiments, searchParams, setSearchParams])

  const filteredExperiments = useMemo(() => {
    return experiments
      .filter((exp) => (exp.results?.success_rate || 0) >= minSuccessRate / 100)
      .sort((a, b) => {
        // Sort by timestamp descending (newest first)
        const timeA = new Date(a.timestamp || 0).getTime()
        const timeB = new Date(b.timestamp || 0).getTime()
        return timeB - timeA
      })
  }, [experiments, minSuccessRate])

  const handleRunTest = (experiment) => {
    setGlobalExperiment(experiment.id)
    navigate('/test-runner')
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  if (error) {
    return (
      <EmptyState
        title="Failed to load experiments"
        description={error.message}
      />
    )
  }

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold">Experiments</h1>
          <p className="text-text-secondary mt-1">
            {experiments.length} total experiments
          </p>
        </div>
      </div>

      {/* Filters */}
      <Card className="mb-6">
        <div className="flex flex-wrap gap-6 items-center">
          <div className="flex-1 min-w-[200px]">
            <label className="block text-sm text-text-secondary mb-2">
              Minimum Success Rate: {minSuccessRate}%
            </label>
            <input
              type="range"
              min="0"
              max="100"
              value={minSuccessRate}
              onChange={(e) => setMinSuccessRate(Number(e.target.value))}
              className="w-full accent-primary"
            />
          </div>
          <div className="text-text-secondary">
            Showing {filteredExperiments.length} of {experiments.length}
          </div>
        </div>
      </Card>

      {/* Experiments Table */}
      {filteredExperiments.length === 0 ? (
        <EmptyState
          title="No experiments found"
          description={minSuccessRate > 0
            ? "Try lowering the minimum success rate filter."
            : "Run some training experiments to see them here."}
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-text-secondary border-b border-surface-light">
                  <th className="pb-3 font-medium">ID</th>
                  <th className="pb-3 font-medium">Parent</th>
                  <th className="pb-3 font-medium">Timestamp</th>
                  <th className="pb-3 font-medium">Success Rate</th>
                  <th className="pb-3 font-medium">Avg Reward</th>
                  <th className="pb-3 font-medium">Model Path</th>
                  <th className="pb-3 font-medium w-32">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-light">
                {filteredExperiments.map((exp) => {
                  const isSelected = String(exp.id) === selectedExperimentId
                  return (
                  <tr
                    key={exp.id}
                    ref={(el) => experimentRefs.current[exp.id] = el}
                    className={`
                      cursor-pointer transition-all duration-300 ease-out
                      ${isSelected
                        ? 'bg-primary/10 border-l-4 border-l-primary shadow-[0_0_20px_rgba(59,130,246,0.15)] relative animate-select-pulse'
                        : 'hover:bg-surface-light/50 border-l-4 border-l-transparent'
                      }
                    `}
                    onClick={() => setSelectedExperiment(exp)}
                    aria-selected={isSelected}
                    role="row"
                  >
                    <td className={`py-3 font-mono ${isSelected ? 'pl-4' : 'pl-1'}`}>{exp.id ?? 'N/A'}</td>
                    <td className="py-3">
                      {exp.parent_id ? (
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            const parent = experiments.find(e => e.id === exp.parent_id)
                            if (parent) setSelectedExperiment(parent)
                          }}
                          className="font-mono text-primary hover:text-primary-light hover:underline text-sm"
                        >
                          {exp.parent_id}
                        </button>
                      ) : (
                        <span className="text-text-secondary text-sm">—</span>
                      )}
                    </td>
                    <td className="py-3">
                      {formatTimestamp(exp.timestamp)}
                    </td>
                    <td className="py-3">
                      <span className={`font-mono ${
                        (exp.results?.success_rate || 0) >= 0.8
                          ? 'text-success'
                          : (exp.results?.success_rate || 0) >= 0.5
                            ? 'text-warning'
                            : 'text-text-primary'
                      }`}>
                        {((exp.results?.success_rate || 0) * 100).toFixed(1)}%
                      </span>
                    </td>
                    <td className="py-3 font-mono">
                      {(exp.results?.avg_reward || 0).toFixed(2)}
                    </td>
                    <td className="py-3">
                      <ModelPathVisualizer
                        path={exp.model_path}
                        variant="compact"
                        truncate={2}
                      />
                    </td>
                    <td className="py-3">
                      <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => handleRunTest(exp)}
                        >
                          <Play className="w-3 h-3" />
                          Test
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setSelectedExperiment(exp)}
                        >
                          <ChevronRight className="w-4 h-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Detail Modal */}
      {selectedExperiment && (
        <ExperimentDetailModal
          experiment={selectedExperiment}
          onClose={() => setSelectedExperiment(null)}
          experiments={experiments}
          onNavigateToExperiment={(exp) => setSelectedExperiment(exp)}
        />
      )}
    </div>
  )
}

export default Experiments
