/**
 * Batch Experiment Sets Page
 *
 * Run multiple experiment sets using multi-seed statistical validation
 */

import { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { Layers, X, AlertCircle, CheckCircle2, FileText, ArrowRight } from 'lucide-react'
import Card from '../components/Card'
import Button from '../components/Button'
import LoadingSpinner from '../components/LoadingSpinner'
import ProgressBar from '../components/ProgressBar'
import LogViewer from '../components/LogViewer'
import {
  startBatchExperimentSets,
  getBatchExperimentSetsStatus,
  cancelBatchExperimentSets,
  getBatchExperimentSetsLogs,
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

function BatchExperimentSets() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  // Form state
  const [numSets, setNumSets] = useState(10)
  const [trainSteps, setTrainSteps] = useState(200000)
  const [testEpisodes, setTestEpisodes] = useState(100)
  const [seeds, setSeeds] = useState("101,202,303,404,505,606,707,808,909,1010")
  const [namePrefix, setNamePrefix] = useState("batch_set")
  const [resume, setResume] = useState(false)
  const [scenarioLevel, setScenarioLevel] = useState(2)

  // UI state
  const [isPolling, setIsPolling] = useState(false)
  const [showLogs, setShowLogs] = useState(false)
  const [statusMessage, setStatusMessage] = useState('')
  const [seedsError, setSeedsError] = useState('')

  // Poll batch experiment sets status
  const { data: batchStatus, refetch: refetchStatus } = useQuery({
    queryKey: ['batchExperimentSetsStatus'],
    queryFn: getBatchExperimentSetsStatus,
    refetchInterval: isPolling ? 3000 : false,
  })

  const isBatchActive = batchStatus?.status === 'running'

  // Poll batch experiment sets logs when viewing
  const { data: batchLogs, isLoading: logsLoading, refetch: refetchLogs } = useQuery({
    queryKey: ['batchExperimentSetsLogs'],
    queryFn: () => getBatchExperimentSetsLogs(),
    enabled: showLogs,
    refetchInterval: (showLogs && isBatchActive) ? 2000 : false,
  })

  // Start polling if batch experiment sets are running
  useEffect(() => {
    if (batchStatus?.status === 'running') {
      setIsPolling(true)
      setStatusMessage(`Batch experiment sets in progress... (PID: ${batchStatus.pid})`)
    } else if (batchStatus?.status === 'completed') {
      setIsPolling(false)
      if (batchStatus.return_code === 0) {
        setStatusMessage('Batch experiment sets completed successfully!')
        // Invalidate experiment sets query to show the new sets
        queryClient.invalidateQueries({ queryKey: ['experimentSets'] })
      } else {
        setStatusMessage(`Batch experiment sets failed with exit code ${batchStatus.return_code}`)
      }
    } else if (batchStatus?.status === 'failed') {
      setIsPolling(false)
      setStatusMessage(`Batch experiment sets failed with exit code ${batchStatus.return_code}`)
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

  // Start batch experiment sets mutation
  const startBatchMutation = useMutation({
    mutationFn: () => {
      if (!validateSeeds(seeds)) {
        throw new Error('Invalid seeds format')
      }
      return startBatchExperimentSets({
        num_sets: numSets,
        train_steps: trainSteps,
        test_episodes: testEpisodes,
        seeds,
        name_prefix: namePrefix,
        resume,
        scenario_level: scenarioLevel
      })
    },
    onSuccess: (data) => {
      setStatusMessage(`Batch experiment sets started (PID: ${data.pid}). Running ${numSets} sets with ${data.seeds_count} seeds each...`)
      setIsPolling(true)
      refetchStatus()
    },
    onError: (error) => {
      setStatusMessage(`Failed to start batch experiment sets: ${error.message}`)
    }
  })

  // Cancel batch experiment sets mutation
  const cancelBatchMutation = useMutation({
    mutationFn: cancelBatchExperimentSets,
    onSuccess: () => {
      setStatusMessage('Batch experiment sets cancelled.')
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
    setNumSets(10)
    setTrainSteps(200000)
    setTestEpisodes(100)
    setSeeds("101,202,303,404,505,606,707,808,909,1010")
    setNamePrefix("batch_set")
    setResume(false)
    setScenarioLevel(2)
  }

  const handleNavigateToSets = () => {
    navigate('/experiment-sets')
  }

  const handleDownloadFullLogs = () => {
    const params = new URLSearchParams({ tail: '0' })
    window.open(`/api/experiment-sets/batch/logs?${params}`, '_blank')
  }

  const progress = batchStatus?.progress

  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold">Run Batch Experiment Sets</h1>
        <p className="text-text-secondary mt-1">
          Run overnight batch optimization with multi-seed statistical robustness
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Main Content Card */}
        <Card title="Batch Experiment Sets">
          <div className="space-y-4">
            {/* Parameters */}
            <NumberInput
              label="Number of Sets"
              value={numSets}
              onChange={setNumSets}
              min={1}
              max={500}
              step={1}
              disabled={isBatchActive}
              helpText="How many experiment sets to run. Default: 10"
            />
            <NumberInput
              label="Training Steps"
              value={trainSteps}
              onChange={setTrainSteps}
              min={10000}
              max={10000000}
              step={10000}
              disabled={isBatchActive}
              helpText="Steps per experiment. Default: 200,000"
            />
            <NumberInput
              label="Test Episodes"
              value={testEpisodes}
              onChange={setTestEpisodes}
              min={10}
              max={1000}
              step={10}
              disabled={isBatchActive}
              helpText="Episodes to test each model. Default: 100"
            />
            <TextInput
              label="Seeds (comma-separated)"
              value={seeds}
              onChange={(value) => {
                setSeeds(value)
                validateSeeds(value)
              }}
              disabled={isBatchActive}
              placeholder="101,202,303,404,505,606,707,808,909,1010"
              helpText={seedsError || "Comma-separated seed values for statistical validation. Default: 10 seeds"}
            />
            <div className="space-y-2">
              <label className="block text-sm font-medium text-text-primary">
                Scenario Level
              </label>
              <select
                value={scenarioLevel}
                onChange={(e) => setScenarioLevel(parseInt(e.target.value))}
                disabled={isBatchActive}
                className="w-full bg-surface-light text-text-primary rounded-lg px-4 py-2 focus-ring"
              >
                <option value={0}>0 - Static Target (easiest)</option>
                <option value={1}>1 - Moving Target</option>
                <option value={2}>2 - Static Obstacles (default)</option>
              </select>
              <p className="text-xs text-text-secondary mt-1">
                Training difficulty level for all experiments in all sets
              </p>
            </div>
            <TextInput
              label="Name Prefix"
              value={namePrefix}
              onChange={setNamePrefix}
              disabled={isBatchActive}
              placeholder="batch_set"
              helpText="Prefix for experiment set names. Default: batch_set"
            />
            <div>
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={resume}
                  onChange={(e) => setResume(e.target.checked)}
                  disabled={isBatchActive}
                  className="w-4 h-4 rounded focus-ring"
                />
                <span className="text-sm text-text-secondary">
                  Resume from last completed set
                </span>
              </label>
              <p className="text-xs text-text-secondary mt-1 ml-7">
                Skip already completed sets and continue from where you left off
              </p>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-3 pt-4">
              {isBatchActive ? (
                <>
                  <Button
                    variant="danger"
                    onClick={() => {
                      if (confirm('Are you sure you want to cancel the batch experiment sets?')) {
                        cancelBatchMutation.mutate()
                      }
                    }}
                    loading={cancelBatchMutation.isPending}
                  >
                    Cancel Batch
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
                    disabled={!!seedsError}
                  >
                    <Layers className="w-4 h-4" />
                    Start Batch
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
                  percentage: progress.set_percentage,
                  message: progress.message,
                  stage: progress.stage
                }} />}
                {progress && progress.best_set_so_far && (
                  <div className="mt-3 flex items-center gap-2 p-3 bg-success/10 rounded-lg border border-success/20 text-sm">
                    <CheckCircle2 className="w-4 h-4 text-success flex-shrink-0" />
                    <span className="text-success">
                      Best: Set #{progress.best_set_so_far.set_id} - {(progress.best_set_so_far.median_success_rate * 100).toFixed(1)}% success, {progress.best_set_so_far.median_avg_reward.toFixed(2)} reward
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
                  onClick={handleNavigateToSets}
                  className="w-full"
                >
                  <ArrowRight className="w-4 h-4" />
                  View Results in Experiment Sets Tab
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
        <Card title="About Batch Experiment Sets">
          <div className="space-y-4">
            <div>
              <h3 className="font-semibold mb-2">What is Multi-Seed Statistical Validation?</h3>
              <p className="text-text-secondary text-sm mb-2">
                Each experiment set runs X experiments with N different random seeds (default: 10 seeds).
                This provides statistical robustness by testing each hyperparameter configuration multiple times.
              </p>
              <p className="text-text-secondary text-sm">
                The median performance across seeds is used to rank sets, reducing the impact of lucky/unlucky runs.
              </p>
            </div>
            <div>
              <h3 className="font-semibold mb-2">Default Configuration</h3>
              <ul className="text-text-secondary text-sm space-y-1">
                <li>• 10 experiment sets</li>
                <li>• 10 seeds per set (101, 202, 303, 404, 505, 606, 707, 808, 909, 1010)</li>
                <li>• 200,000 training steps per experiment</li>
                <li>• 100 test episodes per experiment</li>
              </ul>
            </div>
            <div>
              <h3 className="font-semibold mb-2">Estimated Duration</h3>
              <p className="text-text-secondary text-sm mb-2">
                Total experiments = Sets × Seeds (e.g., 10 sets × 10 seeds = 100 experiments)
              </p>
              <p className="text-text-secondary text-sm">
                With default settings, expect ~2-3 hours for completion. Perfect for overnight runs.
              </p>
            </div>
            <div>
              <h3 className="font-semibold mb-2">Resume Functionality</h3>
              <p className="text-text-secondary text-sm">
                If a batch is interrupted, enable "Resume" to skip already completed sets and continue from where you left off.
              </p>
            </div>
          </div>
        </Card>
      </div>

      {/* Log Viewer Modal */}
      <LogViewer
        isOpen={showLogs}
        onClose={() => setShowLogs(false)}
        title="Batch Experiment Sets Logs"
        logContent={batchLogs?.logs || ''}
        logMetadata={batchLogs?.metadata}
        isLoading={logsLoading}
        onRefresh={refetchLogs}
        onDownloadFull={handleDownloadFullLogs}
      />
    </div>
  )
}

export default BatchExperimentSets
