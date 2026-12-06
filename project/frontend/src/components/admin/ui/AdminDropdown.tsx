import { useState, useRef, useEffect, ReactNode, ReactElement, cloneElement } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, Check } from 'lucide-react';

export interface DropdownItem {
  key?: string;
  label?: string;
  /** A click on the item (the pages use it for a row action). */
  onClick?: () => void;
  icon?: ReactNode;
  /** The kind of the item (the pages use it for a warning). */
  type?: 'default' | 'destructive' | 'warning' | 'divider';
  /** The item destroys something. */
  destructive?: boolean;
  description?: string;
  disabled?: boolean;
  dangerous?: boolean;
  divider?: boolean;
  shortcut?: string;
  onSelect?: () => void;
  href?: string;
}

export interface AdminDropdownProps {
  trigger: ReactNode;
  items: DropdownItem[];
  onSelect?: (key: string) => void;
  align?: 'left' | 'right';
  width?: number | 'trigger';
  offset?: number;
  closeOnSelect?: boolean;
  className?: string;
}

export function AdminDropdown({
  trigger,
  items,
  onSelect,
  align = 'right',
  width = 280,
  offset = 4,
  closeOnSelect = true,
  className,
}: AdminDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node) &&
          triggerRef.current && !triggerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleEscape);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen]);

  const handleItemClick = (key: string, disabled?: boolean) => {
    if (disabled) return;
    onSelect?.(key);
    if (closeOnSelect) setIsOpen(false);
  };

  const dropdownContent = (
    <motion.div
      ref={dropdownRef}
      initial={{ opacity: 0, y: -8, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -8, scale: 0.95 }}
      transition={{ type: 'spring', damping: 25, stiffness: 300 }}
      className={cn(
        'absolute z-50 min-w-[180px] max-w-md rounded-2xl border border-zinc-800 bg-zinc-950',
        'shadow-2xl shadow-black/50 overflow-hidden',
        'pointer-events-auto',
        className
      )}
      style={{ width: width === 'trigger' ? 'auto' : width }}
      role="menu"
      aria-orientation="vertical"
    >
      <div className="py-1.5">
        {items.map((item, index) => {
          if (item.divider) {
            return <div key={`divider-${index}`} className="h-px bg-zinc-800 my-1.5" role="separator" />;
          }

          return (
            <button
              key={item.key}
              role="menuitem"
              tabIndex={-1}
              disabled={item.disabled}
              onClick={() => handleItemClick(item.key || '', item.disabled)}
              className={cn(
                'w-full flex items-center gap-3 px-3 py-2 text-sm transition-colors',
                'focus:outline-none focus:bg-zinc-800',
                item.disabled && 'opacity-50 cursor-not-allowed',
                item.dangerous ? 'text-red-400 hover:bg-red-500/10' : 'text-zinc-300 hover:bg-zinc-800'
              )}
            >
              {item.icon && <span className="flex-shrink-0 w-5 h-5" aria-hidden="true">{item.icon}</span>}
              <div className="flex-1 min-w-0 text-left">
                <span className={cn('font-medium truncate', item.dangerous && 'text-red-400')}>{item.label}</span>
                {item.description && <span className="block text-[11px] text-zinc-500 mt-0.5 truncate">{item.description}</span>}
              </div>
              {item.shortcut && <kbd className="px-1.5 py-0.5 text-[10px] font-mono text-zinc-500 bg-zinc-800 rounded">{item.shortcut}</kbd>}
              {item.key === items.find(i => !i.disabled && !i.divider)?.key && <Check className="w-4 h-4 text-emerald-500 flex-shrink-0" />}
            </button>
          );
        })}
      </div>
    </motion.div>
  );

  return (
    <div className="relative inline-block" ref={triggerRef as React.RefObject<HTMLDivElement>}>
      {typeof trigger === 'object' && trigger !== null && 'props' in trigger && (trigger as ReactElement<any>).props.onClick
        ? cloneElement(trigger as ReactElement<any>, { onClick: (e: React.MouseEvent<any>) => { (trigger as ReactElement<any>).props.onClick(e); setIsOpen(!isOpen); } })
        : (
          <button
            onClick={() => setIsOpen(!isOpen)}
            className="inline-flex items-center gap-1.5"
            aria-haspopup="menu"
            aria-expanded={isOpen}
            aria-label="Open menu"
          >
            {trigger}
            <ChevronDown className={cn('w-4 h-4 transition-transform', isOpen && 'rotate-180')} aria-hidden="true" />
          </button>
        )
      }
      {isOpen && createPortal(dropdownContent, document.body)}
    </div>
  );
}

export interface AdminDropdownMenuProps {
  isOpen: boolean;
  onClose: () => void;
  items: DropdownItem[];
  onSelect: (key: string) => void;
  triggerRef: React.RefObject<HTMLDivElement>;
  align?: 'left' | 'right';
  width?: number | 'trigger';
  className?: string;
}

export function AdminDropdownMenu({
  isOpen,
  onClose,
  items,
  onSelect,
  triggerRef,
  align = 'right',
  width = 280,
  className,
}: AdminDropdownMenuProps) {
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node) &&
          triggerRef.current && !triggerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen, onClose, triggerRef]);

  if (!isOpen) return null;

  return createPortal(
    <motion.div
      ref={dropdownRef}
      initial={{ opacity: 0, y: -8, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -8, scale: 0.95 }}
      transition={{ type: 'spring', damping: 25, stiffness: 300 }}
      className={cn(
        'absolute z-50 min-w-[180px] max-w-md rounded-2xl border border-zinc-800 bg-zinc-950',
        'shadow-2xl shadow-black/50 overflow-hidden pointer-events-auto',
        className
      )}
      style={{ width: width === 'trigger' ? 'auto' : width }}
      role="menu"
      aria-orientation="vertical"
    >
      <div className="py-1.5">
        {items.map((item, index) => {
          if (item.divider) {
            return <div key={`divider-${index}`} className="h-px bg-zinc-800 my-1.5" role="separator" />;
          }

          return (
            <button
              key={item.key || index}
              role="menuitem"
              tabIndex={-1}
              disabled={item.disabled}
              onClick={() => { if (!item.disabled && item.key) { onSelect(item.key); onClose(); } }}
              className={cn(
                'w-full flex items-center gap-3 px-3 py-2 text-sm transition-colors',
                'focus:outline-none focus:bg-zinc-800',
                item.disabled && 'opacity-50 cursor-not-allowed',
                item.dangerous ? 'text-red-400 hover:bg-red-500/10' : 'text-zinc-300 hover:bg-zinc-800'
              )}
            >
              {item.icon && <span className="flex-shrink-0 w-5 h-5" aria-hidden="true">{item.icon}</span>}
              <div className="flex-1 min-w-0 text-left">
                <span className={cn('font-medium truncate', item.dangerous && 'text-red-400')}>{item.label}</span>
                {item.description && <span className="block text-[11px] text-zinc-500 mt-0.5 truncate">{item.description}</span>}
              </div>
              {item.shortcut && <kbd className="px-1.5 py-0.5 text-[10px] font-mono text-zinc-500 bg-zinc-800 rounded">{item.shortcut}</kbd>}
            </button>
          );
        })}
      </div>
    </motion.div>,
    document.body
  );
}