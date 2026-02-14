/**
 * Refinement Sets Page
 *
 * Create new or resume refinement sets with multiple seeds for statistical robustness.
 */

import { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { Zap, X, AlertCircle, CheckCircle2, FileText, ArrowRight } from 'lucide-react'
import Card from '../components/Card'
import Button from '../components/Button'
import LoadingSpinner from '../components/LoadingSpinner'
import ProgressBar from '../components/ProgressBar'
import AdvancedParameters from '../components/AdvancedParameters'
import LogViewer from '../components/LogViewer'
import { useExperiment } from '../context/ExperimentContext'
import { validatePPOParameters } from '../utils/ppoValidation'
import {
  getExperiments,
  getRefinementSets,
  startBatchRefinementSets,
  getBatchRefinementSetsStatus,
  cancelBatchRefinementSets,
  getBatchRefinementSetsLogs,
} from '../api/client'

function NumberInput({ label, value, onChange, min, max, step, disabled, helpText }) {
  return (
    <div>
      <label className="block text-sm text-text-secondary mb-2">
        {label}
      </label>
      <input
        type="number"
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value) || 0)}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        className="w-full bg-surface-light text-text-primary rounded-lg px-4 py-2 focus-ring font-mono"
      />
      {helpText && (
        <p className="text-xs text-text-secondary mt-1">{helpText}</p>
      )}
    </div>
  )
}

function TextInput({ label, value, onChange, disabled, helpText, placeholder }) {
  return (
    <div>
      <label className="block text-sm text-text-secondary mb-2">
        {label}
      </label>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        placeholder={placeholder}
        className="w-full bg-surface-light text-text-primary rounded-lg px-4 py-2 focus-ring font-mono"
      />
      {helpText && (
        <p className="text-xs text-text-secondary mt-1">{helpText}</p>
      )}
    </div>
  )
}

function RefinementSets() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { selectedExperimentId, selectExperiment } = useExperiment()

  // Form state
  const [mode, setMode] = useState('new') // 'new' or 'resume'
  const [selectedRefinementSetId, setSelectedRefinementSetId] = useState('')
  const [trainSteps, setTrainSteps] = useState(2000000)
  const [testEpisodes, setTestEpisodes] = useState(100)
  const [seeds, setSeeds] = useState("101,202,303,404,505,606,707,808")

  // Advanced parameters state
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [learningRate, setLearningRate] = useState('')
  const [batchSize, setBatchSize] = useState('')
  const [nEpochs, setNEpochs] = useState('')
  const [clipRange, setClipRange] = useState('')
  const [scenarioLevel, setScenarioLevel] = useState(null)
  const [overrideScenarioLevel, setOverrideScenarioLevel] = useState(false)

  // UI state
  const [isPolling, setIsPolling] = useState(false)
  const [showLogs, setShowLogs] = useState(false)
  const [statusMessage, setStatusMessage] = useState('')
  const [seedsError, setSeedsError] = useState('')

  // Load experiments (for dropdown)
  const {
    data: experiments = [],
    isLoading: experimentsLoading,
  } = useQuery({
    queryKey: ['experiments'],
    queryFn: getExperiments,
  })

  // Sort experiments by success rate
  const sortedExperiments = [...experiments].sort((a, b) => {
    const aRate = a.results?.success_rate ?? 0
    const bRate = b.results?.success_rate ?? 0
    return bRate - aRate
  })

  // Load refinement sets (for resume dropdown)
  const {
    data: refinementSets = [],
    isLoading: refinementSetsLoading,
  } = useQuery({
    queryKey: ['refinementSets'],
    queryFn: getRefinementSets,
  })

  // Poll refinement sets status
  const { data: batchStatus, refetch: refetchStatus } = useQuery({
    queryKey: ['batchRefinementSetsStatus'],
    queryFn: getBatchRefinementSetsStatus,
    refetchInterval: isPolling ? 3000 : false,
  })

  const isBatchActive = batchStatus?.status === 'running'

  // Poll refinement sets logs when viewing
  const { data: refinementLogs, isLoading: logsLoading, refetch: refetchLogs } = useQuery({
    queryKey: ['batchRefinementSetsLogs'],
    queryFn: () => getBatchRefinementSetsLogs(),
    enabled: showLogs,
    refetchInterval: (showLogs && isBatchActive) ? 2000 : false,
  })

  // Start polling if refinement sets are running
  useEffect(() => {
    if (batchStatus?.status === 'running') {
      setIsPolling(true)
      setStatusMessage(`Refinement sets in progress... (PID: ${batchStatus.pid})`)
    } else if (batchStatus?.status === 'completed') {
      setIsPolling(false)
      if (batchStatus.return_code === 0) {
        setStatusMessage('Refinement sets completed successfully!')
        // Invalidate refinement sets query to show the new set
        queryClient.invalidateQueries({ queryKey: ['refinementSets'] })
        queryClient.invalidateQueries({ queryKey: ['experiments'] })
      } else {
        setStatusMessage(`Refinement sets failed with exit code ${batchStatus.return_code}`)
      }
    } else if (batchStatus?.status === 'failed') {
      setIsPolling(false)
      setStatusMessage(`Refinement sets failed with exit code ${batchStatus.return_code}`)
    } else if (batchStatus?.status === 'idle') {
      setIsPolling(false)
    }
  }, [batchStatus?.status, batchStatus?.return_code, batchStatus?.pid, queryClient])

  // Check status on mount
  useEffect(() => {
    refetchStatus()
  }, [refetchStatus])

  // Validate seeds input
  const validateSeeds = (value) => {
    const pattern = /^\d+(,\d+)*$/
    if (!pattern.test(value)) {
      setSeedsError('Seeds must be comma-separated numbers (e.g., "101,202,303")')
      return false
    }
    setSeedsError('')
    return true
  }

  // Start refinement sets mutation
  const startBatchMutation = useMutation({
    mutationFn: () => {
      if (!validateSeeds(seeds)) {
        throw new Error('Invalid seeds format')
      }

      // Use shared validation utility
      const validationErrors = validatePPOParameters({
        learningRate,
        batchSize,
        nEpochs,
        clipRange
      })
      if (validationErrors.length > 0) {
        throw new Error(validationErrors.join('; '))
      }

      const baseParams = {
        train_steps: trainSteps,
        test_episodes: testEpisodes,
        seeds,
        learningRate,
        batchSize,
        nEpochs,
        clipRange,
        scenario_level: overrideScenarioLevel ? scenarioLevel : undefined
      }

      if (mode === 'new') {
        if (!selectedExperimentId) {
          throw new Error('Please select a parent experiment')
        }
        return startBatchRefinementSets({
          parent_experiment_id: parseInt(selectedExperimentId),
          ...baseParams
        })
      } else {
        if (!selectedRefinementSetId) {
          throw new Error('Please select a refinement set to resume')
        }
        return startBatchRefinementSets({
          resume_set_id: parseInt(selectedRefinementSetId),
          ...baseParams
        })
      }
    },
    onSuccess: (data) => {
      const seedsCount = data.seeds_count || seeds.split(',').length
      if (mode === 'new') {
        setStatusMessage(`Refinement sets started (PID: ${data.pid}). Refining experiment #${data.parent_experiment_id} with ${seedsCount} seeds...`)
      } else {
        setStatusMessage(`Resuming refinement set #${data.resume_set_id} (PID: ${data.pid}). Running ${seedsCount} remaining seeds...`)
      }
      setIsPolling(true)
      refetchStatus()
    },
    onError: (error) => {
      setStatusMessage(`Failed to start refinement sets: ${error.message}`)
    }
  })

  // Cancel refinement sets mutation
  const cancelBatchMutation = useMutation({
    mutationFn: cancelBatchRefinementSets,
    onSuccess: () => {
      setStatusMessage('Refinement sets cancelled.')
      setIsPolling(false)
      refetchStatus()
    },
    onError: (error) => {
      setStatusMessage(`Failed to cancel: ${error.message}`)
    }
  })

  const handleViewLogs = () => {
    setShowLogs(true)
  }

  const handleResetToDefaults = () => {
    setTrainSteps(2000000)
    setTestEpisodes(100)
    setSeeds("101,202,303,404,505,606,707,808")
    setLearningRate('')
    setBatchSize('')
    setNEpochs('')
    setClipRange('')
    setScenarioLevel(null)
    setOverrideScenarioLevel(false)
  }

  const handleNavigateToList = () => {
    navigate('/refinement-sets')
  }

  const handleDownloadFullLogs = () => {
    const params = new URLSearchParams({ tail: '0' })
    window.open(`/api/refinement-sets/batch/logs?${params}`, '_blank')
  }

  const progress = batchStatus?.progress

  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold">Refinement Sets</h1>
        <p className="text-text-secondary mt-1">
          Refine high-performing experiments with multiple seeds for statistical robustness
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Main Content Card */}
        <Card title="Run Refinement Sets">
          <div className="space-y-4">
            {/* Mode Selection */}
            <div>
              <label className="block text-sm text-text-secondary mb-2">
                Mode
              </label>
              <div className="flex gap-3">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="mode"
                    value="new"
                    checked={mode === 'new'}
                    onChange={(e) => setMode(e.target.value)}
                    disabled={isBatchActive}
                    className="accent-primary"
                  />
                  <span className="text-sm">New Refinement Set</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="mode"
                    value="resume"
                    checked={mode === 'resume'}
                    onChange={(e) => setMode(e.target.value)}
                    disabled={isBatchActive}
                    className="accent-primary"
                  />
                  <span className="text-sm">Resume Existing Set</span>
                </label>
              </div>
            </div>

            {/* Conditional Inputs */}
            {mode === 'new' ? (
              <>
                <div>
                  <label className="block text-sm text-text-secondary mb-2">
                    Parent Experiment
                  </label>
                  <select
                    value={selectedExperimentId}
                    onChange={(e) => selectExperiment(e.target.value)}
                    disabled={isBatchActive || experimentsLoading}
                    className="w-full px-3 py-2 bg-surface-light rounded-lg focus-ring"
                  >
                    <option value="">Select experiment...</option>
                    {sortedExperiments.map((exp) => (
                      <option key={exp.id} value={exp.id}>
                        #{exp.id} - {(exp.results?.success_rate * 100 || 0).toFixed(1)}% success, {exp.results?.avg_reward?.toFixed(1) || 0} reward
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-text-secondary mt-1">
                    Select a high-performing experiment to refine (sorted by success rate)
                  </p>
                </div>

                {/* Scenario Level Override (New Mode Only) */}
                <div className="space-y-2">
                <label className="flex items-center gap-2 text-sm font-medium text-text-primary">
                  <input
                    type="checkbox"
                    checked={overrideScenarioLevel}
                    onChange={(e) => {
                      setOverrideScenarioLevel(e.target.checked)
                      if (e.target.checked && scenarioLevel === null) {
                        setScenarioLevel(2) // Default to 2 when enabling override
                      }
                    }}
                    disabled={isBatchActive}
                    className="rounded"
                  />
                  Override Scenario Level
                </label>
                {overrideScenarioLevel && (
                  <select
                    value={scenarioLevel ?? 2}
                    onChange={(e) => setScenarioLevel(parseInt(e.target.value))}
                    disabled={isBatchActive}
                    className="w-full bg-surface-light text-text-primary rounded-lg px-4 py-2 focus-ring"
                  >
                    <option value={0}>0 - Static Target (easiest)</option>
                    <option value={1}>1 - Moving Target</option>
                    <option value={2}>2 - Static Obstacles (default)</option>
                  </select>
                )}
                <p className="text-xs text-text-secondary">
                  {overrideScenarioLevel
                    ? "Override training difficulty level for refinement"
                    : "Inherit scenario level from parent experiment (default)"}
                </p>
              </div>
              </>
            ) : (
              <div>
                <label className="block text-sm text-text-secondary mb-2">
                  Refinement Set to Resume
                </label>
                <select
                  value={selectedRefinementSetId}
                  onChange={(e) => {
                    const setId = e.target.value
                    setSelectedRefinementSetId(setId)

                    // Auto-populate PPO parameters from selected refinement set
                    if (setId) {
                      const selectedSet = refinementSets.find(s => s.set_id === parseInt(setId))
                      if (selectedSet?.training_config) {
                        const config = selectedSet.training_config
                        if (config.learning_rate !== undefined) {
                          setLearningRate(config.learning_rate.toString())
                          setShowAdvanced(true)
                        }
                        if (config.batch_size !== undefined) {
                          setBatchSize(config.batch_size.toString())
                          setShowAdvanced(true)
                        }
                        if (config.n_epochs !== undefined) {
                          setNEpochs(config.n_epochs.toString())
                          setShowAdvanced(true)
                        }
                        if (config.clip_range !== undefined) {
                          setClipRange(config.clip_range.toString())
                          setShowAdvanced(true)
                        }
                        if (config.scenario_level !== undefined) {
                          setScenarioLevel(config.scenario_level)
                        }
                      }
                    }
                  }}
                  disabled={isBatchActive || refinementSetsLoading}
                  className="w-full px-3 py-2 bg-surface-light rounded-lg focus-ring"
                >
                  <option value="">Select refinement set...</option>
                  {refinementSets.map((set) => (
                    <option key={set.set_id} value={set.set_id}>
                      Set #{set.set_id} - Parent Exp #{set.parent_experiment_id} - {set.statistics?.completed_runs || 0}/{set.statistics?.total_runs || 0} runs
                      {set.training_config?.learning_rate && ` (LR: ${set.training_config.learning_rate})`}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-text-secondary mt-1">
                  Resume an interrupted refinement set
                </p>
                {selectedRefinementSetId && (() => {
                  const selectedSet = refinementSets.find(s => s.set_id === parseInt(selectedRefinementSetId))
                  const config = selectedSet?.training_config
                  const hasPPOParams = config && (
                    config.learning_rate !== undefined ||
                    config.batch_size !== undefined ||
                    config.n_epochs !== undefined ||
                    config.clip_range !== undefined
                  )
                  const hasScenarioLevel = config && config.scenario_level !== undefined

                  return (hasPPOParams || hasScenarioLevel) ? (
                    <div className="mt-2 p-2 bg-blue-500/10 border border-blue-500/30 rounded-lg">
                      <p className="text-xs text-blue-400 font-medium">
                        📋 Using stored parameters from refinement set
                      </p>
                      <div className="text-xs text-text-secondary mt-1 space-y-0.5">
                        {config.learning_rate !== undefined && <div>Learning Rate: {config.learning_rate}</div>}
                        {config.batch_size !== undefined && <div>Batch Size: {config.batch_size}</div>}
                        {config.n_epochs !== undefined && <div>N Epochs: {config.n_epochs}</div>}
                        {config.clip_range !== undefined && <div>Clip Range: {config.clip_range}</div>}
                        {hasScenarioLevel && (
                          <div>Scenario Level: {config.scenario_level} ({
                            config.scenario_level === 0 ? 'Static Target' :
                            config.scenario_level === 1 ? 'Moving Target' :
                            'Static Obstacles'
                          })</div>
                        )}
                      </div>
                    </div>
                  ) : null
                })()}
              </div>
            )}

            {/* Parameters */}
            <NumberInput
              label="Training Steps"
              value={trainSteps}
              onChange={setTrainSteps}
              min={10000}
              max={10000000}
              step={10000}
              disabled={isBatchActive}
              helpText="Steps per refinement run. Default: 2,000,000 (2x typical training)"
            />
            <NumberInput
              label="Test Episodes"
              value={testEpisodes}
              onChange={setTestEpisodes}
              min={10}
              max={1000}
              step={10}
              disabled={isBatchActive}
              helpText="Episodes to test each refined model. Default: 100"
            />
            <TextInput
              label="Seeds (comma-separated)"
              value={seeds}
              onChange={(value) => {
                setSeeds(value)
                validateSeeds(value)
              }}
              disabled={isBatchActive}
              placeholder="101,202,303,404,505,606,707,808"
              helpText={seedsError || "Comma-separated seed values. Default: 8 seeds"}
            />

            {/* Advanced Parameters Section */}
            <AdvancedParameters
              showAdvanced={showAdvanced}
              setShowAdvanced={setShowAdvanced}
              learningRate={learningRate}
              setLearningRate={setLearningRate}
              batchSize={batchSize}
              setBatchSize={setBatchSize}
              nEpochs={nEpochs}
              setNEpochs={setNEpochs}
              clipRange={clipRange}
              setClipRange={setClipRange}
              disabled={isBatchActive}
            />

            {/* Action Buttons */}
            <div className="flex gap-3 pt-4">
              {isBatchActive ? (
                <>
                  <Button
                    variant="danger"
                    onClick={() => {
                      if (confirm('Are you sure you want to cancel the refinement sets?')) {
                        cancelBatchMutation.mutate()
                      }
                    }}
                    loading={cancelBatchMutation.isPending}
                  >
                    Cancel Refinement
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={handleViewLogs}
                  >
                    <FileText className="w-4 h-4" />
                    View Logs
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    onClick={() => startBatchMutation.mutate()}
                    loading={startBatchMutation.isPending}
                    disabled={!!seedsError || (mode === 'new' && !selectedExperimentId) || (mode === 'resume' && !selectedRefinementSetId)}
                  >
                    <Zap className="w-4 h-4" />
                    Start Refinement
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={handleResetToDefaults}
                  >
                    Reset to Defaults
                  </Button>
                  {batchStatus?.status === 'completed' && (
                    <Button
                      variant="secondary"
                      onClick={handleViewLogs}
                    >
                      <FileText className="w-4 h-4" />
                      View Logs
                    </Button>
                  )}
                </>
              )}
            </div>

            {/* Status Messages */}
            {isBatchActive && (
              <div>
                <div className="flex items-center gap-3 p-4 bg-primary/10 rounded-lg">
                  <LoadingSpinner size="sm" />
                  <span>{statusMessage}</span>
                </div>
                {progress && <ProgressBar progress={{
                  percentage: progress.percentage,
                  message: progress.message,
                  stage: progress.stage
                }} />}
                {progress && progress.best_run_so_far && (
                  <div className="mt-3 flex items-center gap-2 p-3 bg-success/10 rounded-lg border border-success/20 text-sm">
                    <CheckCircle2 className="w-4 h-4 text-success flex-shrink-0" />
                    <span className="text-success">
                      Latest: Experiment #{progress.best_run_so_far.experiment_id} (seed={progress.best_run_so_far.seed})
                    </span>
                  </div>
                )}
              </div>
            )}

            {batchStatus?.status === 'completed' && batchStatus.return_code === 0 && (
              <div className="space-y-3">
                <div className="flex items-center gap-3 p-4 bg-success/10 rounded-lg">
                  <CheckCircle2 className="w-5 h-5 text-success" />
                  <span className="text-success">{statusMessage}</span>
                </div>
                <Button
                  onClick={handleNavigateToList}
                  className="w-full"
                >
                  <ArrowRight className="w-4 h-4" />
                  View Results in Refinement Sets List
                </Button>
              </div>
            )}

            {(batchStatus?.status === 'completed' || batchStatus?.status === 'failed') && batchStatus.return_code !== 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between p-4 bg-error/10 rounded-lg">
                  <div className="flex items-center gap-3">
                    <AlertCircle className="w-5 h-5 text-error" />
                    <span className="text-error">{statusMessage}</span>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={handleViewLogs}
                  >
                    <FileText className="w-4 h-4" />
                    View Logs
                  </Button>
                </div>
              </div>
            )}

            {statusMessage && !isBatchActive && batchStatus?.status !== 'completed' && batchStatus?.status !== 'failed' && (
              <div className="p-4 bg-surface-light rounded-lg">
                <p className="text-sm font-mono">{statusMessage}</p>
              </div>
            )}
          </div>
        </Card>

        {/* Info Card */}
        <Card title="About Refinement Sets">
          <div className="space-y-4">
            <div>
              <h3 className="font-semibold mb-2">What is a Refinement Set?</h3>
              <p className="text-text-secondary text-sm mb-2">
                A refinement set continues training from an existing high-performing model using multiple random seeds for statistical robustness.
              </p>
              <p className="text-text-secondary text-sm">
                Each refinement run resumes from the same parent model checkpoint but uses a different random seed, providing confidence in the improvement.
              </p>
            </div>
            <div>
              <h3 className="font-semibold mb-2">When to Use Refinement Sets?</h3>
              <ul className="text-text-secondary text-sm space-y-1">
                <li>• You have a promising experiment that needs more training</li>
                <li>• You want to verify improvements with statistical confidence</li>
                <li>• You want to reduce variance through multi-seed validation</li>
              </ul>
            </div>
            <div>
              <h3 className="font-semibold mb-2">Default Configuration</h3>
              <ul className="text-text-secondary text-sm space-y-1">
                <li>• 8 seeds per refinement set</li>
                <li>• 2,000,000 training steps per run (2x typical training)</li>
                <li>• 100 test episodes per run</li>
              </ul>
            </div>
            <div>
              <h3 className="font-semibold mb-2">Estimated Duration</h3>
              <p className="text-text-secondary text-sm">
                With 8 seeds and 2M steps each, expect 2-3 hours for completion.
              </p>
            </div>
            <div>
              <h3 className="font-semibold mb-2">Resume Functionality</h3>
              <p className="text-text-secondary text-sm">
                If a refinement set is interrupted, use "Resume" mode to continue from where you left off.
              </p>
            </div>
          </div>
        </Card>
      </div>

      {/* Log Viewer Modal */}
      <LogViewer
        isOpen={showLogs}
        onClose={() => setShowLogs(false)}
        title="Refinement Sets Logs"
        logContent={refinementLogs?.logs || ''}
        logMetadata={refinementLogs?.metadata}
        isLoading={logsLoading}
        onRefresh={refetchLogs}
        onDownloadFull={handleDownloadFullLogs}
      />
    </div>
  )
}

export default RefinementSets
