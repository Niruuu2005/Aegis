/**
 * AEGIS Slide-Over Drawer Component
 * Linear/Bloomberg style: --raised background, hairline 1px --line border, no shadows,
 * overlay = rgba(0,0,0,0.5) in dark, rgba(26,25,21,0.35) in light.
 */

import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface DrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  width?: 'md' | 'lg' | 'xl' | '2xl';
  actions?: React.ReactNode;
}

export const Drawer: React.FC<DrawerProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  width = 'xl',
  actions,
}) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const widthClasses = {
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-xl',
    '2xl': 'max-w-2xl',
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-[var(--overlay-bg)] backdrop-blur-xs transition-opacity duration-150"
        onClick={onClose}
      />

      <div className="fixed inset-y-0 right-0 flex max-w-full pl-10 pointer-events-none">
        <div
          className={`pointer-events-auto w-screen ${widthClasses[width]} bg-surface-elevated border-l border-line shadow-2xl flex flex-col`}
          role="dialog"
          aria-modal="true"
        >
          {/* Header */}
          <div className="px-5 py-3.5 border-b border-line flex items-start justify-between bg-surface-elevated">
            <div className="flex-1 pr-4">
              <h2 className="text-sm font-semibold text-fg">{title}</h2>
              {subtitle && (
                <p className="text-xs text-muted mt-0.5">{subtitle}</p>
              )}
            </div>
            <div className="flex items-center gap-2">
              {actions}
              <button
                onClick={onClose}
                className="p-1 text-muted hover:text-fg rounded-[2px] hover:bg-pressed transition"
                aria-label="Close panel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs text-fg">{children}</div>
        </div>
      </div>
    </div>
  );
};
