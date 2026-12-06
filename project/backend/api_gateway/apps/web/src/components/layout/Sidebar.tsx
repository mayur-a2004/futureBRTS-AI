'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { signOut } from 'next-auth/react';
import {
  LayoutDashboard,
  MessageSquare,
  Code,
  BookOpen,
  Zap,
  BarChart3,
  Settings,
  LogOut,
  Menu,
  X,
  ChevronRight,
  User,
  GraduationCap,
  Briefcase,
  Palette,
  Terminal,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface SidebarProps {
  className?: string;
  onClose?: () => void;
}

const navigation = [
  { name: 'Chat', href: '/dashboard', icon: MessageSquare, roles: ['STUDENT', 'TEACHER', 'PARENT', 'ADMIN'] },
  { name: 'Learning', href: '/dashboard/learning', icon: GraduationCap, roles: ['STUDENT', 'TEACHER', 'PARENT'] },
  { name: 'Builder', href: '/dashboard/builder', icon: Code, roles: ['FOUNDER', 'DEVELOPER', 'ADMIN'] },
  { name: 'Marketing', href: '/dashboard/marketing', icon: BarChart3, roles: ['FOUNDER', 'DEVELOPER', 'ADMIN'] },
  { name: 'Analytics', href: '/dashboard/analytics', icon: BarChart3, roles: ['ADMIN', 'FOUNDER', 'DEVELOPER'] },
  { name: 'Settings', href: '/dashboard/settings', icon: Settings, roles: ['STUDENT', 'TEACHER', 'PARENT', 'FOUNDER', 'DEVELOPER', 'ADMIN'] },
];

export function Sidebar({ className, onClose }: SidebarProps) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const userRole = session?.user?.role || 'STUDENT';

  const filteredNavigation = navigation.filter(item =>
    item.roles.includes(userRole as any)
  );

  return (
    <aside
      className={cn(
        'flex flex-col h-full bg-card border-r border-border',
        'w-64 lg:w-64 transition-all duration-300',
        className
      )}
      role="navigation"
      aria-label="Main navigation"
    >
      {/* Logo */}
      <div className="flex h-16 items-center justify-between px-4 border-b border-border">
        <Link href="/dashboard" className="flex items-center gap-2">
          <Zap className="h-8 w-8 text-primary" />
          <span className="font-bold text-xl">Future OS</span>
        </Link>
        <button
          className="lg:hidden p-2 rounded-md hover:bg-accent"
          onClick={onClose}
          aria-label="Close sidebar"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-4 space-y-1 overflow-y-auto" aria-label="Main navigation">
        {filteredNavigation.map((item) => {
          const isActive = pathname === item.href || pathname.startsWith(item.href + '/');
          return (
            <Link
              key={item.name}
              href={item.href}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
                isActive
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
              )}
              aria-current={isActive ? 'page' : undefined}
            >
              <item.icon className={cn('h-5 w-5', isActive && 'text-current')} aria-hidden="true" />
              {item.name}
            </Link>
          );
        })}
      </nav>

      {/* User section */}
      <div className="border-t border-border p-4">
        <div className="flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate">
              {session?.user?.firstName} {session?.user?.lastName}
            </p>
            <p className="text-xs text-muted-foreground capitalize">
              {userRole.toLowerCase().replace('_', ' ')}
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-1">
          <button
            onClick={() => signOut({ callbackUrl: '/auth' })}
            className={cn(
              'w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg',
              'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
            )}
          >
            <LogOut className="h-5 w-5" aria-hidden="true" />
            Sign out
          </button>
        </div>
      </div>
    </aside>
  );
}