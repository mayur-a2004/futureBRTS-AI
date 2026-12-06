import { useState, useEffect, useCallback, useRef, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';
import { X, CheckCircle2, AlertCircle, Info, AlertTriangle, Loader2 } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'warning' | 'info' | 'loading';

export interface Toast {
  id: string;
  type: ToastType;
  title: string;
  message?: string;
  duration?: number;
  action?: { label: string; onClick: () => void };
  dismissible?: boolean;
}

interface ToastState extends Toast {
  height: number;
}

const toastIcons: Record<ToastType, ReactNode> = {
  success: <CheckCircle2 className="w-5 h-5 text-emerald-500" />,
  error: <AlertCircle className="w-5 h-5 text-red-500" />,
  warning: <AlertTriangle className="w-5 h-5 text-amber-500" />,
  info: <Info className="w-5 h-5 text-blue-500" />,
  loading: <Loader2 className="w-5 h-5 text-emerald-500 animate-spin" />,
};

const toastStyles: Record<ToastType, string> = {
  success: 'border-emerald-500/30 bg-emerald-500/10',
  error: 'border-red-500/30 bg-red-500/10',
  warning: 'border-amber-500/30 bg-amber-500/10',
  info: 'border-blue-500/30 bg-blue-500/10',
  loading: 'border-emerald-500/30 bg-emerald-500/10',
};

let toastContainer: HTMLDivElement | null = null;
let toastId = 0;

function getToastContainer() {
  if (!toastContainer) {
    toastContainer = document.createElement('div');
    toastContainer.id = 'admin-toast-container';
    toastContainer.className = 'fixed bottom-6 right-6 z-60 flex flex-col gap-3 pointer-events-none';
    document.body.appendChild(toastContainer);
  }
  return toastContainer;
}

function useToast() {
  const [toasts, setToasts] = useState<ToastState[]>([]);

  const addToast = useCallback((toast: Omit<Toast, 'id'>) => {
    const id = `${Date.now()}-${toastId++}`;
    const newToast: ToastState = { ...toast, id, height: 0 } as ToastState;
    setToasts(prev => [...prev, newToast]);
    return id;
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const updateToastHeight = useCallback((id: string, height: number) => {
    setToasts(prev => prev.map(t => t.id === id ? { ...t, height } : t));
  }, []);

  return { toasts, addToast, removeToast, updateToastHeight };
}

function ToastItem({ toast, onClose, onHeightChange }: { toast: ToastState; onClose: (id: string) => void; onHeightChange: (id: string, height: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (ref.current) {
      onHeightChange(toast.id, ref.current.offsetHeight);
    }
  }, [toast, onHeightChange]);

  const handleClose = () => {
    if (toast.dismissible !== false) onClose(toast.id);
  };

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, x: 100, y: 20 }}
      animate={{ opacity: 1, x: 0, y: 0 }}
      exit={{ opacity: 0, x: 100, y: 20 }}
      transition={{ type: 'spring', damping: 30, stiffness: 300 }}
      className={cn(
        'flex items-start gap-3 p-4 min-w-[320px] max-w-md rounded-2xl border shadow-2xl shadow-black/50 pointer-events-auto',
        'bg-zinc-950',
        toastStyles[toast.type]
      )}
      role="alert"
      aria-live={toast.type === 'error' ? 'assertive' : 'polite'}
    >
      <div className="flex-shrink-0 mt-0.5">{toastIcons[toast.type]}</div>
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-white">{toast.title}</p>
        {toast.message && <p className="text-sm text-zinc-400 mt-1">{toast.message}</p>}
        {toast.action && (
          <button
            onClick={() => { toast.action!.onClick(); handleClose(); }}
            className="mt-3 text-sm font-semibold text-emerald-400 hover:text-emerald-300 underline"
          >
            {toast.action.label}
          </button>
        )}
      </div>
      {toast.dismissible !== false && (
        <button
          onClick={handleClose}
          className="flex-shrink-0 p-1 rounded-lg text-zinc-500 hover:text-white hover:bg-zinc-800 transition-colors"
          aria-label="Dismiss"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </motion.div>
  );
}

export function ToastProvider({ children }: { children?: ReactNode }) {
  const { toasts, removeToast, updateToastHeight } = useToast();

  return (
    <>
      {children}
      <AnimatePresence>
        {toasts.map(toast => (
          <ToastItem
            key={toast.id}
            toast={toast}
            onClose={removeToast}
            onHeightChange={updateToastHeight}
          />
        ))}
      </AnimatePresence>
    </>
  );
}

export interface ToastInput {
  type?: ToastType;
  title: string;
  message?: string;
  duration?: number;
  action?: { label: string; onClick: () => void };
  dismissible?: boolean;
}

export function useAdminToast() {
  const { addToast } = useToast();

  const show = (input: ToastInput) =>
    addToast({ ...input, type: input.type || 'success', title: input.title ?? '', message: input.message });

  // The toast is called in two ways in the admin pages:
  //   toast({ type: 'success', title, message })   and   toast.success(title, message)
  // Both work now, so a page does not have to be rewritten to use the other form.
  const toast = Object.assign(
    (input: ToastInput) => show(input),
    {
      success: (title: string, message?: string, options?: Partial<Toast>) =>
        addToast({ type: 'success', title, message, ...options }),
      error: (title: string, message?: string, options?: Partial<Toast>) =>
        addToast({ type: 'error', title, message, ...options }),
      warning: (title: string, message?: string, options?: Partial<Toast>) =>
        addToast({ type: 'warning', title, message, ...options }),
      info: (title: string, message?: string, options?: Partial<Toast>) =>
        addToast({ type: 'info', title, message, ...options }),
      loading: (title: string, message?: string, options?: Partial<Toast>) =>
        addToast({ type: 'loading', title, message, duration: 0, dismissible: false, ...options }),
      dismiss: (id: string) => { /* handled by ToastProvider */ },
    }
  );

  return { toast };
}

// Hook to use outside provider (for non-React contexts)
export const adminToast = {
  success: (title: string, message?: string) => {
    // Would need a global registry - use inside React components instead
    console.warn('Use useAdminToast hook inside components');
  },
};

// Aliases for backward compatibility
export { ToastProvider as AdminToast };
export { useAdminToast as useToast };