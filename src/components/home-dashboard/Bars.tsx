'use client';

import React, { useState } from 'react';

const label = (day: string) => `${day.slice(8, 10)}.${day.slice(5, 7)}`;

/** One value per day. Point at a bar to read it; the last day is shown otherwise. */
export default function Bars({ data, format }: { data: { day: string; value: number }[]; format: (v: number) => string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const shown = data[hover ?? data.length - 1];
  if (!shown) return null;

  return (
    <div>
      <p className="mb-2 text-sm text-gray-500 dark:text-gray-400" aria-live="polite">
        {label(shown.day)}: <span className="font-medium tabular-nums text-gray-800 dark:text-white/90">{format(shown.value)}</span>
      </p>
      <div className="flex h-28 items-end gap-0.5 border-b border-gray-200 dark:border-gray-800" onMouseLeave={() => setHover(null)}>
        {data.map((d, i) => (
          <div key={d.day} className="flex h-full flex-1 items-end" onMouseEnter={() => setHover(i)} title={`${label(d.day)}: ${format(d.value)}`}>
            <div
              className={`w-full rounded-t ${hover === i ? 'bg-brand-600' : 'bg-brand-500'}`}
              style={{ height: d.value ? `${Math.max(3, (d.value / max) * 100)}%` : 0 }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-gray-400">
        <span>{label(data[0].day)}</span>
        <span>{label(data[data.length - 1].day)}</span>
      </div>
    </div>
  );
}
