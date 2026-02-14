/**
 * Reusable Card component for displaying content in a surface container
 */

function Card({ children, className = '', title, action }) {
  return (
    <div className={`bg-surface rounded-lg ${className}`}>
      {(title || action) && (
        <div className="flex items-center justify-between px-6 py-4 border-b border-surface-light">
          {title && <h2 className="font-semibold text-lg">{title}</h2>}
          {action && <div>{action}</div>}
        </div>
      )}
      <div className="p-6">
        {children}
      </div>
    </div>
  )
}

export default Card
