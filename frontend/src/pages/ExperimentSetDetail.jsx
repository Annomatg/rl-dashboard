/**
 * Experiment Set Detail Page
 *
 * Shows detailed information about a single experiment set.
 */

import { useParams, useNavigate, Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, GitCompare } from 'lucide-react'
import Card from '../components/Card'
import Button from '../components/Button'
import LoadingSpinner from '../components/LoadingSpinner'
import EmptyState from '../components/EmptyState'
import StatisticDisplay from '../components/StatisticDisplay'
import SeedBadge from '../components/SeedBadge'
import ExperimentsTable from '../components/ExperimentsTable'
import { getExperimentSet, getExperimentSetExperiments } from '../api/client'
import { formatTimestamp } from '../utils/dateFormat'
import { getScenarioLabel } from '../utils/scenarioLabels'

function ExperimentSetDetail() {
  const { setId } = useParams()
  const navigate = useNavigate()

  const {
    data: experimentSet,
    isLoading: isLoadingSet,
    error: setError,
  } = useQuery({
    queryKey: ['experimentSet', setId],
    queryFn: () => getExperimentSet(parseInt(setId)),
    enabled: !!setId,
  })

  const {
    data: experiments = [],
    isLoading: isLoadingExperiments,
  } = useQuery({
    queryKey: ['experimentSetExperiments', setId],
    queryFn: () => getExperimentSetExperiments(parseInt(setId)),
    enabled: !!setId,
  })

  const isLoading = isLoadingSet || isLoadingExperiments

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  if (setError || !experimentSet) {
    return (
      <EmptyState
        title="Experiment set not found"
        description={setError?.message || 'The requested experiment set does not exist.'}
      />
    )
  }

  const { name, created_at, status, statistics, reward_params, training_config, experiment_ids } = experimentSet
  const stats = statistics || {}
  const config = training_config || {}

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
          onClick={() => navigate('/experiment-sets')}
          icon={ArrowLeft}
          className="mb-4"
        >
          Back to Experiment Sets
        </Button>

        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-bold">{name}</h1>
            <p className="text-text-secondary mt-1">Set #{setId}</p>
          </div>
          <div className="flex items-center gap-4">
            <span className={`px-3 py-1 rounded text-sm font-medium text-white ${statusColors[status] || 'bg-gray-500'}`}>
              {status}
            </span>
            <Button
              variant="outline"
              onClick={() => navigate(`/experiment-sets/compare?ids=${setId}`)}
              icon={GitCompare}
            >
              Compare with Others
            </Button>
          </div>
        </div>
      </div>

      {/* Header Card */}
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
        </div>
      </Card>

      {/* Statistics Card */}
      <Card className="mb-6" title="Statistics">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <StatisticDisplay
            label="Median Success Rate"
            value={stats.median_success_rate}
            stdDev={stats.std_dev_success_rate}
            format="percentage"
          />
          <StatisticDisplay
            label="Median Avg Reward"
            value={stats.median_avg_reward}
            stdDev={stats.std_dev_avg_reward}
            format="decimal"
          />
          <StatisticDisplay
            label="Median Avg Length"
            value={stats.median_avg_length}
            format="decimal"
          />
        </div>
      </Card>

      {/* Reward Parameters Card */}
      {reward_params && (
        <Card className="mb-6" title="Reward Parameters">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-4">
            {Object.entries(reward_params).map(([key, value]) => (
              <div key={key}>
                <p className="text-text-secondary text-xs mb-1">{key}</p>
                <p className="font-mono text-sm">
                  {typeof value === 'number' ? value.toFixed(4) : value}
                </p>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Experiments Table */}
      <ExperimentsTable
        experiments={experiments}
        stats={stats}
        title="Experiments in Set"
      />
    </div>
  )
}

export default ExperimentSetDetail
