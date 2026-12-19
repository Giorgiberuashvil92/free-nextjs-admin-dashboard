'use client';

import React, { useEffect, useState } from 'react';
import { Alert, Button, Drawer, PageHeader, Stats, Table, Tabs, input, panel } from '@/components/panel/ui';
import { phoneHref } from '@/components/leads/sources';
import { API_BASE } from '@/lib/api';

type Count = { name: string; clicks: number; users: number };
type Item = { id: string; name: string; type: string; views: number; viewers: number; contacts: number };
type Report = {
  funnel: { opened: number; clickedCategory: number; viewedItem: number; contacted: number };
  categories: Count[];
  items: Item[];
  contactButtons: Count[];
  searchedCars: Count[];
};
type Person = { userId: string; name: string; phone: string; times: number; contacted: boolean; lastAt: number };
type Step = { eventType: string; eventName: string; screen?: string; params?: { item_name?: string }; timestamp: number };
type Activity = { name?: string; phone?: string; steps: Step[] };

type Wanted = { label: string; query: string };
type Tab = 'categories' | 'items' | 'contacts' | 'cars';

const TYPES: Record<string, string> = { part: 'ნაწილი', store: 'მაღაზია', carwash: 'სამრეცხაო', dismantler: 'დაშლილები', mechanic: 'ხელოსანი', service: 'სერვისი' };
const time = (ts: number) => new Intl.DateTimeFormat('ka-GE', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(ts));
const percent = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : '—');

async function read<T>(path: string): Promise<T> {
  const res = await fetch(`/api/admin/marketplace${path}`, { cache: 'no-store' });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || json.error || `HTTP ${res.status}`);
  return json as T;
}

function downloadCsv(label: string, people: Person[]) {
  const cell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [['სახელი', 'ტელეფონი', 'რამდენჯერ', 'ბოლოს', 'დაუკავშირდა'], ...people.map((p) => [p.name, p.phone, p.times, time(p.lastAt), p.contacted ? 'კი' : ''])];
  const url = URL.createObjectURL(new Blob([`\uFEFF${lines.map((l) => l.map(cell).join(';')).join('\r\n')}`], { type: 'text/csv;charset=utf-8;' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${label}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Who is interested, one person's steps, and a push to all of them. */
function People({ wanted, days, onClose }: { wanted: Wanted; days: number; onClose: () => void }) {
  const [people, setPeople] = useState<Person[]>();
  const [activity, setActivity] = useState<Activity>();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let stale = false;
    read<Person[]>(`/people?days=${days}&${wanted.query}`).then(
      (rows) => !stale && setPeople(rows),
      () => !stale && setError('სია ვერ ჩაიტვირთა'),
    );
    return () => {
      stale = true;
    };
  }, [wanted.query, days]);

  const openPerson = (userId: string) => {
    setError('');
    read<Activity>(`/user/${encodeURIComponent(userId)}?days=${days}`).then(setActivity, () => setError('ნაბიჯები ვერ ჩაიტვირთა'));
  };

  const push = async () => {
    if (!people?.length || !title.trim() || !body.trim()) return;
    if (!confirm(`გაიგზავნოს პუში ${people.length} იუზერთან?\n\n${title}\n${body}`)) return;
    setSending(true);
    setNote('');
    setError('');
    try {
      const res = await fetch(`${API_BASE}/notifications/broadcast`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: title.trim(), body: body.trim(), data: { type: 'general', screen: 'Notifications' }, userIds: people.map((p) => p.userId) }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.message || `HTTP ${res.status}`);
      setNote(json.message || 'გაიგზავნა');
      setTitle('');
      setBody('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'გაგზავნა ვერ მოხერხდა');
    } finally {
      setSending(false);
    }
  };

  return (
    <Drawer title={activity ? activity.name || activity.phone || 'იუზერი' : wanted.label} onClose={onClose}>
      {error && <Alert>{error}</Alert>}
      {activity ? (
        <div className="space-y-3 text-sm">
          <Button small onClick={() => setActivity(undefined)}>← სიაში დაბრუნება</Button>
          {activity.phone && <a className="block text-brand-500" href={phoneHref(activity.phone)}>{activity.phone}</a>}
          <ul className="space-y-2">
            {activity.steps.map((s, i) => (
              <li key={i} className="border-b border-gray-100 pb-2 dark:border-gray-800">
                <p>{s.params?.item_name ? `${s.eventName} · ${s.params.item_name}` : s.eventName}</p>
                <p className="text-xs text-gray-400">{time(s.timestamp)} · {s.screen}</p>
              </li>
            ))}
          </ul>
        </div>
      ) : !people ? (
        !error && <p className="text-sm text-gray-500">იტვირთება…</p>
      ) : (
        <div className="space-y-4 text-sm">
          <div className="flex items-center justify-between gap-2">
            <p>{people.length} იუზერი</p>
            <Button small onClick={() => downloadCsv(wanted.label, people)} disabled={!people.length}>CSV</Button>
          </div>
          <section className={`${panel} space-y-2 p-3`}>
            <p className="font-medium">გაუგზავნე პუში ამათ</p>
            <input className={`${input} w-full`} maxLength={65} placeholder="სათაური" value={title} onChange={(e) => setTitle(e.target.value)} />
            <textarea className={`${input} w-full`} rows={2} maxLength={240} placeholder="ტექსტი" value={body} onChange={(e) => setBody(e.target.value)} />
            <Button variant="primary" onClick={push} disabled={sending || !title.trim() || !body.trim() || !people.length}>
              {sending ? 'იგზავნება…' : 'გაგზავნა'}
            </Button>
            {note && <p className="text-success-600">{note}</p>}
          </section>
          <ul className="space-y-1">
            {people.map((p) => (
              <li key={p.userId}>
                <button type="button" onClick={() => openPerson(p.userId)} className="w-full rounded-[10px] px-2 py-2 text-left hover:bg-gray-50 dark:hover:bg-white/5">
                  <span className="block font-medium">{p.name || p.phone || p.userId}</span>
                  <span className="block text-gray-500">
                    {p.phone} · {p.times}-ჯერ · {time(p.lastAt)}
                    {p.contacted && ' · დაუკავშირდა'}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Drawer>
  );
}

export default function MarketplaceAnalyticsPage() {
  const [days, setDays] = useState(30);
  const [loaded, setLoaded] = useState<{ days: number; report: Report }>();
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('categories');
  const [type, setType] = useState('');
  const [wanted, setWanted] = useState<Wanted>();

  useEffect(() => {
    let stale = false;
    read<Report>(`?days=${days}`).then(
      (report) => {
        if (stale) return;
        setLoaded({ days, report });
        setError('');
      },
      () => !stale && setError('ანალიტიკა ვერ ჩაიტვირთა'),
    );
    return () => {
      stale = true;
    };
  }, [days]);

  const report = loaded?.days === days ? loaded.report : undefined;
  const funnel = report?.funnel;
  const items = (report?.items || []).filter((i) => !type || i.type === type);
  const max = Math.max(1, ...(report?.categories || []).map((c) => c.users));
  const types = Array.from(new Set((report?.items || []).map((i) => i.type).filter(Boolean)));

  return (
    <div className="space-y-5">
      <PageHeader title="კატეგორიების ანალიტიკა" description="აპის „კატეგორიები“ ტაბი: სად შედიან, რას ნახულობენ, რას აჭერენ">
        <select className={input} aria-label="პერიოდი" value={days} onChange={(e) => setDays(Number(e.target.value))}>
          <option value={1}>ბოლო 24 საათი</option>
          <option value={7}>ბოლო 7 დღე</option>
          <option value={30}>ბოლო 30 დღე</option>
          <option value={90}>ბოლო 90 დღე</option>
        </select>
      </PageHeader>

      {error && <Alert>{error}</Alert>}
      {!report && !error && <p className="text-sm text-gray-500">იტვირთება…</p>}

      {report && funnel && (
        <>
          <Stats
            items={[
              { label: 'ტაბი გახსნა', value: funnel.opened, note: 'იუზერი' },
              { label: 'კატეგორიას დააჭირა', value: funnel.clickedCategory, note: `${percent(funnel.clickedCategory, funnel.opened)} გახსნილებიდან` },
              { label: 'განცხადება ნახა', value: funnel.viewedItem, note: `${percent(funnel.viewedItem, funnel.clickedCategory)} წინა საფეხურიდან` },
              { label: 'დაუკავშირდა', value: funnel.contacted, note: `${percent(funnel.contacted, funnel.viewedItem)} წინა საფეხურიდან` },
            ]}
          />

          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { key: 'categories', label: 'კატეგორიები' },
              { key: 'items', label: 'განცხადებები' },
              { key: 'contacts', label: 'რას აჭერენ' },
              { key: 'cars', label: 'რომელ მანქანაზე ეძებენ' },
            ]}
          />

          {tab === 'categories' && (
            <ul className={`${panel} divide-y divide-gray-100 dark:divide-gray-800`}>
              {!report.categories.length && <li className="py-8 text-center text-sm text-gray-500">ამ პერიოდში დაჭერა არ არის</li>}
              {report.categories.map((c) => (
                <li key={c.name}>
                  <button type="button" onClick={() => setWanted({ label: c.name, query: `category=${encodeURIComponent(c.name)}` })} className="w-full px-4 py-3 text-left hover:bg-gray-50 dark:hover:bg-white/5">
                    <span className="flex justify-between gap-3 text-sm dark:text-gray-200">
                      <span className="font-medium">{c.name}</span>
                      <span className="tabular-nums text-gray-500">{c.users} იუზერი · {c.clicks} დაჭერა</span>
                    </span>
                    <span className="mt-2 block h-2 rounded bg-gray-100 dark:bg-white/10">
                      <span className="block h-2 rounded bg-brand-500" style={{ width: `${(c.users / max) * 100}%` }} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {tab === 'items' && (
            <div className="space-y-3">
              <select className={input} aria-label="ტიპი" value={type} onChange={(e) => setType(e.target.value)}>
                <option value="">ყველა ტიპი</option>
                {types.map((t) => <option key={t} value={t}>{TYPES[t] || t}</option>)}
              </select>
              <Table head={['განცხადება', 'ტიპი', 'ნახვა', 'იუზერი', 'ღილაკზე დაჭერა', '']} empty={items.length ? undefined : 'განცხადება არ არის'}>
                {items.map((i) => (
                  <tr key={i.id}>
                    <td className="font-medium">{i.name}</td>
                    <td>{TYPES[i.type] || i.type}</td>
                    <td className="tabular-nums">{i.views}</td>
                    <td className="tabular-nums">{i.viewers}</td>
                    <td className="tabular-nums">{i.contacts}</td>
                    <td><Button small onClick={() => setWanted({ label: i.name, query: `itemId=${encodeURIComponent(i.id)}` })}>ვინ ნახა</Button></td>
                  </tr>
                ))}
              </Table>
            </div>
          )}

          {tab === 'contacts' && (
            <Table head={['ღილაკი', 'დაჭერა', 'იუზერი']} empty={report.contactButtons.length ? undefined : 'დაჭერა არ არის'}>
              {report.contactButtons.map((c) => (
                <tr key={c.name}><td>{c.name}</td><td className="tabular-nums">{c.clicks}</td><td className="tabular-nums">{c.users}</td></tr>
              ))}
            </Table>
          )}

          {tab === 'cars' && (
            <Table head={['მანქანა', 'ძებნა', 'იუზერი']} empty={report.searchedCars.length ? undefined : 'ფილტრი არ გამოუყენებიათ'}>
              {report.searchedCars.map((c) => (
                <tr key={c.name}><td>{c.name}</td><td className="tabular-nums">{c.clicks}</td><td className="tabular-nums">{c.users}</td></tr>
              ))}
            </Table>
          )}
        </>
      )}

      {wanted && <People key={wanted.query} wanted={wanted} days={days} onClose={() => setWanted(undefined)} />}
    </div>
  );
}
