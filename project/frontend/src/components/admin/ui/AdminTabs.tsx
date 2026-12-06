import { useRef, useImperativeHandle, forwardRef, HTMLAttributes, useState, Children, isValidElement } from 'react';
import { cn } from '@/lib/utils';
import { motion, AnimatePresence } from 'framer-motion';

export interface AdminTab {
  key: string;
  label: string;
  icon?: React.ReactNode;
  badge?: string | number;
  disabled?: boolean;
}

export interface AdminTabListProps {
  children: React.ReactNode;
  className?: string;
}

export const AdminTabList = ({ children, className }: AdminTabListProps) => {
  // Marker component - actual rendering is done by parent AdminTabs
  return <div className={cn('contents', className)}>{children}</div>;
};

AdminTabList.displayName = 'AdminTabList';

export interface AdminTabProps {
  value: string;
  children: React.ReactNode;
  icon?: React.ReactNode;
  badge?: string | number;
  disabled?: boolean;
  className?: string;
}

export const AdminTab = ({ children, ...props }: AdminTabProps) => {
  // Marker component - actual rendering is done by parent AdminTabs
  return <div className="contents">{children}</div>;
};

AdminTab.displayName = 'AdminTab';

export interface AdminTabPanelProps {
  key?: string;
  value?: string;
  active?: boolean;
  children?: React.ReactNode;
  className?: string;
}

export const AdminTabPanel = forwardRef<HTMLDivElement, AdminTabPanelProps>(
  ({ active = true, children, className, ...props }, ref) => {
    // In compound pattern, the parent AdminTabs controls rendering
    // This component acts as a marker; actual rendering is done by parent
    return (
      <div ref={ref} {...props}>
        {children}
      </div>
    );
  }
);

AdminTabPanel.displayName = 'AdminTabPanel';

export interface AdminTabsProps {
  tabs?: AdminTab[];
  activeKey?: string;
  /** The older name of activeKey (the admin pages use both). */
  value?: string;
  /** The tab that was clicked. The page may hand over its own setState. */
  onChange?: (key: any) => void;
  /** The older name of onChange (the admin pages use both). */
  onTabChange?: (key: any) => void;
  defaultActiveKey?: string;
  variant?: 'default' | 'pills' | 'underline' | 'segmented';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
  className?: string;
  children?: React.ReactNode;
}

export const AdminTabs = forwardRef<HTMLDivElement, AdminTabsProps>(
  ({ tabs = [], activeKey, value, onChange, onTabChange, defaultActiveKey, variant = 'default', size = 'md', fullWidth = false, className, children, ...props }, ref) => {
    const variantStyles = {
      default: '',
      pills: 'bg-zinc-800/50 p-1 rounded-xl',
      underline: 'border-b border-zinc-800',
      segmented: 'bg-zinc-800/50 p-1 rounded-xl',
    };

    const tabStyles = {
      default: {
        base: 'px-4 py-2.5 font-medium text-sm transition-all',
        active: 'text-emerald-400',
        inactive: 'text-zinc-500 hover:text-zinc-300',
      },
      pills: {
        base: 'px-4 py-2 rounded-lg font-medium text-sm transition-all',
        active: 'bg-white text-zinc-950 shadow-md',
        inactive: 'text-zinc-400 hover:text-zinc-200',
      },
      underline: {
        base: 'px-4 py-3 font-medium text-sm transition-all border-b-2 -mb-px',
        active: 'border-emerald-500 text-emerald-400',
        inactive: 'border-transparent text-zinc-500 hover:text-zinc-300',
      },
      segmented: {
        base: 'px-4 py-2 rounded-lg font-medium text-sm transition-all',
        active: 'bg-white text-zinc-950 shadow-md',
        inactive: 'text-zinc-400 hover:text-zinc-200',
      },
    };

    const sizeStyles = {
      xs: { default: 'px-2 py-1 text-[10px]', pills: 'px-2 py-1 text-[10px]', underline: 'px-2 py-1.5 text-[10px]', segmented: 'px-2 py-1 text-[10px]' },
      sm: { default: 'px-3 py-1.5 text-xs', pills: 'px-3 py-1.5 text-xs', underline: 'px-3 py-2 text-xs', segmented: 'px-3 py-1.5 text-xs' },
      md: { default: 'px-4 py-2.5 text-sm', pills: 'px-4 py-2 text-sm', underline: 'px-4 py-3 text-sm', segmented: 'px-4 py-2 text-sm' },
      lg: { default: 'px-6 py-3 text-base', pills: 'px-5 py-2.5 text-base', underline: 'px-6 py-4 text-base', segmented: 'px-5 py-2.5 text-base' },
    };

    // Compound component pattern: if children exist, use them for tabs
    const [internalActiveKey, setInternalActiveKey] = useState(defaultActiveKey || tabs[0]?.key || '');
    const currentActiveKey = activeKey !== undefined ? activeKey : (value !== undefined ? value : internalActiveKey);
    const handleChange = (key: string) => {
      if (activeKey === undefined) setInternalActiveKey(key);
      (onChange || onTabChange)?.(key);
    };

    // Extract tabs from children if using compound pattern
    let renderTabs = tabs;
    let renderPanels: React.ReactNode = null;

    if (Children.count(children) > 0) {
      Children.forEach(children, (child) => {
        if (isValidElement(child)) {
          if (child.type === AdminTabList) {
            renderTabs = Children.toArray(child.props.children).map((tabChild: any) => ({
              key: tabChild.props.value || tabChild.props.key,
              label: tabChild.props.children,
              icon: tabChild.props.icon,
              badge: tabChild.props.badge,
              disabled: tabChild.props.disabled,
            }));
          } else if (child.type === AdminTabPanel) {
            // Store panels for rendering
            renderPanels = children;
          }
        }
      });
    }

    const renderTabList = () => (
      <div
        className={cn(
          'flex gap-1',
          variantStyles[variant],
          fullWidth && 'w-full'
        )}
        role="tablist"
        aria-label="Tabs"
      >
        {renderTabs.map((tab, index) => {
          const isActive = tab.key === currentActiveKey;
          const styles = tabStyles[variant];
          const sizeStyle = sizeStyles[size][variant];

          return (
            <button
              key={tab.key}
              role="tab"
              aria-selected={isActive}
              aria-controls={`panel-${tab.key}`}
              id={`tab-${tab.key}`}
              onClick={() => !tab.disabled && handleChange(tab.key)}
              disabled={tab.disabled}
              className={cn(
                'flex items-center justify-center gap-1.5 min-w-0',
                'rounded-lg',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950',
                'disabled:opacity-50 disabled:cursor-not-allowed',
                'whitespace-nowrap',
                sizeStyle,
                isActive ? styles.active : styles.inactive
              )}
            >
              {tab.icon && <span className="flex-shrink-0" aria-hidden="true">{tab.icon}</span>}
              <span className="truncate">{tab.label}</span>
              {tab.badge !== undefined && tab.badge !== '' && (
                <span className={cn(
                  'ml-1.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold',
                  isActive ? 'bg-white/20 text-white' : 'bg-zinc-700 text-zinc-400'
                )}>
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    );

    const renderTabPanels = () => {
      if (renderPanels) {
        // Compound component pattern: render matching panel
        return (
          <AnimatePresence mode="wait">
            {Children.toArray(renderPanels)
              .filter((child): child is React.ReactElement<any> => isValidElement(child))
              .map((child) => {
                if (child.type === AdminTabPanel) {
                  const panelKey = child.props.key || child.props.value;
                  const isActive = panelKey === currentActiveKey;
                  return isActive ? (
                    <motion.div
                      key={panelKey}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 150, ease: 'easeOut' }}
                      role="tabpanel"
                      id={`panel-${panelKey}`}
                      aria-labelledby={`tab-${panelKey}`}
                      className={cn('w-full', child.props.className)}
                    >
                      {child.props.children}
                    </motion.div>
                  ) : null;
                }
                return null;
              })}
          </AnimatePresence>
        );
      }
      // Default: render children as-is (for backward compatibility)
      return <AnimatePresence mode="wait">{children}</AnimatePresence>;
    };

    return (
      <div ref={ref} className={cn('w-full', className)} {...props}>
        {renderTabList()}
        {renderTabPanels()}
      </div>
    );
  }
);

AdminTabs.displayName = 'AdminTabs';

export interface AdminTabViewProps {
  tabs: AdminTab[];
  activeKey: string;
  onChange: (key: string) => void;
  renderPanel: (key: string) => React.ReactNode;
  variant?: 'default' | 'pills' | 'underline' | 'segmented';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function AdminTabView({
  tabs,
  activeKey,
  onChange,
  renderPanel,
  variant = 'default',
  size = 'md',
  className,
}: AdminTabViewProps) {
  return (
    <AdminTabs tabs={tabs} activeKey={activeKey} onChange={onChange} variant={variant} size={size}>
      <div className="mt-4" role="tabpanel">
        <AnimatePresence mode="wait">
          {renderPanel(activeKey)}
        </AnimatePresence>
      </div>
    </AdminTabs>
  );
}
