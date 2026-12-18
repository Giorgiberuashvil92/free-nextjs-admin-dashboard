'use client';

/** Shared building blocks, so every management page looks and behaves the same. */
import React, { useEffect } from 'react';

export const panel = 'rounded-[14px] border border-[#e7e7eb] bg-white dark:border-gray-800 dark:bg-white/[0.03]';
export const input =
  'min-h-10 rounded-[10px] border border-[#8b8c97] bg-transparent px-3 py-2 text-sm outline-none focus:border-[#5b4fd6] dark:border-gray-700 dark:text-white';

export function PageHeader({ title, description, children }: { title: string; description?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-[22px] font-medium tracking-[-0.01em] text-gray-800 dark:text-white/90">{title}</h1>
        {description && <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{description}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

export function Stats({ items }: { items: { label: string; value: React.ReactNode; note?: string }[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className={`${panel} p-5`}>
          <p className="text-sm text-gray-500 dark:text-gray-400">{item.label}</p>
          <p className="mt-2 text-[34px] leading-tight font-medium tracking-[-0.02em] tabular-nums text-gray-800 dark:text-white/90">{item.value}</p>
          {item.note && <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{item.note}</p>}
        </div>
      ))}
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { key: T; label: string }[] }) {
  return (
    <div role="tablist" className="flex flex-wrap gap-0.5">
      {items.map((t) => (
        <button
          key={t.key}
          role="tab"
          aria-selected={value === t.key}
          onClick={() => onChange(t.key)}
          className={`min-h-10 rounded-[10px] px-3.5 text-sm ${
            value === t.key ? 'bg-[#ebebee] font-medium text-[#101115] dark:bg-white/10 dark:text-white' : 'text-[#4a4b53] hover:bg-[#f1f1f3] dark:text-gray-400 dark:hover:bg-white/5'
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

const variants = {
  primary: 'bg-[#1b1c21] text-white hover:bg-black dark:bg-white dark:text-[#101115] dark:hover:bg-gray-200',
  secondary: 'border border-gray-300 text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-white/5',
  danger: 'border border-error-200 text-error-600 hover:bg-error-50 dark:border-error-500/40 dark:hover:bg-error-500/10',
};

export function Button({
  variant = 'secondary',
  small,
  className = '',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof variants; small?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      className={`rounded-[10px] disabled:cursor-not-allowed disabled:opacity-50 ${small ? 'min-h-8 px-3 py-1 text-xs' : 'min-h-10 px-4 py-2 text-sm'} ${variants[variant]} ${className}`}
    />
  );
}

const tones = {
  green: 'bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-400',
  orange: 'bg-warning-50 text-warning-700 dark:bg-warning-500/15 dark:text-warning-400',
  red: 'bg-error-50 text-error-700 dark:bg-error-500/15 dark:text-error-400',
  gray: 'bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-300',
};

export function Badge({ tone = 'gray', children }: { tone?: keyof typeof tones; children: React.ReactNode }) {
  return <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${tones[tone]}`}>{children}</span>;
}

export function Alert({ tone = 'red', children }: { tone?: 'red' | 'green'; children: React.ReactNode }) {
  return <div role="alert" className={`rounded-lg px-4 py-3 text-sm ${tones[tone]}`}>{children}</div>;
}

export function Table({ head, children, empty }: { head: string[]; children: React.ReactNode; empty?: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-sm text-gray-700 dark:text-gray-200">
        <thead>
          <tr className="border-b border-gray-200 text-left text-gray-500 dark:border-gray-800 dark:text-gray-400">
            {head.map((h) => (
              <th key={h} className="whitespace-nowrap px-4 py-3 text-xs font-normal">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="[&>tr]:border-b [&>tr]:border-gray-100 dark:[&>tr]:border-gray-800/60 [&>tr>td]:px-4 [&>tr>td]:py-3">{children}</tbody>
      </table>
      {empty && <p className="py-10 text-center text-sm text-gray-500">{empty}</p>}
    </div>
  );
}

/** A panel that slides in from the right, for details and forms. */
export function Drawer({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-99999 flex justify-end bg-gray-900/40" onClick={onClose}>
      <div role="dialog" aria-label={title} className="h-full w-full max-w-lg overflow-y-auto bg-white p-6 text-gray-800 dark:bg-gray-900 dark:text-white/90" onClick={(e) => e.stopPropagation()}>
        <div className="mb-5 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{title}</h2>
          <Button small onClick={onClose}>დახურვა</Button>
        </div>
        {children}
      </div>
    </div>
  );
}

export const formatDate = (value?: string | number | null) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleDateString('ka-GE', { day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'Asia/Tbilisi' });
};
