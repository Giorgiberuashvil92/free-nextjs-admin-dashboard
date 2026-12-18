'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Alert, Badge, Button, Drawer, PageHeader, Stats, formatDate, input, panel } from '@/components/panel/ui';
import { phoneHref } from '@/components/leads/sources';
import { API_BASE } from '@/lib/api';
import {
  buildRows, daysUntil, downloadCsv, loadHistory, loadPeople, loadSubscriptions, monthly, paid, rejectReason,
  type Group, type Payment, type Person, type Row, type Subscription,
} from '@/components/subscriptions/data';

const MONTHS = ['იანვარს', 'თებერვალს', 'მარტს', 'აპრილს', 'მაისს', 'ივნისს', 'ივლისს', 'აგვისტოს', 'სექტემბერს', 'ოქტომბერს', 'ნოემბერს', 'დეკემბერს'];
const gel = (v: number, currency = 'GEL') => `${(Number(v) || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} ${currency === 'GEL' ? '₾' : currency}`;
const per = (period: string) => (/year|annual/i.test(period) ? 'წელიწადში' : /week/i.test(period) ? 'კვირაში' : /month/i.test(period) ? 'თვეში' : period);
const onDay = (date: string) => {
  const d = new Date(new Date(date).getTime() + 4 * 3_600_000);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
};
const statusName: Record<string, string> = { cancelled: 'გაუქმებული', expired: 'ვადაგასული', pending: 'მოლოდინში' };

/** The one thing worth knowing about a subscription, as a sentence. */
function whatNext(r: Row) {
  if (r.rejected.length) return `ვერ ჩამოეჭრა ${onDay(r.rejected[0].paymentDate)}: ${rejectReason(r.rejected[0])}`;
  if (r.group === 'ended') return statusName[r.status] || r.status;
  if (!r.nextBillingDate) return 'შემდეგი ჩამოჭრა დაგეგმილი არ არის';
  const days = daysUntil(r.nextBillingDate);
  if (days < 0) return `ჩამოჭრა უნდა მომხდარიყო ${onDay(r.nextBillingDate)} (${-days} დღის წინ)`;
  return `შემდეგი ჩამოჭრა ${days === 0 ? 'დღეს' : days === 1 ? 'ხვალ' : `${onDay(r.nextBillingDate)} (${days} დღეში)`}`;
}

const groups: { key: Group; title: string }[] = [
  { key: 'problem', title: 'ყურადღება სჭირდება' },
  { key: 'active', title: 'აქტიური გამომწერები' },
  { key: 'ended', title: 'დასრულებული' },
];

export default function SubscriptionsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [people, setPeople] = useState<Record<string, Person>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [warning, setWarning] = useState('');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState('');
  const [showEnded, setShowEnded] = useState(false);
  const [charging, setCharging] = useState(false);
  const [chargeResult, setChargeResult] = useState<{ ok: boolean; text: string }>();

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setWarning('');
    try {
      const { subs, payments, paymentsFailed } = await loadSubscriptions();
      setRows(buildRows(subs, payments));
      if (paymentsFailed) setWarning('გადახდები ვერ ჩაიტვირთა, ამიტომ ვერ ჩამოჭრილი გადახდები არ ჩანს.');
      loadPeople(subs.map((s) => s.userId)).then(setPeople);
    } catch {
      setError('გამოწერები ვერ ჩაიტვირთა');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const charge = async () => {
    if (!confirm('ყველა მომწიფებულ გამოწერაზე მომხმარებლის ბარათიდან თანხა ნამდვილად ჩამოიჭრება. გავაგრძელო?')) return;
    setCharging(true);
    setChargeResult(undefined);
    try {
      const res = await fetch(`${API_BASE}/api/recurring-payments/process`, { method: 'POST', headers: { 'Content-Type': 'application/json' } });
      const result = await res.json();
      const d = result.data;
      setChargeResult({ ok: !!result.success, text: `${result.message || ''}${d ? ` — სულ ${d.total}, წარმატებული ${d.success}, წარუმატებელი ${d.failed}` : ''}` });
      if (result.success) await load();
    } catch (e) {
      setChargeResult({ ok: false, text: e instanceof Error ? e.message : 'შეცდომა' });
    } finally {
      setCharging(false);
    }
  };

  const named = rows.map((r) => ({ ...r, person: people[r.userId] }));
  const term = query.trim().toLowerCase();
  const visible = named.filter((r) => !term || `${r.person?.name} ${r.person?.phone?.replace(/\s/g, '')} ${r.person?.phone} ${r.userId} ${r.planName} ${r.orderId || ''}`.toLowerCase().includes(term));
  const open = named.find((r) => r._id === openId);

  const active = rows.filter((r) => r.status === 'active');
  const soon = active.filter((r) => r.nextBillingDate && daysUntil(r.nextBillingDate) >= 0 && daysUntil(r.nextBillingDate) <= 7);
  const problems = rows.filter((r) => r.group === 'problem').length;

  return (
    <div className="space-y-5">
      <PageHeader title="გამოწერები" description="ვინ იხდის, რამდენს და როდის ჩამოეჭრება შემდეგ">
        <Button onClick={() => downloadCsv(named)} disabled={!rows.length}>CSV</Button>
        <Button onClick={load} disabled={loading}>განახლება</Button>
        <Button variant="primary" onClick={charge} disabled={charging}>{charging ? 'მუშავდება…' : 'გადახდების ჩამოჭრა'}</Button>
      </PageHeader>

      {error && <Alert>{error}</Alert>}
      {warning && <Alert>{warning}</Alert>}
      {chargeResult && <Alert tone={chargeResult.ok ? 'green' : 'red'}>{chargeResult.text}</Alert>}

      <Stats
        items={[
          { label: 'აქტიური გამომწერი', value: active.length, note: `სულ გაფორმებული ${rows.length}` },
          { label: 'თვიური შემოსავალი', value: gel(active.reduce((s, r) => s + monthly(r), 0)), note: 'აქტიური გამოწერებიდან' },
          { label: '7 დღეში ჩამოიჭრება', value: gel(soon.reduce((s, r) => s + (Number(r.planPrice) || 0), 0)), note: `${soon.length} გადახდა` },
          { label: 'სულ შემოსული', value: gel(rows.reduce((s, r) => s + (r.totalPaid || 0), 0)), note: problems ? `${problems} საჭიროებს ყურადღებას` : 'პრობლემა არ არის' },
        ]}
      />

      <input className={`${input} w-full sm:w-96`} placeholder="ძებნა: სახელი, ნომერი, პაკეტი" value={query} onChange={(e) => setQuery(e.target.value)} />

      {loading && !rows.length && <p className="text-sm text-gray-500">იტვირთება…</p>}
      {!loading && !error && !visible.length && <p className="py-8 text-center text-sm text-gray-500">გამოწერები არ მოიძებნა</p>}

      {groups.map(({ key, title }) => {
        const items = visible
          .filter((r) => r.group === key)
          .sort((a, b) => String(a.nextBillingDate || '9').localeCompare(String(b.nextBillingDate || '9')));
        if (!items.length) return null;
        const hidden = key === 'ended' && !showEnded && !term;
        return (
          <section key={key} className="space-y-2">
            <div className="flex items-center gap-3">
              <h2 className="text-base font-medium">{title}</h2>
              <Badge tone={key === 'problem' ? 'red' : key === 'active' ? 'green' : 'gray'}>{items.length}</Badge>
              {key === 'ended' && !term && <Button small onClick={() => setShowEnded(!showEnded)}>{showEnded ? 'დამალვა' : 'ჩვენება'}</Button>}
            </div>
            {!hidden && (
              <ul className={`${panel} divide-y divide-gray-100 overflow-hidden dark:divide-gray-800`}>
                {items.map((r) => (
                  <li key={r._id}>
                    <button type="button" onClick={() => setOpenId(r._id)} className="flex w-full items-center gap-4 px-4 py-3 text-left hover:bg-gray-50 dark:hover:bg-white/5">
                      <span className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-gradient-to-br from-[#d6d0fb] to-[#ffdcc6] text-[#101115]" aria-hidden="true">
                        {(r.person?.name || r.person?.phone || '?').charAt(0)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">{r.person?.name || r.person?.phone || <span className="raw">{r.userId}</span>}</span>
                        <span className={`block text-sm ${key === 'problem' ? 'text-error-600' : 'text-gray-500'}`}>{whatNext(r)}</span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block font-medium tabular-nums">{gel(r.planPrice, r.currency)} {per(r.period)}</span>
                        <span className="block text-sm text-gray-500">{r.planName}, გადაიხადა {gel(r.totalPaid, r.currency)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}

      {open && <Details key={open._id} row={open} onClose={() => setOpenId('')} onDeleted={() => { setOpenId(''); load(); }} />}
    </div>
  );
}

function Details({ row, onClose, onDeleted }: { row: Row; onClose: () => void; onDeleted: () => void }) {
  const [history, setHistory] = useState<Payment[]>();
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    loadHistory(row).then(setHistory, () => setError('გადახდების ისტორია ვერ ჩაიტვირთა'));
    // The drawer is keyed by subscription, so this runs once per person.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const remove = async (s: Subscription) => {
    if (!confirm(`ნამდვილად გსურთ ამ საბსქრიფშენის წაშლა?\n\n${row.person?.name || s.userId}\nპლანი: ${s.planName}\n\nმომხმარებელი აპში Free გახდება.`)) return;
    setDeleting(true);
    setError('');
    try {
      const res = await fetch(`${API_BASE}/subscriptions/delete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subscriptionId: s._id, userId: s.userId }),
      });
      const result = await res.json();
      if (!result.success) throw new Error(result.message || result.error);
      onDeleted();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'წაშლა ვერ მოხერხდა');
      setDeleting(false);
    }
  };

  const facts: [string, React.ReactNode][] = [
    ['პაკეტი', `${row.planName}, ${gel(row.planPrice, row.currency)} ${per(row.period)}`],
    ['მდგომარეობა', whatNext(row)],
    ['დაიწყო', formatDate(row.startDate || row.createdAt)],
    ['გადაიხადა', `${gel(row.totalPaid, row.currency)}, ${row.billingCycles || 0}-ჯერ`],
  ];

  return (
    <Drawer title={row.person?.name || row.person?.phone || 'გამომწერი'} onClose={onClose}>
      <div className="space-y-5 text-sm">
        {error && <Alert>{error}</Alert>}
        {row.person?.phone && <a href={phoneHref(row.person.phone.replace(/\s/g, ''))} className="text-lg font-semibold tabular-nums text-brand-500">{row.person.phone}</a>}
        <dl className="space-y-3">
          {facts.map(([label, value]) => (
            <div key={label}><dt className="text-gray-500">{label}</dt><dd>{value}</dd></div>
          ))}
        </dl>
        <Link href={`/users?q=${encodeURIComponent(row.userId)}`} className="raw block text-brand-500 hover:underline">{row.userId}</Link>

        <div>
          <h3 className="mb-2 font-medium">გადახდების ისტორია</h3>
          {!history ? <p className="text-gray-500">{error ? '—' : 'იტვირთება…'}</p> : !history.length ? <p className="text-gray-500">გადახდა არ მოიძებნა</p> : (
            <ul className={`${panel} divide-y divide-gray-100 dark:divide-gray-800`}>
              {history.map((p) => (
                <li key={p._id} className="px-4 py-3">
                  <div className="flex items-center justify-between gap-3">
                    <span>{formatDate(p.paymentDate || p.createdAt)}</span>
                    <span className="font-medium tabular-nums">{gel(p.amount, p.currency)}</span>
                    <Badge tone={paid(p) ? 'green' : p.status === 'rejected' ? 'red' : 'orange'}>{paid(p) ? 'ჩამოიჭრა' : p.status === 'rejected' ? 'უარყოფილი' : p.status}</Badge>
                  </div>
                  {p.status === 'rejected' && <p className="mt-1 text-error-600">{rejectReason(p)}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>

        <Button variant="danger" disabled={deleting} onClick={() => remove(row)}>{deleting ? 'იშლება…' : 'გამოწერის წაშლა'}</Button>
      </div>
    </Drawer>
  );
}
