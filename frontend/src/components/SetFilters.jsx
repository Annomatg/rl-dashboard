/**
 * Shared filter controls for experiment sets and refinement sets lists
 */

import Card from './Card'

function SetFilters({
  statusFilter,
  onStatusChange,
  sortBy,
  onSortChange,
  totalCount,
  filteredCount
}) {
  return (
    <Card className="mb-6">
      <div className="flex flex-wrap gap-6 items-center">
        <div>
          <label className="block text-sm text-text-secondary mb-2">
            Status
          </label>
          <select
            value={statusFilter}
            onChange={(e) => onStatusChange(e.target.value)}
            className="px-3 py-2 bg-background border border-surface-light rounded-lg focus-ring"
          >
            <option value="all">All</option>
            <option value="completed">Completed</option>
            <option value="in_progress">In Progress</option>
            <option value="pending">Pending</option>
          </select>
        </div>

        <div>
          <label className="block text-sm text-text-secondary mb-2">
            Sort By
          </label>
          <select
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value)}
            className="px-3 py-2 bg-background border border-surface-light rounded-lg focus-ring"
          >
            <option value="created_desc">Newest First</option>
            <option value="created_asc">Oldest First</option>
            <option value="success_desc">Highest Success Rate</option>
            <option value="success_asc">Lowest Success Rate</option>
          </select>
        </div>

        <div className="flex-1"></div>

        <div className="text-text-secondary">
          Showing {filteredCount} of {totalCount}
        </div>
      </div>
    </Card>
  )
}

export default SetFilters
