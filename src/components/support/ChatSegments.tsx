'use client';

import React, { useEffect, useState } from 'react';
import { input, panel } from '@/components/panel/ui';
import { apiGetJson } from '@/lib/api';

export type Segment = {
  plan: 'any' | 'premium' | 'free';
  activity: string;
  newDays: number;
  car: 'any' | 'with' | 'without';
  unpaidFine: boolean;
  categories: string[];
  days: number;
  /** რომელ ტელეფონზეა იუზერი */
  platform: 'all' | 'android' | 'ios';
};

export const EMPTY_SEGMENT: Segment = {
  plan: 'any',
  activity: '',
  newDays: 0,
  car: 'any',
  unpaidFine: false,
  categories: [],
  days: 30,
  platform: 'all',
};

export const isFiltered = (s: Segment) =>
  s.plan !== 'any' || s.platform !== 'all' || !!s.activity || !!s.newDays || s.car !== 'any' || s.unpaidFine || s.categories.length > 0;

/** The shape the backend's audience filter expects. */
export function toFilter({ activity, ...rest }: Segment) {
  const [kind, days] = activity.split(':');
  return {
    ...rest,
    activeDays: kind === 'active' ? Number(days) : undefined,
    inactiveDays: kind === 'inactive' ? Number(days) : undefined,
  };
}

type Category = { key: string; label: string; users: number };

export default function ChatSegments({ value, onChange, disabled }: { value: Segment; onChange: (next: Segment) => void; disabled: boolean }) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let stale = false;
    apiGetJson<{ data: Category[] }>(`/notifications/audience/categories?days=${value.days}`).then(
      (res) => {
        if (stale) return;
        setCategories(res.data || []);
        setFailed(false);
      },
      () => !stale && setFailed(true),
    );
    return () => {
      stale = true;
    };
  }, [value.days]);

  const set = (patch: Partial<Segment>) => onChange({ ...value, ...patch });
  const chip = (on: boolean) =>
    `min-h-9 rounded-[10px] border px-3 text-sm disabled:opacity-50 ${on ? 'border-brand-500 bg-brand-500 text-white' : 'border-gray-200 dark:border-gray-700 dark:text-gray-200'}`;

  return (
    <fieldset disabled={disabled} className={`${panel} space-y-3 p-3`}>
      <div className="flex flex-wrap items-center gap-2">
        {([['any', 'ყველა'], ['premium', 'პრემიუმი'], ['free', 'არაპრემიუმი']] as const).map(([key, label]) => (
          <button key={key} type="button" aria-pressed={value.plan === key} className={chip(value.plan === key)} onClick={() => set({ plan: key })}>
            {label}
          </button>
        ))}
        <span className="mx-1 h-6 w-px bg-gray-200 dark:bg-gray-700" aria-hidden />
        {([['all', 'ორივე'], ['android', 'Android'], ['ios', 'iOS']] as const).map(([key, label]) => (
          <button key={key} type="button" aria-pressed={value.platform === key} className={chip(value.platform === key)} onClick={() => set({ platform: key })}>
            {label}
          </button>
        ))}
        <select className={input} aria-label="აქტივობა" value={value.activity} onChange={(e) => set({ activity: e.target.value })}>
          <option value="">აქტივობა: ნებისმიერი</option>
          <option value="active:7">შემოსულა ბოლო 7 დღეში</option>
          <option value="active:30">შემოსულა ბოლო 30 დღეში</option>
          <option value="inactive:7">7 დღეა არ შემოსულა</option>
          <option value="inactive:30">30 დღეა არ შემოსულა</option>
        </select>
        <select className={input} aria-label="რეგისტრაცია" value={value.newDays} onChange={(e) => set({ newDays: Number(e.target.value) })}>
          <option value={0}>რეგისტრაცია: ნებისმიერი</option>
          <option value={7}>ახალი: ბოლო 7 დღე</option>
          <option value={30}>ახალი: ბოლო 30 დღე</option>
        </select>
        <select className={input} aria-label="მანქანა" value={value.car} onChange={(e) => set({ car: e.target.value as Segment['car'] })}>
          <option value="any">მანქანა: ნებისმიერი</option>
          <option value="with">მანქანა დამატებული აქვს</option>
          <option value="without">მანქანა არ დაუმატებია</option>
        </select>
        <label className="flex min-h-9 items-center gap-2 text-sm dark:text-white">
          <input type="checkbox" checked={value.unpaidFine} onChange={(e) => set({ unpaidFine: e.target.checked })} />
          გადაუხდელი ჯარიმა
        </label>
        {isFiltered(value) && (
          <button type="button" className="ml-auto min-h-9 px-2 text-sm text-brand-500" onClick={() => onChange(EMPTY_SEGMENT)}>
            ფილტრების გასუფთავება
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-gray-500">აინტერესებს:</span>
        <select className={input} aria-label="ინტერესის პერიოდი" value={value.days} onChange={(e) => set({ days: Number(e.target.value) })}>
          <option value={7}>ბოლო 7 დღე</option>
          <option value={30}>ბოლო 30 დღე</option>
          <option value={90}>ბოლო 90 დღე</option>
        </select>
        {categories.map((c) => {
          const on = value.categories.includes(c.key);
          return (
            <button
              key={c.key}
              type="button"
              aria-pressed={on}
              className={chip(on)}
              onClick={() => set({ categories: on ? value.categories.filter((k) => k !== c.key) : [...value.categories, c.key] })}
            >
              {c.label} · {c.users}
            </button>
          );
        })}
        {failed && <span className="text-sm text-red-500">კატეგორიები ვერ ჩაიტვირთა</span>}
      </div>
    </fieldset>
  );
}
