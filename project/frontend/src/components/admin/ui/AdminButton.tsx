import { forwardRef, ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export interface AdminButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'destructive' | 'outline' | 'success';
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'icon';
  loading?: boolean;
  /** A button that destroys something: it wears the destructive look. */
  destructive?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  fullWidth?: boolean;
}

export const AdminButton = forwardRef<HTMLButtonElement, AdminButtonProps>(
  (
    {
      className,
      size = 'md',
      loading = false,
      destructive = false,
      variant = destructive ? 'destructive' : 'primary',
      leftIcon,
      rightIcon,
      fullWidth = false,
      disabled,
      children,
      ...props
    },
    ref
  ) => {
    const baseStyles = `
      inline-flex items-center justify-center font-semibold transition-all
      focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2
      disabled:opacity-50 disabled:cursor-not-allowed
      active:scale-[0.98]
    `;

    const variantStyles = {
      primary: `
        bg-emerald-600 text-white border border-emerald-600
        hover:bg-emerald-500 hover:border-emerald-500 hover:shadow-lg hover:shadow-emerald-500/20
        focus-visible:ring-emerald-500 focus-visible:ring-offset-zinc-950
      `,
      secondary: `
        bg-zinc-800 text-zinc-100 border border-zinc-700
        hover:bg-zinc-700 hover:border-zinc-600
        focus-visible:ring-zinc-500 focus-visible:ring-offset-zinc-950
      `,
      ghost: `
        bg-transparent text-zinc-300 border border-transparent
        hover:bg-zinc-800 hover:text-white
        focus-visible:ring-zinc-500 focus-visible:ring-offset-zinc-950
      `,
      destructive: `
        bg-red-600 text-white border border-red-600
        hover:bg-red-500 hover:border-red-500 hover:shadow-lg hover:shadow-red-500/20
        focus-visible:ring-red-500 focus-visible:ring-offset-zinc-950
      `,
      outline: `
        bg-transparent text-zinc-300 border border-zinc-700
        hover:bg-zinc-800 hover:border-zinc-600 hover:text-white
        focus-visible:ring-zinc-500 focus-visible:ring-offset-zinc-950
      `,
      success: `
        bg-emerald-600 text-white border border-emerald-600
        hover:bg-emerald-500 hover:border-emerald-500
        focus-visible:ring-emerald-500 focus-visible:ring-offset-zinc-950
      `,
    };

    const sizeStyles = {
      xs: 'px-2 py-1 text-xs gap-1',
      sm: 'px-3 py-1.5 text-xs gap-1.5',
      md: 'px-4 py-2 text-sm gap-2',
      lg: 'px-6 py-3 text-base gap-2.5',
      icon: 'p-2',
    };

    return (
      <button
        ref={ref}
        className={cn(
          baseStyles,
          variantStyles[variant],
          sizeStyles[size],
          fullWidth && 'w-full',
          className
        )}
        disabled={disabled || loading}
        aria-busy={loading}
        {...props}
      >
        {loading ? (
          <svg
            className="animate-spin h-4 w-4"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            />
          </svg>
        ) : leftIcon ? (
          <span className="flex-shrink-0" aria-hidden="true">{leftIcon}</span>
        ) : null}
        {children}
        {!loading && rightIcon && <span className="flex-shrink-0" aria-hidden="true">{rightIcon}</span>}
      </button>
    );
  }
);

AdminButton.displayName = 'AdminButton';