/** The money due over the next 30 days, by Tbilisi calendar day, without the risky people. */
import { daysUntil, type Row } from '@/components/subscriptions/data';

/** What the insurer pays us for each active EUROINS Premium, GEL per month. */
export const INSURANCE_MONTHLY = 2.99;
export const HORIZON = 30;

export type ForecastDay = {
  /** Days from today, 1 is tomorrow. */
  offset: number;
  due: number;
  amount: number;
  /** Due the same day, but from risky people and so not counted. */
  risky: number;
  riskyAmount: number;
};

export function buildForecast(rows: Row[], riskyIds: Set<string>) {
  const days: ForecastDay[] = Array.from({ length: HORIZON }, (_, i) => ({ offset: i + 1, due: 0, amount: 0, risky: 0, riskyAmount: 0 }));
  for (const r of rows) {
    if (r.status !== 'active' || r.kind !== 'paid' || !r.nextBillingDate) continue;
    const day = days[daysUntil(r.nextBillingDate) - 1];
    if (!day) continue;
    const price = Number(r.planPrice) || 0;
    if (riskyIds.has(r._id)) {
      day.risky += 1;
      day.riskyAmount += price;
    } else {
      day.due += 1;
      day.amount += price;
    }
  }
  const insured = rows.filter((r) => r.status === 'active' && r.kind === 'euroins').length;
  return {
    days,
    due: days.reduce((s, d) => s + d.due, 0),
    amount: days.reduce((s, d) => s + d.amount, 0),
    insured,
    insurance: insured * INSURANCE_MONTHLY,
  };
}
