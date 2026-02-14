import React from 'react';

/**
 * ProgressBar component for displaying real-time progress of long-running operations.
 *
 * Props:
 * - progress: Object with {current, total, percentage, stage, message, current_experiment?}
 *
 * Example:
 * <ProgressBar progress={{
 *   current: 50000,
 *   total: 200000,
 *   percentage: 25.0,
 *   stage: "training",
 *   message: "Step 50,000 / 200,000"
 * }} />
 */
const ProgressBar = ({ progress }) => {
  if (!progress) {
    return null;
  }

  const { current, total, percentage, stage, message, current_experiment } = progress;

  // Determine progress bar color based on stage
  const getBarColor = () => {
    switch (stage) {
      case 'training':
        return 'bg-blue-600';
      case 'testing':
        return 'bg-green-600';
      case 'preparing':
        return 'bg-yellow-600';
      case 'optimizing':
        return 'bg-purple-600';
      default:
        return 'bg-blue-600';
    }
  };

  // Determine badge color based on stage
  const getBadgeColor = () => {
    switch (stage) {
      case 'training':
        return 'bg-blue-100 text-blue-800';
      case 'testing':
        return 'bg-green-100 text-green-800';
      case 'preparing':
        return 'bg-yellow-100 text-yellow-800';
      case 'optimizing':
        return 'bg-purple-100 text-purple-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  return (
    <div className="mt-4 p-4 bg-white rounded-lg border border-gray-200 shadow-sm">
      {/* Stage Badge and Experiment Info */}
      <div className="flex items-center justify-between mb-2">
        <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${getBadgeColor()}`}>
          {stage}
        </span>
        {current_experiment !== undefined && (
          <span className="text-sm text-gray-600">
            Experiment {current_experiment}
          </span>
        )}
      </div>

      {/* Progress Bar */}
      <div className="w-full bg-gray-200 rounded-full h-4 mb-2 overflow-hidden">
        <div
          className={`h-4 ${getBarColor()} transition-all duration-500 ease-out flex items-center justify-end pr-2`}
          style={{ width: `${Math.min(100, Math.max(0, percentage))}%` }}
        >
          {percentage > 10 && (
            <span className="text-xs font-semibold text-white">
              {percentage.toFixed(1)}%
            </span>
          )}
        </div>
      </div>

      {/* Message and Percentage */}
      <div className="flex items-center justify-between text-sm">
        <span className="text-gray-700 font-medium">{message}</span>
        {percentage <= 10 && (
          <span className="text-gray-600 font-semibold">
            {percentage.toFixed(1)}%
          </span>
        )}
      </div>

      {/* Progress Stats */}
      {current !== undefined && total !== undefined && (
        <div className="mt-2 text-xs text-gray-500">
          {current.toLocaleString()} / {total.toLocaleString()}
        </div>
      )}
    </div>
  );
};

export default ProgressBar;
