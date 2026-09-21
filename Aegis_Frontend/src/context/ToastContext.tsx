/**
 * Toast Notification Context
 * Swiss editorial: --raised background, 1px --line border, no shadows, no backdrop blur.
 * Minimalist 6px dot status indicators.
 */

import React, { createContext, useContext, useState, useCallback } from 'react';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface Toast {
  id: string;
  type: ToastType;
  title: string;
  message?: string;
  details?: any[];
  duration?: number;
}

interface ToastContextType {
  toasts: Toast[];
  showToast: (toast: Omit<Toast, 'id'>) => void;
  showSuccess: (title: string, message?: string) => void;
  showError: (title: string, error?: any) => void;
  showWarning: (title: string, message?: string) => void;
  removeToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    ({ type, title, message, details, duration = 4500 }: Omit<Toast, 'id'>) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`;
      const newToast: Toast = { id, type, title, message, details, duration };

      setToasts((prev) => [...prev, newToast]);

      if (duration > 0) {
        setTimeout(() => {
          removeToast(id);
        }, duration);
      }
    },
    [removeToast]
  );

  const showSuccess = useCallback(
    (title: string, message?: string) => {
      showToast({ type: 'success', title, message });
    },
    [showToast]
  );

  const showError = useCallback(
    (title: string, error?: any) => {
      let message = '';
      let details: any[] | undefined = undefined;

      if (typeof error === 'string') {
        message = error;
      } else if (error instanceof Error) {
        message = error.message;
      } else if (error && typeof error === 'object') {
        message = error.message || JSON.stringify(error);
        details = error.details;
      }

      showToast({
        type: 'error',
        title,
        message: message || 'An unexpected error occurred',
        details,
        duration: 6000,
      });
    },
    [showToast]
  );

  const showWarning = useCallback(
    (title: string, message?: string) => {
      showToast({ type: 'warning', title, message, duration: 5000 });
    },
    [showToast]
  );

  return (
    <ToastContext.Provider
      value={{
        toasts,
        showToast,
        showSuccess,
        showError,
        showWarning,
        removeToast,
      }}
    >
      {children}
      {/* Toast container */}
      <div
        id="aegis-toast-container"
        className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-md w-full pointer-events-none px-4 sm:px-0"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="pointer-events-auto rounded-[4px] border border-line bg-raised p-3.5 flex gap-3 items-start transition-all transform animate-in slide-in-from-bottom-2 duration-150 text-fg"
          >
            <div className="mt-0.5 shrink-0">
              {toast.type === 'success' && <CheckCircle2 className="w-4 h-4 text-ok" />}
              {toast.type === 'error' && <AlertCircle className="w-4 h-4 text-critical" />}
              {toast.type === 'warning' && <AlertTriangle className="w-4 h-4 text-warning" />}
              {toast.type === 'info' && <Info className="w-4 h-4 text-accent" />}
            </div>
            <div className="flex-1 min-w-0 text-xs">
              <p className="font-medium text-xs leading-tight text-fg">{toast.title}</p>
              {toast.message && (
                <p className="mt-1 text-xs text-muted leading-relaxed break-words">{toast.message}</p>
              )}
              {toast.details && toast.details.length > 0 && (
                <ul className="mt-2 text-[11px] list-disc list-inside space-y-0.5 text-muted bg-surface p-2 rounded-[3px] border border-line">
                  {toast.details.map((d, i) => (
                    <li key={i}>{typeof d === 'string' ? d : JSON.stringify(d)}</li>
                  ))}
                </ul>
              )}
            </div>
            <button
              onClick={() => removeToast(toast.id)}
              className="shrink-0 p-1 text-muted hover:text-fg rounded-[2px] transition"
              aria-label="Close notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
};
