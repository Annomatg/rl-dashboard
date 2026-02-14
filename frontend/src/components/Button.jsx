/**
 * Reusable Button component with variants
 */

import { Loader2 } from 'lucide-react'

const variants = {
  primary: 'bg-primary hover:bg-primary/90 text-white',
  secondary: 'bg-surface-light hover:bg-surface-light/80 text-text-primary',
  success: 'bg-success hover:bg-success/90 text-white',
  danger: 'bg-error hover:bg-error/90 text-white',
  ghost: 'bg-transparent hover:bg-surface-light text-text-secondary hover:text-text-primary',
}

const sizes = {
  sm: 'px-3 py-1.5 text-sm',
  md: 'px-4 py-2',
  lg: 'px-6 py-3 text-lg',
}

function Button({
  children,
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  className = '',
  ...props
}) {
  return (
    <button
      className={`
        inline-flex items-center justify-center gap-2
        rounded-lg font-medium transition-colors
        focus-ring disabled:opacity-50 disabled:cursor-not-allowed
        ${variants[variant]}
        ${sizes[size]}
        ${className}
      `}
      disabled={disabled || loading}
      {...props}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin" />}
      {children}
    </button>
  )
}

export default Button
