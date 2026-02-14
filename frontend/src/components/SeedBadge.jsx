/**
 * Small pill badge for displaying seed values
 */

function SeedBadge({ seed }) {
  return (
    <span className="inline-block px-2 py-1 rounded bg-surface-light text-text-secondary text-xs font-mono">
      {seed}
    </span>
  )
}

export default SeedBadge
