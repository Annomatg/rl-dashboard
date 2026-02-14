/**
 * Refinement Set Detail Page
 *
 * Shows detailed information about a single refinement set with parent experiment comparison.
 */

import { useParams, useNavigate, Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import { ArrowLeft, GitCompare, TrendingUp, TrendingDown, AlertCircle } from 'lucide-react'
import Card from '../components/Card'
import Button from '../components/Button'
import LoadingSpinner from '../components/LoadingSpinner'
import EmptyState from '../components/EmptyState'
import StatisticDisplay from '../components/StatisticDisplay'
import SeedBadge from '../components/SeedBadge'
import ExperimentsTable from '../components/ExperimentsTable'
import { getRefinementSet, getRefinementSetExperiments, getExperiment } from '../api/client'
import { formatTimestamp } from '../utils/dateFormat'
import { getScenarioLabel } from '../utils/scenarioLabels'

function RefinementSetDetail() {
  const { setId } = useParams()
  const navigate = useNavigate()

  const {
    data: refinementSet,
    isLoading: isLoadingSet,
    error: setError,
  } = useQuery({
    queryKey: ['refinementSet', setId],
    queryFn: () => getRefinementSet(parseInt(setId)),
    enabled: !!setId,
  })

  const {
    data: experiments = [],
    isLoading: isLoadingExperiments,
  } = useQuery({
    queryKey: ['refinementSetExperiments', setId],
    queryFn: () => getRefinementSetExperiments(parseInt(setId)),
    enabled: !!setId,
  })

  const parentId = refinementSet?.parent_experiment_id

  const {
    data: parentExperiment,
    isLoading: isLoadingParent,
  } = useQuery({
    queryKey: ['experiment', parentId],
    queryFn: () => getExperiment(parentId),
    enabled: !!parentId,
  })

  // Debug logging to diagnose black screen issues
  useEffect(() => {
    console.log('Refinement Set Data:', refinementSet)
    console.log('Refinement Set Loading:', isLoadingSet)
    console.log('Refinement Set Error:', setError)
    console.log('Experiments Data:', experiments)
    console.log('Experiments Loading:', isLoadingExperiments)
    console.log('Parent Experiment Data:', parentExperiment)
    console.log('Parent Experiment Loading:', isLoadingParent)
  }, [refinementSet, isLoadingSet, setError, experiments, isLoadingExperiments, parentExperiment, isLoadingParent])

  const isLoading = isLoadingSet || isLoadingExperiments || isLoadingParent

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  if (setError) {
    return (
      <div className="p-6">
        <EmptyState
          icon={AlertCircle}
          title="Failed to load refinement set"
          description={setError.message || 'Unknown error occurred'}
          action={
            <Button onClick={() => window.location.reload()}>
              Retry
            </Button>
          }
        />
      </div>
    )
  }

  if (!refinementSet) {
    return (
      <EmptyState
        title="Refinement set not found"
        description="The requested refinement set does not exist."
      />
    )
  }

  const { created_at, status, statistics, training_config } = refinementSet
  const stats = statistics || {}
  const config = training_config || {}

  // Calculate improvement metrics
  let successImprovement = null
  let rewardImprovement = null
  if (parentExperiment && stats.median_success_rate !== undefined) {
    successImprovement = stats.median_success_rate - (parentExperiment.results?.success_rate || 0)
    rewardImprovement = stats.median_avg_reward - (parentExperiment.results?.avg_reward || 0)
  }

  const statusColors = {
    pending: 'bg-gray-500',
    in_progress: 'bg-yellow-500',
    completed: 'bg-green-500',
  }

  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <Button
          variant="ghost"
          onClick={() => navigate('/refinement-sets')}
          icon={ArrowLeft}
          className="mb-4"
        >
          Back to Refinement Sets
        </Button>

        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-bold">Refinement Set #{setId}</h1>
            <p className="text-text-secondary mt-1">
              Refining Experiment #{parentId}
            </p>
          </div>
          <div className="flex items-center gap-4">
            <span className={`px-3 py-1 rounded text-sm font-medium text-white ${statusColors[status] || 'bg-gray-500'}`}>
              {status}
            </span>
            <Button
              variant="outline"
              onClick={() => navigate(`/refinement-sets/compare?ids=${setId}`)}
              icon={GitCompare}
            >
              Compare with Others
            </Button>
          </div>
        </div>
      </div>

      {/* Parent Experiment Card */}
      {parentExperiment && (
        <Card className="mb-6" title="Parent Experiment">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            <div>
              <p className="text-text-secondary text-sm mb-1">Experiment ID</p>
              <Link
                to={`/experiments?expId=${parentExperiment.id}`}
                className="font-semibold text-primary hover:text-primary-light hover:underline"
                title="View parent experiment"
              >
                #{parentExperiment.id}
              </Link>
            </div>
            <div>
              <p className="text-text-secondary text-sm mb-1">Success Rate</p>
              <p className="font-semibold">
                {((parentExperiment.results?.success_rate || 0) * 100).toFixed(1)}%
              </p>
            </div>
            <div>
              <p className="text-text-secondary text-sm mb-1">Avg Reward</p>
              <p className="font-semibold">
                {(parentExperiment.results?.avg_reward || 0).toFixed(2)}
              </p>
            </div>
            <div>
              <p className="text-text-secondary text-sm mb-1">Model Path</p>
              <p className="font-mono text-xs truncate">
                {parentExperiment.model_path}
              </p>
            </div>
          </div>
        </Card>
      )}

      {/* Improvement Metrics Card */}
      {successImprovement !== null && (
        <Card className="mb-6" title="Improvement vs. Parent">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="flex items-center gap-4">
              {successImprovement >= 0 ? (
                <TrendingUp className="w-8 h-8 text-success" />
              ) : (
                <TrendingDown className="w-8 h-8 text-error" />
              )}
              <div>
                <p className="text-text-secondary text-sm mb-1">Success Rate Change</p>
                <p className={`font-semibold text-lg ${successImprovement >= 0 ? 'text-success' : 'text-error'}`}>
                  {successImprovement >= 0 ? '+' : ''}{(successImprovement * 100).toFixed(1)}%
                </p>
              </div>
            </div>
            <div className="flex items-center gap-4">
              {rewardImprovement >= 0 ? (
                <TrendingUp className="w-8 h-8 text-success" />
              ) : (
                <TrendingDown className="w-8 h-8 text-error" />
              )}
              <div>
                <p className="text-text-secondary text-sm mb-1">Avg Reward Change</p>
                <p className={`font-semibold text-lg ${rewardImprovement >= 0 ? 'text-success' : 'text-error'}`}>
                  {rewardImprovement >= 0 ? '+' : ''}{rewardImprovement.toFixed(2)}
                </p>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Overview Card */}
      <Card className="mb-6" title="Overview">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
          <div>
            <p className="text-text-secondary text-sm mb-1">Created</p>
            <p className="font-semibold">
              {formatTimestamp(created_at)}
            </p>
          </div>
          <div>
            <p className="text-text-secondary text-sm mb-1">Total Runs</p>
            <p className="font-semibold text-lg">
              {stats.completed_runs ?? 0}/{stats.total_runs ?? 0}
            </p>
          </div>
          <div>
            <p className="text-text-secondary text-sm mb-1">Train Steps</p>
            <p className="font-semibold">
              {config.train_steps?.toLocaleString() || 'N/A'}
            </p>
          </div>
          <div>
            <p className="text-text-secondary text-sm mb-1">Test Episodes</p>
            <p className="font-semibold">
              {config.test_episodes || 'N/A'}
            </p>
          </div>
        </div>
      </Card>

      {/* Training Config Card */}
      <Card className="mb-6" title="Training Configuration">
        <div className="space-y-4">
          <div>
            <p className="text-text-secondary text-sm mb-2">Seeds</p>
            <div className="flex flex-wrap gap-2">
              {config.seeds?.map((seed) => (
                <SeedBadge key={seed} seed={seed} />
              )) || <span className="text-text-secondary">No seeds specified</span>}
            </div>
          </div>

          <div>
            <p className="text-text-secondary text-sm mb-1">Scenario</p>
            <p className="font-mono text-sm">
              {getScenarioLabel(config.scenario_level)}
            </p>
          </div>

          {/* PPO Parameters - Only show if at least one is present */}
          {(config.learning_rate !== undefined ||
            config.batch_size !== undefined ||
            config.n_epochs !== undefined ||
            config.clip_range !== undefined) && (
            <div>
              <p className="text-text-secondary text-sm mb-3">PPO Parameters</p>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {config.learning_rate !== undefined && (
                  <div className="p-3 bg-surface-light rounded-lg">
                    <p className="text-text-secondary text-xs mb-1">Learning Rate</p>
                    <p className="font-mono text-sm">{config.learning_rate}</p>
                  </div>
                )}
                {config.batch_size !== undefined && (
                  <div className="p-3 bg-surface-light rounded-lg">
                    <p className="text-text-secondary text-xs mb-1">Batch Size</p>
                    <p className="font-mono text-sm">{config.batch_size}</p>
                  </div>
                )}
                {config.n_epochs !== undefined && (
                  <div className="p-3 bg-surface-light rounded-lg">
                    <p className="text-text-secondary text-xs mb-1">N Epochs</p>
                    <p className="font-mono text-sm">{config.n_epochs}</p>
                  </div>
                )}
                {config.clip_range !== undefined && (
                  <div className="p-3 bg-surface-light rounded-lg">
                    <p className="text-text-secondary text-xs mb-1">Clip Range</p>
                    <p className="font-mono text-sm">{config.clip_range}</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* Statistics Card */}
      <Card className="mb-6" title="Statistics">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
          <StatisticDisplay
            label="Median Success Rate"
            value={stats.median_success_rate !== undefined ? `${(stats.median_success_rate * 100).toFixed(1)}%` : 'N/A'}
            variant="success"
          />
          <StatisticDisplay
            label="Median Avg Reward"
            value={stats.median_avg_reward !== undefined ? stats.median_avg_reward.toFixed(2) : 'N/A'}
          />
          <StatisticDisplay
            label="Std Dev (Success)"
            value={stats.std_dev_success_rate !== undefined ? `±${(stats.std_dev_success_rate * 100).toFixed(1)}%` : 'N/A'}
            variant="neutral"
          />
          <StatisticDisplay
            label="Std Dev (Reward)"
            value={stats.std_dev_avg_reward !== undefined ? `±${stats.std_dev_avg_reward.toFixed(2)}` : 'N/A'}
            variant="neutral"
          />
        </div>
      </Card>

      {/* Linked Experiments */}
      <ExperimentsTable
        experiments={experiments}
        stats={stats}
        title={`Linked Experiments (${experiments.length})`}
      />
    </div>
  )
}

export default RefinementSetDetail
