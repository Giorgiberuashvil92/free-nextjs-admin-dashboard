'use client';

import React, { useEffect, useState } from 'react';
import { Badge, formatDate } from '@/components/panel/ui';
import { apiGetJson } from '@/lib/api';
import { phoneHref } from '@/components/leads/sources';
import { buildRows, loadPeople, rejectReason, type Payment, type Person, type Row, type Subscription } from '@/components/subscriptions/data';

type Car = { userId: string; plateNumber?: string; make?: string; model?: string; year?: number; techPassport?: string };

const list = (res: any) => (Array.isArray(res) ? res : res?.data || []);

type Info = { person: Person; subs: Row[]; cars: Car[]; failed: boolean };

async function loadInfo(userId: string): Promise<Info> {
  let failed = false;
  const read = <T,>(path: string): Promise<T[]> =>
    apiGetJson(path).then(list, () => {
      failed = true;
      return [];
    });
  const [people, subs, payments, cars] = await Promise.all([
    loadPeople([userId]),
    read<Subscription>('/subscriptions'),
    read<Payment>(`/api/payments/user/${encodeURIComponent(userId)}`),
    read<Car>('/garage/cars/all'),
  ]);
  return {
    person: people[userId],
    subs: buildRows(subs.filter((s) => s.userId === userId), payments),
    cars: cars.filter((c) => c.userId === userId),
    failed,
  };
}

/** Who is writing: enough to answer a billing question without leaving the chat. */
export default function CustomerCard({ userId }: { userId: string }) {
  const [loaded, setLoaded] = useState<{ userId: string; info: Info }>();

  useEffect(() => {
    let stale = false;
    loadInfo(userId).then((info) => !stale && setLoaded({ userId, info }));
    return () => {
      stale = true;
    };
  }, [userId]);

  // A card loaded for the previous conversation must not show under this one.
  const info = loaded?.userId === userId ? loaded.info : undefined;
  if (!info) return <p className="text-sm text-gray-500">იტვირთება…</p>;

  const active = info.subs.filter((s) => s.status === 'active');
  const shown = active.length ? active : info.subs.slice(-1);

  return (
    <div className="space-y-4 text-sm dark:text-gray-200">
      <div>
        <p className="font-medium">{info.person?.name || 'სახელი არ აქვს'}</p>
        {info.person?.phone && (
          <a className="text-brand-500" href={phoneHref(info.person.phone)}>{info.person.phone}</a>
        )}
      </div>

      {info.failed && <p className="text-error-600">ნაწილი ვერ ჩაიტვირთა</p>}

      <section className="space-y-2">
        <p className="text-xs text-gray-500">გამოწერა</p>
        {!shown.length && <p>გამოწერა არ აქვს</p>}
        {shown.map((s) => (
          <div key={s._id} className="space-y-1">
            <p>
              {s.planName} · {Number(s.planPrice) || 0} ₾{' '}
              <Badge tone={s.group === 'problem' ? 'red' : s.group === 'ended' ? 'gray' : 'green'}>
                {s.group === 'problem' ? 'ვერ ეჭრება' : s.group === 'ended' ? 'დასრულებული' : 'აქტიური'}
              </Badge>
            </p>
            {s.status === 'active' && s.kind === 'paid' && s.nextBillingDate && <p>შემდეგი ჩამოჭრა: {formatDate(s.nextBillingDate)}</p>}
            {s.rejected[0] && (
              <p className="text-error-600">
                ვერ ჩამოეჭრა {s.rejected.length}-ჯერ: {rejectReason(s.rejected[0])}
              </p>
            )}
            <p className="text-gray-500">სულ გადახდილი: {(s.totalPaid || 0).toFixed(2)} ₾</p>
          </div>
        ))}
        {active.length > 1 && <p className="text-error-600">ერთზე მეტი აქტიური გამოწერა აქვს</p>}
      </section>

      <section className="space-y-1">
        <p className="text-xs text-gray-500">მანქანები</p>
        {!info.cars.length && <p>მანქანა არ აქვს</p>}
        {info.cars.map((c, i) => (
          <p key={i}>
            {c.plateNumber} · {c.make} {c.model} {c.year}
            {!c.techPassport && <span className="text-gray-500"> (ტექპასპორტის გარეშე)</span>}
          </p>
        ))}
      </section>
    </div>
  );
}
