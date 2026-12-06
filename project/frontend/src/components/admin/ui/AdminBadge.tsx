import { HTMLAttributes, forwardRef } from 'react';
import { cn } from '@/lib/utils';

export interface AdminBadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'success' | 'warning' | 'error' | 'info' | 'purple' | 'cyan' | 'outline' | 'gray' | 'grey' | 'blue' | 'green' | 'orange';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  dot?: boolean;
  removable?: boolean;
  onRemove?: () => void;
}

export const AdminBadge = forwardRef<HTMLSpanElement, AdminBadgeProps>(
  ({ className, variant = 'default', size = 'md', dot = false, removable, onRemove, children, ...props }, ref) => {
    const variantStyles = {
      default: 'bg-zinc-800 text-zinc-300 border border-zinc-700',
      success: 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20',
      warning: 'bg-amber-500/10 text-amber-400 border border-amber-500/20',
      error: 'bg-red-500/10 text-red-400 border border-red-500/20',
      info: 'bg-blue-500/10 text-blue-400 border border-blue-500/20',
      purple: 'bg-purple-500/10 text-purple-400 border border-purple-500/20',
      cyan: 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20',
      gray: 'bg-zinc-800 text-zinc-300 border-zinc-700',
    blue: 'bg-blue-500/10 text-blue-300 border-blue-500/30',
    green: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
    orange: 'bg-orange-500/10 text-orange-300 border-orange-500/30',
    grey: 'bg-zinc-800 text-zinc-300 border-zinc-700',
    outline: 'bg-transparent text-zinc-400 border border-zinc-600',
    };

    const sizeStyles = {
      xs: 'px-1.5 py-0.5 text-[9px] gap-0.5',
      sm: 'px-2 py-0.5 text-[10px] gap-1',
      md: 'px-2.5 py-1 text-xs gap-1.5',
      lg: 'px-3 py-1.5 text-sm gap-2',
    };

    const dotColors = {
      default: 'bg-zinc-500',
      success: 'bg-emerald-500',
      warning: 'bg-amber-500',
      error: 'bg-red-500',
      info: 'bg-blue-500',
      purple: 'bg-purple-500',
      cyan: 'bg-cyan-500',
      gray: 'bg-zinc-800 text-zinc-300 border-zinc-700',
    blue: 'bg-blue-500/10 text-blue-300 border-blue-500/30',
    green: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
    orange: 'bg-orange-500/10 text-orange-300 border-orange-500/30',
    grey: 'bg-zinc-800 text-zinc-300 border-zinc-700',
    outline: 'bg-zinc-500',
    };

    const dotSizes = {
      xs: 'w-1 h-1',
      sm: 'w-1.5 h-1.5',
      md: 'w-2 h-2',
      lg: 'w-2.5 h-2.5',
    };

    return (
      <span
        ref={ref}
        className={cn(
          'inline-flex items-center font-semibold uppercase tracking-wider border rounded-full transition-all',
          variantStyles[variant],
          sizeStyles[size],
          className
        )}
        {...props}
      >
        {dot && <span className={cn('rounded-full flex-shrink-0', dotColors[variant], dotSizes[size])} aria-hidden="true" />}
        {children}
        {removable && onRemove && (
          <button
            type="button"
            onClick={onRemove}
            className={cn(
              'ml-1.5 rounded-full flex items-center justify-center transition-colors',
              'hover:bg-black/20',
              size === 'sm' && 'w-4 h-4',
              size === 'md' && 'w-5 h-5',
              size === 'lg' && 'w-6 h-6'
            )}
            aria-label="Remove"
          >
            <svg className="w-3 h-3 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
      </span>
    )
  }
);

AdminBadge.displayName = 'AdminBadge';

export interface AdminStatusBadgeProps extends HTMLAttributes<HTMLSpanElement> {
  status: 'active' | 'inactive' | 'pending' | 'processing' | 'completed' | 'failed' | 'warning';
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

export const AdminStatusBadge = forwardRef<HTMLSpanElement, AdminStatusBadgeProps>(
  ({ className, status, size = 'md', children, ...props }, ref) => {
    const statusConfig = {
      active: { variant: 'success' as const, label: 'Active', dot: true },
      inactive: { variant: 'default' as const, label: 'Inactive', dot: true },
      pending: { variant: 'warning' as const, label: 'Pending', dot: false },
      processing: { variant: 'info' as const, label: 'Processing', dot: false },
      completed: { variant: 'success' as const, label: 'Completed', dot: true },
      failed: { variant: 'error' as const, label: 'Failed', dot: true },
      warning: { variant: 'warning' as const, label: 'Warning', dot: true },
    };

    const config = statusConfig[status];
    const label = children || config.label;

    return (
      <AdminBadge
        ref={ref}
        variant={config.variant}
        size={size}
        dot={config.dot}
        className={className}
        {...props}
      >
        {label}
      </AdminBadge>
    );
  }
);

AdminStatusBadge.displayName = 'AdminStatusBadge';