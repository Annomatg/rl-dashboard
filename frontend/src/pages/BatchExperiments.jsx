/**
 * Batch Experiments Page
 *
 * Run multiple experiments using Bayesian Optimization to find optimal hyperparameters
 */

import { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Layers, X, AlertCircle, CheckCircle2, FileText, Trash2, ExternalLink } from 'lucide-react'
import Card from '../components/Card'
import Button from '../components/Button'
import LoadingSpinner from '../components/LoadingSpinner'
import ProgressBar from '../components/ProgressBar'
import {
  startBatchExperiments,
  getBatchExperimentsStatus,
  cancelBatchExperiments,
  getBatchExperimentsLogs,
  resetExperiments,
  launchTensorBoard,
  stopTensorBoard,
  getTensorBoardStatus,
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

function BatchExperiments() {
  const queryClient = useQueryClient()

  // Form state
  const [experiments, setExperiments] = useState(10)
  const [trainSteps, setTrainSteps] = useState(200000)
  const [testEpisodes, setTestEpisodes] = useState(100)

  // UI state
  const [isPolling, setIsPolling] = useState(false)
  const [showLogs, setShowLogs] = useState(false)
  const [logs, setLogs] = useState('')
  const [statusMessage, setStatusMessage] = useState('')
  const [resetOutput, setResetOutput] = useState('')

  // Poll batch experiments status
  const { data: batchStatus, refetch: refetchStatus } = useQuery({
    queryKey: ['batchExperimentsStatus'],
    queryFn: getBatchExperimentsStatus,
    refetchInterval: isPolling ? 2000 : false,
  })

  // TensorBoard status
  const { data: tbStatus, refetch: refetchTbStatus } = useQuery({
    queryKey: ['tensorboardStatus'],
    queryFn: getTensorBoardStatus,
  })

  // Start polling if batch experiments are running
  useEffect(() => {
    if (batchStatus?.status === 'running') {
      setIsPolling(true)
      setStatusMessage(`Batch experiments in progress... (PID: ${batchStatus.pid})`)
    } else if (batchStatus?.status === 'completed') {
      setIsPolling(false)
      if (batchStatus.return_code === 0) {
        setStatusMessage('Batch experiments completed successfully! Check the experiments page for results.')
        // Invalidate experiments query to show the new experiments
        queryClient.invalidateQueries({ queryKey: ['experiments'] })
      } else {
        setStatusMessage(`Batch experiments failed with exit code ${batchStatus.return_code}`)
      }
    } else if (batchStatus?.status === 'failed') {
      setIsPolling(false)
      setStatusMessage(`Batch experiments failed with exit code ${batchStatus.return_code}`)
    } else if (batchStatus?.status === 'idle') {
      setIsPolling(false)
    }
  }, [batchStatus?.status, batchStatus?.return_code, batchStatus?.pid, queryClient])

  // Check status on mount
  useEffect(() => {
    refetchStatus()
  }, [refetchStatus])

  // Start batch experiments mutation
  const startBatchMutation = useMutation({
    mutationFn: () => startBatchExperiments({
      experiments,
      train_steps: trainSteps,
      test_episodes: testEpisodes,
    }),
    onSuccess: (data) => {
      setStatusMessage(`Batch experiments started (PID: ${data.pid}). Running ${experiments} experiments...`)
      setIsPolling(true)
      refetchStatus()
    },
    onError: (error) => {
      setStatusMessage(`Failed to start batch experiments: ${error.message}`)
    }
  })

  // Cancel batch experiments mutation
  const cancelBatchMutation = useMutation({
    mutationFn: cancelBatchExperiments,
    onSuccess: () => {
      setStatusMessage('Batch experiments cancelled.')
      setIsPolling(false)
      refetchStatus()
    },
    onError: (error) => {
      setStatusMessage(`Failed to cancel: ${error.message}`)
    }
  })

  // Reset mutation
  const resetMutation = useMutation({
    mutationFn: () => resetExperiments(),
    onSuccess: (data) => {
      setResetOutput(`Reset complete. Backup: ${data.backup_path || 'N/A'}. Deleted ${data.deleted_images} images.`)
      queryClient.invalidateQueries({ queryKey: ['experiments'] })
      queryClient.invalidateQueries({ queryKey: ['bestExperiment'] })
    },
    onError: (error) => {
      setResetOutput(`Reset failed: ${error.message}`)
    },
  })

  // TensorBoard launch/stop mutations
  const launchTbMutation = useMutation({
    mutationFn: launchTensorBoard,
    onSuccess: (data) => {
      refetchTbStatus()
      if (data.url) {
        window.open(data.url, '_blank')
      }
    },
  })

  const stopTbMutation = useMutation({
    mutationFn: stopTensorBoard,
    onSuccess: () => {
      refetchTbStatus()
    },
  })

  const handleViewLogs = async () => {
    try {
      const logsData = await getBatchExperimentsLogs()
      setLogs(logsData.logs || 'No logs available')
      setShowLogs(true)
    } catch (error) {
      setLogs(`Failed to load logs: ${error.message}`)
      setShowLogs(true)
    }
  }

  const handleResetToDefaults = () => {
    setExperiments(10)
    setTrainSteps(200000)
    setTestEpisodes(100)
  }

  const handleReset = () => {
    if (confirm('Are you sure you want to reset ALL experiments? A backup will be created first.')) {
      resetMutation.mutate()
    }
  }

  const isBatchActive = batchStatus?.status === 'running'
  const isTbRunning = tbStatus?.status === 'running'

  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold">Run Batch Experiments</h1>
        <p className="text-text-secondary mt-1">
          Use Bayesian Optimization to run multiple experiments and find optimal hyperparameters
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Main Content Card */}
        <Card title="Batch Experiments">
          <div className="space-y-4">
            {/* Parameters */}
            <NumberInput
              label="Number of Experiments"
              value={experiments}
              onChange={setExperiments}
              min={1}
              max={100}
              step={1}
              disabled={isBatchActive}
              helpText="How many experiments to run. Default: 10"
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

            {/* Action Buttons */}
            <div className="flex gap-3 pt-4">
              {isBatchActive ? (
                <Button
                  variant="danger"
                  onClick={() => {
                    if (confirm('Are you sure you want to cancel the batch experiments?')) {
                      cancelBatchMutation.mutate()
                    }
                  }}
                  loading={cancelBatchMutation.isPending}
                >
                  Cancel Batch
                </Button>
              ) : (
                <>
                  <Button
                    onClick={() => startBatchMutation.mutate()}
                    loading={startBatchMutation.isPending}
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
                </>
              )}
              {!isBatchActive && batchStatus?.status === 'completed' && (
                <Button
                  variant="secondary"
                  onClick={handleViewLogs}
                >
                  <FileText className="w-4 h-4" />
                  View Logs
                </Button>
              )}
            </div>

            {/* Status Messages */}
            {isBatchActive && (
              <div>
                <div className="flex items-center gap-3 p-4 bg-primary/10 rounded-lg">
                  <LoadingSpinner size="sm" />
                  <span>{statusMessage}</span>
                </div>
                {batchStatus?.progress && <ProgressBar progress={batchStatus.progress} />}
              </div>
            )}

            {batchStatus?.status === 'completed' && batchStatus.return_code === 0 && (
              <div className="flex items-center gap-3 p-4 bg-success/10 rounded-lg">
                <CheckCircle2 className="w-5 h-5 text-success" />
                <span className="text-success">{statusMessage}</span>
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

        {/* TensorBoard Card */}
        <Card title="TensorBoard">
          <div className="space-y-4">
            {/* Status */}
            <div className="flex items-center gap-3">
              <div className={`w-3 h-3 rounded-full ${isTbRunning ? 'bg-success' : 'bg-text-secondary'}`} />
              <span>{isTbRunning ? 'Running' : 'Stopped'}</span>
              {isTbRunning && tbStatus?.url && (
                <a
                  href={tbStatus.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary hover:underline text-sm flex items-center gap-1"
                >
                  <ExternalLink className="w-4 h-4" />
                  {tbStatus.url}
                </a>
              )}
            </div>

            {/* Description */}
            <p className="text-text-secondary text-sm">
              TensorBoard visualizes training metrics, losses, and other data logged during batch experiments.
              Monitor your optimization progress in real-time.
            </p>

            {/* Action Buttons */}
            <div className="flex gap-3 pt-4">
              {isTbRunning ? (
                <>
                  <Button
                    variant="danger"
                    onClick={() => stopTbMutation.mutate()}
                    loading={stopTbMutation.isPending}
                  >
                    Stop TensorBoard
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => window.open(tbStatus?.url || 'http://localhost:6006', '_blank')}
                  >
                    <ExternalLink className="w-4 h-4" />
                    Open in Browser
                  </Button>
                </>
              ) : (
                <Button
                  onClick={() => launchTbMutation.mutate()}
                  loading={launchTbMutation.isPending}
                >
                  <ExternalLink className="w-4 h-4" />
                  Launch TensorBoard
                </Button>
              )}
            </div>
          </div>
        </Card>

        {/* Info Card */}
        <Card title="About Batch Experiments" className="lg:col-span-2">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h3 className="font-semibold mb-2">What is Batch Optimization?</h3>
              <p className="text-text-secondary text-sm mb-2">
                Batch experiments use Bayesian Optimization to automatically explore different hyperparameter
                combinations and find the best performing configuration.
              </p>
              <p className="text-text-secondary text-sm">
                This is an automated process that runs multiple training sessions with different parameters,
                tests each model, and uses the results to suggest better parameters for the next experiment.
              </p>
            </div>
            <div>
              <h3 className="font-semibold mb-2">How long does it take?</h3>
              <p className="text-text-secondary text-sm mb-2">
                Each experiment takes approximately the same time as a single training run (depends on training steps).
                For 10 experiments with 200,000 steps each, expect 30-60 minutes total.
              </p>
              <p className="text-text-secondary text-sm">
                The batch will automatically test each trained model with the specified number of test episodes
                to measure performance accurately.
              </p>
            </div>
          </div>
        </Card>

        {/* Danger Zone */}
        <Card title="Danger Zone" className="lg:col-span-2">
          <div className="space-y-4">
            <p className="text-text-secondary text-sm">
              Reset all experiments to start a new optimization campaign. This will:
            </p>
            <ul className="text-text-secondary text-sm list-disc list-inside space-y-1">
              <li>Create a timestamped backup of experiments.json</li>
              <li>Clear all experiment history</li>
              <li>Delete debug images and test results</li>
            </ul>

            <div className="pt-4">
              <Button
                variant="danger"
                onClick={handleReset}
                loading={resetMutation.isPending}
                disabled={isBatchActive}
              >
                <Trash2 className="w-4 h-4" />
                Reset All Experiments
              </Button>
            </div>

            {resetOutput && (
              <div className="p-4 bg-surface-light rounded-lg">
                <p className="text-sm font-mono">{resetOutput}</p>
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Logs Modal */}
      {showLogs && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-surface rounded-lg shadow-2xl max-w-4xl w-full max-h-[80vh] flex flex-col m-4">
            {/* Modal Header */}
            <div className="flex items-center justify-between p-4 border-b border-surface-light">
              <h2 className="text-lg font-bold">Batch Experiments Logs</h2>
              <button
                onClick={() => setShowLogs(false)}
                className="p-2 hover:bg-surface-light rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-4">
              <pre className="text-xs font-mono bg-background p-4 rounded-lg whitespace-pre-wrap">
                {logs}
              </pre>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-surface-light">
              <Button variant="secondary" onClick={() => setShowLogs(false)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default BatchExperiments
