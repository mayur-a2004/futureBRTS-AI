import { useState, useRef, useImperativeHandle, forwardRef, ReactNode } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';
import {
  LayoutDashboard,
  Bot,
  Megaphone,
  Share2,
  BarChart3,
  Users,
  CreditCard,
  Settings,
  ChevronLeft,
  ChevronRight,
  Search,
  Bell,
  Menu,
  X,
  Zap,
  Globe,
  TrendingUp,
  Shield,
  Database,
  Layers,
  Terminal,
} from 'lucide-react';
import { AdminAvatar } from '../ui/AdminAvatar';
import { AdminTooltip } from '../ui/AdminTooltip';
import { AdminButton } from '../ui/AdminButton';

export interface NavItem {
  key: string;
  label: string;
  icon: ReactNode;
  href?: string;
  badge?: string | number;
  children?: NavItem[];
  disabled?: boolean;
  external?: boolean;
}

export interface AdminSidebarProps {
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  navigation: NavItem[];
  activeKey?: string;
  onNavigate?: (key: string) => void;
  user?: {
    name: string;
    email: string;
    avatar?: string;
    role: string;
  };
  brand?: {
    logo: ReactNode;
    name: string;
    tagline?: string;
  };
  className?: string;
}

const navigationIcons: Record<string, ReactNode> = {
  dashboard: <LayoutDashboard className="w-5 h-5" />,
  ai: <Bot className="w-5 h-5" />,
  ads: <Megaphone className="w-5 h-5" />,
  social: <Share2 className="w-5 h-5" />,
  analytics: <BarChart3 className="w-5 h-5" />,
  users: <Users className="w-5 h-5" />,
  payments: <CreditCard className="w-5 h-5" />,
  settings: <Settings className="w-5 h-5" />,
  seo: <TrendingUp className="w-5 h-5" />,
  workflows: <Layers className="w-5 h-5" />,
  security: <Shield className="w-5 h-5" />,
  database: <Database className="w-5 h-5" />,
  terminal: <Terminal className="w-5 h-5" />,
};

function NavItemComponent({
  item,
  level = 0,
  isCollapsed,
  activeKey,
  onNavigate,
}: {
  item: NavItem;
  level?: number;
  isCollapsed: boolean;
  activeKey?: string;
  onNavigate?: (key: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const isActive = item.key === activeKey;
  const hasChildren = item.children && item.children.length > 0;

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    if (item.disabled) return;
    if (hasChildren && !isCollapsed) {
      setIsOpen(!isOpen);
    } else if (item.href) {
      window.location.href = item.href;
    } else {
      onNavigate?.(item.key);
    }
  };

  if (isCollapsed && level === 0) {
    return (
      <AdminTooltip
        position="right"
        content={<span className="whitespace-nowrap">{item.label}{item.badge && ` ${item.badge}`}</span>}
      >
        <button
          onClick={handleClick}
          disabled={item.disabled}
          className={cn(
            'relative w-12 h-12 mx-auto rounded-xl transition-all',
            'focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:ring-offset-2 focus:ring-offset-zinc-950',
            isActive
              ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shadow-lg shadow-emerald-500/10'
              : 'text-zinc-400 hover:text-white hover:bg-zinc-800',
            item.disabled && 'opacity-50 cursor-not-allowed'
          )}
          aria-current={isActive ? 'page' : undefined}
          aria-label={item.label}
          title={isCollapsed ? undefined : item.label}
        >
          {item.icon}
          {item.badge && (
            <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-red-500 text-[10px] font-bold flex items-center justify-center text-white">
              {typeof item.badge === 'number' && item.badge > 99 ? '99+' : item.badge}
            </span>
          )}
        </button>
      </AdminTooltip>
    );
  }

  return (
    <div className={cn('relative', level > 0 && 'ml-4 border-l border-zinc-800 pl-3')}>
      <button
        onClick={handleClick}
        disabled={item.disabled}
        className={cn(
          'w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all',
          'focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:ring-offset-2 focus:ring-offset-zinc-950',
          isActive
            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
            : 'text-zinc-300 hover:text-white hover:bg-zinc-800',
          item.disabled && 'opacity-50 cursor-not-allowed',
          hasChildren && 'pr-8'
        )}
        aria-current={isActive ? 'page' : undefined}
        aria-expanded={hasChildren ? isOpen : undefined}
      >
        <span className="flex-shrink-0 w-5 h-5" aria-hidden="true">{item.icon}</span>
        <span className="flex-1 text-left font-medium text-sm truncate">{item.label}</span>
        {hasChildren && (
          <motion.span
            className="flex-shrink-0 text-zinc-500 transition-transform"
            animate={{ rotate: isOpen ? 90 : 0 }}
          >
            <ChevronRight className="w-4 h-4" />
          </motion.span>
        )}
        {item.badge && (
          <span className="flex-shrink-0 px-2 py-0.5 text-[10px] font-bold rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            {typeof item.badge === 'number' && item.badge > 99 ? '99+' : item.badge}
          </span>
        )}
      </button>
      {hasChildren && !isCollapsed && (
        <AnimatePresence>
          {isOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-1 space-y-1"
            >
              {item.children!.map((child) => (
                <NavItemComponent
                  key={child.key}
                  item={child}
                  level={level + 1}
                  isCollapsed={isCollapsed}
                  activeKey={activeKey}
                  onNavigate={onNavigate}
                />
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </div>
  );
}

interface AdminSidebarRef {
  focus: () => void;
}

export const AdminSidebar = forwardRef<AdminSidebarRef, AdminSidebarProps>(
  (
    {
      isCollapsed = false,
      onToggleCollapse,
      navigation,
      activeKey,
      onNavigate,
      user,
      brand,
      className,
    },
    ref
  ) => {
    const sidebarRef = useRef<HTMLDivElement>(null);

    useImperativeHandle(ref, () => ({
      focus: () => sidebarRef.current?.focus(),
    }));

    return (
      <aside
        ref={sidebarRef}
        className={cn(
          'fixed left-0 top-0 z-40 h-full transition-all duration-300 ease-in-out',
          'bg-zinc-950 border-r border-zinc-800',
          'flex flex-col overflow-hidden',
          isCollapsed
            ? 'w-16'
            : 'w-[var(--admin-sidebar-width)]',
          className
        )}
        aria-label="Main navigation"
        role="navigation"
      >
        {/* Brand Header */}
        <div className={cn(
          'flex items-center gap-3 p-4 border-b border-zinc-800',
          'transition-all duration-300',
          isCollapsed ? 'justify-center px-2' : 'px-4'
        )}>
          {!isCollapsed && brand && (
            <div className="flex-1 min-w-0 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center flex-shrink-0">
                {brand.logo}
              </div>
              <div className="min-w-0">
                <h1 className="font-black text-white truncate text-base">{brand.name}</h1>
                {brand.tagline && <p className="text-[10px] text-zinc-500 truncate font-medium">{brand.tagline}</p>}
              </div>
            </div>
          )}
          {isCollapsed && brand && (
            <AdminTooltip position="right" content={brand.name}>
              <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
                {brand.logo}
              </div>
            </AdminTooltip>
          )}
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto p-3 space-y-1" aria-label="Main menu">
          {navigation.map((item) => (
            <NavItemComponent
              key={item.key}
              item={item}
              isCollapsed={isCollapsed}
              activeKey={activeKey}
              onNavigate={onNavigate}
            />
          ))}
        </nav>

        {/* User Section */}
        <div className={cn(
          'p-3 border-t border-zinc-800 transition-all duration-300',
          isCollapsed ? 'px-2 justify-center' : 'px-4'
        )}>
          {user && !isCollapsed && (
            <div className="flex items-center gap-3 p-2 rounded-xl hover:bg-zinc-800/50 transition-colors">
              <AdminAvatar
                name={user.name}
                src={user.avatar}
                size="sm"
                status="online"
              />
              <div className="flex-1 min-w-0">
                <p className="font-medium text-white truncate">{user.name}</p>
                <p className="text-[10px] text-zinc-500 truncate">{user.email}</p>
                <p className="text-[10px] text-emerald-400 font-medium uppercase tracking-wider">{user.role}</p>
              </div>
            </div>
          )}
          {user && isCollapsed && (
            <AdminTooltip position="right" content={`${user.name} (${user.role})`}>
              <AdminAvatar
                name={user.name}
                src={user.avatar}
                size="sm"
                status="online"
                className="mx-auto"
              />
            </AdminTooltip>
          )}
        </div>

        {/* Collapse Toggle */}
        <div className="p-3 border-t border-zinc-800">
          <button
            onClick={onToggleCollapse}
            className={cn(
              'w-full rounded-xl transition-all',
              'focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:ring-offset-2 focus:ring-offset-zinc-950',
              isCollapsed ? 'px-3 py-2' : 'px-4 py-2.5'
            )}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!isCollapsed}
          >
            {!isCollapsed ? (
              <div className="flex items-center justify-between gap-3">
                <ChevronLeft className="w-5 h-5 text-zinc-400 flex-shrink-0" aria-hidden="true" />
                <span className="text-xs font-medium text-zinc-400">Collapse</span>
              </div>
            ) : (
              <div className="flex justify-center">
                <ChevronRight className="w-5 h-5 text-zinc-400" aria-hidden="true" />
              </div>
            )}
          </button>
        </div>
      </aside>
    );
  }
);

AdminSidebar.displayName = 'AdminSidebar';