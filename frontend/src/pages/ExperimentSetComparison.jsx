/**
 * Experiment Set Comparison Page
 *
 * Compare multiple experiment sets side-by-side.
 */

import { useMemo } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import Card from '../components/Card'
import Button from '../components/Button'
import LoadingSpinner from '../components/LoadingSpinner'
import EmptyState from '../components/EmptyState'
import { compareExperimentSets } from '../api/client'

function ExperimentSetComparison() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()

  const setIds = useMemo(() => {
    const idsParam = searchParams.get('ids')
    if (!idsParam) return []
    return idsParam.split(',').map((id) => parseInt(id.trim())).filter((id) => !isNaN(id))
  }, [searchParams])

  const {
    data: comparison,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['compareExperimentSets', setIds],
    queryFn: () => compareExperimentSets(setIds),
    enabled: setIds.length >= 2,
  })

  if (setIds.length < 2) {
    return (
      <div>
        <Button
          variant="ghost"
          onClick={() => navigate('/experiment-sets')}
          icon={ArrowLeft}
          className="mb-4"
        >
          Back to Experiment Sets
        </Button>
        <EmptyState
          title="Select at least 2 sets to compare"
          description="Go to Experiment Sets and select multiple sets for comparison."
        />
      </div>
    )
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  if (error || !comparison) {
    return (
      <div>
        <Button
          variant="ghost"
          onClick={() => navigate('/experiment-sets')}
          icon={ArrowLeft}
          className="mb-4"
        >
          Back to Experiment Sets
        </Button>
        <EmptyState
          title="Failed to load comparison"
          description={error?.message || 'Unable to compare the selected experiment sets.'}
        />
      </div>
    )
  }

  const { sets, parameter_differences, best_set_id } = comparison

  // Helper to determine if a value is the best in a row
  const isBestValue = (value, allValues, higherIsBetter = true) => {
    if (value === undefined || value === null) return false
    const numericValues = allValues.filter((v) => v !== undefined && v !== null)
    if (numericValues.length === 0) return false
    const bestValue = higherIsBetter
      ? Math.max(...numericValues)
      : Math.min(...numericValues)
    return value === bestValue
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

        <div>
          <h1 className="text-2xl font-bold">Compare Experiment Sets</h1>
          <p className="text-text-secondary mt-1">
            Comparing {sets.length} sets
          </p>
        </div>
      </div>

      {/* Comparison Table */}
      <Card className="mb-6" title="Statistics Comparison">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-text-secondary border-b border-surface-light">
                <th className="pb-3 font-medium">Metric</th>
                {sets.map((set) => (
                  <th key={set.set_id} className="pb-3 font-medium text-center">
                    <div className="flex flex-col">
                      <span className="font-semibold text-text-primary">{set.name}</span>
                      <span className="text-xs">Set #{set.set_id}</span>
                      {set.set_id === best_set_id && (
                        <span className="text-xs text-success mt-1">Best</span>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-light">
              <tr>
                <td className="py-3 font-medium">Median Success Rate</td>
                {sets.map((set) => {
                  const value = set.statistics?.median_success_rate
                  const allValues = sets.map((s) => s.statistics?.median_success_rate)
                  const best = isBestValue(value, allValues, true)
                  return (
                    <td
                      key={set.set_id}
                      className={`py-3 text-center font-semibold ${best ? 'text-success bg-success/10' : ''}`}
                    >
                      {value !== undefined ? `${(value * 100).toFixed(1)}%` : 'N/A'}
                    </td>
                  )
                })}
              </tr>
              <tr>
                <td className="py-3 font-medium">Median Avg Reward</td>
                {sets.map((set) => {
                  const value = set.statistics?.median_avg_reward
                  const allValues = sets.map((s) => s.statistics?.median_avg_reward)
                  const best = isBestValue(value, allValues, true)
                  return (
                    <td
                      key={set.set_id}
                      className={`py-3 text-center font-semibold ${best ? 'text-success bg-success/10' : ''}`}
                    >
                      {value !== undefined ? value.toFixed(1) : 'N/A'}
                    </td>
                  )
                })}
              </tr>
              <tr>
                <td className="py-3 font-medium">Std Dev Success Rate</td>
                {sets.map((set) => {
                  const value = set.statistics?.std_dev_success_rate
                  const allValues = sets.map((s) => s.statistics?.std_dev_success_rate)
                  const best = isBestValue(value, allValues, false) // Lower is better
                  return (
                    <td
                      key={set.set_id}
                      className={`py-3 text-center ${best ? 'text-success bg-success/10 font-semibold' : 'text-text-secondary'}`}
                    >
                      {value !== undefined ? `±${(value * 100).toFixed(1)}%` : 'N/A'}
                    </td>
                  )
                })}
              </tr>
              <tr>
                <td className="py-3 font-medium">Completed Runs</td>
                {sets.map((set) => {
                  const completed = set.statistics?.completed_runs ?? 0
                  const total = set.statistics?.total_runs ?? 0
                  return (
                    <td key={set.set_id} className="py-3 text-center">
                      {completed}/{total}
                    </td>
                  )
                })}
              </tr>
            </tbody>
          </table>
        </div>
      </Card>

      {/* Parameter Differences */}
      {parameter_differences && Object.keys(parameter_differences).length > 0 && (
        <Card title="Parameter Differences">
          <p className="text-text-secondary text-sm mb-4">
            Only showing parameters that differ between sets.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-text-secondary border-b border-surface-light">
                  <th className="pb-3 font-medium">Parameter</th>
                  {sets.map((set) => (
                    <th key={set.set_id} className="pb-3 font-medium text-center">
                      Set #{set.set_id}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-light">
                {Object.entries(parameter_differences).map(([param, values]) => (
                  <tr key={param}>
                    <td className="py-3 font-medium">{param}</td>
                    {values.map((value, idx) => (
                      <td key={idx} className="py-3 text-center font-mono">
                        {typeof value === 'number' ? value.toFixed(4) : value}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Summary */}
      {best_set_id && (
        <Card className="mt-6" title="Summary">
          <p className="text-text-secondary">
            Based on median success rate, the best performing set is{' '}
            <span className="font-semibold text-success">
              {sets.find((s) => s.set_id === best_set_id)?.name} (Set #{best_set_id})
            </span>
            .
          </p>
        </Card>
      )}
    </div>
  )
}

export default ExperimentSetComparison
