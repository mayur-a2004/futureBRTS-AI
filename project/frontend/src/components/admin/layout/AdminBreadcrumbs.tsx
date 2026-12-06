import { HTMLAttributes, forwardRef, useState, useRef, useEffect } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { ChevronRight, Home, Search, ChevronDown, ChevronLeft } from 'lucide-react';
import { AdminTooltip } from '../ui/AdminTooltip';
import { AdminDropdown } from '../ui/AdminDropdown';

export interface BreadcrumbItem {
  label: string;
  href?: string;
  icon?: React.ReactNode;
  dropdown?: Array<{ label: string; href: string }>;
  disabled?: boolean;
}

export interface AdminBreadcrumbsProps extends HTMLAttributes<HTMLElement> {
  items: BreadcrumbItem[];
  separator?: React.ReactNode;
  maxItems?: number;
  className?: string;
  collapsible?: boolean;
}

export const AdminBreadcrumbs = forwardRef<HTMLElement, AdminBreadcrumbsProps>(
  ({ items, separator, maxItems = 5, className, collapsible = true, ...props }, ref) => {
    const Separator = separator || <ChevronRight className="w-4 h-4 text-zinc-600 flex-shrink-0" aria-hidden="true" />;

    const displayItems = collapsible && items.length > maxItems
      ? [
          items[0],
          { label: '...', disabled: true },
          ...items.slice(-(maxItems - 2)),
        ]
      : items;

    return (
      <nav
        ref={ref}
        className={cn('flex items-center gap-1.5 flex-wrap', className)}
        aria-label="Breadcrumb"
        {...props}
      >
        <ol className="flex items-center gap-1.5 flex-wrap" role="list">
          {displayItems.map((item, index) => (
            <li key={item.href || item.label || index} className="flex items-center gap-1.5">
              {index > 0 && <span className="flex-shrink-0" aria-hidden="true">{Separator}</span>}
              {item.href ? (
                <a
                  href={item.href}
                  className={cn(
                    'flex items-center gap-1.5 px-2 py-1.5 rounded-lg',
                    'text-sm font-medium transition-colors',
                    'text-zinc-400 hover:text-white hover:bg-zinc-800',
                    item.disabled && 'opacity-50 cursor-not-allowed pointer-events-none'
                  )}
                  aria-current={index === displayItems.length - 1 && !item.href ? 'page' : undefined}
                >
                  {item.icon && <span className="w-4 h-4 flex-shrink-0" aria-hidden="true">{item.icon}</span>}
                  <span className="truncate max-w-[150px]">{item.label}</span>
                  {item.dropdown && (
                    <AdminDropdown
                      trigger={
                        <button className="p-1 rounded text-zinc-500 hover:text-white hover:bg-zinc-800 transition-colors" aria-label="More options">
                          <ChevronDown className="w-4 h-4" />
                        </button>
                      }
                      items={item.dropdown.map((d, i) => ({
                        key: d.href || String(i),
                        label: d.label,
                      }))}
                      onSelect={(key) => { window.location.href = key; }}
                    />
                  )}
                </a>
              ) : (
                <span
                  className={cn(
                    'flex items-center gap-1.5 px-2 py-1.5',
                    'text-sm font-semibold text-white truncate max-w-[150px]',
                    item.disabled && 'opacity-50'
                  )}
                  aria-current="page"
                >
                  {item.icon && <span className="w-4 h-4 flex-shrink-0" aria-hidden="true">{item.icon}</span>}
                  <span className="truncate max-w-[150px]">{item.label}</span>
                </span>
              )}
            </li>
          ))}
        </ol>
      </nav>
    );
  }
);

AdminBreadcrumbs.displayName = 'AdminBreadcrumbs';

export interface AdminEmptyStateProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export function AdminEmptyState({ title, description, action }: AdminEmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
      <div className="text-6xl mb-4">📍</div>
      <h3 className="text-lg font-medium text-white mb-2">{title}</h3>
      {description && <p className="text-zinc-500 mb-4">{description}</p>}
      {action}
    </div>
  );
}

export interface AdminPageHeaderProps {
  title: string;
  subtitle?: string;
  breadcrumbs?: BreadcrumbItem[];
  actions?: React.ReactNode;
  backHref?: string;
  className?: string;
}

export function AdminPageHeader({ title, subtitle, breadcrumbs, actions, backHref, className }: AdminPageHeaderProps) {
  return (
    <div className={cn('flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-8', className)}>
      <div className="flex-1 min-w-0">
        {breadcrumbs && breadcrumbs.length > 0 && (
          <AdminBreadcrumbs items={breadcrumbs} className="mb-4" />
        )}
        <div className="flex items-baseline gap-3 flex-wrap">
          <h1 className="text-3xl font-black text-white tracking-tight truncate">{title}</h1>
          {subtitle && <p className="text-zinc-400 font-medium">{subtitle}</p>}
        </div>
      </div>
      {actions && (
        <div className="flex items-center gap-3 flex-wrap">{actions}</div>
      )}
      {backHref && (
        <a href={backHref} className="flex items-center gap-2 px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white font-medium rounded-xl transition-colors">
          <ChevronLeft className="w-4 h-4" />
          <span>Back</span>
        </a>
      )}
    </div>
  );
}