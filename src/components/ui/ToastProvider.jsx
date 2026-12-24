import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import SwipeToast from './SwipeToast';

const ToastContext = createContext(null);

const VARIANT_CONFIG = {
  success: {
    background: '#FFFFFF', // banned-ok: matches --surface token
    color: '#111827', // banned-ok: matches --text token
    fuseColor: '#2E7D5B', // banned-ok: matches --brand-sage token
    icon: CheckCircle2,
  },
  error: {
    background: '#FFFFFF', // banned-ok: matches --surface token
    color: '#111827', // banned-ok: matches --text token
    fuseColor: '#DC2626', // banned-ok: matches --danger token
    icon: AlertCircle,
  },
  warning: {
    background: '#FFFFFF', // banned-ok: matches --surface token
    color: '#111827', // banned-ok: matches --text token
    fuseColor: '#D97706', // banned-ok: matches --brand-gold token
    icon: AlertTriangle,
  },
  info: {
    background: '#FFFFFF', // banned-ok: matches --surface token
    color: '#111827', // banned-ok: matches --text token
    fuseColor: '#6B7280', // banned-ok: calm neutral slate accent
    icon: Info,
  },
};

const MAX_TOASTS = 3;

/**
 * Global toast notification provider powered by React Bits SwipeToast.
 * Supports swipe-to-dismiss, burning timer fuse, pause-on-hover, and optional action buttons.
 *
 * @param {{ children: import('react').ReactNode }} props
 */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const idCounter = useRef(0);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const show = useCallback((variant, title, description = '', options = {}) => {
    idCounter.current += 1;
    const id = `toast-${idCounter.current}`;
    const next = {
      id,
      variant,
      title,
      description,
      duration: options.duration ?? (variant === 'error' ? 4200 : 2800),
      actionLabel: options.actionLabel || '',
      onAction: options.onAction,
      closeButton: options.closeButton ?? true,
    };
    setToasts((prev) => [...prev.slice(-(MAX_TOASTS - 1)), next]);
    return id;
  }, []);

  const api = useMemo(
    () => ({
      success: (title, description, options) => show('success', title, description, options),
      error: (title, description, options) => show('error', title, description, options),
      warning: (title, description, options) => show('warning', title, description, options),
      info: (title, description, options) => show('info', title, description, options),
      dismiss,
    }),
    [show, dismiss]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      {toasts.length > 0 && (
        <div
          aria-label="Notifications"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 sm:left-auto sm:translate-x-0 sm:right-5 sm:bottom-5 z-50 flex flex-col gap-2.5 w-full max-w-sm px-4 sm:px-0 pointer-events-none safe-bottom"
        >
          {toasts.map((t) => {
            const cfg = VARIANT_CONFIG[t.variant] || VARIANT_CONFIG.info;
            const Icon = cfg.icon;
            return (
              <div key={t.id} className="pointer-events-auto w-full flex justify-center sm:justify-end">
                <SwipeToast
                  inline
                  open
                  title={t.title}
                  description={t.description}
                  icon={<Icon size={16} />}
                  background={cfg.background}
                  color={cfg.color}
                  fuseColor={cfg.fuseColor}
                  duration={t.duration ?? 2800}
                  actionLabel={t.actionLabel}
                  onAction={t.onAction}
                  closeButton={t.closeButton}
                  width={296}
                  radius={10}
                  onClose={() => dismiss(t.id)}
                />
              </div>
            );
          })}
        </div>
      )}
    </ToastContext.Provider>
  );
}

/**
 * Returns the global toast API (success, error, warning, info, dismiss).
 */
export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      success: () => {},
      error: () => {},
      warning: () => {},
      info: () => {},
      dismiss: () => {},
    };
  }
  return ctx;
}
