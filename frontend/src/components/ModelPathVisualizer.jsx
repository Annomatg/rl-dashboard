/**
 * ModelPathVisualizer Component
 *
 * A reusable component for displaying model paths with copy-to-clipboard
 * and open-in-explorer functionality.
 */

import { useState } from 'react'
import { Copy, Check, FolderOpen } from 'lucide-react'
import { openInExplorer } from '../api/client'

function ModelPathVisualizer({
  path,
  variant = 'card',
  label = 'Model Path',
  truncate = false,
  showCopyButton = true,
  showOpenButton = true,
}) {
  const [copied, setCopied] = useState(false)
  const [openingExplorer, setOpeningExplorer] = useState(false)
  const [error, setError] = useState(null)

  // Handle missing or invalid paths
  if (!path || path === 'N/A') {
    return (
      <div className="p-4 bg-surface-light rounded-lg">
        <p className="text-text-secondary text-sm">{label}</p>
        <p className="font-mono text-sm mt-1 text-text-secondary">N/A</p>
      </div>
    )
  }

  // Truncate path if requested
  const displayPath = (() => {
    if (!truncate) return path

    const segments = path.split(/[/\\]/)
    const numSegments = typeof truncate === 'number' ? truncate : 2

    if (segments.length <= numSegments) return path

    return '...' + segments.slice(-numSegments).join('/')
  })()

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(path)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (err) {
      console.error('Failed to copy:', err)
      setError('Failed to copy to clipboard')
      setTimeout(() => setError(null), 3000)
    }
  }

  const handleOpenExplorer = async () => {
    setOpeningExplorer(true)
    setError(null)

    try {
      await openInExplorer(path, true)
      // Success - no visual feedback needed as Explorer opens
    } catch (err) {
      console.error('Failed to open explorer:', err)
      setError(err.message || 'Failed to open explorer')
      setTimeout(() => setError(null), 3000)
    } finally {
      setOpeningExplorer(false)
    }
  }

  // Compact variant for table cells
  if (variant === 'compact') {
    return (
      <div className="flex items-center gap-2 group">
        <span
          className="font-mono text-sm truncate"
          title={path}
          data-testid="model-path-display"
        >
          {displayPath}
        </span>

        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          {showCopyButton && (
            <button
              onClick={handleCopy}
              className="p-1 hover:bg-surface-light rounded transition-colors"
              title={copied ? 'Copied!' : 'Copy path'}
              data-testid="copy-button"
            >
              {copied ? (
                <Check className="w-4 h-4 text-success" />
              ) : (
                <Copy className="w-4 h-4 text-text-secondary" />
              )}
            </button>
          )}

          {showOpenButton && (
            <button
              onClick={handleOpenExplorer}
              disabled={openingExplorer}
              className="p-1 hover:bg-surface-light rounded transition-colors disabled:opacity-50"
              title="Open in Explorer"
              data-testid="open-explorer-button"
            >
              <FolderOpen className="w-4 h-4 text-text-secondary" />
            </button>
          )}
        </div>
      </div>
    )
  }

  // Card variant (default) - used in Dashboard, Export, Refinement, Modal
  return (
    <div className="p-4 bg-surface-light rounded-lg">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <p className="text-text-secondary text-sm">{label}</p>
          <p
            className="font-mono text-sm mt-1 break-all"
            title={truncate ? path : undefined}
            data-testid="model-path-display"
          >
            {displayPath}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          {showCopyButton && (
            <button
              onClick={handleCopy}
              className="p-2 hover:bg-surface rounded transition-colors"
              title={copied ? 'Copied!' : 'Copy path'}
              data-testid="copy-button"
            >
              {copied ? (
                <Check className="w-5 h-5 text-success" />
              ) : (
                <Copy className="w-5 h-5 text-text-secondary hover:text-text-primary" />
              )}
            </button>
          )}

          {showOpenButton && (
            <button
              onClick={handleOpenExplorer}
              disabled={openingExplorer}
              className="p-2 hover:bg-surface rounded transition-colors disabled:opacity-50"
              title="Open in Explorer"
              data-testid="open-explorer-button"
            >
              <FolderOpen
                className={`w-5 h-5 ${
                  openingExplorer
                    ? 'text-text-secondary animate-pulse'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              />
            </button>
          )}
        </div>
      </div>

      {/* Error message */}
      {error && (
        <div className="mt-2 text-sm text-error bg-error/10 px-3 py-2 rounded">
          {error}
        </div>
      )}
    </div>
  )
}

export default ModelPathVisualizer
