/** Who is likely not to pay, judged by how their earlier charges went. */
import { daysUntil, rejectReason, type Row } from '@/components/subscriptions/data';

/** One person's subscription charges over the last 180 days, counted by the backend. */
export type ChargeHistory = {
  userId: string;
  /** Daily retries of one charge count as one. */
  charges: number;
  /** Charges that went through 3 or more days late, or have been failing that long. */
  late: number;
  lastFailedAt?: string;
  lastReason?: string;
};

export type RiskReason = 'funds' | 'blocked' | 'expired' | 'other';
export type Risk = { row: Row; now: boolean; late: number; charges: number; reason: RiskReason };

/** From this share of late charges a person counts as often not paying. */
const OFTEN = 0.25;

export const RISK_REASONS: { key: RiskReason; label: string }[] = [
  { key: 'funds', label: 'ანგარიშზე თანხა არ არის' },
  { key: 'blocked', label: 'ბარათი დაბლოკილი ან შეზღუდულია' },
  { key: 'expired', label: 'ბარათს ვადა გაუვიდა' },
  { key: 'other', label: 'სხვა მიზეზი' },
];

export const reasonOf = (text = ''): RiskReason =>
  /insufficient funds/i.test(text) ? 'funds' : /limited|blocked/i.test(text) ? 'blocked' : /expired/i.test(text) ? 'expired' : 'other';

export async function loadChargeHistory(): Promise<ChargeHistory[]> {
  const res = await fetch('/api/admin/payments/charge-history', { cache: 'no-store' });
  const json = await res.json().catch(() => null);
  if (!res.ok || !Array.isArray(json?.data)) throw new Error('charge history');
  return json.data;
}

/** Without a history only the people failing right now are known. */
export function findRisks(rows: Row[], history: ChargeHistory[] = []): Risk[] {
  const byUser = new Map(history.map((h) => [h.userId, h]));
  return rows
    .filter((r) => r.status === 'active' && r.kind === 'paid')
    .flatMap((row) => {
      const h = byUser.get(row.userId);
      const now = row.group === 'problem';
      const often = !!h && h.charges > 0 && h.late / h.charges >= OFTEN;
      if (!now && !often) return [];
      return [{ row, now, late: h?.late ?? 0, charges: h?.charges ?? 0, reason: reasonOf(row.rejected[0] ? rejectReason(row.rejected[0]) : h?.lastReason) }];
    })
    .sort((a, b) => Number(b.now) - Number(a.now) || b.late - a.late);
}

export function riskText({ row, now, late, charges }: Risk) {
  const past = charges ? `${charges} ჩამოჭრიდან ${late} დაგვიანდა ან ვერ შედგა` : '';
  if (!now) return past;
  const days = row.nextBillingDate ? -daysUntil(row.nextBillingDate) : 0;
  return [days > 0 ? `ახლა ვერ ეჭრება, უკვე ${days} დღეა` : 'ბოლო ცდაზე ვერ ჩამოეჭრა', past].filter(Boolean).join(' · ');
}
