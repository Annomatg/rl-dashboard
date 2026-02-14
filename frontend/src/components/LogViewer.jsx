import React, { useEffect, useRef, useState, useMemo } from 'react';
import { X, RefreshCw, FileText, Download } from 'lucide-react';

/**
 * LogViewer - Reusable modal component for displaying log content
 *
 * Features:
 * - Auto-scroll to bottom (disables when user scrolls up)
 * - Manual refresh button
 * - Loading states
 * - Empty state handling
 * - Tail limiting with truncation indicator
 * - Download full logs option
 *
 * @param {boolean} isOpen - Controls modal visibility
 * @param {function} onClose - Callback when modal is closed
 * @param {string} title - Modal title
 * @param {string} logContent - Log text to display
 * @param {object} logMetadata - Metadata about logs (total_lines, showing_lines, truncated)
 * @param {boolean} isLoading - Loading state
 * @param {function} onRefresh - Callback for manual refresh
 * @param {function} onDownloadFull - Callback to download full logs
 */
export default function LogViewer({
  isOpen,
  onClose,
  title,
  logContent,
  logMetadata,
  isLoading,
  onRefresh,
  onDownloadFull
}) {
  const logContainerRef = useRef(null);
  const [autoScroll, setAutoScroll] = useState(true);
  const prevContentRef = useRef('');

  // Memoize line count to avoid recalculating on every render
  const lineCount = useMemo(() => {
    return logContent ? logContent.split('\n').length : 0;
  }, [logContent]);

  // Auto-scroll to bottom when content changes (if enabled)
  useEffect(() => {
    if (autoScroll && logContainerRef.current && logContent !== prevContentRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
      prevContentRef.current = logContent;
    }
  }, [logContent, autoScroll]);

  // Handle scroll events to detect user scrolling
  const handleScroll = () => {
    if (!logContainerRef.current) return;

    const { scrollTop, scrollHeight, clientHeight } = logContainerRef.current;
    const distanceFromBottom = scrollHeight - scrollTop - clientHeight;

    // Disable auto-scroll if user scrolls more than 100px from bottom
    // Re-enable if user scrolls back to within 50px of bottom
    if (distanceFromBottom > 100) {
      setAutoScroll(false);
    } else if (distanceFromBottom < 50) {
      setAutoScroll(true);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-surface rounded-lg shadow-xl max-w-4xl w-full max-h-[80vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-surface-light">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-text-secondary" />
            <h2 className="text-xl font-semibold text-text-primary">{title}</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onRefresh}
              disabled={isLoading}
              className="p-2 text-text-secondary hover:text-text-primary hover:bg-surface-light rounded disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              title="Refresh logs"
            >
              <RefreshCw className={`w-5 h-5 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={onClose}
              className="p-2 text-text-secondary hover:text-text-primary hover:bg-surface-light rounded transition-colors"
              title="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Auto-scroll indicator */}
        {!autoScroll && (
          <div className="px-4 py-2 bg-warning/10 border-b border-warning/20 text-sm text-warning">
            Auto-scroll paused. Scroll to bottom to resume.
          </div>
        )}

        {/* Truncation warning banner */}
        {logMetadata?.truncated && (
          <div className="px-4 py-2 bg-info/10 border-b border-info/20 flex items-center justify-between">
            <div className="text-sm text-info">
              Showing last {logMetadata.showing_lines.toLocaleString()} of {logMetadata.total_lines.toLocaleString()} lines
            </div>
            {onDownloadFull && (
              <button
                onClick={onDownloadFull}
                className="text-xs px-3 py-1 bg-info/20 text-info rounded hover:bg-info/30 transition-colors flex items-center gap-1"
              >
                <Download className="w-3 h-3" />
                Download Full Logs
              </button>
            )}
          </div>
        )}

        {/* Log content */}
        <div
          ref={logContainerRef}
          onScroll={handleScroll}
          className="flex-1 overflow-auto p-4 bg-background"
        >
          {isLoading && !logContent ? (
            <div className="flex items-center justify-center h-full text-text-secondary">
              <RefreshCw className="w-6 h-6 animate-spin mr-2" />
              <span>Loading logs...</span>
            </div>
          ) : !logContent ? (
            <div className="flex flex-col items-center justify-center h-full text-text-secondary">
              <FileText className="w-12 h-12 mb-2 text-text-secondary opacity-50" />
              <p>No logs available</p>
              <p className="text-sm text-text-secondary opacity-75 mt-1">Logs will appear here once the task starts</p>
            </div>
          ) : (
            <pre className="text-sm font-mono text-text-primary whitespace-pre-wrap break-words">
              {logContent}
            </pre>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-surface-light bg-surface flex items-center justify-between">
          <div className="text-sm text-text-secondary">
            {logContent ? (
              logMetadata?.truncated
                ? `Showing ${logMetadata.showing_lines.toLocaleString()} of ${logMetadata.total_lines.toLocaleString()} lines`
                : `${lineCount.toLocaleString()} lines`
            ) : 'No logs'}
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-surface-light text-text-primary rounded hover:bg-primary transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
