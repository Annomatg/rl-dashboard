/**
 * Display a metric with optional ± standard deviation
 */

function StatisticDisplay({ label, value, stdDev, format = 'number' }) {
  const formatValue = (val) => {
    if (val === undefined || val === null) return 'N/A'

    // If value is already a string, return as-is
    if (typeof val === 'string') return val

    switch (format) {
      case 'percentage':
        return `${(val * 100).toFixed(1)}%`
      case 'integer':
        return Math.round(val).toString()
      case 'decimal':
        return val.toFixed(2)
      default:
        return val.toFixed(2)
    }
  }

  return (
    <div>
      <p className="text-text-secondary text-sm mb-1">{label}</p>
      <p className="font-semibold text-lg">
        {formatValue(value)}
        {stdDev !== undefined && stdDev !== null && (
          <span className="text-text-secondary text-sm ml-1">
            ± {formatValue(stdDev)}
          </span>
        )}
      </p>
    </div>
  )
}

export default StatisticDisplay
