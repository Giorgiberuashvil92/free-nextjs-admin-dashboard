'use client';

import React, { useState } from 'react';
import { Table, panel } from '@/components/panel/ui';
import { HORIZON, INSURANCE_MONTHLY, buildForecast, type ForecastDay } from '@/components/subscriptions/forecast';
import type { Risk } from '@/components/subscriptions/risk';
import type { Row } from '@/components/subscriptions/data';

const MONTHS = ['იან', 'თებ', 'მარ', 'აპრ', 'მაი', 'ივნ', 'ივლ', 'აგვ', 'სექ', 'ოქტ', 'ნოე', 'დეკ'];
const gel = (v: number, digits = 0) => `${v.toLocaleString('en-US', { maximumFractionDigits: digits })} ₾`;
const dayName = (offset: number) => {
  const d = new Date(Date.now() + 4 * 3_600_000 + offset * 86_400_000);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
};

const BAR = 'bg-[#5b4fd6] dark:bg-[#8b7ff0]';
const HEIGHT = 140;

/** A round axis top just above the largest day. */
const niceMax = (v: number) => {
  const unit = 10 ** Math.floor(Math.log10(Math.max(v, 1)));
  return ([1, 2, 5, 10].find((k) => k * unit >= v) ?? 10) * unit;
};

export default function Forecast({ rows, risks, onOpenRisks }: { rows: Row[]; risks: Risk[]; onOpenRisks: () => void }) {
  const [active, setActive] = useState<number>();
  const f = buildForecast(rows, new Set(risks.map((r) => r.row._id)));
  const top = niceMax(Math.max(...f.days.map((d) => d.amount)));
  const shown = f.days.find((d) => d.offset === active);
  const atRisk = risks.reduce((s, r) => s + (Number(r.row.planPrice) || 0), 0);

  return (
    <section className={`${panel} space-y-5 p-5`} aria-label="შემოსავლის პროგნოზი">
      <div className="flex flex-wrap gap-x-10 gap-y-4">
        <div>
          <h2 className="text-sm text-gray-500 dark:text-gray-400">მომდევნო {HORIZON} დღეში</h2>
          <p className="mt-1 text-[34px] leading-tight font-medium tabular-nums text-gray-800 dark:text-white/90">{gel(f.amount + f.insurance)}</p>
        </div>
        <div><Part label="ბარათებიდან" value={gel(f.amount)} note={`${f.due} ჩამოჭრა`} /></div>
        <div><Part label="დაზღვევისგან" value={gel(f.insurance)} note={`${f.insured} პრემიუმი × ${INSURANCE_MONTHLY} ₾ თვეში`} /></div>
        <button
          type="button"
          onClick={onOpenRisks}
          disabled={!risks.length}
          className="-m-3 rounded-[10px] border border-transparent p-3 text-left enabled:border-error-200 enabled:hover:bg-error-50 dark:enabled:border-error-500/40 dark:enabled:hover:bg-error-500/10"
        >
          <Part label="რისკიანი, არ ითვლება" value={gel(atRisk)} note={risks.length ? `${risks.length} გამოწერა, სიის ნახვა ›` : 'არავინ'} />
        </button>
      </div>

      <div>
        <p className="mb-2 min-h-5 text-sm text-gray-600 dark:text-gray-300" aria-live="polite">
          {shown ? <DaySummary day={shown} /> : 'ბარათებიდან ჩამოსაჭრელი თანხა დღეების მიხედვით, რისკიანების გარეშე'}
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
                  aria-label={`${dayName(d.offset)}: ${gel(d.amount, 2)}`}
                  onMouseEnter={() => setActive(d.offset)}
                  onFocus={() => setActive(d.offset)}
                  onClick={() => setActive(d.offset)}
                  className={`flex h-full min-w-0 flex-1 flex-col items-center justify-end ${active === d.offset ? 'bg-gray-100 dark:bg-white/10' : ''}`}
                >
                  {d.amount > 0 && <span className={`w-3/5 max-w-6 rounded-t-[4px] ${BAR}`} style={{ height: Math.max(1, (d.amount / top) * HEIGHT) }} />}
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
        <Table head={['დღე', 'ჩამოჭრა', 'თანხა', 'რისკიანი, არ ითვლება']}>
          {f.days.map((d) => (
            <tr key={d.offset}>
              <td>{dayName(d.offset)}</td>
              <td className="tabular-nums">{d.due || '—'}</td>
              <td className="tabular-nums">{d.due ? gel(d.amount, 2) : '—'}</td>
              <td className="tabular-nums">{d.risky ? `${d.risky} (${gel(d.riskyAmount, 2)})` : '—'}</td>
            </tr>
          ))}
        </Table>
      </details>

      <p className="text-xs text-gray-500 dark:text-gray-400">
        ითვლება სრული თანხა, რისკიანების გარეშე. ახალი გამომწერები და ბანკის 2% გათვალისწინებული არ არის. დაზღვევის თანხა დღეებში არ ნაწილდება.
      </p>
    </section>
  );
}

function Part({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <>
      <span className="block text-sm text-gray-500 dark:text-gray-400">{label}</span>
      <span className="mt-1 block text-xl font-medium tabular-nums text-gray-800 dark:text-white/90">{value}</span>
      <span className="block text-xs text-gray-500 dark:text-gray-400">{note}</span>
    </>
  );
}

function DaySummary({ day }: { day: ForecastDay }) {
  return (
    <>
      <b className="font-medium">{dayName(day.offset)}</b>: {day.due ? `${day.due} ჩამოჭრა, ${gel(day.amount, 2)}` : 'ჩამოჭრა არ არის'}
      {day.risky > 0 && `. კიდევ ${day.risky} რისკიანი (${gel(day.riskyAmount, 2)}) არ ითვლება`}
    </>
  );
}
