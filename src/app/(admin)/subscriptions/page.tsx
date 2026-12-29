'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Alert, Badge, Button, Drawer, PageHeader, Stats, Tabs, formatDate, input, panel } from '@/components/panel/ui';
import { phoneHref } from '@/components/leads/sources';
import { API_BASE } from '@/lib/api';
import {
  buildRows, daysUntil, downloadCsv, loadHistory, loadPeople, loadSubscriptions, monthly, paid, rejectReason,
  type Payment, type Person, type Row, type Subscription,
} from '@/components/subscriptions/data';
import Forecast from '@/components/subscriptions/Forecast';
import { INSURANCE_MONTHLY } from '@/components/subscriptions/forecast';
import LostSubscribers from '@/components/subscriptions/LostSubscribers';
import RiskDrawer from '@/components/subscriptions/RiskDrawer';
import { findRisks, loadChargeHistory, type ChargeHistory } from '@/components/subscriptions/risk';
import { NO_FILTERS, applyFilters, duplicateUsers, tariffOf, type Filters } from '@/components/subscriptions/filters';

const MONTHS = ['იანვარს', 'თებერვალს', 'მარტს', 'აპრილს', 'მაისს', 'ივნისს', 'ივლისს', 'აგვისტოს', 'სექტემბერს', 'ოქტომბერს', 'ნოემბერს', 'დეკემბერს'];
const FROM = ['იანვრიდან', 'თებერვლიდან', 'მარტიდან', 'აპრილიდან', 'მაისიდან', 'ივნისიდან', 'ივლისიდან', 'აგვისტოდან', 'სექტემბრიდან', 'ოქტომბრიდან', 'ნოემბრიდან', 'დეკემბრიდან'];
const gel = (v: number, currency = 'GEL') => `${(Number(v) || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} ${currency === 'GEL' ? '₾' : currency}`;
const per = (period: string) => (/year|annual/i.test(period) ? 'წელიწადში' : /week/i.test(period) ? 'კვირაში' : /month/i.test(period) ? 'თვეში' : period);
const onDay = (date: string) => {
  const d = new Date(new Date(date).getTime() + 4 * 3_600_000);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
};
const sinceDay = (date: string) => {
  const d = new Date(new Date(date).getTime() + 4 * 3_600_000);
  return `${d.getUTCDate()} ${FROM[d.getUTCMonth()]}`;
};
const statusName: Record<string, string> = { cancelled: 'გაუქმებული', expired: 'ვადაგასული', pending: 'მოლოდინში' };

/** BOG answers in English; unknown reasons are shown as they are. */
const reasonName = (reason: string) =>
  /insufficient funds/i.test(reason) ? 'ანგარიშზე თანხა არ არის' : /limited/i.test(reason) ? 'ბარათი შეზღუდულია' : /expired/i.test(reason) ? 'ბარათს ვადა გაუვიდა' : reason;

/** The one thing worth knowing about a subscription, as a sentence. */
function whatNext(r: Row) {
  if (r.kind !== 'paid') {
    const from = r.kind === 'euroins' ? 'EUROINS-ის საჩუქარი' : 'ნაჩუქარი';
    return r.group === 'ended' ? `${from}, ${statusName[r.status] || r.status}` : `${from}, ${sinceDay(r.startDate || r.createdAt)}, ${r.kind === 'euroins' ? `დაზღვევა გვიხდის ${INSURANCE_MONTHLY} ₾ თვეში` : 'თანხა არ ეჭრება'}`;
  }
  if (r.rejected.length) return `ვერ ჩამოეჭრა ${onDay(r.rejected[0].paymentDate)}: ${rejectReason(r.rejected[0])}`;
  if (r.group === 'ended') return statusName[r.status] || r.status;
  if (!r.nextBillingDate) return 'შემდეგი ჩამოჭრა დაგეგმილი არ არის';
  const days = daysUntil(r.nextBillingDate);
  if (days < 0) return `ჩამოჭრა უნდა მომხდარიყო ${onDay(r.nextBillingDate)} (${-days} დღის წინ)`;
  return `შემდეგი ჩამოჭრა ${days === 0 ? 'დღეს' : days === 1 ? 'ხვალ' : `${onDay(r.nextBillingDate)} (${days} დღეში)`}`;
}

type Tab = 'all' | 'paid' | 'problem' | 'euroins' | 'gift' | 'ended';

/** Every tab except "ended" lists only subscriptions that are running. */
const tabs: { key: Tab; label: string; has: (r: Row) => boolean }[] = [
  { key: 'all', label: 'ყველა', has: (r) => r.group !== 'ended' },
  { key: 'paid', label: 'ფასიანი', has: (r) => r.kind === 'paid' && r.group !== 'ended' },
  { key: 'problem', label: 'ვერ ეჭრება', has: (r) => r.group === 'problem' },
  { key: 'euroins', label: 'EUROINS', has: (r) => r.kind === 'euroins' && r.group !== 'ended' },
  { key: 'gift', label: 'ნაჩუქარი', has: (r) => r.kind === 'gift' && r.group !== 'ended' },
  { key: 'ended', label: 'დასრულებული', has: (r) => r.group === 'ended' },
];

export default function SubscriptionsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [people, setPeople] = useState<Record<string, Person>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [warning, setWarning] = useState('');
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [history, setHistory] = useState<ChargeHistory[]>();
  const [historyFailed, setHistoryFailed] = useState(false);
  const [showRisks, setShowRisks] = useState(false);
  const [openId, setOpenId] = useState('');
  const [tab, setTab] = useState<Tab>('all');
  const [view, setView] = useState<'current' | 'lost'>('current');
  const [charging, setCharging] = useState(false);
  const [chargeResult, setChargeResult] = useState<{ ok: boolean; text: string }>();

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setWarning('');
    setHistoryFailed(false);
    loadChargeHistory().then(setHistory, () => setHistoryFailed(true));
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
  const current = tabs.find((t) => t.key === tab)!;
  const searched = named
    .filter((r) => current.has(r))
    .filter((r) => !term || `${r.person?.name} ${r.person?.phone?.replace(/\s/g, '')} ${r.person?.phone} ${r.userId} ${r.planName} ${r.orderId || ''}`.toLowerCase().includes(term));
  const twice = duplicateUsers(rows);
  const matches = applyFilters(searched, filters, twice);
  const set = (patch: Partial<Filters>) => setFilters((f) => ({ ...f, ...patch }));
  const filtered = !!(filters.added || filters.next || filters.reason || filters.tariff || filters.failures || filters.duplicates);
  const unique = (values: string[]) => Array.from(new Set(values)).sort();
  const reasons = unique(rows.flatMap((r) => (r.rejected[0] ? [rejectReason(r.rejected[0])] : [])));
  const tariffs = unique(rows.map(tariffOf));
  const open = named.find((r) => r._id === openId);

  const count = (key: Tab) => rows.filter(tabs.find((t) => t.key === key)!.has).length;
  const active = rows.filter((r) => r.status === 'active');
  const paying = active.filter((r) => r.kind === 'paid');
  const failing = rows.filter((r) => r.group === 'problem');
  const soon = paying.filter((r) => r.nextBillingDate && daysUntil(r.nextBillingDate) >= 0 && daysUntil(r.nextBillingDate) <= 7);
  const insurance = count('euroins') * INSURANCE_MONTHLY;
  const risks = findRisks(rows, history);
  const riskyIds = new Set(risks.map((r) => r.row._id));
  const reliable = paying.filter((r) => !riskyIds.has(r._id));
  const riskAmount = risks.reduce((s, r) => s + monthly(r.row), 0);
  const cards = reliable.reduce((s, r) => s + monthly(r), 0);
  const price = (list: Row[]) => list.reduce((s, r) => s + (Number(r.planPrice) || 0), 0);
  const fresh = (days: number) => active.filter((r) => daysUntil(r.createdAt) > -days).length;
  const users = new Set(active.map((r) => r.userId)).size;

  return (
    <div className="space-y-5">
      <PageHeader title="გამოწერები" description="ვინ იხდის, ვის აქვს საჩუქრად და ვის ვერ ეჭრება">
        {view === 'current' && (
          <>
            <Button onClick={() => downloadCsv(matches)} disabled={!matches.length}>CSV ({matches.length})</Button>
            <Button onClick={load} disabled={loading}>განახლება</Button>
            <Button variant="primary" onClick={charge} disabled={charging}>{charging ? 'მუშავდება…' : 'გადახდების ჩამოჭრა'}</Button>
          </>
        )}
      </PageHeader>

      <Tabs value={view} onChange={setView} items={[{ key: 'current', label: 'გამოწერები' }, { key: 'lost', label: 'წასული გამომწერები' }]} />
      {view === 'lost' && <LostSubscribers />}

      {/* Hidden, not removed, so the page keeps its state on a tab switch. */}
      <div className="space-y-5" hidden={view !== 'current'}>

      {error && <Alert>{error}</Alert>}
      {warning && <Alert>{warning}</Alert>}
      {historyFailed && <Alert>ჩამოჭრების ისტორია ვერ ჩაიტვირთა, ამიტომ რისკში მხოლოდ ისინი არიან, ვისაც ახლა ვერ ეჭრება.</Alert>}
      {chargeResult && <Alert tone={chargeResult.ok ? 'green' : 'red'}>{chargeResult.text}</Alert>}

      <Stats
        items={[
          { label: 'სულ საბსქრიფშენი', value: active.length, note: `აქტიური, ბოლო 30 დღეში +${fresh(30)}` },
          { label: 'მომხმარებელი', value: users, note: 'ვისაც აქტიური გამოწერა აქვს' },
          { label: 'ფასიანი აქტიური', value: paying.length, note: 'თანხას იხდის' },
          { label: 'ვერ ეჭრება', value: <span className={failing.length ? 'text-error-600' : ''}>{failing.length}</span>, note: `${gel(price(failing))} ჩამოუჭრელი` },
          { label: 'EUROINS', value: count('euroins'), note: `დაზღვევა იხდის ${gel(insurance)} თვეში` },
          { label: 'ნაჩუქარი', value: count('gift'), note: 'ჩვენგან, აქტიური' },
          { label: 'გაუქმებული', value: rows.filter((r) => r.status === 'cancelled').length, note: `სულში არ ითვლება, ვადაგასული ${rows.filter((r) => r.status === 'expired').length}` },
          { label: 'ახალი 7 დღეში', value: fresh(7), note: `დღეს ${fresh(1)}` },
          { label: 'თვიური, რისკიანების გარეშე', value: gel(cards + insurance), note: `ბარათებიდან ${gel(cards)}, დაზღვევისგან ${gel(insurance)}` },
          { label: '7 დღეში ჩამოიჭრება', value: gel(price(soon)), note: `${soon.length} გადახდა` },
          { label: 'სულ შემოსული', value: gel(rows.reduce((s, r) => s + (r.totalPaid || 0), 0)), note: 'ყველა გამოწერიდან' },
          { label: 'თვიური, რისკიანებიანად', value: gel(cards + riskAmount + insurance), note: `მთლიანი თანხა, აქედან რისკიანი ${gel(riskAmount)}` },
        ]}
      />

      {rows.length > 0 && <Forecast rows={rows} risks={risks} onOpenRisks={() => setShowRisks(true)} />}

      <Tabs value={tab} onChange={setTab} items={tabs.map((t) => ({ key: t.key, label: `${t.label} ${count(t.key)}` }))} />
      <div className="flex flex-wrap items-center gap-2">
        <input className={`${input} w-full sm:w-96`} placeholder="ძებნა: სახელი, ნომერი, პაკეტი" value={query} onChange={(e) => setQuery(e.target.value)} />
        <select className={input} aria-label="დამატების თარიღი" value={filters.added} onChange={(e) => set({ added: e.target.value as Filters['added'] })}>
          <option value="">დამატებული: ნებისმიერ დროს</option>
          <option value="today">დამატებული დღეს</option>
          <option value="7">ბოლო 7 დღეში</option>
          <option value="30">ბოლო 30 დღეში</option>
          <option value="range">შუალედი…</option>
        </select>
        {filters.added === 'range' && (
          <>
            <input type="date" className={input} aria-label="თარიღიდან" value={filters.from} onChange={(e) => set({ from: e.target.value })} />
            <input type="date" className={input} aria-label="თარიღამდე" value={filters.to} onChange={(e) => set({ to: e.target.value })} />
          </>
        )}
        <select className={input} aria-label="შემდეგი ჩამოჭრა" value={filters.next} onChange={(e) => set({ next: e.target.value as Filters['next'] })}>
          <option value="">შემდეგი ჩამოჭრა: ყველა</option>
          <option value="today">ჩამოჭრა დღეს</option>
          <option value="tomorrow">ჩამოჭრა ხვალ</option>
          <option value="week">ჩამოჭრა 7 დღეში</option>
          <option value="overdue">ვადაგადაცილებული</option>
        </select>
        <select className={input} aria-label="ვერ ჩამოჭრის მიზეზი" value={filters.reason} onChange={(e) => set({ reason: e.target.value })}>
          <option value="">ჩამოჭრის შეცდომა: ყველა</option>
          {reasons.map((v) => <option key={v} value={v}>{reasonName(v)}</option>)}
        </select>
        <select className={input} aria-label="რამდენჯერ ვერ ჩამოეჭრა" value={filters.failures} onChange={(e) => set({ failures: e.target.value as Filters['failures'] })}>
          <option value="">ცდები: ყველა</option>
          <option value="1">ვერ ჩამოეჭრა 1-ხელ</option>
          <option value="2-3">ვერ ჩამოეჭრა 2–3-ჯერ</option>
          <option value="4+">ვერ ჩამოეჭრა 4+ ჯერ</option>
        </select>
        <select className={input} aria-label="ტარიფი" value={filters.tariff} onChange={(e) => set({ tariff: e.target.value })}>
          <option value="">ტარიფი: ყველა</option>
          {tariffs.map((v) => <option key={v} value={v}>{v}</option>)}
        </select>
        <select className={input} aria-label="დალაგება" value={filters.sort} onChange={(e) => set({ sort: e.target.value as Filters['sort'] })}>
          <option value="added">ახლები ზემოთ</option>
          <option value="next">უახლოესი ჩამოჭრა ზემოთ</option>
          <option value="total">მეტი გადახდილი ზემოთ</option>
        </select>
        <label className="flex min-h-10 items-center gap-2 text-sm dark:text-white">
          <input type="checkbox" checked={filters.duplicates} onChange={(e) => set({ duplicates: e.target.checked })} />
          ორმაგი გამოწერა ({twice.size})
        </label>
        {(filtered || query) && <Button onClick={() => { setFilters((f) => ({ ...NO_FILTERS, sort: f.sort })); setQuery(''); }}>გასუფთავება</Button>}
      </div>
      {(filtered || term) && (
        <p className="text-sm text-gray-500">ნაპოვნია {matches.length} · ტარიფების ჯამი {gel(matches.reduce((s, r) => s + (Number(r.planPrice) || 0), 0))}</p>
      )}

      {loading && !rows.length && <p className="text-sm text-gray-500">იტვირთება…</p>}
      {!loading && !error && !matches.length && <p className="py-8 text-center text-sm text-gray-500">გამოწერები არ მოიძებნა</p>}

      {matches.length > 0 && (
        <ul className={`${panel} divide-y divide-gray-100 overflow-hidden dark:divide-gray-800`}>
          {matches.map((r) => (
            <li key={r._id}>
              <button type="button" onClick={() => setOpenId(r._id)} className="flex w-full items-center gap-4 px-4 py-3 text-left hover:bg-gray-50 dark:hover:bg-white/5">
                <span className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-gradient-to-br from-[#d6d0fb] to-[#ffdcc6] text-[#101115]" aria-hidden="true">
                  {(r.person?.name || r.person?.phone || '?').charAt(0)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{r.person?.name || r.person?.phone || <span className="raw">{r.userId}</span>}</span>
                  <span className={`block text-sm ${r.group === 'problem' ? 'text-error-600' : 'text-gray-500'}`}>{whatNext(r)}</span>
                </span>
                <Badge tone={r.group === 'problem' ? 'red' : r.group === 'ended' ? 'gray' : r.kind === 'paid' ? 'green' : 'orange'}>
                  {r.group === 'problem' ? 'ვერ ეჭრება' : r.group === 'ended' ? statusName[r.status] || r.status : { paid: 'ფასიანი', euroins: 'EUROINS', gift: 'ნაჩუქარი' }[r.kind]}
                </Badge>
                <span className="w-44 shrink-0 text-right">
                  <span className="block font-medium tabular-nums">{r.kind === 'paid' ? `${gel(r.planPrice, r.currency)} ${per(r.period)}` : r.kind === 'euroins' && r.group !== 'ended' ? `${INSURANCE_MONTHLY} ₾ თვეში` : 'უფასო'}</span>
                  <span className="block truncate text-sm text-gray-500">{r.planName}{r.totalPaid ? `, ${gel(r.totalPaid, r.currency)}` : ''}</span>
                  <span className="block text-xs tabular-nums text-gray-400">{formatDate(r.createdAt || r.startDate)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      </div>

      {showRisks && <RiskDrawer risks={risks} people={people} onClose={() => setShowRisks(false)} onOpen={(id) => { setShowRisks(false); setOpenId(id); }} />}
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
    if (!confirm(`ნამდვილად გსურთ ამ გამოწერის გაუქმება?\n\n${row.person?.name || s.userId}\nპლანი: ${s.planName}\n\nმომხმარებელი აპში Free გახდება და თანხა აღარ ჩამოეჭრება. ჩანაწერი ისტორიაში დარჩება.`)) return;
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
      setError(e instanceof Error && e.message ? e.message : 'გაუქმება ვერ მოხერხდა');
      setDeleting(false);
    }
  };

  const facts: [string, React.ReactNode][] = [
    ['პაკეტი', row.kind === 'paid' ? `${row.planName}, ${gel(row.planPrice, row.currency)} ${per(row.period)}` : `${row.planName}, მომხმარებლისთვის უფასო`],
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

        {row.status === 'active' && <Button variant="danger" disabled={deleting} onClick={() => remove(row)}>{deleting ? 'უქმდება…' : 'გამოწერის გაუქმება'}</Button>}
      </div>
    </Drawer>
  );
}
