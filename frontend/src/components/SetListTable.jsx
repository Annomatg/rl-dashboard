/**
 * Shared table component for displaying experiment sets and refinement sets lists
 */

import { Link } from 'react-router-dom'
import Card from './Card'
import EmptyState from './EmptyState'
import { formatTimestamp } from '../utils/dateFormat'

function SetListTable({
  sets,
  type, // 'experiment' or 'refinement'
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  onSetClick,
  isAllSelected,
  emptyMessage,
  emptyDescription
}) {
  if (sets.length === 0) {
    return (
      <EmptyState
        title={emptyMessage || "No sets found"}
        description={emptyDescription || "Try changing the status filter."}
      />
    )
  }

  const statusColors = {
    pending: 'bg-gray-500',
    in_progress: 'bg-yellow-500',
    completed: 'bg-green-500',
  }

  return (
    <Card>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-text-secondary border-b border-surface-light">
              <th className="pb-3 font-medium w-12">
                <input
                  type="checkbox"
                  checked={isAllSelected}
                  onChange={onToggleSelectAll}
                  className="accent-primary"
                />
              </th>
              <th className="pb-3 font-medium">Set ID</th>
              <th className="pb-3 font-medium">
                {type === 'experiment' ? 'Name' : 'Parent Exp ID'}
              </th>
              <th className="pb-3 font-medium">Created</th>
              <th className="pb-3 font-medium">Status</th>
              <th className="pb-3 font-medium">Median Success</th>
              <th className="pb-3 font-medium">Median Reward</th>
              <th className="pb-3 font-medium">Std Dev</th>
              <th className="pb-3 font-medium">Runs</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-light">
            {sets.map((set) => {
              const stats = set.statistics || {}
              const successRate = stats.median_success_rate ?? 0
              const successRateColor = successRate >= 0.8
                ? 'text-success'
                : successRate >= 0.5
                ? 'text-warning'
                : 'text-text-primary'

              return (
                <tr
                  key={set.set_id}
                  className="cursor-pointer hover:bg-surface-light/50"
                  onClick={() => onSetClick(set.set_id)}
                >
                  <td className="py-3" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(set.set_id)}
                      onChange={(e) => onToggleSelect(set.set_id, e)}
                      className="accent-primary"
                    />
                  </td>
                  <td className="py-3 font-mono">{set.set_id}</td>
                  <td className="py-3" onClick={(e) => type === 'refinement' && e.stopPropagation()}>
                    {type === 'experiment' ? (
                      <span className="font-semibold">{set.name}</span>
                    ) : (
                      <Link
                        to={`/experiments?expId=${set.parent_experiment_id}`}
                        className="font-mono text-primary hover:text-primary-light hover:underline"
                        title="View parent experiment"
                      >
                        #{set.parent_experiment_id}
                      </Link>
                    )}
                  </td>
                  <td className="py-3 text-text-secondary">
                    {formatTimestamp(set.created_at)}
                  </td>
                  <td className="py-3">
                    <span className={`px-2 py-1 rounded text-xs font-medium text-white ${statusColors[set.status] || 'bg-gray-500'}`}>
                      {set.status}
                    </span>
                  </td>
                  <td className={`py-3 font-semibold ${successRateColor}`}>
                    {stats.median_success_rate !== undefined
                      ? `${(stats.median_success_rate * 100).toFixed(1)}%`
                      : 'N/A'}
                  </td>
                  <td className="py-3">
                    {stats.median_avg_reward !== undefined
                      ? stats.median_avg_reward.toFixed(1)
                      : 'N/A'}
                  </td>
                  <td className="py-3 text-text-secondary">
                    {stats.std_dev_success_rate !== undefined
                      ? `±${(stats.std_dev_success_rate * 100).toFixed(1)}%`
                      : 'N/A'}
                  </td>
                  <td className="py-3">
                    {stats.completed_runs ?? 0}/{stats.total_runs ?? 0}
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

export default SetListTable
