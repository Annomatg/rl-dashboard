/**
 * New Training Page
 *
 * Start new RL training experiments from scratch with customizable parameters
 */

import { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, X, AlertCircle, CheckCircle2, FileText, ChevronDown, ChevronRight } from 'lucide-react'
import Card from '../components/Card'
import Button from '../components/Button'
import LoadingSpinner from '../components/LoadingSpinner'
import ProgressBar from '../components/ProgressBar'
import {
  getTrainingConfigs,
  startNewTraining,
  getNewTrainingStatus,
  cancelNewTraining,
  getNewTrainingLogs,
} from '../api/client'

function CollapsibleSection({ title, children, defaultOpen = false }) {
  const [isOpen, setIsOpen] = useState(defaultOpen)

  return (
    <div className="border border-surface-light rounded-lg overflow-hidden">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between p-4 bg-surface-light hover:bg-surface-light/70 transition-colors"
      >
        <h3 className="font-semibold">{title}</h3>
        {isOpen ? (
          <ChevronDown className="w-5 h-5 text-text-secondary" />
        ) : (
          <ChevronRight className="w-5 h-5 text-text-secondary" />
        )}
      </button>
      {isOpen && (
        <div className="p-4 space-y-4">
          {children}
        </div>
      )}
    </div>
  )
}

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

function NewTraining() {
  const queryClient = useQueryClient()

  // Form state - Essential Parameters
  const [timesteps, setTimesteps] = useState(200000)
  const [learningRate, setLearningRate] = useState(0.0003)
  const [scenarioLevel, setScenarioLevel] = useState(2)

  // Form state - PPO Hyperparameters
  const [nSteps, setNSteps] = useState(2048)
  const [batchSize, setBatchSize] = useState(64)
  const [nEpochs, setNEpochs] = useState(10)
  const [gamma, setGamma] = useState(0.99)
  const [gaeLambda, setGaeLambda] = useState(0.95)
  const [clipRange, setClipRange] = useState(0.2)
  const [entCoef, setEntCoef] = useState(0.0)
  const [vfCoef, setVfCoef] = useState(0.5)
  const [maxGradNorm, setMaxGradNorm] = useState(0.5)

  // Form state - Training Configuration
  const [checkpointFrequency, setCheckpointFrequency] = useState(50000)
  const [maxStepsPerEpisode, setMaxStepsPerEpisode] = useState(1000)
  const [numParallelEnvs, setNumParallelEnvs] = useState(12)

  // UI state
  const [isPolling, setIsPolling] = useState(false)
  const [showLogs, setShowLogs] = useState(false)
  const [logs, setLogs] = useState('')
  const [statusMessage, setStatusMessage] = useState('')

  // Load default configs
  const { data: defaultConfigs } = useQuery({
    queryKey: ['trainingConfigs'],
    queryFn: getTrainingConfigs,
  })

  // Poll training status
  const { data: trainingStatus, refetch: refetchStatus } = useQuery({
    queryKey: ['newTrainingStatus'],
    queryFn: getNewTrainingStatus,
    refetchInterval: isPolling ? 2000 : false,
  })

  // Start polling if training is running
  useEffect(() => {
    if (trainingStatus?.status === 'running') {
      setIsPolling(true)
      setStatusMessage(`Training in progress... (PID: ${trainingStatus.pid})`)
    } else if (trainingStatus?.status === 'completed') {
      setIsPolling(false)
      if (trainingStatus.return_code === 0) {
        setStatusMessage('Training completed successfully! Check the experiments page for your new model.')
        // Invalidate experiments query to show the new experiment
        queryClient.invalidateQueries({ queryKey: ['experiments'] })
      } else {
        setStatusMessage(`Training failed with exit code ${trainingStatus.return_code}`)
      }
    } else if (trainingStatus?.status === 'idle') {
      setIsPolling(false)
    }
  }, [trainingStatus?.status, trainingStatus?.return_code, trainingStatus?.pid, queryClient])

  // Check status on mount
  useEffect(() => {
    refetchStatus()
  }, [refetchStatus])

  // Start training mutation
  const startTrainingMutation = useMutation({
    mutationFn: () => startNewTraining({
      timesteps,
      learning_rate: learningRate,
      scenario_level: scenarioLevel,
      n_steps: nSteps,
      batch_size: batchSize,
      n_epochs: nEpochs,
      gamma,
      gae_lambda: gaeLambda,
      clip_range: clipRange,
      ent_coef: entCoef,
      vf_coef: vfCoef,
      max_grad_norm: maxGradNorm,
      checkpoint_frequency: checkpointFrequency,
      max_steps_per_episode: maxStepsPerEpisode,
      num_parallel_envs: numParallelEnvs,
    }),
    onSuccess: (data) => {
      setStatusMessage(`Training started (PID: ${data.pid}). Training for ${timesteps} timesteps...`)
      setIsPolling(true)
      refetchStatus()
    },
    onError: (error) => {
      setStatusMessage(`Failed to start training: ${error.message}`)
    }
  })

  // Cancel training mutation
  const cancelTrainingMutation = useMutation({
    mutationFn: cancelNewTraining,
    onSuccess: () => {
      setStatusMessage('Training cancelled.')
      setIsPolling(false)
      refetchStatus()
    },
    onError: (error) => {
      setStatusMessage(`Failed to cancel: ${error.message}`)
    }
  })

  const handleViewLogs = async () => {
    try {
      const logsData = await getNewTrainingLogs()
      setLogs(logsData.content || 'No logs available')
      setShowLogs(true)
    } catch (error) {
      setLogs(`Failed to load logs: ${error.message}`)
      setShowLogs(true)
    }
  }

  const handleResetToDefaults = () => {
    if (defaultConfigs) {
      setTimesteps(defaultConfigs.timesteps)
      setLearningRate(defaultConfigs.learning_rate)
      setScenarioLevel(defaultConfigs.scenario_level)
      setNSteps(defaultConfigs.n_steps)
      setBatchSize(defaultConfigs.batch_size)
      setNEpochs(defaultConfigs.n_epochs)
      setGamma(defaultConfigs.gamma)
      setGaeLambda(defaultConfigs.gae_lambda)
      setClipRange(defaultConfigs.clip_range)
      setEntCoef(defaultConfigs.ent_coef)
      setVfCoef(defaultConfigs.vf_coef)
      setMaxGradNorm(defaultConfigs.max_grad_norm)
      setCheckpointFrequency(defaultConfigs.checkpoint_frequency)
      setMaxStepsPerEpisode(defaultConfigs.max_steps_per_episode)
      setNumParallelEnvs(defaultConfigs.num_parallel_envs)
    }
  }

  const isTrainingActive = trainingStatus?.status === 'running'

  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold">Start New Experiment</h1>
        <p className="text-text-secondary mt-1">
          Configure and start a new RL training experiment from scratch
        </p>
      </div>

      <div className="space-y-6">
        {/* Essential Parameters Card */}
        <Card title="Essential Parameters">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <NumberInput
              label="Timesteps"
              value={timesteps}
              onChange={setTimesteps}
              min={10000}
              max={10000000}
              step={10000}
              disabled={isTrainingActive}
              helpText="Total training steps. Default: 200,000"
            />
            <NumberInput
              label="Learning Rate"
              value={learningRate}
              onChange={setLearningRate}
              min={0.000001}
              max={0.01}
              step={0.00001}
              disabled={isTrainingActive}
              helpText="Default: 0.0003"
            />
            <div>
              <label className="block text-sm text-text-secondary mb-2">
                Scenario Level
              </label>
              <select
                value={scenarioLevel}
                onChange={(e) => setScenarioLevel(parseInt(e.target.value))}
                disabled={isTrainingActive}
                className="w-full bg-surface-light text-text-primary rounded-lg px-4 py-2 focus-ring"
              >
                <option value={0}>0 - Static Target (easiest)</option>
                <option value={1}>1 - Moving Target</option>
                <option value={2}>2 - Static Obstacles (default)</option>
              </select>
              <p className="text-xs text-text-secondary mt-1">
                Training difficulty level
              </p>
            </div>
          </div>
        </Card>

        {/* PPO Hyperparameters - Collapsible */}
        <CollapsibleSection title="PPO Hyperparameters" defaultOpen={false}>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <NumberInput
              label="N Steps"
              value={nSteps}
              onChange={setNSteps}
              min={128}
              max={8192}
              step={128}
              disabled={isTrainingActive}
              helpText="Steps per policy update. Default: 2048"
            />
            <NumberInput
              label="Batch Size"
              value={batchSize}
              onChange={setBatchSize}
              min={16}
              max={512}
              step={16}
              disabled={isTrainingActive}
              helpText="Minibatch size. Default: 64"
            />
            <NumberInput
              label="N Epochs"
              value={nEpochs}
              onChange={setNEpochs}
              min={1}
              max={50}
              step={1}
              disabled={isTrainingActive}
              helpText="Optimization epochs. Default: 10"
            />
            <NumberInput
              label="Gamma"
              value={gamma}
              onChange={setGamma}
              min={0.9}
              max={0.999}
              step={0.001}
              disabled={isTrainingActive}
              helpText="Discount factor. Default: 0.99"
            />
            <NumberInput
              label="GAE Lambda"
              value={gaeLambda}
              onChange={setGaeLambda}
              min={0.9}
              max={1.0}
              step={0.01}
              disabled={isTrainingActive}
              helpText="GAE parameter. Default: 0.95"
            />
            <NumberInput
              label="Clip Range"
              value={clipRange}
              onChange={setClipRange}
              min={0.1}
              max={0.4}
              step={0.01}
              disabled={isTrainingActive}
              helpText="PPO clip range. Default: 0.2"
            />
            <NumberInput
              label="Entropy Coefficient"
              value={entCoef}
              onChange={setEntCoef}
              min={0.0}
              max={0.1}
              step={0.001}
              disabled={isTrainingActive}
              helpText="Exploration bonus. Default: 0.0"
            />
            <NumberInput
              label="Value Function Coefficient"
              value={vfCoef}
              onChange={setVfCoef}
              min={0.1}
              max={1.0}
              step={0.1}
              disabled={isTrainingActive}
              helpText="Value loss weight. Default: 0.5"
            />
            <NumberInput
              label="Max Gradient Norm"
              value={maxGradNorm}
              onChange={setMaxGradNorm}
              min={0.1}
              max={1.0}
              step={0.1}
              disabled={isTrainingActive}
              helpText="Gradient clipping. Default: 0.5"
            />
          </div>
        </CollapsibleSection>

        {/* Training Configuration - Collapsible */}
        <CollapsibleSection title="Training Configuration" defaultOpen={false}>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <NumberInput
              label="Checkpoint Frequency"
              value={checkpointFrequency}
              onChange={setCheckpointFrequency}
              min={10000}
              max={500000}
              step={10000}
              disabled={isTrainingActive}
              helpText="Save model every N steps. Default: 50,000"
            />
            <NumberInput
              label="Max Steps Per Episode"
              value={maxStepsPerEpisode}
              onChange={setMaxStepsPerEpisode}
              min={100}
              max={5000}
              step={100}
              disabled={isTrainingActive}
              helpText="Episode timeout. Default: 1000"
            />
            <NumberInput
              label="Parallel Environments"
              value={numParallelEnvs}
              onChange={setNumParallelEnvs}
              min={1}
              max={32}
              step={1}
              disabled={isTrainingActive}
              helpText="CPU parallelization. Default: 12"
            />
          </div>
        </CollapsibleSection>

        {/* Actions Card */}
        <Card title="Actions">
          <div className="flex gap-3">
            {isTrainingActive ? (
              <Button
                variant="danger"
                onClick={() => {
                  if (confirm('Are you sure you want to cancel the training?')) {
                    cancelTrainingMutation.mutate()
                  }
                }}
                loading={cancelTrainingMutation.isPending}
              >
                Cancel Training
              </Button>
            ) : (
              <>
                <Button
                  onClick={() => startTrainingMutation.mutate()}
                  loading={startTrainingMutation.isPending}
                >
                  <Plus className="w-4 h-4" />
                  Start Training
                </Button>
                <Button
                  variant="secondary"
                  onClick={handleResetToDefaults}
                >
                  Reset to Defaults
                </Button>
              </>
            )}
          </div>

          {/* Status Messages */}
          {isTrainingActive && (
            <div className="mt-4">
              <div className="flex items-center gap-3 p-4 bg-primary/10 rounded-lg">
                <LoadingSpinner size="sm" />
                <span>{statusMessage}</span>
              </div>
              {trainingStatus?.progress && <ProgressBar progress={trainingStatus.progress} />}
            </div>
          )}

          {trainingStatus?.status === 'completed' && trainingStatus.return_code === 0 && (
            <div className="flex items-center gap-3 p-4 bg-success/10 rounded-lg mt-4">
              <CheckCircle2 className="w-5 h-5 text-success" />
              <span className="text-success">{statusMessage}</span>
            </div>
          )}

          {trainingStatus?.status === 'completed' && trainingStatus.return_code !== 0 && (
            <div className="space-y-2 mt-4">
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

          {statusMessage && !isTrainingActive && trainingStatus?.status !== 'completed' && (
            <div className="p-4 bg-surface-light rounded-lg mt-4">
              <p className="text-sm font-mono">{statusMessage}</p>
            </div>
          )}
        </Card>

        {/* Info Card */}
        <Card title="About New Training">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h3 className="font-semibold mb-2">What is New Training?</h3>
              <p className="text-text-secondary text-sm mb-2">
                Start a completely new training experiment from scratch with customizable hyperparameters.
                This creates a fresh model without using any existing weights.
              </p>
              <div className="bg-surface-light rounded-lg px-4 py-2 font-mono text-sm">
                python train.py --timesteps [steps] --lr [rate] --scenario-level [level]
              </div>
            </div>
            <div>
              <h3 className="font-semibold mb-2">Best Practices</h3>
              <ul className="list-disc list-inside text-sm text-text-secondary space-y-1">
                <li>Start with default parameters for initial experiments</li>
                <li>Use scenario level 2 (static obstacles) for balanced training</li>
                <li>200k-500k timesteps for quick experiments</li>
                <li>1M-5M timesteps for production models</li>
                <li>Monitor progress via TensorBoard (on Refinement page)</li>
              </ul>
            </div>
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
                Training Logs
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

export default NewTraining
