import { useState, useEffect, ReactNode } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';
import { AdminSidebar } from './AdminSidebar';
import { AdminHeader } from './AdminHeader';
import { AdminBreadcrumbs, AdminPageHeader, type BreadcrumbItem } from './AdminBreadcrumbs';
import { ToastProvider, useAdminToast } from '../ui/AdminToast';
import { AdminTooltip } from '../ui/AdminTooltip';

export interface NavItem {
  key: string;
  label: string;
  icon: React.ReactNode;
  href?: string;
  badge?: string | number;
  children?: NavItem[];
  disabled?: boolean;
  external?: boolean;
}

export interface AdminLayoutProps {
  children?: ReactNode;
  navigation?: NavItem[];
  activeKey?: string;
  onNavigate?: (key: string) => void;
  user?: {
    name: string;
    email: string;
    avatar?: string;
    role: string;
  };
  brand?: {
    logo: React.ReactNode;
    name: string;
    tagline?: string;
  };
  pageTitle?: string;
  pageSubtitle?: string;
  pageActions?: React.ReactNode;
  breadcrumbs?: BreadcrumbItem[];
  notifications?: Array<{
    id: string;
    title: string;
    message: string;
    time: string;
    read: boolean;
    type: 'info' | 'success' | 'warning' | 'error';
    link?: string;
  }>;
  onNotificationClick?: (id: string) => void;
  onMarkAllRead?: () => void;
  theme?: 'light' | 'dark' | 'system';
  onToggleTheme?: (theme: 'light' | 'dark' | 'system') => void;
  className?: string;
}

export function AdminLayout({
  children,
  navigation,
  activeKey,
  onNavigate,
  user,
  brand,
  pageTitle,
  pageSubtitle,
  pageActions,
  breadcrumbs,
  notifications = [],
  onNotificationClick,
  onMarkAllRead,
  theme = 'dark',
  onToggleTheme,
  className,
}: AdminLayoutProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setIsMobileSidebarOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const handleNavigate = (key: string) => {
    onNavigate?.(key);
    if (window.innerWidth < 1024) setIsMobileSidebarOpen(false);
  };

  const generatedBreadcrumbs: BreadcrumbItem[] = [
    { label: 'Dashboard', href: '/admin', icon: <Home className="w-4 h-4" /> },
    ...(breadcrumbs || []),
  ];

  if (pageTitle && !breadcrumbs) {
    generatedBreadcrumbs.push({ label: pageTitle });
  }

  return (
    <ToastProvider>
      <div className={cn('min-h-screen bg-zinc-950 text-white', className)} data-theme={theme}>
        {/* Mobile Sidebar Overlay */}
        <AnimatePresence>
          {isMobileSidebarOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-40 bg-black/50 lg:hidden"
              onClick={() => setIsMobileSidebarOpen(false)}
              aria-hidden="true"
            />
          )}
        </AnimatePresence>

        {/* Sidebar */}
        {navigation && (
          <AdminSidebar
            isCollapsed={sidebarCollapsed}
            onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
            navigation={navigation}
            activeKey={activeKey}
            onNavigate={handleNavigate}
            user={user}
            brand={brand}
          />
        )}

        {/* Header */}
        <AdminHeader
          sidebarCollapsed={sidebarCollapsed}
          onToggleSidebar={() => {
            if (window.innerWidth < 1024) {
              setIsMobileSidebarOpen(!isMobileSidebarOpen);
            } else {
              setSidebarCollapsed(!sidebarCollapsed);
            }
          }}
          theme={theme}
          onToggleTheme={onToggleTheme}
          user={user}
          notifications={notifications}
          onNotificationClick={onNotificationClick}
          onMarkAllRead={onMarkAllRead}
          breadcrumbs={generatedBreadcrumbs}
          pageTitle={pageTitle}
          pageActions={pageActions}
        />

        {/* Main Content */}
        <main
          className={cn(
            'min-h-screen transition-all duration-300 ease-in-out',
            'pt-[var(--admin-header-height)]',
            sidebarCollapsed ? 'lg:pl-16' : 'lg:pl-[var(--admin-sidebar-width)]',
            'pl-0'
          )}
          role="main"
        >
          <div className="p-4 sm:p-6 lg:p-8 max-w-[var(--admin-content-max-width)] mx-auto w-full">
            {pageTitle && (
              <AdminPageHeader
                title={pageTitle}
                subtitle={pageSubtitle}
                breadcrumbs={generatedBreadcrumbs}
                actions={pageActions}
              />
            )}
            {children}
          </div>
        </main>

        {/* Keyboard Shortcuts Hint */}
        <div className="fixed bottom-4 right-4 z-20 lg:hidden">
          <AdminTooltip position="top" content="Open command palette (⌘K)">
            <button className="p-3 rounded-xl bg-zinc-900/80 backdrop-blur border border-zinc-800 text-zinc-400 hover:text-white transition-colors shadow-lg">
              <kbd className="px-2 py-1 text-[10px] font-mono bg-zinc-800 rounded">⌘K</kbd>
            </button>
          </AdminTooltip>
        </div>
      </div>
    </ToastProvider>
  );
}

export interface AdminEmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode | { label: string; onClick: () => void };
  className?: string;
}

export function AdminEmptyState({ icon, title, description, action, className }: AdminEmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center justify-center py-16 px-4 text-center', className)}>
      <div className="w-16 h-16 rounded-2xl bg-zinc-800/50 border border-zinc-700 flex items-center justify-center mb-6">
        {icon || <Search className="w-8 h-8 text-zinc-500" />}
      </div>
      <h3 className="text-xl font-bold text-white mb-2">{title}</h3>
      {description && <p className="text-zinc-400 max-w-md mx-auto mb-6">{description}</p>}
      {action && (
        <div className="mt-4">
          {typeof action === 'object' && action !== null && 'label' in action ? (
            <button type="button" onClick={action.onClick} className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors">
              {action.label}
            </button>
          ) : action}
        </div>
      )}
    </div>
  );
}

export interface AdminLoadingStateProps {
  message?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function AdminLoadingState({ message = 'Loading...', size = 'md', className }: AdminLoadingStateProps) {
  const sizeClasses = {
    sm: 'w-6 h-6 border-2',
    md: 'w-8 h-8 border-2',
    lg: 'w-12 h-12 border-3',
  };

  return (
    <div className={cn('flex flex-col items-center justify-center gap-4 py-12', className)}>
      <div className={cn(
        'rounded-full border-emerald-500 border-t-transparent animate-spin',
        sizeClasses[size]
      )} aria-hidden="true" />
      {message && <p className="text-zinc-400 font-medium">{message}</p>}
    </div>
  );
}

export interface AdminErrorStateProps {
  title: string;
  message?: string;
  action?: React.ReactNode | { label: string; onClick: () => void };
  retry?: () => void;
  className?: string;
}

export function AdminErrorState({ title, message, action, retry, className }: AdminErrorStateProps) {
  return (
    <div className={cn('flex flex-col items-center justify-center py-16 px-4 text-center', className)}>
      <div className="w-16 h-16 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center mb-6">
        <AlertCircle className="w-8 h-8 text-red-500" />
      </div>
      <h3 className="text-xl font-bold text-white mb-2">{title}</h3>
      {message && <p className="text-zinc-400 max-w-md mx-auto mb-6">{message}</p>}
      <div className="flex items-center justify-center gap-3 flex-wrap">
        {retry && (
          <button
            onClick={retry}
            className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white font-semibold rounded-xl transition-colors"
          >
            Try Again
          </button>
        )}
        {typeof action === 'object' && action !== null && 'label' in action ? (
          <button type="button" onClick={action.onClick} className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors">
            {action.label}
          </button>
        ) : action as React.ReactNode}
      </div>
    </div>
  );
}

export interface AdminSectionProps {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}

export function AdminSection({ title, subtitle, actions, children, className }: AdminSectionProps) {
  return (
    <section className={cn('mb-8', className)}>
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-6">
        <div>
          <h2 className="text-2xl font-bold text-white">{title}</h2>
          {subtitle && <p className="text-zinc-400 font-medium mt-1">{subtitle}</p>}
        </div>
        {actions && <div className="flex items-center gap-3">{actions}</div>}
      </div>
      <div className="bg-zinc-950/50 border border-zinc-800 rounded-2xl p-6">
        {children}
      </div>
    </section>
  );
}

export interface AdminGridProps {
  children?: React.ReactNode;
  cols?: 1 | 2 | 3 | 4 | 5 | 6 | { base?: number; lg?: number; md?: number; sm?: number; xl?: number };
  gap?: number;
  className?: string;
}

export function AdminGrid({ children, cols = 3, gap = 6, className }: AdminGridProps) {
  return (
    <div
      className={cn(
        'grid',
        `grid-cols-1 sm:grid-cols-2 lg:grid-cols-${cols}`,
        `gap-${gap}`,
        className
      )}
    >
      {children}
    </div>
  );
}

export interface AdminStatCardProps {
  label: string;
  value: string | number | React.ReactNode;
  /** The change under the number: a text, or the older form with a number and a sign. */
  change?: string | { value: number; label: string; positive: boolean };
  icon?: React.ReactNode;
  iconBg?: string;
  trend?: 'up' | 'down' | 'neutral';
  className?: string;
}

export function AdminStatCard({ label, value, change, icon, iconBg = 'bg-emerald-500/10', trend, className }: AdminStatCardProps) {
  return (
    <div className={cn('bg-zinc-950/50 border border-zinc-800 rounded-2xl p-6 transition-all hover:border-zinc-700', className)}>
      <div className="flex items-start justify-between gap-4 mb-4">
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-1">{label}</p>
          <p className="text-3xl font-black text-white truncate">{value}</p>
        </div>
        {icon && (
          <div className={cn('w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0', iconBg)}>
            {icon}
          </div>
        )}
      </div>
      {change && (
        typeof change === 'string' ? (
          <div className="text-sm font-medium text-zinc-500">{change}</div>
        ) : (
          <div className="flex items-center gap-2 text-sm font-medium">
            <span className={cn(
              'flex items-center gap-1',
              change.positive ? 'text-emerald-400' : 'text-red-400'
            )}>
              {change.positive ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
              <span>{Math.abs(change.value)}%</span>
            </span>
            <span className="text-zinc-500">{change.label}</span>
          </div>
        )
      )}
    </div>
  );
}

// Import missing icons
import { Home, Search, AlertCircle, TrendingDown, TrendingUp, LayoutDashboard, Calendar } from 'lucide-react';