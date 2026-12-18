'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { API_BASE, apiGetJson } from '@/lib/api';
import { Alert, Button, Stats, Table, formatDate, input, panel } from '@/components/panel/ui';
import { formatPhone, phoneHref } from './sources';

type Usage = {
  userId: string;
  totalReports: number;
  usage: { totalLimit: number; used: number; remaining: number };
  firstReportDate: string;
  lastReportDate: string;
};
type Info = { firstName?: string; lastName?: string; phone?: string };

export default function CarfaxTab() {
  const [rows, setRows] = useState<Usage[]>([]);
  const [info, setInfo] = useState<Record<string, Info>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiGetJson<Usage[] | { data?: Usage[] }>('/carfax/users');
      const list = Array.isArray(res) ? res : res.data || [];
      setRows(list);
      const ids = Array.from(new Set(list.map((u) => u.userId).filter(Boolean)));
      const entries = await Promise.all(
        ids.map(async (id) => {
          try {
            const r = await fetch(`${API_BASE}/users/${encodeURIComponent(id)}`, { cache: 'no-store' });
            const json = r.ok ? await r.json() : null;
            return [id, (json?.data || json || {}) as Info] as const;
          } catch {
            return [id, {} as Info] as const;
          }
        }),
      );
      setInfo(Object.fromEntries(entries));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'მონაცემების ჩატვირთვა ვერ მოხერხდა');
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const name = (id: string) => [info[id]?.firstName, info[id]?.lastName].filter(Boolean).join(' ');
  const term = query.trim().toLowerCase();
  const visible = rows.filter((u) => !term || `${u.userId} ${name(u.userId)} ${info[u.userId]?.phone || ''}`.toLowerCase().includes(term));
  const sum = (pick: (u: Usage) => number) => rows.reduce((total, u) => total + (pick(u) || 0), 0);

  return (
    <div className="space-y-4">
      <Stats
        items={[
          { label: 'მომხმარებელი', value: rows.length },
          { label: 'მოხსენება', value: sum((u) => u.totalReports) },
          { label: 'გამოყენებული ლიმიტი', value: sum((u) => u.usage?.used), note: `სულ ${sum((u) => u.usage?.totalLimit)}` },
        ]}
      />
      <div className="flex flex-wrap items-center gap-2">
        <input className={`${input} ml-auto w-full sm:w-72`} placeholder="ძებნა: სახელი, ნომერი" value={query} onChange={(e) => setQuery(e.target.value)} />
        <Button onClick={load} disabled={loading}>განახლება</Button>
      </div>
      {error && <Alert>{error}</Alert>}
      <div className={panel}>
        <Table
          head={['ვინ', 'ტელეფონი', 'მოხსენებები', 'ლიმიტი', 'პირველი', 'ბოლო']}
          empty={visible.length ? undefined : loading ? 'იტვირთება…' : 'ჩანაწერები არ არის'}
        >
          {visible.map((u) => (
            <tr key={u.userId}>
              <td className="font-medium">{name(u.userId) || u.userId}</td>
              <td className="whitespace-nowrap tabular-nums">
                {info[u.userId]?.phone ? <a className="text-brand-500 hover:underline" href={phoneHref(info[u.userId].phone)}>{formatPhone(info[u.userId].phone)}</a> : '—'}
              </td>
              <td className="tabular-nums">{u.totalReports}</td>
              <td className="tabular-nums">{u.usage?.used} / {u.usage?.totalLimit}</td>
              <td>{formatDate(u.firstReportDate)}</td>
              <td>{formatDate(u.lastReportDate)}</td>
            </tr>
          ))}
        </Table>
      </div>
    </div>
  );
}
