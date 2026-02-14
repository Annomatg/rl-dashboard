import React from 'react'

/**
 * Reusable Advanced Parameters component for PPO hyperparameter overrides.
 * Used by both Refinement.jsx and RefinementSets.jsx.
 */
export default function AdvancedParameters({
  showAdvanced,
  setShowAdvanced,
  learningRate,
  setLearningRate,
  batchSize,
  setBatchSize,
  nEpochs,
  setNEpochs,
  clipRange,
  setClipRange,
  disabled = false
}) {
  return (
    <div className="border-t border-surface-light pt-4 mt-4">
      <button
        onClick={() => setShowAdvanced(!showAdvanced)}
        disabled={disabled}
        className="flex items-center gap-2 text-sm text-text-secondary hover:text-text-primary transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <svg
          className={`w-4 h-4 transition-transform ${showAdvanced ? 'rotate-180' : ''}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
        Advanced Parameters (Optional)
      </button>

      {showAdvanced && (
        <div className="space-y-4 mt-4">
          <div className="p-3 bg-surface-light rounded-lg text-sm text-text-secondary">
            Leave blank to use parent experiment's training configuration defaults.
          </div>

          {/* Learning Rate */}
          <div>
            <label className="block text-sm text-text-secondary mb-2">
              Learning Rate
            </label>
            <input
              type="number"
              step="0.00001"
              value={learningRate}
              onChange={(e) => setLearningRate(e.target.value)}
              placeholder="0.0003 (default)"
              disabled={disabled}
              className="w-full bg-surface-light text-text-primary rounded-lg px-4 py-2 focus-ring font-mono"
            />
            <p className="text-xs text-text-secondary mt-1">
              Lower values (e.g., 1e-4) recommended for fine-tuning stable models
            </p>
          </div>

          {/* Batch Size */}
          <div>
            <label className="block text-sm text-text-secondary mb-2">
              Batch Size
            </label>
            <input
              type="number"
              step="8"
              value={batchSize}
              onChange={(e) => setBatchSize(e.target.value)}
              placeholder="64 (default)"
              disabled={disabled}
              className="w-full bg-surface-light text-text-primary rounded-lg px-4 py-2 focus-ring font-mono"
            />
            <p className="text-xs text-text-secondary mt-1">
              Mini-batch size for gradient updates. Must divide 2048 evenly.
            </p>
          </div>

          {/* N Epochs */}
          <div>
            <label className="block text-sm text-text-secondary mb-2">
              Training Epochs
            </label>
            <input
              type="number"
              step="1"
              value={nEpochs}
              onChange={(e) => setNEpochs(e.target.value)}
              placeholder="10 (default)"
              disabled={disabled}
              className="w-full bg-surface-light text-text-primary rounded-lg px-4 py-2 focus-ring font-mono"
            />
            <p className="text-xs text-text-secondary mt-1">
              Number of passes through collected data per update
            </p>
          </div>

          {/* Clip Range */}
          <div>
            <label className="block text-sm text-text-secondary mb-2">
              Clip Range
            </label>
            <input
              type="number"
              step="0.01"
              value={clipRange}
              onChange={(e) => setClipRange(e.target.value)}
              placeholder="0.2 (default)"
              disabled={disabled}
              className="w-full bg-surface-light text-text-primary rounded-lg px-4 py-2 focus-ring font-mono"
            />
            <p className="text-xs text-text-secondary mt-1">
              PPO clipping parameter. Lower = more conservative updates.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
