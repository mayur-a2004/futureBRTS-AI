import { HTMLAttributes, forwardRef, useMemo } from 'react';
import { cn } from '@/lib/utils';

export interface AdminAvatarProps extends HTMLAttributes<HTMLDivElement> {
  src?: string;
  /** The e-mail of the person. */
  email?: string;
  alt?: string;
  name?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  shape?: 'circle' | 'square' | 'rounded';
  status?: 'online' | 'offline' | 'busy' | 'away';
  statusPosition?: 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';
  border?: boolean;
  ring?: number;
}

const sizeClasses = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-12 h-12 text-base',
  xl: 'w-16 h-16 text-lg',
  '2xl': 'w-24 h-24 text-xl',
};

const statusSizeClasses = {
  xs: 'w-1.5 h-1.5',
  sm: 'w-2 h-2',
  md: 'w-2.5 h-2.5',
  lg: 'w-3 h-3',
  xl: 'w-3.5 h-3.5',
  '2xl': 'w-4 h-4',
};

const statusColors = {
  online: 'bg-emerald-500',
  offline: 'bg-zinc-500',
  busy: 'bg-red-500',
  away: 'bg-amber-500',
};

const statusPositions = {
  'bottom-right': 'bottom-0 right-0',
  'bottom-left': 'bottom-0 left-0',
  'top-right': 'top-0 right-0',
  'top-left': 'top-0 left-0',
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getColorFromName(name: string): string {
  const colors = [
    'bg-emerald-500', 'bg-blue-500', 'bg-purple-500', 'bg-amber-500',
    'bg-rose-500', 'bg-cyan-500', 'bg-indigo-500', 'bg-orange-500',
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return colors[Math.abs(hash) % colors.length];
}

export const AdminAvatar = forwardRef<HTMLDivElement, AdminAvatarProps>(
  ({
    className,
    src,
    alt,
    name,
    size = 'md',
    shape = 'circle',
    status,
    statusPosition = 'bottom-right',
    border = false,
    ring = 0,
    ...props
  }, ref) => {
    const shapeClasses = {
      circle: 'rounded-full',
      square: 'rounded-none',
      rounded: 'rounded-xl',
    };

    const bgColor = useMemo(() => name ? getColorFromName(name) : 'bg-zinc-700', [name]);
    const initials = useMemo(() => name ? getInitials(name) : '?', [name]);
    const hasImage = Boolean(src);

    return (
      <div
        ref={ref}
        className={cn(
          'inline-flex items-center justify-center font-semibold select-none',
          'overflow-hidden',
          sizeClasses[size],
          shapeClasses[shape],
          border && 'border-2 border-zinc-700',
          ring > 0 && `ring-${ring} ring-emerald-500/50`,
          className
        )}
        {...props}
      >
        {hasImage ? (
          <img
            src={src}
            alt={alt || name || 'Avatar'}
            className="w-full h-full object-cover"
            loading="lazy"
          />
        ) : (
          <div
            className={cn('w-full h-full flex items-center justify-center', bgColor)}
            aria-hidden="true"
          >
            {initials}
          </div>
        )}
        {status && (
          <span
            className={cn(
              'absolute border-2 border-zinc-950 rounded-full',
              statusColors[status],
              statusSizeClasses[size],
              statusPositions[statusPosition]
            )}
            aria-label={`Status: ${status}`}
          />
        )}
        {border && !src && (
          <div className="absolute inset-0 border-2 border-zinc-700 pointer-events-none" aria-hidden="true" />
        )}
      </div>
    );
  }
);

AdminAvatar.displayName = 'AdminAvatar';

export interface AdminAvatarGroupProps extends HTMLAttributes<HTMLDivElement> {
  avatars: Array<{ src?: string; name?: string; alt?: string }>;
  max?: number;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  overlap?: number;
}

export const AdminAvatarGroup = forwardRef<HTMLDivElement, AdminAvatarGroupProps>(
  ({ className, avatars, max = 5, size = 'md', overlap = 8, ...props }, ref) => {
    const visibleAvatars = avatars.slice(0, max);
    const remainingCount = avatars.length - max;

    return (
      <div ref={ref} className={cn('flex -space-x-2', className)} {...props}>
        {visibleAvatars.map((avatar, index) => (
          <AdminAvatar
            key={avatar.src || avatar.name || index}
            src={avatar.src}
            name={avatar.name}
            alt={avatar.alt}
            size={size}
            className="ring-2 ring-zinc-950 transition-transform hover:z-10 hover:scale-105"
            style={{ zIndex: visibleAvatars.length - index }}
          />
        ))}
        {remainingCount > 0 && (
          <AdminAvatar
            name={`+${remainingCount}`}
            size={size}
            className="bg-zinc-700 text-zinc-400 ring-2 ring-zinc-950"
          />
        )}
      </div>
    );
  }
);

AdminAvatarGroup.displayName = 'AdminAvatarGroup';