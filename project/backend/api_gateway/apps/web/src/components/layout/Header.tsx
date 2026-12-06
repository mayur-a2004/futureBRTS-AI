'use client';

import { useSession } from 'next-auth/react';
import { useTheme } from 'next-themes';
import { Menu, Sun, Moon, Bell, Search, Bot, Sparkles, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

interface HeaderProps {
  onMenuClick: () => void;
  sidebarOpen: boolean;
  onSidebarToggle: () => void;
}

export function Header({ onMenuClick, sidebarOpen, onSidebarToggle }: HeaderProps) {
  const { data: session } = useSession();
  const { theme, setTheme } = useTheme();
  const [searchQuery, setSearchQuery] = useState('');
  const [showNotifications, setShowNotifications] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);

  return (
    <header
      className={cn(
        'flex h-16 items-center justify-between px-4 border-b border-border bg-background/95 backdrop-blur-sm',
        'sticky top-0 z-30',
        sidebarOpen ? 'lg:ml-64' : 'lg:ml-0'
      )}
      role="banner"
    >
      {/* Left side */}
      <div className="flex items-center gap-4">
        <button
          className="lg:hidden p-2 rounded-md hover:bg-accent"
          onClick={onMenuClick}
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <button
          className="hidden lg:flex p-2 rounded-md hover:bg-accent"
          onClick={onSidebarToggle}
          aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
        >
          <Menu className="h-5 w-5" />
        </button>

        {/* Search */}
        <div className="hidden md:block relative w-80">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            type="search"
            placeholder="Search..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-accent border border-border rounded-lg text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            placeholder="Search..."
            aria-label="Search"
          />
        </div>
      </div>

      {/* Right side */}
      <div className="flex items-center gap-2">
        {/* Theme toggle */}
        <button
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          className="p-2 rounded-md hover:bg-accent"
          aria-label="Toggle theme"
        >
          {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
        </button>

        {/* AI Assistant quick access */}
        <button className="p-2 rounded-md hover:bg-accent" aria-label="AI Assistant">
          <Sparkles className="h-5 w-5 text-primary" />
        </button>

        {/* Notifications */}
        <div className="relative">
          <button
            onClick={() => setShowNotifications(!showNotifications)}
            className="p-2 rounded-md hover:bg-accent relative"
            aria-label="Notifications"
            aria-expanded={showNotifications}
          >
            <Bell className="h-5 w-5" />
            <span className="absolute -top-1 -right-1 h-4 w-4 bg-red-500 text-white text-xs rounded-full flex items-center justify-center">
              3
            </span>
          </button>

          {showNotifications && (
            <div className="absolute right-0 mt-2 w-80 bg-card border border-border rounded-lg shadow-lg py-2">
              <div className="px-4 py-2 border-b border-border flex items-center justify-between">
                <h3 className="font-medium">Notifications</h3>
                <button className="text-sm text-muted-foreground hover:text-foreground">Mark all read</button>
              </div>
              <div className="max-h-96 overflow-y-auto">
                {[
                  { title: 'New homework assigned', time: '5 min ago', read: false },
                  { title: 'Quiz battle starting soon', time: '1 hour ago', read: false },
                  { title: 'Exam results published', time: '2 hours ago', read: true },
                ].map((notif, i) => (
                  <button
                    key={i}
                    className={cn(
                      'w-full px-4 py-3 text-left hover:bg-accent',
                      !notif.read && 'bg-accent/50'
                    )}
                  >
                    <p className={cn('text-sm', !notif.read && 'font-medium')}>{notif.title}</p>
                    <p className="text-xs text-muted-foreground">{notif.time}</p>
                  </button>
                ))}
              </div>
              <div className="px-4 py-2 border-t border-border">
                <Link href="/notifications" className="text-sm text-primary hover:underline">
                  View all notifications
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* User menu */}
        <div className="relative">
          <button
            onClick={() => setShowUserMenu(!showUserMenu)}
            className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-accent"
            aria-label="User menu"
            aria-expanded={showUserMenu}
          >
            <div className="h-8 w-8 rounded-full bg-primary flex items-center justify-center text-primary-foreground font-medium">
              {(session?.user?.firstName?.[0] || 'U') + (session?.user?.lastName?.[0] || '')}
            </div>
            <span className="hidden md:block text-sm font-medium">
              {session?.user?.firstName}
            </span>
            <ChevronDown className="h-4 w-4 text-muted-foreground" />
          </button>

          {showUserMenu && (
            <div className="absolute right-0 mt-2 w-48 bg-card border border-border rounded-lg shadow-lg py-1">
              <div className="px-4 py-2 border-b border-border">
                <p className="text-sm font-medium">{session?.user?.firstName} {session?.user?.lastName}</p>
                <p className="text-xs text-muted-foreground">{session?.user?.email}</p>
              </div>
              <Link
                href="/dashboard/settings"
                className="flex items-center gap-2 px-4 py-2 text-sm hover:bg-accent"
              >
                <Bot className="h-4 w-4" />
                Settings
              </Link>
              <Link
                href="/dashboard/profile"
                className="flex items-center gap-2 px-4 py-2 text-sm hover:bg-accent"
              >
                <Sparkles className="h-4 w-4" />
                Profile
              </Link>
              <hr className="my-1 border-border" />
              <button
                onClick={() => signOut({ callbackUrl: '/auth' })}
                className="w-full flex items-center gap-2 px-4 py-2 text-sm text-red-600 hover:bg-accent"
              >
                <LogOut className="h-4 w-4" />
                Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}