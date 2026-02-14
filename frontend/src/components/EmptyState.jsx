/**
 * Empty state component for when there's no data
 */

import { FolderOpen } from 'lucide-react'

function EmptyState({ title, description, icon: Icon = FolderOpen, action }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      <Icon className="w-12 h-12 text-text-secondary mb-4" />
      <h3 className="text-lg font-medium text-text-primary mb-2">{title}</h3>
      {description && (
        <p className="text-text-secondary max-w-md mb-4">{description}</p>
      )}
      {action && <div>{action}</div>}
    </div>
  )
}

export default EmptyState
