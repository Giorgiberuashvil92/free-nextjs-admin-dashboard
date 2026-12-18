'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Alert, Button, PageHeader, panel } from '@/components/panel/ui';
import Bars from '@/components/home-dashboard/Bars';
import { loadMoney, loadUsers, tasks, type Money, type Users } from '@/components/home-dashboard/load';

/** Spelled out: not every browser ships Georgian date names. */
const DAYS = ['კვირა', 'ორშაბათი', 'სამშაბათი', 'ოთხშაბათი', 'ხუთშაბათი', 'პარასკევი', 'შაბათი'];
const MONTHS = ['იანვარი', 'თებერვალი', 'მარტი', 'აპრილი', 'მაისი', 'ივნისი', 'ივლისი', 'აგვისტო', 'სექტემბერი', 'ოქტომბერი', 'ნოემბერი', 'დეკემბერი'];
const todayLabel = () => {
  // Georgia is UTC+4 all year.
  const now = new Date(Date.now() + 4 * 3_600_000);
  return `${DAYS[now.getUTCDay()]}, ${now.getUTCDate()} ${MONTHS[now.getUTCMonth()]}`;
};

type TaskResult = { count: number; more?: boolean } | 'error';

const gel = (v: number) => `${v.toLocaleString('en-US', { maximumFractionDigits: 2 })} ₾`;
const num = (v: number) => v.toLocaleString('en-US');

function Figure({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div>
      <p className="text-sm text-gray-500 dark:text-gray-400">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-gray-800 dark:text-white/90">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-gray-400">{hint}</p>}
    </div>
  );
}

function Section({ title, href, link, children }: { title: string; href?: string; link?: string; children: React.ReactNode }) {
  return (
    <section className={`${panel} p-5`}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-gray-800 dark:text-white/90">{title}</h2>
        {href && <Link href={href} className="text-sm font-medium text-brand-500 hover:underline">{link}</Link>}
      </div>
      {children}
    </section>
  );
}

export default function Dashboard() {
  const [results, setResults] = useState<Record<string, TaskResult>>({});
  const [users, setUsers] = useState<Users | 'error'>();
  const [money, setMoney] = useState<Money | 'error'>();
  const [sms, setSms] = useState<number | 'error'>();

  // Set after mount: the page is prerendered at build time, when "today" was a different day.
  const [today, setToday] = useState('');

  const load = useCallback(() => {
    setToday(todayLabel());
    setResults({});
    setUsers(undefined);
    setMoney(undefined);
    setSms(undefined);
    tasks.forEach((task) => {
      task.load().then(
        (result) => setResults((prev) => ({ ...prev, [task.label]: result })),
        () => setResults((prev) => ({ ...prev, [task.label]: 'error' })),
      );
    });
    loadUsers().then(setUsers, () => setUsers('error'));
    loadMoney().then(setMoney, () => setMoney('error'));
    fetch('/api/sms-balance')
      .then((r) => r.json())
      .then((r) => setSms(r?.success ? Number(r.balance) : 'error'))
      .catch(() => setSms('error'));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const checking = tasks.some((t) => !results[t.label]);
  const failed = tasks.filter((t) => results[t.label] === 'error');
  const waiting = tasks.flatMap((t) => {
    const r = results[t.label];
    return r && r !== 'error' && r.count > 0 ? [{ ...t, ...r }] : [];
  });
  const loading = <p className="text-sm text-gray-500">იტვირთება…</p>;

  return (
    <div className="space-y-5">
      <PageHeader title="მთავარი" description={today}>
        <Button onClick={load}>განახლება</Button>
      </PageHeader>

      {sms !== undefined && sms !== 'error' && sms < 10 && (
        <Alert>SMS ბალანსი თითქმის ამოწურულია: {gel(sms)}. შეავსე, თორემ მომხმარებლები კოდს ვერ მიიღებენ.</Alert>
      )}

      <Section title="რა გელოდება">
        {waiting.length > 0 && (
          <ul className="grid gap-x-8 md:grid-cols-2">
            {waiting.map((t) => (
              <li key={t.label} className="border-b border-gray-100 dark:border-gray-800/60">
                <Link href={t.href} className="group flex items-center gap-4 py-3">
                  <span className="w-14 text-right text-2xl font-semibold tabular-nums text-warning-600">{t.count}{t.more ? '+' : ''}</span>
                  <span className="text-gray-700 group-hover:text-brand-500 dark:text-gray-200">{t.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {checking ? (
          <p className="mt-3 text-sm text-gray-500">ვამოწმებ…</p>
        ) : waiting.length === 0 && failed.length === 0 ? (
          <p className="text-sm text-success-700 dark:text-success-400">ყველაფერი დამუშავებულია.</p>
        ) : null}
        {failed.length > 0 && (
          <p className="mt-3 text-sm text-error-600">ვერ შემოწმდა: {failed.map((t) => t.label).join(', ')}</p>
        )}
      </Section>

      <div className="grid gap-5 xl:grid-cols-2">
        <Section title="მომხმარებლები" href="/login-history" link="დეტალურად">
          {users === undefined ? loading : users === 'error' ? <Alert>მომხმარებლების მონაცემები ვერ ჩაიტვირთა</Alert> : (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-5 sm:grid-cols-4">
                <Figure label="სულ" value={num(users.totals.users)} hint="დასრულებული რეგისტრაცია" />
                <Figure label="ახალი 7 დღეში" value={num(users.totals.new7)} hint={`დღეს ${num(users.totals.newToday)}`} />
                <Figure label="შემოვიდა 7 დღეში" value={num(users.totals.active7)} hint={`დღეს ${num(users.totals.activeToday)}`} />
                <Figure label="დაკარგული" value={num(users.totals.lost)} hint="30 დღეა არ შემოსულა" />
              </div>
              <div>
                <p className="mb-1 text-sm font-medium text-gray-700 dark:text-gray-200">რამდენი ადამიანი შემოდიოდა დღეში</p>
                <Bars data={users.daily.map((d) => ({ day: d.day, value: d.fresh + d.returning }))} format={(v) => `${num(v)} ადამიანი`} />
              </div>
            </div>
          )}
        </Section>

        <Section title="შემოსავალი" href="/payments" link="გადახდები">
          {money === undefined ? loading : money === 'error' ? <Alert>გადახდები ვერ ჩაიტვირთა</Alert> : (
            <div className="space-y-6">
              <div className="grid grid-cols-3 gap-5">
                <Figure label="დღეს" value={gel(money.today)} />
                <Figure label="7 დღეში" value={gel(money.week)} />
                <Figure label="30 დღეში" value={gel(money.month)} hint={money.partial ? 'არასრულია' : 'წარმატებული გადახდები'} />
              </div>
              <div>
                <p className="mb-1 text-sm font-medium text-gray-700 dark:text-gray-200">რამდენი შემოვიდა დღეში</p>
                <Bars data={money.daily} format={gel} />
              </div>
            </div>
          )}
        </Section>
      </div>

      <p className="text-sm text-gray-500">
        SMS ბალანსი: <span className="font-medium tabular-nums text-gray-800 dark:text-white/90">{sms === undefined ? '…' : sms === 'error' ? 'ვერ ჩაიტვირთა' : gel(sms)}</span>
      </p>
    </div>
  );
}
