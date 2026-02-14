/**
 * Refinement Sets Comparison Page
 *
 * Compare multiple refinement sets side-by-side with parent experiment info.
 */

import { useSearchParams, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import Card from '../components/Card'
import Button from '../components/Button'
import LoadingSpinner from '../components/LoadingSpinner'
import EmptyState from '../components/EmptyState'
import StatisticDisplay from '../components/StatisticDisplay'
import { compareRefinementSets } from '../api/client'

function RefinementSetsComparison() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const idsParam = searchParams.get('ids')

  const setIds = idsParam ? idsParam.split(',').map(id => parseInt(id.trim())) : []

  const {
    data: comparisonData,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['compareRefinementSets', setIds.join(',')],
    queryFn: () => compareRefinementSets(setIds),
    enabled: setIds.length > 0,
  })

  if (setIds.length === 0) {
    return (
      <EmptyState
        title="No refinement sets selected"
        description="Please select refinement sets to compare from the list page."
      />
    )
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
        title="Failed to load comparison"
        description={error.message}
      />
    )
  }

  const sets = comparisonData?.sets || []

  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <Button
          variant="ghost"
          onClick={() => navigate('/refinement-sets-list')}
          icon={ArrowLeft}
          className="mb-4"
        >
          Back to Refinement Sets
        </Button>

        <div>
          <h1 className="text-2xl font-bold">Refinement Sets Comparison</h1>
          <p className="text-text-secondary mt-1">
            Comparing {sets.length} refinement set{sets.length > 1 ? 's' : ''}
          </p>
        </div>
      </div>

      {/* Comparison Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {sets.map(({ refinement_set, parent_experiment }) => {
          const stats = refinement_set.statistics || {}
          const config = refinement_set.training_config || {}

          // Calculate improvement
          let successImprovement = null
          let rewardImprovement = null
          if (parent_experiment && stats.median_success_rate !== undefined) {
            successImprovement = stats.median_success_rate - (parent_experiment.results?.success_rate || 0)
            rewardImprovement = stats.median_avg_reward - (parent_experiment.results?.avg_reward || 0)
          }

          return (
            <Card
              key={refinement_set.set_id}
              title={`Refinement Set #${refinement_set.set_id}`}
              className="cursor-pointer hover:border-primary/50"
              onClick={() => navigate(`/refinement-sets-list/${refinement_set.set_id}`)}
            >
              <div className="space-y-6">
                {/* Parent Info */}
                <div>
                  <p className="text-text-secondary text-sm mb-2">Parent Experiment</p>
                  <div className="bg-surface-light rounded-lg p-3">
                    <p className="font-semibold mb-1">#{parent_experiment?.id}</p>
                    <p className="text-sm text-text-secondary">
                      {((parent_experiment?.results?.success_rate || 0) * 100).toFixed(1)}% success
                    </p>
                    <p className="text-sm text-text-secondary">
                      {(parent_experiment?.results?.avg_reward || 0).toFixed(2)} reward
                    </p>
                  </div>
                </div>

                {/* Improvement Metrics */}
                {successImprovement !== null && (
                  <div>
                    <p className="text-text-secondary text-sm mb-2">Improvement</p>
                    <div className="space-y-2">
                      <div className={`p-2 rounded ${successImprovement >= 0 ? 'bg-success/10 text-success' : 'bg-error/10 text-error'}`}>
                        <p className="text-xs">Success Rate</p>
                        <p className="font-semibold">
                          {successImprovement >= 0 ? '+' : ''}{(successImprovement * 100).toFixed(1)}%
                        </p>
                      </div>
                      <div className={`p-2 rounded ${rewardImprovement >= 0 ? 'bg-success/10 text-success' : 'bg-error/10 text-error'}`}>
                        <p className="text-xs">Avg Reward</p>
                        <p className="font-semibold">
                          {rewardImprovement >= 0 ? '+' : ''}{rewardImprovement.toFixed(2)}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Statistics */}
                <div>
                  <p className="text-text-secondary text-sm mb-2">Refinement Statistics</p>
                  <div className="grid grid-cols-2 gap-4">
                    <StatisticDisplay
                      label="Median Success"
                      value={stats.median_success_rate !== undefined
                        ? `${(stats.median_success_rate * 100).toFixed(1)}%`
                        : 'N/A'}
                      variant="success"
                    />
                    <StatisticDisplay
                      label="Median Reward"
                      value={stats.median_avg_reward !== undefined
                        ? stats.median_avg_reward.toFixed(2)
                        : 'N/A'}
                    />
                    <StatisticDisplay
                      label="Std Dev (Success)"
                      value={stats.std_dev_success_rate !== undefined
                        ? `±${(stats.std_dev_success_rate * 100).toFixed(1)}%`
                        : 'N/A'}
                      variant="neutral"
                    />
                    <StatisticDisplay
                      label="Std Dev (Reward)"
                      value={stats.std_dev_avg_reward !== undefined
                        ? `±${stats.std_dev_avg_reward.toFixed(2)}`
                        : 'N/A'}
                      variant="neutral"
                    />
                  </div>
                </div>

                {/* Configuration */}
                <div>
                  <p className="text-text-secondary text-sm mb-2">Configuration</p>
                  <div className="space-y-1 text-sm">
                    <p>Train Steps: {config.train_steps?.toLocaleString() || 'N/A'}</p>
                    <p>Test Episodes: {config.test_episodes || 'N/A'}</p>
                    <p>Runs: {stats.completed_runs ?? 0}/{stats.total_runs ?? 0}</p>
                  </div>
                </div>
              </div>
            </Card>
          )
        })}
      </div>
    </div>
  )
}

export default RefinementSetsComparison
