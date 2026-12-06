import { HTMLAttributes, forwardRef } from 'react';
import { cn } from '@/lib/utils';

export interface AdminCardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'elevated' | 'outlined' | 'glass';
  padding?: 'none' | 'sm' | 'md' | 'lg';
  hoverable?: boolean;
}

export const AdminCard = forwardRef<HTMLDivElement, AdminCardProps>(
  ({ className, variant = 'default', padding = 'md', hoverable = false, children, ...props }, ref) => {
    const variantStyles = {
      default: 'bg-zinc-900/50 border border-zinc-800',
      elevated: 'bg-zinc-900/50 border border-zinc-800 shadow-xl shadow-black/30',
      outlined: 'bg-transparent border border-zinc-700',
      glass: 'bg-zinc-900/30 border border-zinc-800/50 backdrop-blur-sm',
    };

    const paddingStyles = {
      none: '',
      sm: 'p-4',
      md: 'p-6',
      lg: 'p-8',
    };

    return (
      <div
        ref={ref}
        className={cn(
          'rounded-2xl transition-all',
          variantStyles[variant],
          paddingStyles[padding],
          hoverable && 'hover:border-zinc-700 hover:shadow-lg hover:shadow-black/20 cursor-pointer',
          className
        )}
        {...props}
      >
        {children}
      </div>
    );
  }
);

AdminCard.displayName = 'AdminCard';

export interface AdminCardHeaderProps extends HTMLAttributes<HTMLDivElement> {}

export const AdminCardHeader = forwardRef<HTMLDivElement, AdminCardHeaderProps>(
  ({ className, children, ...props }, ref) => (
    <div
      ref={ref}
      className={cn('mb-4', className)}
      {...props}
    >
      {children}
    </div>
  )
);

AdminCardHeader.displayName = 'AdminCardHeader';

export interface AdminCardTitleProps extends HTMLAttributes<HTMLHeadingElement> {
  subtitle?: string;
  action?: React.ReactNode;
}

export const AdminCardTitle = forwardRef<HTMLHeadingElement, AdminCardTitleProps>(
  ({ className, subtitle, action, children, ...props }, ref) => (
    <div
      ref={ref}
      className={cn('flex items-start justify-between gap-4', className)}
      {...props}
    >
      <div className="flex-1 min-w-0">
        <h3 className="text-lg font-bold text-white truncate">{children}</h3>
        {subtitle && <p className="text-sm text-zinc-400 mt-0.5">{subtitle}</p>}
      </div>
      {action && <div className="flex-shrink-0">{action}</div>}
    </div>
  )
);

AdminCardTitle.displayName = 'AdminCardTitle';

export interface AdminCardContentProps extends HTMLAttributes<HTMLDivElement> {}

export const AdminCardContent = forwardRef<HTMLDivElement, AdminCardContentProps>(
  ({ className, children, ...props }, ref) => (
    <div ref={ref} className={cn(className)} {...props}>
      {children}
    </div>
  )
);

AdminCardContent.displayName = 'AdminCardContent';

export interface AdminCardFooterProps extends HTMLAttributes<HTMLDivElement> {}

export const AdminCardFooter = forwardRef<HTMLDivElement, AdminCardFooterProps>(
  ({ className, children, ...props }, ref) => (
    <div
      ref={ref}
      className={cn('mt-4 pt-4 border-t border-zinc-800 flex items-center gap-3', className)}
      {...props}
    >
      {children}
    </div>
  )
);

AdminCardFooter.displayName = 'AdminCardFooter';