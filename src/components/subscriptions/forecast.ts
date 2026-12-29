/** Estimate of the money coming in over the next 30 days, by Tbilisi calendar day. */
import { daysUntil, type Row } from '@/components/subscriptions/data';

/** What the insurer pays us for each active EUROINS Premium, GEL per month. */
export const INSURANCE_MONTHLY = 2.99;
export const HORIZON = 30;

/**
 * Share of charges that had gone through by day 0, 3, 7 and 30 after the due date.
 * Measured on our own recurring payments, August to December 2026 (about 1,470 charges).
 */
const RENEWED = [0.78, 0.88, 0.92, 0.96];
const FIRST_RENEWAL = [0.5, 0.62, 0.66, 0.73];
const STEPS = [0, 3, 7, 30];

/** Chance that a charge already failing for this many days goes through within the next 30. */
const recoveryChance = (daysLate: number) => (daysLate < 7 ? 0.57 : daysLate < 30 ? 0.19 : 0.03);

/** Share of a charge's money expected exactly `after` days from its due date. */
function shareOnDay(curve: number[], after: number) {
  if (after === 0) return curve[0];
  const step = STEPS.findIndex((s) => after <= s);
  return step < 1 ? 0 : (curve[step] - curve[step - 1]) / (STEPS[step] - STEPS[step - 1]);
}

export type ForecastDay = {
  /** Days from today, 1 is tomorrow. */
  offset: number;
  /** Charges due on this day and their full price. */
  due: number;
  dueAmount: number;
  /** Expected from charges that are due within the window. */
  scheduled: number;
  /** Expected from charges that are already failing. */
  late: number;
};

export function buildForecast(rows: Row[]) {
  const days: ForecastDay[] = Array.from({ length: HORIZON }, (_, i) => ({ offset: i + 1, due: 0, dueAmount: 0, scheduled: 0, late: 0 }));
  const overdue = { count: 0, amount: 0 };

  for (const r of rows) {
    if (r.status !== 'active' || r.kind !== 'paid' || !r.nextBillingDate) continue;
    const price = Number(r.planPrice) || 0;
    const due = daysUntil(r.nextBillingDate);
    if (due > HORIZON) continue;

    // The daily run is at 02:00, so a charge still due today has already been tried.
    if (due <= 0) {
      overdue.count += 1;
      overdue.amount += price;
      for (const d of days) d.late += (price * recoveryChance(-due)) / HORIZON;
      continue;
    }

    days[due - 1].due += 1;
    days[due - 1].dueAmount += price;
    // The first payment counts as cycle 1, so 2 or more means the card has renewed before.
    const curve = r.billingCycles > 1 ? RENEWED : FIRST_RENEWAL;
    for (let i = due - 1; i < HORIZON; i++) days[i].scheduled += price * shareOnDay(curve, i - (due - 1));
  }

  const sum = (key: 'due' | 'dueAmount' | 'scheduled' | 'late') => days.reduce((s, d) => s + d[key], 0);
  const insured = rows.filter((r) => r.status === 'active' && r.kind === 'euroins').length;
  return {
    days,
    due: sum('due'),
    dueAmount: sum('dueAmount'),
    scheduled: sum('scheduled'),
    late: sum('late'),
    overdue,
    insured,
    insurance: insured * INSURANCE_MONTHLY,
  };
}
