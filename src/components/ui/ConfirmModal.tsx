'use client';

import { useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  children?: React.ReactNode;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'warning' | 'info';
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  isOpen,
  title,
  message,
  children,
  confirmText = 'אישור',
  cancelText = 'ביטול',
  variant = 'danger',
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  // Close on Escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onCancel();
      }
    };

    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, onCancel]);

  // Prevent scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const variantStyles = {
    danger: {
      icon: 'ff-icon-critical',
      button: 'bg-[var(--crit-bar)] hover:bg-[var(--crit-dot)] text-white',
    },
    warning: {
      icon: 'ff-icon-pending',
      button: 'bg-[var(--pen-bar)] hover:bg-[var(--pen-dot)] text-white',
    },
    info: {
      icon: 'ff-icon-pub',
      button: 'bg-[var(--pub-bar)] hover:bg-[var(--pub-dot)] text-white',
    },
  };

  const styles = variantStyles[variant];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-[rgba(31,27,20,0.48)] backdrop-blur-sm"
        onClick={onCancel}
      />

      {/* Modal */}
      <div className="ff-card relative mx-4 w-full max-w-md overflow-hidden shadow-[0_24px_64px_-16px_rgba(31,27,20,0.28)] animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] p-4">
          <div className="flex items-center gap-3">
            <div className={`ff-icon-shell h-9 w-9 ${styles.icon}`}>
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h3 className="ff-title text-lg">{title}</h3>
          </div>
          <button
            onClick={onCancel}
            className="ff-icon-shell h-8 w-8 hover:bg-[var(--surface-sunken)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4">
          <p className="whitespace-pre-line text-[var(--text-2)]">{message}</p>
          {children}
        </div>

        {/* Footer */}
        <div className="flex gap-3 border-t border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-4">
          <button
            onClick={onCancel}
            className="ff-button-secondary flex-1"
          >
            {cancelText}
          </button>
          <button
            onClick={onConfirm}
            className={`flex-1 rounded-[var(--r-md)] px-4 py-2.5 font-medium transition-colors ${styles.button}`}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
