import { forwardRef, InputHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'size'>;

export interface AdminSwitchProps extends InputProps {
  label?: string;
  description?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  disabled?: boolean;
}

export const AdminSwitch = forwardRef<HTMLInputElement, AdminSwitchProps>(
  ({ label, description, size = 'md', disabled = false, id, className, ...props }, ref) => {
    const switchId = id || `switch-${Math.random().toString(36).substr(2, 9)}`; // rule: element id, not shown

    const sizeStyles = {
      xs: 'w-6 h-4',
      sm: 'w-8 h-5',
      md: 'w-11 h-6',
      lg: 'w-14 h-7',
    };

    const thumbSize = {
      xs: 'w-6 h-4',
      sm: 'w-4 h-4',
      md: 'w-5 h-5',
      lg: 'w-6 h-6',
    };

    const thumbTranslate = {
      xs: 'w-6 h-4',
      sm: 'translate-x-4',
      md: 'translate-x-5',
      lg: 'translate-x-6',
    };

    return (
      <div className="flex items-start gap-3">
        <div className="relative flex items-center">
          <input
            ref={ref}
            type="checkbox"
            id={switchId}
            role="switch"
            disabled={disabled}
            className={cn(
              'peer appearance-none rounded-full border-2 border-zinc-700 bg-zinc-800',
              'checked:border-emerald-500 checked:bg-emerald-500',
              'checked:after:translate-x-full',
              'disabled:opacity-50 disabled:cursor-not-allowed',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950',
              'transition-all duration-200',
              'after:content-[""] after:absolute after:top-0.5 after:left-0.5 after:rounded-full after:bg-white',
              'after:shadow-md after:transition-transform after:duration-200',
              sizeStyles[size],
              thumbSize[size],
              thumbTranslate[size],
              className
            )}
            {...props}
          />
        </div>
        {(label || description) && (
          <div className="pt-1">
            {label && (
              <label htmlFor={switchId} className={cn('font-medium text-white', disabled && 'opacity-50 cursor-not-allowed')}>
                {label}
              </label>
            )}
            {description && <p className="text-xs text-zinc-500 mt-0.5">{description}</p>}
          </div>
        )}
      </div>
    );
  }
);

AdminSwitch.displayName = 'AdminSwitch';