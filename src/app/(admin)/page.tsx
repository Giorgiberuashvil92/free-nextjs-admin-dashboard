'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { DayChart, RankBars, series, type Color } from '@/components/home-dashboard/Charts';
import s from '@/components/home-dashboard/home.module.css';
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

function Tile({ name, value, note, href, color }: { name: string; value: React.ReactNode; note: string; href: string; color: Color }) {
  return (
    <Link href={href} className={`${s.card} ${s.tile}`}>
      <span><i className={s.dot} style={series(color)} />{name}</span>
      <b>{value}</b>
      <small>{note}</small>
    </Link>
  );
}

function Card({ title, href, link, children }: { title: string; href?: string; link?: string; children: React.ReactNode }) {
  return (
    <section className={`${s.card} ${s.pad}`}>
      <div className={s.title}>
        <h2>{title}</h2>
        {href && <Link href={href}>{link}</Link>}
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
  const total = waiting.reduce((sum, t) => sum + t.count, 0);
  const u = users && users !== 'error' ? users : undefined;
  const m = money && money !== 'error' ? money : undefined;
  const pending = (value: unknown) => <p className={s.muted}>{value === 'error' ? 'ვერ ჩაიტვირთა' : 'იტვირთება…'}</p>;
  const dash = (value: unknown) => (value === 'error' ? '—' : '…');

  return (
    <div className={s.home}>
      <header className={s.head}>
        <div>
          <h1>მთავარი</h1>
          <p>{today}</p>
        </div>
        <button type="button" className={s.button} onClick={load}>განახლება</button>
      </header>

      <div className={s.body}>
        {typeof sms === 'number' && sms < 10 && (
          <p role="alert" className={s.error}>SMS ბალანსი თითქმის ამოწურულია: {gel(sms)}. შეავსე, თორემ მომხმარებლები კოდს ვერ მიიღებენ.</p>
        )}

        <div className={s.tiles}>
          <Tile name="გელოდება" color="red" value={checking ? '…' : total} note="დაუმუშავებელი საქმე" href="/leads" />
          <Tile name="მომხმარებელი" color="blue" value={u ? num(u.totals.users) : dash(users)} note={u ? `+${num(u.totals.new7)} ბოლო 7 დღეში` : 'სულ'} href="/login-history" />
          <Tile name="შემოვიდა დღეს" color="violet" value={u ? num(u.totals.activeToday) : dash(users)} note={u ? `${num(u.totals.active7)} ბოლო 7 დღეში` : 'აპში'} href="/login-history" />
          <Tile name="შემოსავალი 30 დღეში" color="aqua" value={m ? gel(m.month) : dash(money)} note={m?.partial ? 'არასრული მონაცემები' : 'წარმატებული გადახდები'} href="/payments" />
          <Tile name="შემოსავალი დღეს" color="green" value={m ? gel(m.today) : dash(money)} note={m ? `${gel(m.week)} ბოლო 7 დღეში` : 'გადახდები'} href="/payments" />
          <Tile name="SMS ბალანსი" color="orange" value={typeof sms === 'number' ? gel(sms) : dash(sms)} note="კოდების გასაგზავნად" href="/sms-marketing" />
        </div>

        <div className={s.two}>
          <Card title="რა გელოდება">
            {waiting.length > 0 && <RankBars waiting rows={waiting.map((t) => ({ label: t.label, value: t.count, color: 'red', shown: `${t.count}${t.more ? '+' : ''}`, href: t.href }))} />}
            {checking ? <p className={s.muted}>ვამოწმებ…</p> : waiting.length === 0 && failed.length === 0 ? <p className={s.muted}>ყველაფერი დამუშავებულია.</p> : null}
            {failed.length > 0 && <p className={s.error}>ვერ შემოწმდა: {failed.map((t) => t.label).join(', ')}</p>}
          </Card>
          <Card title="რაში იხდიან, 30 დღე" href="/payments" link="გადახდები">
            {!m ? pending(money) : m.sources.length ? <RankBars rows={m.sources} format={gel} /> : <p className={s.muted}>ამ პერიოდში გადახდა არ ყოფილა</p>}
          </Card>
        </div>

        <div className={s.two}>
          <Card title="შემოსავალი დღეების მიხედვით">
            {!m ? pending(money) : <DayChart data={m.daily} format={gel} unit="თანხა" color="aqua" />}
          </Card>
          <Card title="აპში შემოსული ადამიანები" href="/login-history" link="დეტალურად">
            {!u ? pending(users) : <DayChart data={u.daily.map((d) => ({ day: d.day, value: d.fresh + d.returning }))} format={num} unit="ადამიანი" color="blue" />}
          </Card>
        </div>

        <div className={s.two}>
          <Card title="ახალი რეგისტრაციები">
            {!u ? pending(users) : <DayChart data={u.daily.map((d) => ({ day: d.day, value: d.fresh }))} format={num} unit="ადამიანი" color="orange" />}
          </Card>
          <div className={s.pile}>
            <Card title="მომხმარებლების მდგომარეობა">
              {!u ? pending(users) : (
                <RankBars
                  format={num}
                  rows={[
                    { label: 'აქტიური (7 დღე)', value: u.totals.users - u.totals.sleeping - u.totals.lost, color: 'green' },
                    { label: 'იშვიათად (30 დღემდე)', value: u.totals.sleeping, color: 'yellow' },
                    { label: 'დაკარგული', value: u.totals.lost, color: 'red' },
                  ]}
                />
              )}
            </Card>
            <Card title="აპის ვერსიები">
              {!u ? pending(users) : u.versions.length ? (
                <RankBars format={num} rows={u.versions.slice(0, 5).map((v) => ({ label: v.version, value: v.users, color: 'violet' }))} />
              ) : <p className={s.muted}>ვერსიები ჯერ არ ჩანს</p>}
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
