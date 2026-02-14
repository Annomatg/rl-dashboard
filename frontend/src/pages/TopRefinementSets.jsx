/**
 * Top Refinement Sets Page
 *
 * Run refinement sets for top experiments from various sources.
 * Selects the best experiments/sets and runs multi-seed refinement on each.
 */

import { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { TrendingUp, X, AlertCircle, CheckCircle2, FileText } from 'lucide-react'
import Card from '../components/Card'
import Button from '../components/Button'
import LoadingSpinner from '../components/LoadingSpinner'
import ProgressBar from '../components/ProgressBar'
import AdvancedParameters from '../components/AdvancedParameters'
import LogViewer from '../components/LogViewer'
import { validatePPOParameters } from '../utils/ppoValidation'
import {
  startTopRefinementSets,
  getTopRefinementSetsStatus,
  cancelTopRefinementSets,
  getTopRefinementSetsLogs,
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

function SelectInput({ label, value, onChange, options, disabled, helpText }) {
  return (
    <div>
      <label className="block text-sm text-text-secondary mb-2">
        {label}
      </label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className="w-full bg-surface-light text-text-primary rounded-lg px-4 py-2 focus-ring"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {helpText && (
        <p className="text-xs text-text-secondary mt-1">{helpText}</p>
      )}
    </div>
  )
}

function TopRefinementSets() {
  const queryClient = useQueryClient()

  // Form state
  const [source, setSource] = useState('experiments')
  const [sortBy, setSortBy] = useState('score')
  const [topN, setTopN] = useState(5)
  const [trainSteps, setTrainSteps] = useState(2000000)
  const [testEpisodes, setTestEpisodes] = useState(100)
  const [seeds, setSeeds] = useState("101,202,303,404,505,606,707,808")
  const [resume, setResume] = useState(false)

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

  // Poll top refinement sets status
  const { data: batchStatus, refetch: refetchStatus } = useQuery({
    queryKey: ['topRefinementSetsStatus'],
    queryFn: getTopRefinementSetsStatus,
    refetchInterval: isPolling ? 3000 : false,
  })

  const isBatchActive = batchStatus?.status === 'running'

  // Poll top refinement sets logs when viewing
  const { data: topRefinementLogs, isLoading: logsLoading, refetch: refetchLogs } = useQuery({
    queryKey: ['topRefinementSetsLogs'],
    queryFn: () => getTopRefinementSetsLogs(),
    enabled: showLogs,
    refetchInterval: (showLogs && isBatchActive) ? 2000 : false,
  })

  // Start polling if top refinement sets are running
  useEffect(() => {
    if (batchStatus?.status === 'running') {
      setIsPolling(true)
      setStatusMessage(`Top refinement sets in progress... (PID: ${batchStatus.pid})`)
    } else if (batchStatus?.status === 'completed') {
      setIsPolling(false)
      if (batchStatus.return_code === 0) {
        setStatusMessage('Top refinement sets completed successfully!')
        // Invalidate queries to refresh data
        queryClient.invalidateQueries(['refinementSets'])
        queryClient.invalidateQueries(['experiments'])
      } else {
        setStatusMessage(`Top refinement sets failed with return code ${batchStatus.return_code}`)
      }
    } else if (batchStatus?.status === 'failed') {
      setIsPolling(false)
      setStatusMessage(`Top refinement sets failed with return code ${batchStatus.return_code}`)
    }
  }, [batchStatus, queryClient])

  // Validate seeds format
  useEffect(() => {
    const seedList = seeds.split(',').map(s => s.trim()).filter(s => s)
    const allValid = seedList.every(s => /^\d+$/.test(s))

    if (seedList.length === 0) {
      setSeedsError('At least one seed is required')
    } else if (!allValid) {
      setSeedsError('All seeds must be positive integers')
    } else {
      setSeedsError('')
    }
  }, [seeds])

  // Start mutation
  const startMutation = useMutation({
    mutationFn: startTopRefinementSets,
    onSuccess: (data) => {
      setStatusMessage(`Started top refinement sets (PID: ${data.pid})`)
      setIsPolling(true)
      refetchStatus()
    },
    onError: (error) => {
      setStatusMessage(`Failed to start: ${error.message}`)
    },
  })

  // Cancel mutation
  const cancelMutation = useMutation({
    mutationFn: cancelTopRefinementSets,
    onSuccess: () => {
      setStatusMessage('Top refinement sets cancelled')
      setIsPolling(false)
      refetchStatus()
    },
    onError: (error) => {
      setStatusMessage(`Failed to cancel: ${error.message}`)
    },
  })

  const handleStart = () => {
    // Validate seeds
    if (seedsError) {
      setStatusMessage('Please fix seed errors before starting')
      return
    }

    // Validate PPO parameters
    const ppoParams = {
      learningRate: learningRate || null,
      batchSize: batchSize || null,
      nEpochs: nEpochs || null,
      clipRange: clipRange || null,
    }

    const ppoErrors = validatePPOParameters(ppoParams)
    if (ppoErrors.length > 0) {
      setStatusMessage(`PPO validation errors: ${ppoErrors.join(', ')}`)
      return
    }

    startMutation.mutate({
      top_n: topN,
      train_steps: trainSteps,
      test_episodes: testEpisodes,
      source,
      sort_by: sortBy,
      seeds,
      resume,
      learningRate: learningRate || undefined,
      batchSize: batchSize ? parseInt(batchSize) : undefined,
      nEpochs: nEpochs ? parseInt(nEpochs) : undefined,
      clipRange: clipRange ? parseFloat(clipRange) : undefined,
      scenario_level: overrideScenarioLevel ? scenarioLevel : undefined,
    })
  }

  const handleCancel = () => {
    cancelMutation.mutate()
  }

  const handleDownloadFullLogs = () => {
    const params = new URLSearchParams({ tail: '0' })
    window.open(`/api/top-refinement-sets/logs?${params}`, '_blank')
  }

  // Calculate seed count for display
  const seedCount = seeds.split(',').filter(s => s.trim()).length

  // Source options
  const sourceOptions = [
    { value: 'experiments', label: 'Experiments' },
    { value: 'experiment-sets', label: 'Experiment Sets' },
    { value: 'refinement-sets', label: 'Refinement Sets' },
  ]

  // Sort by options
  const sortByOptions = [
    { value: 'score', label: 'Score' },
    { value: 'success', label: 'Success Rate' },
    { value: 'reward', label: 'Avg Reward' },
  ]

  // Scenario level options
  const scenarioLevelOptions = [
    { value: 0, label: 'Level 0 - Easy' },
    { value: 1, label: 'Level 1 - Medium' },
    { value: 2, label: 'Level 2 - Hard' },
  ]

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-text-primary flex items-center gap-3">
            <TrendingUp className="w-8 h-8 text-accent-primary" />
            Top Refinement Sets
          </h1>
          <p className="text-text-secondary mt-1">
            Run refinement sets for top experiments from various sources
          </p>
        </div>
      </div>

      {/* Configuration Card */}
      <Card>
        <div className="space-y-6">
          <div>
            <h2 className="text-xl font-bold text-text-primary mb-4">Configuration</h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Source Selection */}
              <SelectInput
                label="Source"
                value={source}
                onChange={setSource}
                options={sourceOptions}
                disabled={isBatchActive}
                helpText="Select the source to pick top experiments from"
              />

              {/* Sort By (only shown for experiments source) */}
              {source === 'experiments' && (
                <SelectInput
                  label="Sort By"
                  value={sortBy}
                  onChange={setSortBy}
                  options={sortByOptions}
                  disabled={isBatchActive}
                  helpText="Metric to use for ranking experiments"
                />
              )}

              {/* Top N */}
              <NumberInput
                label="Top N"
                value={topN}
                onChange={setTopN}
                min={1}
                max={50}
                step={1}
                disabled={isBatchActive}
                helpText="Number of top experiments to refine"
              />

              {/* Training Steps */}
              <NumberInput
                label="Training Steps"
                value={trainSteps}
                onChange={setTrainSteps}
                min={10000}
                max={10000000}
                step={100000}
                disabled={isBatchActive}
                helpText="Total timesteps for each refinement run"
              />

              {/* Test Episodes */}
              <NumberInput
                label="Test Episodes"
                value={testEpisodes}
                onChange={setTestEpisodes}
                min={10}
                max={1000}
                step={10}
                disabled={isBatchActive}
                helpText="Episodes to test each trained model"
              />

              {/* Seeds */}
              <TextInput
                label="Seeds"
                value={seeds}
                onChange={setSeeds}
                disabled={isBatchActive}
                placeholder="101,202,303,404"
                helpText={`${seedCount} seeds (comma-separated)`}
              />
            </div>

            {seedsError && (
              <div className="mt-4 p-3 bg-error/10 border border-error rounded-lg flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-error flex-shrink-0" />
                <span className="text-sm text-error">{seedsError}</span>
              </div>
            )}
          </div>

          {/* Resume Checkbox */}
          <div className="flex items-center gap-3">
            <input
              type="checkbox"
              id="resume"
              checked={resume}
              onChange={(e) => setResume(e.target.checked)}
              disabled={isBatchActive}
              className="w-4 h-4 text-accent-primary bg-surface-light border-border rounded focus:ring-2 focus:ring-accent-primary"
            />
            <label htmlFor="resume" className="text-sm text-text-secondary">
              Resume from previous incomplete run
            </label>
          </div>

          {/* Scenario Level Override */}
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                id="overrideScenarioLevel"
                checked={overrideScenarioLevel}
                onChange={(e) => setOverrideScenarioLevel(e.target.checked)}
                disabled={isBatchActive}
                className="w-4 h-4 text-accent-primary bg-surface-light border-border rounded focus:ring-2 focus:ring-accent-primary"
              />
              <label htmlFor="overrideScenarioLevel" className="text-sm text-text-secondary">
                Override scenario level
              </label>
            </div>

            {overrideScenarioLevel && (
              <SelectInput
                label="Scenario Level"
                value={scenarioLevel ?? 2}
                onChange={(val) => setScenarioLevel(parseInt(val))}
                options={scenarioLevelOptions}
                disabled={isBatchActive}
                helpText="Override the scenario difficulty level"
              />
            )}
          </div>

          {/* Advanced Parameters */}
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
          <div className="flex items-center gap-3 pt-4 border-t border-border">
            <Button
              onClick={handleStart}
              disabled={isBatchActive || !!seedsError || startMutation.isPending}
              className="flex items-center gap-2"
            >
              {startMutation.isPending ? (
                <>
                  <LoadingSpinner size="sm" />
                  Starting...
                </>
              ) : (
                <>
                  <TrendingUp className="w-4 h-4" />
                  Start Top Refinement Sets
                </>
              )}
            </Button>

            {isBatchActive && (
              <Button
                onClick={handleCancel}
                variant="secondary"
                disabled={cancelMutation.isPending}
                className="flex items-center gap-2"
              >
                <X className="w-4 h-4" />
                Cancel
              </Button>
            )}

            <Button
              onClick={() => setShowLogs(!showLogs)}
              variant="secondary"
              className="flex items-center gap-2"
            >
              <FileText className="w-4 h-4" />
              {showLogs ? 'Hide Logs' : 'View Logs'}
            </Button>
          </div>
        </div>
      </Card>

      {/* Status Card */}
      {(batchStatus?.status !== 'idle' || statusMessage) && (
        <Card>
          <div className="space-y-4">
            <h2 className="text-xl font-bold text-text-primary">Status</h2>

            {/* Status Message */}
            {statusMessage && (
              <div
                className={`p-3 rounded-lg flex items-center gap-2 ${
                  statusMessage.includes('completed successfully')
                    ? 'bg-success/10 border border-success'
                    : statusMessage.includes('failed') || statusMessage.includes('Failed')
                    ? 'bg-error/10 border border-error'
                    : 'bg-accent-primary/10 border border-accent-primary'
                }`}
              >
                {statusMessage.includes('completed successfully') ? (
                  <CheckCircle2 className="w-4 h-4 text-success flex-shrink-0" />
                ) : statusMessage.includes('failed') || statusMessage.includes('Failed') ? (
                  <AlertCircle className="w-4 h-4 text-error flex-shrink-0" />
                ) : (
                  <LoadingSpinner size="sm" />
                )}
                <span className="text-sm">{statusMessage}</span>
              </div>
            )}

            {/* Progress Information */}
            {batchStatus?.progress && (
              <div className="space-y-3">
                {/* Combined Progress Bar */}
                <ProgressBar
                  progress={{
                    percentage: batchStatus.progress.seed_percentage || batchStatus.progress.set_percentage,
                    message: batchStatus.progress.message
                  }}
                />

                {/* Progress Details */}
                <div className="text-sm text-text-secondary space-y-1">
                  <div>Set: {batchStatus.progress.current_set} / {batchStatus.progress.total_sets}</div>
                  {batchStatus.progress.current_seed > 0 && (
                    <div>Run: {batchStatus.progress.current_seed} / {batchStatus.progress.total_seeds}</div>
                  )}
                  {batchStatus.progress.source_label && (
                    <div className="text-xs">Current: {batchStatus.progress.source_label}</div>
                  )}
                </div>

                {/* Completed/Failed Counts */}
                {(batchStatus.progress.completed_count > 0 || batchStatus.progress.failed_count > 0) && (
                  <div className="flex gap-4 text-sm">
                    {batchStatus.progress.completed_count > 0 && (
                      <span className="text-success">
                        ✓ {batchStatus.progress.completed_count} completed
                      </span>
                    )}
                    {batchStatus.progress.failed_count > 0 && (
                      <span className="text-error">
                        ✗ {batchStatus.progress.failed_count} failed
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </Card>
      )}

      {/* Log Viewer */}
      <LogViewer
        isOpen={showLogs}
        onClose={() => setShowLogs(false)}
        title="Top Refinement Sets Logs"
        logContent={topRefinementLogs?.logs || ''}
        logMetadata={topRefinementLogs?.metadata}
        isLoading={logsLoading}
        onRefresh={refetchLogs}
        onDownloadFull={handleDownloadFullLogs}
      />
    </div>
  )
}

export default TopRefinementSets
