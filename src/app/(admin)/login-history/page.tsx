'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';

const Chart = dynamic(() => import('react-apexcharts'), { ssr: false });

type Status = 'active' | 'sleeping' | 'lost' | 'unfinished';

interface User {
  id: string;
  phone: string;
  name: string;
  createdAt: number | null;
  lastSeen: number | null;
  activeDays30: number;
  version: string | null;
  onLatest: boolean;
  updatedAt: number | null;
  status: Status;
}

interface Analytics {
  generatedAt: number;
  totals: {
    users: number;
    unfinished: number;
    activeToday: number;
    active7: number;
    active30: number;
    newToday: number;
    new7: number;
    new30: number;
    sleeping: number;
    lost: number;
  };
  latestVersion: string | null;
  versions: { version: string; users: number }[];
  daily: { day: string; fresh: number; returning: number }[];
  users: User[];
}

type Filter = 'all' | 'active' | 'new' | 'sleeping' | 'lost' | 'updated' | 'outdated' | 'unfinished';

const PAGE = 50;
const STATUS: Record<Status, { label: string; className: string }> = {
  active: { label: 'აქტიური', className: 'bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-400' },
  sleeping: { label: 'იშვიათად', className: 'bg-warning-50 text-warning-700 dark:bg-warning-500/15 dark:text-warning-400' },
  lost: { label: 'დაკარგული', className: 'bg-error-50 text-error-700 dark:bg-error-500/15 dark:text-error-400' },
  unfinished: { label: 'დაუსრულებელი', className: 'bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-300' },
};

const date = (time: number | null) =>
  time
    ? new Date(time).toLocaleDateString('ka-GE', { day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'Asia/Tbilisi' })
    : '—';

function matches(user: User, filter: Filter, now: number) {
  switch (filter) {
    case 'all':
      return user.status !== 'unfinished';
    case 'new':
      return user.status !== 'unfinished' && !!user.createdAt && now - user.createdAt < 7 * 86400000;
    case 'updated':
      return user.status !== 'unfinished' && user.onLatest;
    case 'outdated':
      return user.status !== 'unfinished' && !!user.version && !user.onLatest;
    default:
      return user.status === filter;
  }
}

const card = 'rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]';

export default function UsersAnalyticsPage() {
  const [data, setData] = useState<Analytics | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [shown, setShown] = useState(PAGE);
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/admin/user-analytics', { cache: 'no-store' });
      const json = await response.json();
      if (!response.ok || !json?.data) throw new Error(json?.message || `HTTP ${response.status}`);
      setData(json.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ვერ ჩაიტვირთა');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const rows = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.users.filter(
      (u) => matches(u, filter, data.generatedAt) && (!q || u.name.toLowerCase().includes(q) || u.phone.includes(q)),
    );
  }, [data, filter, search]);

  const pick = (next: Filter) => {
    setFilter(next);
    setShown(PAGE);
  };

  const sendSms = async () => {
    const phoneNumbers = rows.map((u) => u.phone);
    const message = window.prompt(`SMS გაეგზავნება ${phoneNumbers.length} მომხმარებელს. ტექსტი:`);
    if (!message?.trim()) return;
    if (!window.confirm(`გავგზავნო ${phoneNumbers.length} SMS?\n\n${message.trim()}`)) return;
    setSending(true);
    try {
      const response = await fetch('/api/proxy/sms/bulk-send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: message.trim(), phoneNumbers, smsno: 1 }),
      });
      const json = await response.json();
      if (!response.ok) throw new Error(json?.message || `HTTP ${response.status}`);
      window.alert(`გაიგზავნა ${json?.data?.success ?? phoneNumbers.length}, ვერ გაიგზავნა ${json?.data?.failed ?? 0}`);
    } catch (e) {
      window.alert(e instanceof Error ? e.message : 'SMS ვერ გაიგზავნა');
    } finally {
      setSending(false);
    }
  };

  if (!data) {
    return (
      <div className="p-6 text-sm text-gray-500">
        {error ? (
          <div className="space-y-3">
            <p className="text-error-600">{error}</p>
            <button onClick={load} className="rounded-lg bg-brand-500 px-4 py-2 text-white">თავიდან ცდა</button>
          </div>
        ) : (
          'იტვირთება...'
        )}
      </div>
    );
  }

  const { totals } = data;
  const percent = (part: number) => (totals.users ? Math.round((part / totals.users) * 100) : 0);
  const cards: { label: string; value: number; note: string; filter: Filter }[] = [
    { label: 'სულ მომხმარებელი', value: totals.users, note: `+ ${totals.unfinished} დაუსრულებელი რეგისტრაცია`, filter: 'all' },
    { label: 'აქტიური 7 დღეში', value: totals.active7, note: `დღეს ${totals.activeToday}, 30 დღეში ${totals.active30}`, filter: 'active' },
    { label: 'ახალი 7 დღეში', value: totals.new7, note: `დღეს ${totals.newToday}, 30 დღეში ${totals.new30}`, filter: 'new' },
    { label: 'დაკარგული', value: totals.lost, note: `${percent(totals.lost)}%, 30 დღეზე მეტია არ შემოსულა`, filter: 'lost' },
  ];
  const onLatest = data.versions.find((v) => v.version === data.latestVersion)?.users ?? 0;
  const versioned = data.versions.reduce((sum, v) => sum + v.users, 0);
  const filters: { key: Filter; label: string }[] = [
    { key: 'all', label: 'ყველა' },
    { key: 'active', label: 'აქტიური' },
    { key: 'new', label: 'ახალი' },
    { key: 'sleeping', label: 'იშვიათად (8–30 დღე)' },
    { key: 'lost', label: 'დაკარგული' },
    { key: 'updated', label: `განაახლა ${data.latestVersion ?? ''}` },
    { key: 'outdated', label: 'არ განუახლებია' },
    { key: 'unfinished', label: 'დაუსრულებელი' },
  ];

  return (
    <div className="space-y-6 text-gray-800 dark:text-white/90">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">მომხმარებლები</h1>
        <button onClick={load} disabled={loading} className="rounded-lg border border-gray-300 px-4 py-2 text-sm disabled:opacity-50 dark:border-gray-700">
          {loading ? 'იტვირთება...' : 'განახლება'}
        </button>
      </div>
      {error && <p className="text-sm text-error-600">{error}</p>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <button key={c.label} onClick={() => pick(c.filter)} className={`${card} text-left ${filter === c.filter ? 'ring-2 ring-brand-500' : ''}`}>
            <p className="text-sm text-gray-500 dark:text-gray-400">{c.label}</p>
            <p className="mt-2 text-3xl font-semibold tabular-nums">{c.value}</p>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{c.note}</p>
          </button>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className={`${card} xl:col-span-2`}>
          <h2 className="font-medium">ბოლო 30 დღე</h2>
          <Chart
            type="bar"
            height={260}
            series={[
              { name: 'დაბრუნებული', data: data.daily.map((d) => d.returning) },
              { name: 'ახალი', data: data.daily.map((d) => d.fresh) },
            ]}
            options={{
              chart: { stacked: true, toolbar: { show: false }, fontFamily: 'inherit' },
              colors: ['#465fff', '#12b76a'],
              dataLabels: { enabled: false },
              plotOptions: { bar: { columnWidth: '60%', borderRadius: 3 } },
              xaxis: { categories: data.daily.map((d) => `${d.day.slice(8)}.${d.day.slice(5, 7)}`), labels: { rotate: -45 } },
              legend: { position: 'top', horizontalAlign: 'left' },
            }}
          />
        </div>

        <div className={card}>
          <h2 className="font-medium">ვერსია {data.latestVersion ?? '—'}</h2>
          <p className="mt-2 text-3xl font-semibold tabular-nums">{versioned ? Math.round((onLatest / versioned) * 100) : 0}%</p>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            განაახლა {onLatest}, არ განუახლებია {versioned - onLatest} (დაკარგულების გარეშე)
          </p>
          <ul className="mt-4 space-y-3">
            {data.versions.map((v) => (
              <li key={v.version}>
                <div className="flex justify-between text-sm">
                  <span>{v.version}</span>
                  <span className="tabular-nums">{v.users}</span>
                </div>
                <div className="mt-1 h-2 rounded-full bg-gray-100 dark:bg-white/10">
                  <div className="h-2 rounded-full bg-brand-500" style={{ width: `${(v.users / versioned) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className={card}>
        <div className="flex flex-wrap gap-2">
          {filters.map((f) => (
            <button
              key={f.key}
              onClick={() => pick(f.key)}
              className={`rounded-full px-3 py-1.5 text-sm ${filter === f.key ? 'bg-brand-500 text-white' : 'bg-gray-100 text-gray-700 dark:bg-white/10 dark:text-gray-300'}`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setShown(PAGE);
            }}
            placeholder="სახელი ან ტელეფონი"
            className="w-full max-w-xs rounded-lg border border-gray-300 bg-transparent px-3 py-2 text-sm dark:border-gray-700"
          />
          <div className="flex items-center gap-3 text-sm">
            <span className="text-gray-500 dark:text-gray-400">ნაპოვნია {rows.length}</span>
            <button onClick={sendSms} disabled={sending || !rows.length} className="rounded-lg bg-success-600 px-4 py-2 text-white disabled:opacity-50">
              {sending ? 'იგზავნება...' : 'SMS ამ სიას'}
            </button>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-left text-gray-500 dark:border-gray-800 dark:text-gray-400">
                {['მომხმარებელი', 'სტატუსი', 'ბოლოს შემოვიდა', 'დღე 30-დან', 'ვერსია', 'განაახლა', 'დარეგისტრირდა'].map((h) => (
                  <th key={h} className="whitespace-nowrap py-2 pr-4 font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, shown).map((u) => (
                <tr key={u.id} className="border-b border-gray-100 dark:border-gray-800/60">
                  <td className="py-2.5 pr-4">
                    <div>{u.name || 'უსახელო'}</div>
                    <div className="text-xs text-gray-500">{u.phone}</div>
                  </td>
                  <td className="pr-4">
                    <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs ${STATUS[u.status].className}`}>{STATUS[u.status].label}</span>
                  </td>
                  <td className="pr-4 tabular-nums">{date(u.lastSeen)}</td>
                  <td className="pr-4 tabular-nums">{u.activeDays30}</td>
                  <td className={`pr-4 ${u.version && !u.onLatest ? 'text-warning-600' : ''}`}>{u.version ?? '—'}</td>
                  <td className="pr-4 tabular-nums">{date(u.updatedAt)}</td>
                  <td className="tabular-nums">{date(u.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <p className="py-6 text-center text-sm text-gray-500">ამ პირობით არავინაა</p>}
        </div>
        {shown < rows.length && (
          <button onClick={() => setShown((n) => n + PAGE)} className="mt-3 text-sm text-brand-500">
            მეტის ჩვენება ({rows.length - shown})
          </button>
        )}
      </div>
    </div>
  );
}
