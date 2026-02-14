/**
 * Compact card component for displaying experiment set summary
 */

function ExperimentSetCard({ experimentSet, onClick }) {
  const { set_id, name, created_at, status, statistics } = experimentSet
  const { median_success_rate, completed_runs, total_runs } = statistics || {}

  const statusColors = {
    pending: 'bg-gray-500',
    in_progress: 'bg-yellow-500',
    completed: 'bg-green-500',
  }

  const successRateColor = median_success_rate >= 0.8
    ? 'text-success'
    : median_success_rate >= 0.5
    ? 'text-warning'
    : 'text-text-primary'

  return (
    <div
      className="bg-surface rounded-lg p-4 cursor-pointer hover:bg-surface-light transition-colors border border-surface-light"
      onClick={onClick}
    >
      <div className="flex items-start justify-between mb-2">
        <div className="flex-1">
          <h3 className="font-semibold text-lg mb-1">{name}</h3>
          <p className="text-text-secondary text-sm">Set #{set_id}</p>
        </div>
        <span className={`px-2 py-1 rounded text-xs font-medium text-white ${statusColors[status] || 'bg-gray-500'}`}>
          {status}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 mt-3">
        <div>
          <p className="text-text-secondary text-xs mb-1">Median Success Rate</p>
          <p className={`font-bold text-lg ${successRateColor}`}>
            {median_success_rate !== undefined ? `${(median_success_rate * 100).toFixed(1)}%` : 'N/A'}
          </p>
        </div>
        <div>
          <p className="text-text-secondary text-xs mb-1">Runs</p>
          <p className="font-semibold text-lg">
            {completed_runs}/{total_runs}
          </p>
        </div>
      </div>
    </div>
  )
}

export default ExperimentSetCard
