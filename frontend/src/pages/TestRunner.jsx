/**
 * Test Runner Page
 *
 * Run tests on experiments and view results.
 */

import { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useLocation } from 'react-router-dom'
import { Play, Square, CheckCircle, XCircle, Image, FileText } from 'lucide-react'
import Card from '../components/Card'
import Button from '../components/Button'
import LoadingSpinner from '../components/LoadingSpinner'
import EmptyState from '../components/EmptyState'
import ProgressBar from '../components/ProgressBar'
import LogViewer from '../components/LogViewer'
import { useExperiment } from '../context/ExperimentContext'
import {
  getExperiments,
  getTestStatus,
  getTestResults,
  runTest,
  cancelTest,
  getTestLogs,
} from '../api/client'

function TestRunner() {
  const location = useLocation()
  const queryClient = useQueryClient()
  const { selectedExperimentId, selectExperiment } = useExperiment()
  const [episodes, setEpisodes] = useState(100)
  const [render, setRender] = useState(() => {
    // Persist render preference in localStorage
    const saved = localStorage.getItem('testRunner.render')
    return saved !== null ? saved === 'true' : false
  })
  const [scenarioLevel, setScenarioLevel] = useState(2)
  const [isPolling, setIsPolling] = useState(false)
  const [isStarting, setIsStarting] = useState(false)
  const [episodeFilter, setEpisodeFilter] = useState('all')
  const [showLogs, setShowLogs] = useState(false)

  // Persist render preference in localStorage
  useEffect(() => {
    localStorage.setItem('testRunner.render', render)
  }, [render])

  // Initialize from navigation state if provided (backwards compatibility)
  useEffect(() => {
    if (location.state?.experimentId) {
      selectExperiment(location.state.experimentId)
    }
  }, [location.state?.experimentId, selectExperiment])

  // Fetch experiments for dropdown
  const { data: experiments = [] } = useQuery({
    queryKey: ['experiments'],
    queryFn: getExperiments,
  })

  // Fetch experiment sets to get scenario_level
  const { data: experimentSets = [] } = useQuery({
    queryKey: ['experimentSets'],
    queryFn: async () => {
      const response = await fetch('/api/experiment-sets')
      if (!response.ok) return []
      return response.json()
    },
  })

  // Fetch refinement sets to get scenario_level
  const { data: refinementSets = [] } = useQuery({
    queryKey: ['refinementSets'],
    queryFn: async () => {
      const response = await fetch('/api/refinement-sets')
      if (!response.ok) return []
      return response.json()
    },
  })

  // Update scenario_level when experiment changes
  useEffect(() => {
    if (!selectedExperimentId || experiments.length === 0) return

    const experiment = experiments.find(exp => String(exp.id) === String(selectedExperimentId))
    if (!experiment) return

    // Priority 1: Check if experiment has scenario_level directly (future-proof)
    if (experiment.scenario_level !== undefined) {
      setScenarioLevel(experiment.scenario_level)
      return
    }

    // Priority 2: Check if experiment belongs to an experiment set
    if (experiment.experiment_set_id && experimentSets.length > 0) {
      const expSet = experimentSets.find(set => set.id === experiment.experiment_set_id)
      if (expSet?.training_config?.scenario_level !== undefined) {
        setScenarioLevel(expSet.training_config.scenario_level)
        return
      }
    }

    // Priority 3: Check if experiment belongs to a refinement set
    if (experiment.refinement_set_id && refinementSets.length > 0) {
      const refSet = refinementSets.find(set => set.id === experiment.refinement_set_id)
      if (refSet?.training_config?.scenario_level !== undefined) {
        setScenarioLevel(refSet.training_config.scenario_level)
        return
      }
    }

    // Priority 4: Default to 2 if no scenario_level found
    setScenarioLevel(2)
  }, [selectedExperimentId, experiments, experimentSets, refinementSets])

  // Poll test status when running
  const { data: testStatus, refetch: refetchStatus, error: statusError } = useQuery({
    queryKey: ['testStatus'],
    queryFn: getTestStatus,
    refetchInterval: isPolling ? 2000 : false,
    retry: 2,
    onError: () => {
      // Backend is unreachable - stop polling
      setIsPolling(false)
      setIsStarting(false)
    },
  })

  const isRunning = testStatus?.status === 'running'

  // Poll test logs when viewing
  const { data: testLogs, isLoading: logsLoading, refetch: refetchLogs } = useQuery({
    queryKey: ['testLogs'],
    queryFn: () => getTestLogs(),
    enabled: showLogs,
    refetchInterval: (showLogs && isRunning) ? 2000 : false,
  })

  // Fetch test results
  const {
    data: testResults,
    isLoading: resultsLoading,
    refetch: refetchResults,
  } = useQuery({
    queryKey: ['testResults'],
    queryFn: getTestResults,
    enabled: testStatus?.status === 'completed' || testStatus?.status === 'idle',
  })

  // Run test mutation
  const runTestMutation = useMutation({
    mutationFn: () => runTest({
      experimentId: selectedExperimentId,
      episodes,
      render,
      scenarioLevel,
    }),
    onSuccess: () => {
      setIsStarting(true)
      setIsPolling(true)
      // Clear old test results immediately when starting new test
      queryClient.setQueryData(['testResults'], null)
      refetchStatus() // Immediately check status
    },
    onError: (error) => {
      console.error('Test run failed:', error)
    },
  })

  // Cancel test mutation
  const cancelTestMutation = useMutation({
    mutationFn: cancelTest,
    onSuccess: () => {
      setIsStarting(false)
      setIsPolling(false)
      refetchStatus()
    },
  })

  // Handle test status changes
  useEffect(() => {
    if (testStatus?.status === 'running' && isStarting) {
      setIsStarting(false)
    }
    if (testStatus?.status === 'completed' && isPolling) {
      setIsStarting(false)
      setIsPolling(false)
      refetchResults()
    }
  }, [testStatus, isPolling, isStarting, refetchResults])

  const handleRunTest = () => {
    if (!selectedExperimentId) {
      console.error('No experiment selected')
      return
    }
    console.log('Running test with experiment ID:', selectedExperimentId, 'Episodes:', episodes, 'Render:', render)
    runTestMutation.mutate()
  }

  const handleCancelTest = () => {
    cancelTestMutation.mutate()
  }

  const handleDownloadFullLogs = () => {
    const params = new URLSearchParams({ tail: '0' })
    window.open(`/api/test/logs?${params}`, '_blank')
  }

  // Filter episodes
  const filteredEpisodes = testResults?.episodes?.filter((ep) => {
    if (episodeFilter === 'success') return ep.success
    if (episodeFilter === 'failure') return !ep.success
    return true
  }) || []

  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold">Test Runner</h1>
        <p className="text-text-secondary mt-1">
          Run tests on trained models and view results
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Test Configuration */}
        <Card title="Test Configuration">
          <div className="space-y-4">
            {/* Experiment Selection */}
            <div>
              <label className="block text-sm text-text-secondary mb-2">
                Select Experiment
              </label>
              <select
                value={selectedExperimentId}
                onChange={(e) => selectExperiment(e.target.value)}
                disabled={isRunning}
                className="w-full bg-surface-light text-text-primary rounded-lg px-4 py-2 focus-ring"
              >
                <option value="">Choose an experiment...</option>
                {experiments
                  .sort((a, b) => (b.results?.success_rate || 0) - (a.results?.success_rate || 0))
                  .map((exp) => (
                    <option key={exp.id} value={String(exp.id)}>
                      ID: {exp.id} | {((exp.results?.success_rate || 0) * 100).toFixed(1)}% | Reward: {(exp.results?.avg_reward || 0).toFixed(2)}
                    </option>
                  ))}
              </select>
            </div>

            {/* Episode Count */}
            <div>
              <label className="block text-sm text-text-secondary mb-2">
                Number of Episodes
              </label>
              <input
                type="number"
                min="1"
                max="1000"
                value={episodes}
                onChange={(e) => setEpisodes(Math.max(1, parseInt(e.target.value) || 1))}
                disabled={isRunning}
                className="w-full bg-surface-light text-text-primary rounded-lg px-4 py-2 focus-ring"
              />
            </div>

            {/* Scenario Level */}
            <div>
              <label className="block text-sm text-text-secondary mb-2">
                Scenario Level
              </label>
              <select
                value={scenarioLevel}
                onChange={(e) => setScenarioLevel(parseInt(e.target.value))}
                disabled={isRunning}
                className="w-full bg-surface-light text-text-primary rounded-lg px-4 py-2 focus-ring"
              >
                <option value={0}>0 - Static Target (easiest)</option>
                <option value={1}>1 - Moving Target</option>
                <option value={2}>2 - Static Obstacles (default)</option>
              </select>
              <p className="text-xs text-text-secondary mt-1">
                Testing difficulty level (auto-loaded from experiment)
              </p>
            </div>

            {/* Render Toggle */}
            <div className="flex items-center gap-3">
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={render}
                  onChange={(e) => setRender(e.target.checked)}
                  disabled={isRunning}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-surface-light rounded-full peer peer-checked:bg-primary
                  peer-focus:ring-2 peer-focus:ring-primary peer-focus:ring-offset-2
                  peer-focus:ring-offset-background after:content-[''] after:absolute
                  after:top-0.5 after:left-[2px] after:bg-white after:rounded-full
                  after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-full" />
              </label>
              <span className="text-sm">Generate debug images</span>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-3 pt-4">
              {isRunning ? (
                <>
                  <Button
                    variant="danger"
                    onClick={handleCancelTest}
                    loading={cancelTestMutation.isPending}
                  >
                    <Square className="w-4 h-4" />
                    Cancel Test
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => setShowLogs(true)}
                  >
                    <FileText className="w-4 h-4" />
                    View Logs
                  </Button>
                </>
              ) : (
                <Button
                  onClick={handleRunTest}
                  disabled={!selectedExperimentId}
                  loading={runTestMutation.isPending || isStarting}
                >
                  <Play className="w-4 h-4" />
                  Run Test
                </Button>
              )}
            </div>

            {/* Status */}
            {isStarting && !isRunning && (
              <div className="flex items-center gap-3 p-4 bg-primary/10 rounded-lg">
                <LoadingSpinner size="sm" />
                <span>Starting test...</span>
              </div>
            )}
            {isRunning && (
              <div>
                <div className="flex items-center gap-3 p-4 bg-primary/10 rounded-lg">
                  <LoadingSpinner size="sm" />
                  <span>Test running... This may take a minute.</span>
                </div>
                {testStatus?.progress && <ProgressBar progress={testStatus.progress} />}
              </div>
            )}

            {runTestMutation.isError && (
              <div className="p-4 bg-error/10 text-error rounded-lg">
                {(() => {
                  const error = runTestMutation.error
                  if (typeof error === 'string') return error
                  if (error?.message && typeof error.message === 'string') return error.message
                  if (error?.response?.data?.detail) return error.response.data.detail
                  if (error?.detail) return error.detail
                  return 'Failed to start test. Check console for details.'
                })()}
              </div>
            )}

            {statusError && !runTestMutation.isError && (
              <div className="p-4 bg-error/10 text-error rounded-lg">
                Unable to connect to backend server. Please ensure the backend is running on port 8000.
              </div>
            )}
          </div>
        </Card>

        {/* Test Results Summary */}
        <Card title="Results Summary">
          {resultsLoading ? (
            <LoadingSpinner />
          ) : !testResults ? (
            <EmptyState
              title="No test results"
              description="Run a test to see results here"
            />
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="p-4 bg-surface-light rounded-lg text-center">
                  <p className="text-2xl font-bold font-mono text-success">
                    {((testResults.success_rate || 0) * 100).toFixed(1)}%
                  </p>
                  <p className="text-text-secondary text-sm">Success Rate</p>
                </div>
                <div className="p-4 bg-surface-light rounded-lg text-center">
                  <p className="text-2xl font-bold font-mono">
                    {testResults.n_episodes || 0}
                  </p>
                  <p className="text-text-secondary text-sm">Episodes</p>
                </div>
                <div className="p-4 bg-surface-light rounded-lg text-center">
                  <p className="text-2xl font-bold font-mono">
                    {(testResults.avg_reward || 0).toFixed(2)}
                  </p>
                  <p className="text-text-secondary text-sm">Avg Reward</p>
                </div>
                <div className="p-4 bg-surface-light rounded-lg text-center">
                  <p className="text-2xl font-bold font-mono">
                    {(testResults.std_reward || 0).toFixed(2)}
                  </p>
                  <p className="text-text-secondary text-sm">Std Reward</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-text-secondary">Min Reward: </span>
                  <span className="font-mono">{(testResults.min_reward || 0).toFixed(2)}</span>
                </div>
                <div>
                  <span className="text-text-secondary">Max Reward: </span>
                  <span className="font-mono">{(testResults.max_reward || 0).toFixed(2)}</span>
                </div>
                <div>
                  <span className="text-text-secondary">Avg Length: </span>
                  <span className="font-mono">{(testResults.avg_length || 0).toFixed(1)}</span>
                </div>
                <div>
                  <span className="text-text-secondary">Success Count: </span>
                  <span className="font-mono">{testResults.success_count || 0}</span>
                </div>
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* Episode Results Table */}
      {testResults?.episodes && (
        <Card title="Episode Results" className="mt-6">
          {/* Filter */}
          <div className="mb-4 flex gap-2">
            <Button
              size="sm"
              variant={episodeFilter === 'all' ? 'primary' : 'secondary'}
              onClick={() => setEpisodeFilter('all')}
            >
              All ({testResults.episodes.length})
            </Button>
            <Button
              size="sm"
              variant={episodeFilter === 'success' ? 'success' : 'secondary'}
              onClick={() => setEpisodeFilter('success')}
            >
              <CheckCircle className="w-3 h-3" />
              Success ({testResults.episodes.filter(e => e.success).length})
            </Button>
            <Button
              size="sm"
              variant={episodeFilter === 'failure' ? 'danger' : 'secondary'}
              onClick={() => setEpisodeFilter('failure')}
            >
              <XCircle className="w-3 h-3" />
              Failure ({testResults.episodes.filter(e => !e.success).length})
            </Button>
          </div>

          <div className="overflow-x-auto max-h-[400px] overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-surface">
                <tr className="text-left text-text-secondary border-b border-surface-light">
                  <th className="pb-3 font-medium">Episode</th>
                  <th className="pb-3 font-medium">Status</th>
                  <th className="pb-3 font-medium">Reward</th>
                  <th className="pb-3 font-medium">Length</th>
                  <th className="pb-3 font-medium">Final Distance</th>
                  {render && <th className="pb-3 font-medium">Image</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-light">
                {filteredEpisodes.map((ep) => (
                  <tr key={ep.episode} className="hover:bg-surface-light/50">
                    <td className="py-2 font-mono">{ep.episode}</td>
                    <td className="py-2">
                      {ep.success ? (
                        <span className="flex items-center gap-1 text-success">
                          <CheckCircle className="w-4 h-4" />
                          Success
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-error">
                          <XCircle className="w-4 h-4" />
                          Failure
                        </span>
                      )}
                    </td>
                    <td className="py-2 font-mono">{(ep.reward || 0).toFixed(2)}</td>
                    <td className="py-2 font-mono">{ep.length || 0}</td>
                    <td className="py-2 font-mono">{(ep.final_distance || 0).toFixed(2)}</td>
                    {render && (
                      <td className="py-2">
                        <a
                          href={`/api/images/debug_episode${ep.episode}.png`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-primary hover:underline flex items-center gap-1"
                        >
                          <Image className="w-4 h-4" />
                          View
                        </a>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Log Viewer Modal */}
      <LogViewer
        isOpen={showLogs}
        onClose={() => setShowLogs(false)}
        title="Test Logs"
        logContent={testLogs?.logs || ''}
        logMetadata={testLogs?.metadata}
        isLoading={logsLoading}
        onRefresh={refetchLogs}
        onDownloadFull={handleDownloadFullLogs}
      />
    </div>
  )
}

export default TestRunner
