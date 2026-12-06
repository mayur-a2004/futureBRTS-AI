import { forwardRef, SelectHTMLAttributes, useId } from 'react';
import { cn } from '@/lib/utils';

export interface AdminSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
  group?: string;
}

export interface AdminSelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'value'> {
  /** The value of the select (it may be empty). */
  value?: string | number | string[] | null;
  label?: string;
  hint?: string;
  error?: string;
  options: AdminSelectOption[];
  /** The value of the select. The page may hand over its own setState (the value comes). */
  onValueChange?: (value: any) => void;
  placeholder?: string;
  searchable?: boolean;
  multiple?: boolean;
}

export const AdminSelect = forwardRef<HTMLSelectElement, AdminSelectProps>(
  ({ className, label, hint, error, options, placeholder, multiple, onValueChange, onChange, ...props }, ref) => {
    const generatedId = useId();
    const id = props.id || generatedId;
    const hintId = `${id}-hint`;
    const errorId = `${id}-error`;
    const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined;

    // Group options by group prop
    const groupedOptions = options.reduce((acc, option) => {
      const group = option.group || 'ungrouped';
      if (!acc[group]) acc[group] = [];
      acc[group].push(option);
      return acc;
    }, {} as Record<string, AdminSelectOption[]>);

    return (
      <div className="w-full">
        {label && (
          <label htmlFor={id} className="block text-xs font-semibold text-zinc-300 mb-1.5">
            {label}
          </label>
        )}
        <div className="relative">
          <select
            ref={ref}
            id={id}
            multiple={multiple}
            className={cn(
              'w-full bg-zinc-900/50 border transition-all appearance-none',
              'focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-transparent',
              'disabled:opacity-50 disabled:cursor-not-allowed',
              'px-4 py-2.5 pr-10 text-sm font-medium text-white',
              error
                ? 'border-red-500/50 focus:ring-red-500/50'
                : 'border-zinc-700 hover:border-zinc-600',
              className
            )}
            aria-describedby={describedBy}
            aria-invalid={!!error}
            onChange={(e) => {
              if (onValueChange) {
                // the page wants the value (it hands over its own setState)
                onValueChange(multiple ? Array.from(e.target.selectedOptions).map((o) => o.value) : e.target.value);
                return;
              }
              onChange?.(e as React.ChangeEvent<HTMLSelectElement>);
            }}
            {...(props as any)}
          >
            {placeholder && !multiple && (
              <option value="" disabled selected hidden>
                {placeholder}
              </option>
            )}
            {Object.entries(groupedOptions).map(([group, groupOptions]) => (
              group !== 'ungrouped' ? (
                <optgroup key={group} label={group}>
                  {groupOptions.map((option) => (
                    <option key={option.value} value={option.value} disabled={option.disabled}>
                      {option.label}
                    </option>
                  ))}
                </optgroup>
              ) : (
                groupOptions.map((option) => (
                  <option key={option.value} value={option.value} disabled={option.disabled}>
                    {option.label}
                  </option>
                ))
              )
            ))}
          </select>
          <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none" aria-hidden="true">
            <svg className="w-4 h-4 text-zinc-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </div>
        </div>
        {error && (
          <p id={errorId} className="mt-1.5 text-xs text-red-400 flex items-center gap-1" role="alert">
            <svg className="w-3 h-3 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
              <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
            </svg>
            {error}
          </p>
        )}
        {hint && !error && (
          <p id={hintId} className="mt-1.5 text-xs text-zinc-500">
            {hint}
          </p>
        )}
      </div>
    );
  }
);

AdminSelect.displayName = 'AdminSelect';