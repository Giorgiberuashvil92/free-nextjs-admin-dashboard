'use client';

import React, { useState } from 'react';
import { Table, panel } from '@/components/panel/ui';
import { HORIZON, INSURANCE_MONTHLY, buildForecast, type ForecastDay } from '@/components/subscriptions/forecast';
import type { Row } from '@/components/subscriptions/data';

const MONTHS = ['იან', 'თებ', 'მარ', 'აპრ', 'მაი', 'ივნ', 'ივლ', 'აგვ', 'სექ', 'ოქტ', 'ნოე', 'დეკ'];
const gel = (v: number, digits = 0) => `${v.toLocaleString('en-US', { maximumFractionDigits: digits })} ₾`;
const dayName = (offset: number) => {
  const d = new Date(Date.now() + 4 * 3_600_000 + offset * 86_400_000);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
};

const SCHEDULED = 'bg-[#5b4fd6] dark:bg-[#8b7ff0]';
const LATE = 'bg-[#c2620c] dark:bg-[#c96a1c]';
const HEIGHT = 140;

/** A round axis top just above the largest day. */
const niceMax = (v: number) => {
  const unit = 10 ** Math.floor(Math.log10(Math.max(v, 1)));
  return ([1, 2, 5, 10].find((k) => k * unit >= v) ?? 10) * unit;
};

export default function Forecast({ rows }: { rows: Row[] }) {
  const [active, setActive] = useState<number>();
  const f = buildForecast(rows);
  const top = niceMax(Math.max(...f.days.map((d) => d.scheduled + d.late)));
  const shown = f.days.find((d) => d.offset === active);

  const parts: { label: string; value: number; note: string; mark?: string }[] = [
    { label: 'დაგეგმილი ჩამოჭრებიდან', value: f.scheduled, note: `${f.due} ჩამოჭრა, სრულად ${gel(f.dueAmount)}`, mark: SCHEDULED },
    { label: 'ვისაც ახლა ვერ ეჭრება', value: f.late, note: `${f.overdue.count} ვადაგადაცილებული, სრულად ${gel(f.overdue.amount)}`, mark: LATE },
    { label: 'დაზღვევისგან', value: f.insurance, note: `${f.insured} პრემიუმი × ${INSURANCE_MONTHLY} ₾ თვეში` },
  ];

  return (
    <section className={`${panel} space-y-5 p-5`} aria-label="შემოსავლის პროგნოზი">
      <div className="flex flex-wrap gap-x-10 gap-y-4">
        <div>
          <h2 className="text-sm text-gray-500 dark:text-gray-400">მომდევნო {HORIZON} დღეში დაახლოებით</h2>
          <p className="mt-1 text-[34px] leading-tight font-medium tabular-nums text-gray-800 dark:text-white/90">{gel(f.scheduled + f.late + f.insurance)}</p>
        </div>
        {parts.map((p) => (
          <div key={p.label}>
            <p className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
              {p.mark && <span className={`size-2.5 rounded-[3px] ${p.mark}`} aria-hidden="true" />}
              {p.label}
            </p>
            <p className="mt-1 text-xl font-medium tabular-nums text-gray-800 dark:text-white/90">{gel(p.value)}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400">{p.note}</p>
          </div>
        ))}
      </div>

      <div>
        <p className="mb-2 min-h-5 text-sm text-gray-600 dark:text-gray-300" aria-live="polite">
          {shown ? <DaySummary day={shown} /> : 'ბარათებიდან მოსალოდნელი თანხა დღეების მიხედვით'}
        </p>
        <div className="flex gap-2">
          <div className="flex w-10 shrink-0 flex-col justify-between text-right text-xs tabular-nums text-gray-500" style={{ height: HEIGHT }} aria-hidden="true">
            <span>{gel(top)}</span><span>{gel(top / 2, 1)}</span><span>0</span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex border-b border-gray-200 dark:border-gray-700" style={{ height: HEIGHT }} onMouseLeave={() => setActive(undefined)}>
              {f.days.map((d) => (
                <button
                  key={d.offset}
                  type="button"
                  aria-label={`${dayName(d.offset)}: მოსალოდნელი ${gel(d.scheduled + d.late, 1)}`}
                  onMouseEnter={() => setActive(d.offset)}
                  onFocus={() => setActive(d.offset)}
                  onClick={() => setActive(d.offset)}
                  className={`flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-0.5 ${active === d.offset ? 'bg-gray-100 dark:bg-white/10' : ''}`}
                >
                  {d.late > 0 && <span className={`w-3/5 max-w-6 rounded-t-[2px] ${LATE}`} style={{ height: Math.max(1, (d.late / top) * HEIGHT) }} />}
                  {d.scheduled > 0 && <span className={`w-3/5 max-w-6 ${d.late > 0 ? '' : 'rounded-t-[4px]'} ${SCHEDULED}`} style={{ height: Math.max(1, (d.scheduled / top) * (HEIGHT - 4)) }} />}
                </button>
              ))}
            </div>
            <div className="mt-1 flex text-xs text-gray-500" aria-hidden="true">
              {f.days.map((d) => (
                <span key={d.offset} className="relative h-4 min-w-0 flex-1">
                  {(d.offset - 1) % 5 === 0 && <span className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap">{dayName(d.offset)}</span>}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      <details className="text-sm">
        <summary className="cursor-pointer text-brand-500">დღეების ცხრილი</summary>
        <Table head={['დღე', 'ჩამოსაჭრელი', 'სრული თანხა', 'მოსალოდნელი']}>
          {f.days.map((d) => (
            <tr key={d.offset}>
              <td>{dayName(d.offset)}</td>
              <td className="tabular-nums">{d.due || '—'}</td>
              <td className="tabular-nums">{d.due ? gel(d.dueAmount, 2) : '—'}</td>
              <td className="tabular-nums">{gel(d.scheduled + d.late, 1)}</td>
            </tr>
          ))}
        </Table>
      </details>

      <p className="text-xs text-gray-500 dark:text-gray-400">
        შეფასება ეყრდნობა აგვისტო–დეკემბრის ჩამოჭრებს: უკვე განახლებულ გამოწერას თანხა 30 დღეში 96%-ში ეჭრება, პირველ განახლებაზე 73%-ში. ვისაც 7 დღემდე ვერ ეჭრება, ბრუნდება 57%, 7–30 დღე 19%, 30 დღეზე მეტი 3%.
        ახალი გამომწერები და ბანკის 2% გათვალისწინებული არ არის. დაზღვევის თანხა დღეებში არ ნაწილდება.
      </p>
    </section>
  );
}

function DaySummary({ day }: { day: ForecastDay }) {
  return (
    <>
      <b className="font-medium">{dayName(day.offset)}</b>: მოსალოდნელი {gel(day.scheduled + day.late, 1)}
      {day.due ? `, იმ დღეს ჩამოსაჭრელია ${day.due} გამოწერა (${gel(day.dueAmount, 2)})` : ', იმ დღეს ახალი ჩამოჭრა არ არის'}
    </>
  );
}
