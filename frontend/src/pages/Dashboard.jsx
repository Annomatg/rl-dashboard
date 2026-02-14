/**
 * Dashboard Page
 *
 * Shows best experiment summary, total counts, and top experiments.
 */

import { useQuery } from '@tanstack/react-query'
import { RefreshCw, ExternalLink, Trophy, Hash, TrendingUp } from 'lucide-react'
import Card from '../components/Card'
import Button from '../components/Button'
import LoadingSpinner from '../components/LoadingSpinner'
import EmptyState from '../components/EmptyState'
import ModelPathVisualizer from '../components/ModelPathVisualizer'
import { getExperiments, getBestExperiment, launchTensorBoard } from '../api/client'

function StatCard({ icon: Icon, label, value, subvalue, className = '' }) {
  return (
    <div className={`bg-surface rounded-lg p-6 ${className}`}>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-text-secondary text-sm">{label}</p>
          <p className="text-2xl font-bold font-mono mt-1">{value}</p>
          {subvalue && (
            <p className="text-text-secondary text-sm mt-1">{subvalue}</p>
          )}
        </div>
        <div className="p-3 bg-surface-light rounded-lg">
          <Icon className="w-6 h-6 text-primary" />
        </div>
      </div>
    </div>
  )
}

function BestExperimentCard({ experiment }) {
  if (!experiment) return null

  const { results, parameters } = experiment

  return (
    <Card title="Best Experiment" className="col-span-2">
      <div className="grid grid-cols-3 gap-6">
        {/* Success Rate */}
        <div className="text-center p-4 bg-success/10 rounded-lg">
          <p className="text-success text-3xl font-bold font-mono">
            {(results?.success_rate * 100 || 0).toFixed(1)}%
          </p>
          <p className="text-text-secondary text-sm mt-1">Success Rate</p>
        </div>

        {/* Average Reward */}
        <div className="text-center p-4 bg-primary/10 rounded-lg">
          <p className="text-primary text-3xl font-bold font-mono">
            {(results?.avg_reward || 0).toFixed(2)}
          </p>
          <p className="text-text-secondary text-sm mt-1">Avg Reward</p>
        </div>

        {/* Episodes */}
        <div className="text-center p-4 bg-surface-light rounded-lg">
          <p className="text-text-primary text-3xl font-bold font-mono">
            {results?.n_episodes || 0}
          </p>
          <p className="text-text-secondary text-sm mt-1">Episodes</p>
        </div>
      </div>

      {/* Model Path */}
      <div className="mt-6">
        <ModelPathVisualizer
          path={experiment.model_path}
          variant="card"
          label="Model Path"
        />
      </div>

      {/* Key Parameters */}
      {parameters && (
        <div className="mt-4">
          <p className="text-text-secondary text-sm mb-2">Key Parameters</p>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            {parameters.progress_weight !== undefined && (
              <div className="p-2 bg-surface-light rounded">
                <p className="text-text-secondary">Progress Weight</p>
                <p className="font-mono">{parameters.progress_weight.toFixed(3)}</p>
              </div>
            )}
            {parameters.success_reward !== undefined && (
              <div className="p-2 bg-surface-light rounded">
                <p className="text-text-secondary">Success Reward</p>
                <p className="font-mono">{parameters.success_reward.toFixed(1)}</p>
              </div>
            )}
            {parameters.success_distance !== undefined && (
              <div className="p-2 bg-surface-light rounded">
                <p className="text-text-secondary">Success Distance</p>
                <p className="font-mono">{parameters.success_distance.toFixed(2)}</p>
              </div>
            )}
            {parameters.speed_bonus_factor !== undefined && (
              <div className="p-2 bg-surface-light rounded">
                <p className="text-text-secondary">Speed Bonus</p>
                <p className="font-mono">{parameters.speed_bonus_factor.toFixed(4)}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </Card>
  )
}

function TopExperimentsTable({ experiments }) {
  const top10 = [...experiments]
    .sort((a, b) => (b.results?.success_rate || 0) - (a.results?.success_rate || 0))
    .slice(0, 10)

  if (top10.length === 0) return null

  return (
    <Card title="Top 10 Experiments" className="col-span-2">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-text-secondary border-b border-surface-light">
              <th className="pb-3 font-medium">#</th>
              <th className="pb-3 font-medium">ID</th>
              <th className="pb-3 font-medium">Success Rate</th>
              <th className="pb-3 font-medium">Avg Reward</th>
              <th className="pb-3 font-medium">Std Reward</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-light">
            {top10.map((exp, index) => (
              <tr key={exp.id} className="hover:bg-surface-light/50">
                <td className="py-3 text-text-secondary">{index + 1}</td>
                <td className="py-3 font-mono">{exp.id ?? 'N/A'}</td>
                <td className="py-3">
                  <span className={`font-mono ${
                    (exp.results?.success_rate || 0) >= 0.8 ? 'text-success' : 'text-text-primary'
                  }`}>
                    {((exp.results?.success_rate || 0) * 100).toFixed(1)}%
                  </span>
                </td>
                <td className="py-3 font-mono">{(exp.results?.avg_reward || 0).toFixed(2)}</td>
                <td className="py-3 font-mono text-text-secondary">
                  {(exp.results?.std_reward || 0).toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

function Dashboard() {
  const {
    data: experiments = [],
    isLoading: experimentsLoading,
    error: experimentsError,
    refetch: refetchExperiments,
  } = useQuery({
    queryKey: ['experiments'],
    queryFn: getExperiments,
  })

  const {
    data: bestExperiment,
    isLoading: bestLoading,
    refetch: refetchBest,
  } = useQuery({
    queryKey: ['bestExperiment'],
    queryFn: getBestExperiment,
  })

  const handleRefresh = () => {
    refetchExperiments()
    refetchBest()
  }

  const handleLaunchTensorBoard = async () => {
    try {
      const result = await launchTensorBoard()
      if (result.url) {
        window.open(result.url, '_blank')
      }
    } catch (error) {
      console.error('Failed to launch TensorBoard:', error)
    }
  }

  const isLoading = experimentsLoading || bestLoading

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  if (experimentsError) {
    return (
      <EmptyState
        title="Failed to load experiments"
        description={experimentsError.message}
        action={<Button onClick={handleRefresh}>Try Again</Button>}
      />
    )
  }

  if (experiments.length === 0) {
    return (
      <EmptyState
        title="No experiments yet"
        description="Run some training experiments to see them here."
      />
    )
  }

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <p className="text-text-secondary mt-1">
            Overview of your RL training experiments
          </p>
        </div>
        <div className="flex gap-3">
          <Button variant="secondary" onClick={handleRefresh}>
            <RefreshCw className="w-4 h-4" />
            Refresh
          </Button>
          <Button onClick={handleLaunchTensorBoard}>
            <ExternalLink className="w-4 h-4" />
            TensorBoard
          </Button>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <StatCard
          icon={Hash}
          label="Total Experiments"
          value={experiments.length}
        />
        <StatCard
          icon={Trophy}
          label="Best Success Rate"
          value={`${((bestExperiment?.results?.success_rate || 0) * 100).toFixed(1)}%`}
        />
        <StatCard
          icon={TrendingUp}
          label="Best Avg Reward"
          value={(bestExperiment?.results?.avg_reward || 0).toFixed(2)}
        />
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <BestExperimentCard experiment={bestExperiment} />
        <TopExperimentsTable experiments={experiments} />
      </div>
    </div>
  )
}

export default Dashboard
