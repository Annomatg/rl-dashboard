/**
 * Shared experiments table component for set detail pages
 *
 * Displays experiments in a set with proper navigation to experiments list page
 */

import { Link } from 'react-router-dom'
import Card from './Card'
import EmptyState from './EmptyState'
import SeedBadge from './SeedBadge'
import ModelPathVisualizer from './ModelPathVisualizer'

function ExperimentsTable({
  experiments,
  stats = {},
  title = "Experiments in Set"
}) {
  if (experiments.length === 0) {
    return (
      <Card title={title}>
        <EmptyState
          title="No experiments"
          description="This set does not have any experiments yet."
        />
      </Card>
    )
  }

  return (
    <Card title={title}>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-text-secondary border-b border-surface-light">
              <th className="pb-3 font-medium">Exp ID</th>
              <th className="pb-3 font-medium">Seed</th>
              <th className="pb-3 font-medium">Success Rate</th>
              <th className="pb-3 font-medium">Avg Reward</th>
              <th className="pb-3 font-medium">Avg Length</th>
              <th className="pb-3 font-medium">Model Path</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-light">
            {experiments.map((exp) => {
              const results = exp.results || {}
              const successRate = results.success_rate ?? 0
              const isBest = exp.id === stats.best_run?.experiment_id
              const isWorst = exp.id === stats.worst_run?.experiment_id

              const successRateColor = successRate >= 0.8
                ? 'text-success'
                : successRate >= 0.5
                ? 'text-warning'
                : 'text-text-primary'

              return (
                <tr
                  key={exp.id}
                  className={`hover:bg-surface-light/50 ${isBest ? 'bg-green-500/10' : isWorst ? 'bg-red-500/10' : ''}`}
                >
                  <td className="py-3 font-mono">
                    <Link
                      to={`/experiments?expId=${exp.id}`}
                      className="text-primary hover:text-primary-light hover:underline"
                      title="View and scroll to this experiment"
                    >
                      {exp.id}
                    </Link>
                    {isBest && (
                      <span className="ml-2 text-xs text-success">Best</span>
                    )}
                    {isWorst && (
                      <span className="ml-2 text-xs text-error">Worst</span>
                    )}
                  </td>
                  <td className="py-3">
                    {exp.seed ? <SeedBadge seed={exp.seed} /> : '—'}
                  </td>
                  <td className={`py-3 font-semibold ${successRateColor}`}>
                    {results.success_rate !== undefined
                      ? `${(results.success_rate * 100).toFixed(1)}%`
                      : 'N/A'}
                  </td>
                  <td className="py-3">
                    {results.avg_reward !== undefined
                      ? results.avg_reward.toFixed(1)
                      : 'N/A'}
                  </td>
                  <td className="py-3">
                    {results.avg_length !== undefined
                      ? results.avg_length.toFixed(1)
                      : 'N/A'}
                  </td>
                  <td className="py-3">
                    <ModelPathVisualizer path={exp.model_path || 'N/A'} />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

export default ExperimentsTable
