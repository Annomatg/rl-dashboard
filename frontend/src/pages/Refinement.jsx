/**
 * Refinement Page
 *
 * Resume training on existing models with custom parameters
 */

import { useState, useEffect } from 'react'
import { useQuery, useMutation } from '@tanstack/react-query'
import { Zap, ExternalLink, AlertCircle, CheckCircle2, FileText, X } from 'lucide-react'
import Card from '../components/Card'
import Button from '../components/Button'
import LoadingSpinner from '../components/LoadingSpinner'
import ProgressBar from '../components/ProgressBar'
import ModelPathVisualizer from '../components/ModelPathVisualizer'
import AdvancedParameters from '../components/AdvancedParameters'
import { useExperiment } from '../context/ExperimentContext'
import { validatePPOParameters } from '../utils/ppoValidation'
import {
  getExperiments,
  startRefinement,
  getRefinementStatus,
  cancelRefinement,
  getRefinementLogs,
  launchTensorBoard,
  stopTensorBoard,
  getTensorBoardStatus,
} from '../api/client'

function Refinement() {
  const { selectedExperimentId, selectExperiment } = useExperiment()
  const [trainSteps, setTrainSteps] = useState(20000)
  const [testEpisodes, setTestEpisodes] = useState(200)
  const [refinementOutput, setRefinementOutput] = useState('')
  const [isPolling, setIsPolling] = useState(false)
  const [showLogs, setShowLogs] = useState(false)
  const [logs, setLogs] = useState('')
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [learningRate, setLearningRate] = useState('')
  const [batchSize, setBatchSize] = useState('')
  const [nEpochs, setNEpochs] = useState('')
  const [clipRange, setClipRange] = useState('')

  // Fetch experiments
  const { data: experiments = [] } = useQuery({
    queryKey: ['experiments'],
    queryFn: getExperiments,
  })

  // Poll refinement status
  const { data: refinementStatus, refetch: refetchStatus } = useQuery({
    queryKey: ['refinementStatus'],
    queryFn: getRefinementStatus,
    refetchInterval: isPolling ? 2000 : false,
  })

  // TensorBoard status
  const { data: tbStatus, refetch: refetchTbStatus } = useQuery({
    queryKey: ['tensorboardStatus'],
    queryFn: getTensorBoardStatus,
  })

  // Start polling if refinement is running
  useEffect(() => {
    if (refinementStatus?.status === 'running') {
      setIsPolling(true)
    } else if (refinementStatus?.status === 'completed') {
      setIsPolling(false)
      if (refinementStatus.return_code === 0) {
        setRefinementOutput('Refinement completed successfully! Check the experiments page for your new model.')
      } else {
        setRefinementOutput(`Refinement failed with exit code ${refinementStatus.return_code}`)
      }
    } else if (refinementStatus?.status === 'idle') {
      setIsPolling(false)
    }
  }, [refinementStatus?.status, refinementStatus?.return_code])

  // Check status on mount
  useEffect(() => {
    refetchStatus()
  }, [refetchStatus])

  // Start refinement mutation
  const startRefinementMutation = useMutation({
    mutationFn: () => {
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

      return startRefinement({
        experimentId: String(selectedExperimentId),
        trainSteps,
        testEpisodes,
        learningRate,
        batchSize,
        nEpochs,
        clipRange
      })
    },
    onSuccess: (data) => {
      setRefinementOutput(`Refinement started (PID: ${data.pid}). Training experiment ${data.experiment_id} with ${trainSteps} steps and testing with ${testEpisodes} episodes...`)
      setIsPolling(true)
      refetchStatus()
    },
    onError: (error) => {
      setRefinementOutput(`Failed to start refinement: ${error.message}`)
    }
  })

  // Cancel refinement mutation
  const cancelRefinementMutation = useMutation({
    mutationFn: cancelRefinement,
    onSuccess: () => {
      setRefinementOutput('Refinement cancelled.')
      setIsPolling(false)
      refetchStatus()
    },
    onError: (error) => {
      setRefinementOutput(`Failed to cancel: ${error.message}`)
    }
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
      const logsData = await getRefinementLogs()
      setLogs(logsData.content || 'No logs available')
      setShowLogs(true)
    } catch (error) {
      setLogs(`Failed to load logs: ${error.message}`)
      setShowLogs(true)
    }
  }

  const selectedExp = experiments.find(e => String(e.id) === selectedExperimentId)
  const isRefinementActive = refinementStatus?.status === 'running'
  const isTbRunning = tbStatus?.status === 'running'

  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold">Model Refinement</h1>
        <p className="text-text-secondary mt-1">
          Continue training existing models with custom parameters
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Refinement Card */}
        <Card title="Refinement Training">
          <div className="space-y-4">
            {/* Experiment Selection */}
            <div>
              <label className="block text-sm text-text-secondary mb-2">
                Select Experiment to Refine
              </label>
              <select
                value={selectedExperimentId}
                onChange={(e) => selectExperiment(e.target.value)}
                disabled={isRefinementActive}
                className="w-full bg-surface-light text-text-primary rounded-lg px-4 py-2 focus-ring"
              >
                <option value="">Choose an experiment...</option>
                {experiments
                  .sort((a, b) => (b.results?.success_rate || 0) - (a.results?.success_rate || 0))
                  .map((exp) => (
                    <option key={exp.id} value={exp.id}>
                      ID: {exp.id} | {((exp.results?.success_rate || 0) * 100).toFixed(1)}% | Reward: {(exp.results?.avg_reward || 0).toFixed(2)}
                    </option>
                  ))}
              </select>
            </div>

            {/* Model Path Display */}
            {selectedExp && (
              <ModelPathVisualizer
                path={selectedExp.model_path}
                variant="card"
                label="Model Path"
              />
            )}

            {/* Train Steps */}
            <div>
              <label className="block text-sm text-text-secondary mb-2">
                Train Steps
              </label>
              <input
                type="number"
                step="1000"
                value={trainSteps}
                onChange={(e) => setTrainSteps(parseInt(e.target.value))}
                disabled={isRefinementActive}
                className="w-full bg-surface-light text-text-primary rounded-lg px-4 py-2 focus-ring font-mono"
              />
              <p className="text-xs text-text-secondary mt-1">
                Total training steps for refinement (default: 20,000)
              </p>
            </div>

            {/* Test Episodes */}
            <div>
              <label className="block text-sm text-text-secondary mb-2">
                Test Episodes
              </label>
              <input
                type="number"
                step="10"
                value={testEpisodes}
                onChange={(e) => setTestEpisodes(parseInt(e.target.value))}
                disabled={isRefinementActive}
                className="w-full bg-surface-light text-text-primary rounded-lg px-4 py-2 focus-ring font-mono"
              />
              <p className="text-xs text-text-secondary mt-1">
                Number of episodes to test after training (default: 200)
              </p>
            </div>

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
              disabled={isRefinementActive}
            />

            {/* Action Buttons */}
            <div className="flex gap-3 pt-4">
              {isRefinementActive ? (
                <Button
                  variant="danger"
                  onClick={() => {
                    if (confirm('Are you sure you want to cancel the refinement?')) {
                      cancelRefinementMutation.mutate()
                    }
                  }}
                  loading={cancelRefinementMutation.isPending}
                >
                  Cancel Refinement
                </Button>
              ) : (
                <Button
                  onClick={() => startRefinementMutation.mutate()}
                  disabled={!selectedExperimentId}
                  loading={startRefinementMutation.isPending}
                >
                  <Zap className="w-4 h-4" />
                  Start Refinement
                </Button>
              )}
            </div>

            {/* Status */}
            {isRefinementActive && (
              <div>
                <div className="flex items-center gap-3 p-4 bg-primary/10 rounded-lg">
                  <LoadingSpinner size="sm" />
                  <span>Refining model... (PID: {refinementStatus?.pid})</span>
                </div>
                {refinementStatus?.progress && <ProgressBar progress={refinementStatus.progress} />}
              </div>
            )}

            {refinementStatus?.status === 'completed' && refinementStatus.return_code === 0 && (
              <div className="flex items-center gap-3 p-4 bg-success/10 rounded-lg">
                <CheckCircle2 className="w-5 h-5 text-success" />
                <span className="text-success">Refinement completed successfully!</span>
              </div>
            )}

            {refinementStatus?.status === 'completed' && refinementStatus.return_code !== 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between p-4 bg-error/10 rounded-lg">
                  <div className="flex items-center gap-3">
                    <AlertCircle className="w-5 h-5 text-error" />
                    <span className="text-error">Refinement failed (exit code: {refinementStatus.return_code})</span>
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

            {/* Output */}
            {refinementOutput && (
              <div className="p-4 bg-surface-light rounded-lg">
                <p className="text-sm font-mono">{refinementOutput}</p>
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
              TensorBoard visualizes training metrics, losses, and other data logged during refinement.
              Monitor your model's progress in real-time.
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

        {/* Refinement Info Card */}
        <Card title="About Refinement" className="lg:col-span-2">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h3 className="font-semibold mb-2">What is Refinement?</h3>
              <p className="text-text-secondary text-sm mb-2">
                Refinement runs a complete training workflow (build, train, test, auto-save) to fine-tune
                an existing model. The refined model is automatically tested and saved as a new experiment.
              </p>
              <div className="bg-surface-light rounded-lg px-4 py-2 font-mono text-sm">
                python run_experiment.py --refine [id] --train-steps [steps] --test-episodes [episodes]
              </div>
            </div>
            <div>
              <h3 className="font-semibold mb-2">Best Practices</h3>
              <ul className="list-disc list-inside text-sm text-text-secondary space-y-1">
                <li>Start with a high-performing experiment (success rate {'>'} 80%)</li>
                <li>Start with 20k-50k steps for quick refinement iterations</li>
                <li>Test episodes: 200+ for reliable performance metrics</li>
                <li>Monitor TensorBoard to avoid overfitting</li>
              </ul>
            </div>
          </div>

          {/* Quick workflow */}
          <div className="mt-6 pt-6 border-t border-surface-light">
            <h3 className="font-semibold mb-3">Quick Workflow</h3>
            <ol className="list-decimal list-inside text-sm text-text-secondary space-y-2">
              <li>Select a high-performing experiment from the dropdown</li>
              <li>Adjust train steps and test episodes as needed</li>
              <li>Click <span className="text-text-primary">"Start Refinement"</span> to begin the workflow</li>
              <li>Launch TensorBoard to monitor training progress in real-time</li>
              <li>The refined model will appear as a new experiment with test results when complete</li>
            </ol>
          </div>
        </Card>
      </div>

      {/* Logs Modal */}
      {showLogs && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/70"
            onClick={() => setShowLogs(false)}
          />

          {/* Modal */}
          <div className="relative bg-surface rounded-lg w-full max-w-4xl max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between p-4 border-b border-surface-light">
              <h2 className="font-semibold text-lg flex items-center gap-2">
                <FileText className="w-5 h-5" />
                Refinement Logs
              </h2>
              <button
                onClick={() => setShowLogs(false)}
                className="p-2 hover:bg-surface-light rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1">
              <pre className="text-sm font-mono whitespace-pre-wrap bg-surface-light p-4 rounded-lg">
                {logs}
              </pre>
            </div>

            <div className="p-4 border-t border-surface-light">
              <Button
                variant="secondary"
                onClick={() => setShowLogs(false)}
                className="ml-auto"
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default Refinement
