import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';
import {
  Menu,
  Bell,
  Search,
  Sun,
  Moon,
  Monitor,
  User,
  LogOut,
  Settings,
  Shield,
  HelpCircle,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Globe,
  Palette,
  Keyboard,
  Command,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Info,
  LayoutDashboard,
  Bot,
  Megaphone,
  Calendar,
  BarChart3,
  Users,
} from 'lucide-react';
import { AdminButton } from '../ui/AdminButton';
import { AdminInput } from '../ui/AdminInput';
import { AdminAvatar } from '../ui/AdminAvatar';
import { AdminDropdown, DropdownItem } from '../ui/AdminDropdown';
import { AdminTooltip } from '../ui/AdminTooltip';

export interface AdminHeaderProps {
  sidebarCollapsed?: boolean;
  onToggleSidebar?: () => void;
  onToggleTheme?: (theme: 'light' | 'dark' | 'system') => void;
  theme?: 'light' | 'dark' | 'system';
  user?: {
    name: string;
    email: string;
    avatar?: string;
    role: string;
  };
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
  breadcrumbs?: Array<{ label: string; href?: string }>;
  pageTitle?: string;
  pageActions?: React.ReactNode;
  searchPlaceholder?: string;
  onSearch?: (query: string) => void;
  className?: string;
}

export function AdminHeader({
  sidebarCollapsed,
  onToggleSidebar,
  onToggleTheme,
  theme = 'dark',
  user,
  notifications = [],
  onNotificationClick,
  onMarkAllRead,
  breadcrumbs,
  pageTitle,
  pageActions,
  searchPlaceholder = 'Search...',
  onSearch,
  className,
}: AdminHeaderProps) {
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const commandRef = useRef<HTMLDivElement>(null);
  const notificationsRef = useRef<HTMLButtonElement>(null);
  const userMenuRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen(true);
      }
      if (e.key === 'Escape') {
        setIsSearchOpen(false);
        setIsCommandPaletteOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (isCommandPaletteOpen) {
      searchRef.current?.focus();
    }
  }, [isCommandPaletteOpen]);

  const unreadCount = notifications.filter(n => !n.read).length;

  const notificationItems: DropdownItem[] = [
    ...notifications.slice(0, 5).map(n => ({
      key: n.id,
      label: n.title,
      description: n.message,
      icon: (
        <span className={cn(
          'w-5 h-5 rounded-full flex items-center justify-center',
          n.type === 'success' && 'bg-emerald-500/10 text-emerald-500',
          n.type === 'error' && 'bg-red-500/10 text-red-500',
          n.type === 'warning' && 'bg-amber-500/10 text-amber-500',
          n.type === 'info' && 'bg-blue-500/10 text-blue-500',
        )}>
          {n.type === 'success' && <CheckCircle2 className="w-4 h-4" />}
          {n.type === 'error' && <AlertCircle className="w-4 h-4" />}
          {n.type === 'warning' && <AlertTriangle className="w-4 h-4" />}
          {n.type === 'info' && <Info className="w-4 h-4" />}
        </span>
      ),
    })),
    unreadCount > 5 && {
      key: 'more',
      label: `+${notifications.length - 5} more notifications`,
      description: 'Click to view all',
      icon: <Bell className="w-5 h-5" />,
    },
    notifications.length > 0 && { divider: true },
    notifications.length > 0 && {
      key: 'mark-read',
      label: 'Mark all as read',
      icon: <CheckCircle2 className="w-5 h-5" />,
    },
    notifications.length > 0 && {
      key: 'view-all',
      label: 'View all notifications',
      icon: <Bell className="w-5 h-5" />,
    },
  ].filter(Boolean) as DropdownItem[];

  const userMenuItems: DropdownItem[] = [
    { key: 'profile', label: 'Profile', icon: <User className="w-5 h-5" />, description: 'Manage your profile' },
    { key: 'settings', label: 'Settings', icon: <Settings className="w-5 h-5" />, description: 'Preferences & configuration' },
    { key: 'security', label: 'Security', icon: <Shield className="w-5 h-5" />, description: 'Password & 2FA' },
    { key: 'help', label: 'Help & Docs', icon: <HelpCircle className="w-5 h-5" />, description: 'Documentation & support' },
    { divider: true },
    { key: 'logout', label: 'Sign out', icon: <LogOut className="w-5 h-5" />, dangerous: true },
  ];

  const themeOptions = [
    { key: 'light', label: 'Light', icon: <Sun className="w-5 h-5" />, description: 'Always light mode' },
    { key: 'dark', label: 'Dark', icon: <Moon className="w-5 h-5" />, description: 'Always dark mode' },
    { key: 'system', label: 'System', icon: <Monitor className="w-5 h-5" />, description: 'Match system preference' },
  ].map(t => ({
    ...t,
    key: `theme-${t.key}`,
  }));

  return (
    <header className={cn(
      'fixed top-0 right-0 z-30 h-[var(--admin-header-height)]',
      'bg-zinc-950/80 backdrop-blur-xl border-b border-zinc-800',
      'flex items-center gap-4',
      'transition-all duration-300',
      sidebarCollapsed ? 'left-16' : 'left-[var(--admin-sidebar-width)]',
      className
    )}>
      {/* Left: Sidebar Toggle + Breadcrumbs */}
      <div className="flex items-center gap-4 h-full px-4 min-w-0">
        <button
          onClick={onToggleSidebar}
          className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors lg:hidden"
          aria-label="Toggle sidebar"
        >
          <Menu className="w-6 h-6" />
        </button>

        <AdminTooltip position="right" content="Search (⌘K)" delay={500}>
          <button
            onClick={() => { setIsSearchOpen(true); setIsCommandPaletteOpen(true); }}
            className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors hidden sm:flex"
            aria-label="Open search"
          >
            <Search className="w-5 h-5" />
          </button>
        </AdminTooltip>

        {breadcrumbs && breadcrumbs.length > 0 && !sidebarCollapsed && (
          <nav className="flex items-center gap-2 text-sm" aria-label="Breadcrumb">
            <ol className="flex items-center gap-2">
              {breadcrumbs.map((crumb, index) => (
                <li key={crumb.href || index} className="flex items-center gap-2">
                  {index > 0 && <ChevronRight className="w-4 h-4 text-zinc-600 flex-shrink-0" aria-hidden="true" />}
                  {crumb.href ? (
                    <a href={crumb.href} className="text-zinc-400 hover:text-white transition-colors truncate max-w-[150px]">
                      {crumb.label}
                    </a>
                  ) : (
                    <span className="text-white font-medium truncate max-w-[150px]">{crumb.label}</span>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        )}

        {pageTitle && sidebarCollapsed && (
          <h1 className="text-lg font-bold text-white truncate max-w-[200px]">{pageTitle}</h1>
        )}
      </div>

      {/* Center: Search / Command Palette */}
      <div className="flex-1 flex items-center justify-center px-4">
        {isSearchOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -10 }}
            className="absolute left-1/2 -translate-x-1/2 top-full mt-2 w-full max-w-xl z-50"
          >
            <AdminInput
              ref={searchRef}
              placeholder={searchPlaceholder}
              leftIcon={<Search className="w-4 h-4" />}
              onChange={e => onSearch?.(e.target.value)}
              onBlur={() => setTimeout(() => setIsSearchOpen(false), 200)}
              onKeyDown={e => {
                if (e.key === 'Escape') setIsSearchOpen(false);
                if (e.key === 'Enter') setIsSearchOpen(false);
              }}
            />
          </motion.div>
        )}
      </div>

      {/* Right: Notifications, Theme, User, Page Actions */}
      <div className="flex items-center gap-2 h-full pr-4">
        {/* Notifications */}
        <AdminTooltip position="bottom" content={`Notifications${unreadCount > 0 ? ` (${unreadCount})` : ''}`} delay={500}>
          <AdminDropdown
            trigger={
              <button
                ref={notificationsRef}
                className="relative p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
                aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-red-500 text-[10px] font-bold flex items-center justify-center text-white">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>
            }
            items={notificationItems}
            onSelect={(key) => {
              if (key === 'mark-read') onMarkAllRead?.();
              else if (key === 'view-all') window.location.href = '/admin/notifications';
              else onNotificationClick?.(key);
            }}
            align="right"
            width={360}
          />
        </AdminTooltip>

        {/* Theme Toggle */}
        <AdminTooltip position="bottom" content={`Theme: ${theme}`} delay={500}>
          <AdminDropdown
            trigger={
              <button
                className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
                aria-label={`Current theme: ${theme}`}
              >
                {theme === 'light' && <Sun className="w-5 h-5 text-amber-400" />}
                {theme === 'dark' && <Moon className="w-5 h-5 text-blue-400" />}
                {theme === 'system' && <Monitor className="w-5 h-5 text-zinc-400" />}
              </button>
            }
            items={themeOptions.map(t => ({
              key: t.key,
              label: t.label,
              icon: t.icon,
              description: t.description,
            }))}
            onSelect={(key) => onToggleTheme?.(key.replace('theme-', '') as 'light' | 'dark' | 'system')}
            align="right"
            width={200}
          />
        </AdminTooltip>

        {/* User Menu */}
        <AdminTooltip position="bottom" content={user?.name} delay={500}>
          <AdminDropdown
            trigger={
              <button
                ref={userMenuRef}
                className="flex items-center gap-2 p-1.5 rounded-xl hover:bg-zinc-800 transition-colors"
                aria-label={`User menu: ${user?.name}`}
              >
                <AdminAvatar name={user?.name} src={user?.avatar} size="sm" status="online" />
                {!sidebarCollapsed && <span className="font-medium text-white hidden sm:block">{user?.name}</span>}
                <ChevronDown className="w-4 h-4 text-zinc-500 hidden sm:block" />
              </button>
            }
            items={userMenuItems}
            onSelect={(key) => {
              if (key === 'logout') window.location.href = '/logout';
              else if (key === 'profile') window.location.href = '/admin/profile';
              else if (key === 'settings') window.location.href = '/admin/settings';
              else if (key === 'security') window.location.href = '/admin/settings/security';
              else if (key === 'help') window.location.href = '/admin/help';
            }}
            align="right"
            width={240}
          />
        </AdminTooltip>

        {/* Page Actions */}
        {pageActions && (
          <div className="flex items-center gap-2 ml-2">
            {pageActions}
          </div>
        )}
      </div>

      {/* Command Palette */}
      <AnimatePresence>
        {isCommandPaletteOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-start justify-center pt-20"
            onClick={() => setIsCommandPaletteOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: -20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: -20 }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="w-full max-w-2xl mx-4 bg-zinc-950 border border-zinc-800 rounded-2xl shadow-2xl shadow-black/50 overflow-hidden"
              onClick={e => e.stopPropagation()}
            >
              <div className="p-4 border-b border-zinc-800">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-zinc-500" />
                  <kbd className="absolute right-3 top-1/2 -translate-y-1/2 px-2 py-1 text-[10px] font-mono text-zinc-500 bg-zinc-800 rounded">
                    ⌘K
                  </kbd>
                  <input
                    ref={searchRef}
                    type="text"
                    placeholder="Search commands, pages, settings..."
                    className="w-full pl-10 pr-10 py-3 bg-zinc-900 border border-zinc-700 rounded-xl text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-transparent"
                    autoFocus
                    onKeyDown={e => {
                      if (e.key === 'Escape') setIsCommandPaletteOpen(false);
                    }}
                  />
                </div>
              </div>
              <div className="max-h-[50vh] overflow-y-auto p-2">
                <div className="px-2 py-1 text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Quick Actions</div>
                {[
                  { label: 'Go to Dashboard', href: '/admin', icon: <LayoutDashboard className="w-4 h-4" />, shortcut: '⌘H' },
                  { label: 'AI Providers', href: '/admin/ai/providers', icon: <Bot className="w-4 h-4" />, shortcut: '⌘A' },
                  { label: 'Create Campaign', href: '/admin/ads/create', icon: <Megaphone className="w-4 h-4" />, shortcut: '⌘N' },
                  { label: 'Content Calendar', href: '/admin/social/calendar', icon: <Calendar className="w-4 h-4" />, shortcut: '⌘C' },
                  { label: 'SEO Audit', href: '/admin/seo/technical', icon: <Search className="w-4 h-4" />, shortcut: '⌘S' },
                  { label: 'Analytics', href: '/admin/analytics', icon: <BarChart3 className="w-4 h-4" />, shortcut: '⌘D' },
                  { label: 'Users', href: '/admin/users', icon: <Users className="w-4 h-4" />, shortcut: '⌘U' },
                  { label: 'Settings', href: '/admin/settings', icon: <Settings className="w-4 h-4" />, shortcut: '⌘,' },
                ].map(item => (
                  <a
                    key={item.label}
                    href={item.href}
                    onClick={() => setIsCommandPaletteOpen(false)}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors"
                  >
                    <span className="w-8 h-8 flex items-center justify-center">{item.icon}</span>
                    <span className="font-medium">{item.label}</span>
                    <span className="ml-auto text-[10px] font-mono text-zinc-500 bg-zinc-800 px-2 py-0.5 rounded">{item.shortcut}</span>
                  </a>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}