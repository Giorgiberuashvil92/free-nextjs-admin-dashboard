'use client';

import React, { useEffect, useState } from 'react';
import { Alert, Button, input, panel } from '@/components/panel/ui';
import { API_BASE, apiGetJson } from '@/lib/api';

type Category = { key: string; label: string; users: number };
type Audience = { total: number; reachable: number; userIds: string[]; byPlatform?: { android: number; ios: number } };
type Platform = 'all' | 'android' | 'ios';

const PLATFORMS: { value: Platform; label: string }[] = [
  { value: 'all', label: 'ორივე' },
  { value: 'android', label: 'Android' },
  { value: 'ios', label: 'iOS' },
];

/** Screens the app can open from a push. */
const DESTINATIONS = [
  { route: '/notifications', label: 'შეტყობინებები' },
  { route: '/', label: 'მთავარი' },
  { route: '/fuel-stations', label: 'საწვავის ფასები' },
  { route: '/exclusive-fuel-offer', label: 'საწვავის შეთავაზება' },
  { route: '/carfax', label: 'CarFax' },
  { route: '/insurance', label: 'დაზღვევა' },
  { route: '/financing-info', label: 'განვადება' },
  { route: '/(tabs)/garage', label: 'გარაჟი' },
  { route: '/(tabs)/ecommerce', label: 'მართე (მაღაზია)' },
  { route: '/radars', label: 'რადარები' },
  { route: '/(tabs)/community', label: 'საზოგადოება' },
  { route: '/parts-requests', label: 'ნაწილები' },
  { route: '/ai-chat', label: 'AI ჩატი' },
];

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || `HTTP ${res.status}`);
  return json as T;
}

export default function Composer() {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [route, setRoute] = useState('/notifications');
  const [categories, setCategories] = useState<Category[]>([]);
  const [chosen, setChosen] = useState<string[]>([]);
  const [days, setDays] = useState(30);
  const [minVisits, setMinVisits] = useState(1);
  const [plan, setPlan] = useState('any');
  const [inactiveDays, setInactiveDays] = useState(0);
  const [unpaidFine, setUnpaidFine] = useState(false);
  const [platform, setPlatform] = useState<Platform>('all');
  const [preview, setPreview] = useState<{ key: string; audience: Audience }>();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState('');

  useEffect(() => {
    let stale = false;
    apiGetJson<{ data: Category[] }>(`/notifications/audience/categories?days=${days}`).then(
      (res) => !stale && setCategories(res.data || []),
      () => !stale && setError('კატეგორიები ვერ ჩაიტვირთა'),
    );
    return () => {
      stale = true;
    };
  }, [days]);

  const filter = { categories: chosen, days, minVisits, plan, inactiveDays: inactiveDays || undefined, unpaidFine, platform };
  const key = JSON.stringify(filter);
  // A count belongs to the filters it was made with.
  const audience = preview?.key === key ? preview.audience : undefined;

  useEffect(() => {
    let stale = false;
    const timer = setTimeout(() => {
      post<{ data: Audience }>('/notifications/audience/preview', JSON.parse(key)).then(
        (res) => !stale && setPreview({ key, audience: res.data }),
        (e) => !stale && setError(e instanceof Error ? e.message : 'რაოდენობა ვერ დაითვალა'),
      );
    }, 400);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [key]);

  const toggle = (value: string) => setChosen((list) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]));

  const send = async () => {
    if (!audience?.reachable || !title.trim() || !body.trim()) return;
    const where = platform === 'all' ? '' : ` (${platform === 'ios' ? 'iOS' : 'Android'})`;
    if (!confirm(`გაიგზავნოს ${audience.reachable} იუზერთან${where}?\n\n${title}\n${body}`)) return;
    setSending(true);
    setError('');
    setResult('');
    try {
      const res = await post<{ message?: string }>('/notifications/broadcast', {
        title: title.trim(),
        body: body.trim(),
        data: { type: 'general', screen: 'Notifications', route },
        userIds: audience.userIds,
        platform,
      });
      setResult(res.message || 'გაიგზავნა');
      setTitle('');
      setBody('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'გაგზავნა ვერ მოხერხდა');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-4">
        {error && <Alert>{error}</Alert>}
        {result && <Alert tone="green">{result}</Alert>}

        <section className={`${panel} space-y-3 p-4`}>
          <p className="font-medium dark:text-white">ვის გავუგზავნოთ</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="ტელეფონი">
            {PLATFORMS.map((p) => {
              const count = p.value === 'all' ? undefined : audience?.byPlatform?.[p.value];
              return (
                <button
                  key={p.value}
                  type="button"
                  aria-pressed={platform === p.value}
                  onClick={() => setPlatform(p.value)}
                  className={`min-h-10 rounded-[10px] border px-3 text-sm ${platform === p.value ? 'border-brand-500 bg-brand-500 text-white' : 'border-gray-200 dark:border-gray-700 dark:text-gray-200'}`}
                >
                  {p.label}
                  {count != null ? ` · ${count}` : ''}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-2">
            <select className={input} aria-label="პერიოდი" value={days} onChange={(e) => setDays(Number(e.target.value))}>
              <option value={7}>აქტივობა: ბოლო 7 დღე</option>
              <option value={30}>აქტივობა: ბოლო 30 დღე</option>
              <option value={90}>აქტივობა: ბოლო 90 დღე</option>
            </select>
            <select className={input} aria-label="რამდენჯერ" value={minVisits} onChange={(e) => setMinVisits(Number(e.target.value))}>
              <option value={1}>ერთხელ მაინც</option>
              <option value={3}>3-ჯერ და მეტი</option>
              <option value={10}>10-ჯერ და მეტი</option>
            </select>
          </div>
          <p className="text-sm text-gray-500">ინტერესი (რამდენიმეც შეიძლება; ცარიელი = ყველა)</p>
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <button
                key={c.key}
                type="button"
                aria-pressed={chosen.includes(c.key)}
                onClick={() => toggle(c.key)}
                className={`min-h-10 rounded-[10px] border px-3 text-sm ${chosen.includes(c.key) ? 'border-brand-500 bg-brand-500 text-white' : 'border-gray-200 dark:border-gray-700 dark:text-gray-200'}`}
              >
                {c.label} · {c.users}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select className={input} aria-label="ტარიფი" value={plan} onChange={(e) => setPlan(e.target.value)}>
              <option value="any">პრემიუმი და უფასო</option>
              <option value="premium">მხოლოდ პრემიუმი</option>
              <option value="free">მხოლოდ უფასო</option>
            </select>
            <select className={input} aria-label="უმოქმედობა" value={inactiveDays} onChange={(e) => setInactiveDays(Number(e.target.value))}>
              <option value={0}>შემოსვლა: არ აქვს მნიშვნელობა</option>
              <option value={7}>7 დღეა არ შემოსულა</option>
              <option value={30}>30 დღეა არ შემოსულა</option>
            </select>
            <label className="flex min-h-10 items-center gap-2 text-sm dark:text-white">
              <input type="checkbox" checked={unpaidFine} onChange={(e) => setUnpaidFine(e.target.checked)} />
              აქვს გადაუხდელი ჯარიმა
            </label>
          </div>
        </section>

        <section className={`${panel} space-y-3 p-4`}>
          <p className="font-medium dark:text-white">რას ვწერთ</p>
          <input className={`${input} w-full`} maxLength={65} placeholder="სათაური" value={title} onChange={(e) => setTitle(e.target.value)} />
          <textarea className={`${input} w-full`} rows={3} maxLength={240} placeholder="ტექსტი" value={body} onChange={(e) => setBody(e.target.value)} />
          <label className="flex flex-wrap items-center gap-2 text-sm dark:text-white">
            დაჭერისას გაიხსნას
            <select className={input} value={route} onChange={(e) => setRoute(e.target.value)}>
              {DESTINATIONS.map((d) => <option key={d.route} value={d.route}>{d.label}</option>)}
            </select>
          </label>
        </section>
      </div>

      <aside className="space-y-4">
        <div className="rounded-[28px] bg-[#1c1c22] p-4">
          <p className="mb-6 text-center text-3xl font-light text-white">11:00</p>
          <div className="rounded-2xl bg-white/90 p-3 text-[#101115]">
            <p className="text-xs text-gray-500">MARTE · ახლა</p>
            <p className="mt-1 text-sm font-semibold break-words">{title || 'სათაური'}</p>
            <p className="text-sm break-words">{body || 'შეტყობინების ტექსტი'}</p>
          </div>
        </div>
        <div className={`${panel} space-y-3 p-4`}>
          <p className="text-sm text-gray-500">მიუვა</p>
          <p className="text-3xl font-semibold dark:text-white">{audience ? audience.reachable : '…'}</p>
          <p className="text-sm text-gray-500">
            {audience
              ? `ფილტრს ${audience.total} იუზერი ერგება, ${audience.total - audience.reachable}-ს ${platform === 'all' ? 'ტოკენი არ აქვს' : `${platform === 'ios' ? 'iOS' : 'Android'} ტელეფონი არ აქვს`}`
              : 'ითვლება…'}
          </p>
          <Button variant="primary" className="w-full" onClick={send} disabled={sending || !audience?.reachable || !title.trim() || !body.trim()}>
            {sending ? 'იგზავნება…' : 'გაგზავნა'}
          </Button>
        </div>
      </aside>
    </div>
  );
}
