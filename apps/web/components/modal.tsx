'use client';

import { ReactNode, useEffect } from 'react';

type ModalProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
};

export function Modal({ open, onClose, title, children, footer }: ModalProps) {
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };

    window.addEventListener('keydown', onKeyDown);
    document.body.style.overflow = 'hidden';

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-950/70 p-0 backdrop-blur sm:items-center sm:p-4">
      <div
        className="absolute inset-0"
        onClick={onClose}
      />

      <section className="relative z-10 w-full rounded-t-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl sm:max-w-2xl sm:rounded-2xl">
        <header className="mb-4 flex items-start justify-between gap-2">
          <h3 className="text-lg font-semibold">{title}</h3>
          <button
            className="rounded-lg border border-slate-700 px-2 py-1 text-sm text-slate-300 transition hover:bg-slate-800"
            onClick={onClose}
            type="button"
          >
            Close
          </button>
        </header>

        <div className="space-y-4">{children}</div>

        {footer ? <footer className="mt-6 flex justify-end gap-2">{footer}</footer> : null}
      </section>
    </div>
  );
}
