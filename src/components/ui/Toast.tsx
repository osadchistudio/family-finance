'use client';

import { useEffect, useState } from 'react';
import { CheckCircle, XCircle, Info, X, Sparkles } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'info' | 'learning';

interface ToastProps {
  message: string;
  type: ToastType;
  onClose: () => void;
  duration?: number;
}

const icons = {
  success: CheckCircle,
  error: XCircle,
  info: Info,
  learning: Sparkles,
};

const styles = {
  success: 'bg-[var(--live-bg)] border-[var(--live-bar)] text-[var(--live-fg)]',
  error: 'bg-[var(--crit-bg)] border-[var(--crit-bar)] text-[var(--crit-fg)]',
  info: 'bg-[var(--pub-bg)] border-[var(--pub-bar)] text-[var(--pub-fg)]',
  learning: 'bg-[var(--pen-bg)] border-[var(--pen-bar)] text-[var(--pen-fg)]',
};

const iconStyles = {
  success: 'text-[var(--live-fg)]',
  error: 'text-[var(--crit-fg)]',
  info: 'text-[var(--pub-fg)]',
  learning: 'text-[var(--pen-fg)]',
};

export function Toast({ message, type, onClose, duration = 4000 }: ToastProps) {
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setIsVisible(false);
      setTimeout(onClose, 300);
    }, duration);

    return () => clearTimeout(timer);
  }, [duration, onClose]);

  const Icon = icons[type];

  return (
    <div
      className={`
        fixed bottom-4 left-4 z-50
        flex items-center gap-3 px-4 py-3
        border rounded-[var(--r-lg)] shadow-[0_12px_32px_-8px_rgba(31,27,20,0.25)]
        transform transition-all duration-300
        ${styles[type]}
        ${isVisible ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0'}
      `}
    >
      <Icon className={`h-5 w-5 ${iconStyles[type]}`} />
      <span className="text-sm font-medium">{message}</span>
      <button
        onClick={() => {
          setIsVisible(false);
          setTimeout(onClose, 300);
        }}
        className="mr-2 p-1 hover:bg-black/10 rounded"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

// Toast container and hook
interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
}

const toastStore = {
  listeners: [] as ((toasts: ToastItem[]) => void)[],
  toasts: [] as ToastItem[],
};

function notifyToastListeners() {
  const snapshot = [...toastStore.toasts];
  toastStore.listeners.forEach((listener) => listener(snapshot));
}

export function showToast(message: string, type: ToastType = 'info') {
  const id = Math.random().toString(36).slice(2, 11);
  toastStore.toasts.push({ id, message, type });
  notifyToastListeners();
}

export function ToastContainer() {
  const [localToasts, setLocalToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    const listener = (newToasts: ToastItem[]) => setLocalToasts(newToasts);
    toastStore.listeners.push(listener);

    return () => {
      const index = toastStore.listeners.indexOf(listener);
      if (index >= 0) {
        toastStore.listeners.splice(index, 1);
      }
    };
  }, []);

  const removeToast = (id: string) => {
    const index = toastStore.toasts.findIndex((toast) => toast.id === id);
    if (index < 0) return;
    toastStore.toasts.splice(index, 1);
    notifyToastListeners();
  };

  return (
    <div className="fixed bottom-4 left-4 z-50 flex flex-col gap-2">
      {localToasts.map(toast => (
        <Toast
          key={toast.id}
          message={toast.message}
          type={toast.type}
          onClose={() => removeToast(toast.id)}
        />
      ))}
    </div>
  );
}
