'use client';

import React from 'react';
import Link from 'next/link';
import s from './home.module.css';

export type Color = 'blue' | 'orange' | 'aqua' | 'yellow' | 'pink' | 'green' | 'violet' | 'red';
export const series = (color: Color) => ({ '--series': `var(--${color})` }) as React.CSSProperties;

const MONTHS = ['იან', 'თებ', 'მარ', 'აპრ', 'მაი', 'ივნ', 'ივლ', 'აგვ', 'სექ', 'ოქტ', 'ნოე', 'დეკ'];
const label = (day: string) => `${Number(day.slice(8, 10))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;

/** One value per day, with a tooltip on each bar and the same numbers as a table. */
export function DayChart({ data, format, unit, color }: { data: { day: string; value: number }[]; format: (v: number) => string; unit: string; color: Color }) {
  if (!data.length) return <p className={s.muted}>მონაცემები ჯერ არ არის</p>;
  const peak = Math.max(0, ...data.map((d) => d.value));
  // An even ceiling keeps the middle gridline a whole number.
  const max = Math.max(2, Math.ceil(peak / 2) * 2);

  return (
    <>
      <div className={s.plot}>
        <div className={s.scale} aria-hidden="true"><span>{max}</span><span>{max / 2}</span><span>0</span></div>
        <div className={s.chart} style={series(color)}>
          {data.map((d) => (
            <div key={d.day} className={s.bar} tabIndex={0} aria-label={`${label(d.day)}: ${format(d.value)}`}>
              <span className={s.tip}>{label(d.day)}: {format(d.value)}</span>
              <i style={{ height: `${(d.value / max) * 100}%` }} />
            </div>
          ))}
        </div>
      </div>
      <div className={s.axis}>
        <span>{label(data[0].day)}</span>
        <span>{label(data[Math.floor(data.length / 2)].day)}</span>
        <span>{label(data[data.length - 1].day)}</span>
      </div>
      <details className={s.details}>
        <summary>ცხრილად ნახვა</summary>
        <table className={s.table}>
          <thead><tr><th>დღე</th><th>{unit}</th></tr></thead>
          <tbody>{data.map((d) => <tr key={d.day}><td>{label(d.day)}</td><td>{format(d.value)}</td></tr>)}</tbody>
        </table>
      </details>
    </>
  );
}

/** Named amounts as horizontal bars; a row with `href` opens that page. */
export function RankBars({ rows, format = String, waiting }: { rows: { label: string; value: number; color: Color; href?: string; shown?: string }[]; format?: (v: number) => string; waiting?: boolean }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className={s.ranks}>
      {rows.map((r) => {
        const body = (
          <>
            <span>{r.label}</span>
            <span className={s.track} style={series(r.color)}><i style={{ width: `${(r.value / max) * 100}%` }} /></span>
            <span className={s.value} data-wait={waiting || undefined}>{r.shown ?? format(r.value)}</span>
          </>
        );
        return (
          <li key={r.label}>
            {r.href ? <Link href={r.href} className={s.rank}>{body}</Link> : <div className={s.rank}>{body}</div>}
          </li>
        );
      })}
    </ul>
  );
}
