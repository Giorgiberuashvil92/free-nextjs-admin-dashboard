'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Stats, Table, input, panel } from '@/components/panel/ui';
import { apiGetJson } from '@/lib/api';

type Campaign = {
  id: string;
  title: string;
  body?: string;
  type: string;
  source: 'manual' | 'auto';
  createdAt: string;
  targeted: number;
  sent: number;
  failed: number;
  opened: number;
  visited1h: number;
  visited24h: number;
};

type Sort = 'new' | 'targeted' | 'opened' | 'visited';

const percent = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : '—');
const rate = (part: number, whole: number) => (whole ? part / whole : 0);
const day = (date: string) => new Date(new Date(date).getTime() + 4 * 3_600_000).toISOString().slice(5, 10);
const time = (date: string) => new Intl.DateTimeFormat('ka-GE', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(date));
const total = (rows: Campaign[], key: 'targeted' | 'sent' | 'failed' | 'opened' | 'visited24h') => rows.reduce((s, r) => s + r[key], 0);

export default function Analytics({ source = '' }: { source?: '' | 'auto' }) {
  const [rows, setRows] = useState<Campaign[]>([]);
  const [days, setDays] = useState(30);
  const [from, setFrom] = useState<string>(source);
  const [type, setType] = useState('');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('new');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    return apiGetJson<{ data: Campaign[] }>(`/notifications/campaigns?days=${days}&t=${Date.now()}`)
      .then(
        (res) => {
          setRows(res.data || []);
          setError('');
        },
        () => setError('ანალიტიკა ვერ ჩაიტვირთა'),
      )
      .finally(() => setLoading(false));
  }, [days]);

  useEffect(() => {
    load();
    const timer = setInterval(() => !document.hidden && load(), 60_000);
    return () => clearInterval(timer);
  }, [load]);

  const term = query.trim().toLowerCase();
  const shown = rows
    .filter((r) => !from || r.source === from)
    .filter((r) => !type || r.type === type)
    .filter((r) => !term || `${r.title} ${r.body || ''}`.toLowerCase().includes(term))
    .sort((a, b) => {
      if (sort === 'targeted') return b.targeted - a.targeted;
      if (sort === 'opened') return rate(b.opened, b.targeted) - rate(a.opened, a.targeted);
      if (sort === 'visited') return rate(b.visited24h, b.targeted) - rate(a.visited24h, a.targeted);
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

  const byDay = Object.entries(
    shown.reduce<Record<string, { targeted: number; visited: number; opened: number }>>((acc, r) => {
      const d = (acc[day(r.createdAt)] ||= { targeted: 0, visited: 0, opened: 0 });
      d.targeted += r.targeted;
      d.visited += r.visited24h;
      d.opened += r.opened;
      return acc;
    }, {}),
  ).sort(([a], [b]) => a.localeCompare(b));
  const max = Math.max(1, ...byDay.map(([, d]) => d.targeted));
  const types = Array.from(new Set(rows.map((r) => r.type))).sort();

  return (
    <div className="space-y-4">
      {error && <Alert>{error}</Alert>}

      <div className="flex flex-wrap gap-2">
        <select className={input} aria-label="პერიოდი" value={days} onChange={(e) => setDays(Number(e.target.value))}>
          <option value={1}>ბოლო 24 საათი</option>
          <option value={7}>ბოლო 7 დღე</option>
          <option value={30}>ბოლო 30 დღე</option>
          <option value={90}>ბოლო 90 დღე</option>
        </select>
        {!source && (
          <select className={input} aria-label="წყარო" value={from} onChange={(e) => setFrom(e.target.value)}>
            <option value="">ხელით და ავტომატური</option>
            <option value="manual">ხელით გაგზავნილი</option>
            <option value="auto">ავტომატური</option>
          </select>
        )}
        <select className={input} aria-label="ტიპი" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">ყველა ტიპი</option>
          {types.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <select className={input} aria-label="დალაგება" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
          <option value="new">ახლები ზემოთ</option>
          <option value="targeted">მეტი მიმღები ზემოთ</option>
          <option value="opened">მეტი გახსნა ზემოთ</option>
          <option value="visited">მეტი შემოსვლა ზემოთ</option>
        </select>
        <input className={input} placeholder="ძებნა ტექსტში" value={query} onChange={(e) => setQuery(e.target.value)} />
        <Button onClick={load}>განახლება</Button>
      </div>

      <Stats
        items={[
          { label: 'კამპანია', value: shown.length, note: 'არჩეულ პერიოდში' },
          { label: 'მიმღები', value: total(shown, 'targeted'), note: `${total(shown, 'sent')} ტელეფონზე მივიდა` },
          { label: 'ვერ მივიდა', value: total(shown, 'failed'), note: 'მოწყობილობა' },
          { label: 'გახსნა პუშიდან', value: percent(total(shown, 'opened'), total(shown, 'targeted')), note: `${total(shown, 'opened')} · აპის ახალი ვერსიიდან` },
          { label: 'შემოვიდა 24 საათში', value: percent(total(shown, 'visited24h'), total(shown, 'targeted')), note: `${total(shown, 'visited24h')} მიმღები` },
        ]}
      />

      {byDay.length > 0 && (
        <div className={`${panel} p-4`}>
          <p className="mb-3 text-sm text-gray-500">დღეების მიხედვით: ნაცრისფერი მიმღებია, იისფერი 24 საათში შემოსული</p>
          <div className="flex h-40 items-end gap-1 overflow-x-auto">
            {byDay.map(([label, d]) => (
              <div key={label} className="flex h-full min-w-8 flex-1 flex-col items-center justify-end gap-1" title={`${label}: ${d.targeted} მიმღები, ${d.visited} შემოვიდა, ${d.opened} გახსნა`}>
                <div className="relative w-full rounded-t bg-gray-200 dark:bg-white/10" style={{ height: `${(d.targeted / max) * 100}%` }}>
                  <div className="absolute inset-x-0 bottom-0 rounded-t bg-brand-500" style={{ height: `${Math.min(100, rate(d.visited, d.targeted) * 100)}%` }} />
                </div>
                <span className="text-[10px] text-gray-500">{label}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <Table head={['პუში', 'დრო', 'მიმღები', 'მივიდა', 'გახსნა', '1 სთ-ში', '24 სთ-ში']} empty={loading ? 'იტვირთება…' : shown.length ? undefined : 'ამ პერიოდში პუში არ გაგზავნილა'}>
        {shown.map((r) => (
          <tr key={r.id}>
            <td className="max-w-[360px]">
              <p className="font-medium">{r.title}</p>
              <p className="line-clamp-2 text-gray-500">{r.body}</p>
              <p className="text-xs text-gray-400">{r.source === 'manual' ? 'ხელით' : 'ავტომატური'} · {r.type}</p>
            </td>
            <td className="whitespace-nowrap">{time(r.createdAt)}</td>
            <td className="tabular-nums">{r.targeted}</td>
            <td className="tabular-nums">{r.sent}</td>
            <td className="tabular-nums">{percent(r.opened, r.targeted)}</td>
            <td className="tabular-nums">{percent(r.visited1h, r.targeted)}</td>
            <td className="tabular-nums">{percent(r.visited24h, r.targeted)}</td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
