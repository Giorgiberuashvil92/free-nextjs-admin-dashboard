'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Alert, Drawer, Table, formatDate, panel } from '@/components/panel/ui';
import { phoneHref } from '@/components/leads/sources';
import { RISK_REASONS, reasonOf } from '@/components/subscriptions/risk';

type LostReason = 'user' | 'failed' | 'admin' | 'unknown';
type Lost = {
  userId: string;
  name: string;
  phone: string;
  leftAt: string;
  /** False when the record was deleted, so the day it was cancelled is unknown. */
  exactDate: boolean;
  reason: LostReason;
  bankReason?: string;
  payments: number;
  totalPaid: number;
  price: number;
  hasFree: boolean;
};

const REASONS: { key: LostReason; label: string }[] = [
  { key: 'failed', label: 'თანხა ვერ ჩამოეჭრა' },
  { key: 'user', label: 'თვითონ გააუქმა' },
  { key: 'admin', label: 'ჩვენ გავაუქმეთ' },
  { key: 'unknown', label: 'მიზეზი უცნობია' },
];
const MONTHS = ['იანვარი', 'თებერვალი', 'მარტი', 'აპრილი', 'მაისი', 'ივნისი', 'ივლისი', 'აგვისტო', 'სექტემბერი', 'ოქტომბერი', 'ნოემბერი', 'დეკემბერი'];
const gel = (v: number) => `${v.toLocaleString('en-US', { maximumFractionDigits: 2 })} ₾`;
/** YYYY-MM in Tbilisi. */
const monthOf = (t: number) => new Date(t + 4 * 3_600_000).toISOString().slice(0, 7);
const monthName = (m: string) => `${MONTHS[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;
const sum = (list: Lost[], key: 'price' | 'totalPaid') => list.reduce((s, r) => s + r[key], 0);

/** The current month and the five before it. */
function lastMonths() {
  const [year, month] = monthOf(Date.now()).split('-').map(Number);
  return Array.from({ length: 6 }, (_, i) => new Date(Date.UTC(year, month - 1 - i, 1)).toISOString().slice(0, 7));
}

export default function LostSubscribers() {
  const [lost, setLost] = useState<Lost[]>();
  const [failed, setFailed] = useState(false);
  const [month, setMonth] = useState('');

  useEffect(() => {
    fetch('/api/admin/payments/lost-subscribers', { cache: 'no-store' })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok || !Array.isArray(json?.data)) throw new Error('lost subscribers');
        setLost(json.data);
      })
      .catch(() => setFailed(true));
  }, []);

  if (failed) return <Alert>წასული გამომწერები ვერ ჩაიტვირთა.</Alert>;
  if (!lost) return <p className="text-sm text-gray-500">იტვირთება…</p>;
  const inMonth = (m: string) => lost.filter((r) => monthOf(new Date(r.leftAt).getTime()) === m);

  return (
    <section className={`${panel} p-5`} aria-label="წასული გამომწერები">
      <h2 className="font-medium text-gray-800 dark:text-white/90">წასული გამომწერები</h2>
      <p className="mb-3 text-sm text-gray-500 dark:text-gray-400">ვინც იხდიდა და ფასიანი გამოწერა აღარ აქვს. ვისაც თანხა ვერ ჩამოეჭრა, იმ თვეშია, როცა პირველად ვერ ჩამოეჭრა. დააჭირე თვეს, რომ სია ნახო.</p>
      <Table head={['თვე', 'წავიდა', ...REASONS.map((r) => r.label), 'თვეში დაკლებული']}>
        {lastMonths().map((m) => {
          const list = inMonth(m);
          return (
            <tr key={m}>
              <td className="whitespace-nowrap">
                {list.length ? <button type="button" onClick={() => setMonth(m)} className="font-medium text-brand-500 hover:underline">{monthName(m)}</button> : monthName(m)}
              </td>
              <td className="font-medium tabular-nums">{list.length}</td>
              {REASONS.map((r) => <td key={r.key} className="tabular-nums">{list.filter((x) => x.reason === r.key).length || '—'}</td>)}
              <td className="tabular-nums">{list.length ? gel(sum(list, 'price')) : '—'}</td>
            </tr>
          );
        })}
      </Table>
      {month && <LostDrawer title={monthName(month)} list={inMonth(month)} onClose={() => setMonth('')} />}
    </section>
  );
}

function LostDrawer({ title, list, onClose }: { title: string; list: Lost[]; onClose: () => void }) {
  return (
    <Drawer title={`${title}: წავიდა ${list.length}`} onClose={onClose}>
      <div className="space-y-5 text-sm">
        <p className="text-gray-500 dark:text-gray-400">სულ გადახდილი ჰქონდათ {gel(sum(list, 'totalPaid'))}. 9 დეკემბრამდე წაშლილებზე არ ვიცით, ვინ და როდის წაშალა, ამიტომ ბოლო გადახდის დღე წერია.</p>
        {REASONS.map(({ key, label }) => {
          const group = list.filter((r) => r.reason === key);
          if (!group.length) return null;
          return (
            <details key={key} open>
              <summary className="mb-2 cursor-pointer font-medium">{label}: {group.length}</summary>
              <ul className={`${panel} divide-y divide-gray-100 dark:divide-gray-800`}>
                {group.map((r) => (
                  <li key={r.userId} className="flex items-start justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <Link href={`/users?q=${encodeURIComponent(r.userId)}`} className="font-medium hover:underline">{r.name || r.phone || r.userId}</Link>
                      <p className="text-gray-500">
                        {r.reason === 'failed' ? 'პირველად ვერ ჩამოეჭრა' : r.exactDate ? 'გაუქმდა' : 'ბოლო გადახდა'} {formatDate(r.leftAt)}
                        {r.bankReason && `, ${RISK_REASONS.find((x) => x.key === reasonOf(r.bankReason))!.label}`}
                      </p>
                      {r.hasFree && <p className="text-gray-500">Premium ახლა უფასოდ აქვს</p>}
                      {r.phone && <a href={phoneHref(r.phone.replace(/\s/g, ''))} className="tabular-nums text-brand-500">{r.phone}</a>}
                    </div>
                    <span className="shrink-0 text-right tabular-nums">{gel(r.totalPaid)}<span className="block text-xs text-gray-500">{r.payments} გადახდა</span></span>
                  </li>
                ))}
              </ul>
            </details>
          );
        })}
      </div>
    </Drawer>
  );
}
