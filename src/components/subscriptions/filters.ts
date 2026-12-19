/** Filtering and ordering of the subscriptions list. */
import { daysUntil, rejectReason, type Row } from '@/components/subscriptions/data';

export type Filters = {
  added: '' | 'today' | '7' | '30' | 'range';
  from: string;
  to: string;
  next: '' | 'today' | 'tomorrow' | 'week' | 'overdue';
  reason: string;
  tariff: string;
  failures: '' | '1' | '2-3' | '4+';
  duplicates: boolean;
  sort: 'added' | 'next' | 'total';
};

export const NO_FILTERS: Filters = { added: '', from: '', to: '', next: '', reason: '', tariff: '', failures: '', duplicates: false, sort: 'added' };

export const addedAt = (r: Row) => new Date(r.createdAt || r.startDate || 0).getTime() || 0;

/** Tbilisi calendar day as YYYY-MM-DD, comparable with a date input's value. */
const tbilisiDate = (t: number) => new Date(t + 4 * 3_600_000).toISOString().slice(0, 10);

export const tariffOf = (r: Row) => {
  if (String(r.planId).startsWith('obd')) return 'OBD';
  const price = Number(r.planPrice) || 0;
  return price ? `${price} ₾` : 'უფასო';
};

/** Users who hold more than one running subscription. */
export function duplicateUsers(rows: Row[]) {
  const seen = new Set<string>();
  const twice = new Set<string>();
  rows.filter((r) => r.status === 'active').forEach((r) => (seen.has(r.userId) ? twice : seen).add(r.userId));
  return twice;
}

function matchesAdded(r: Row, f: Filters) {
  if (!f.added) return true;
  if (f.added === 'range') {
    const day = tbilisiDate(addedAt(r));
    return (!f.from || day >= f.from) && (!f.to || day <= f.to);
  }
  const ago = -daysUntil(new Date(addedAt(r)).toISOString());
  return ago < (f.added === 'today' ? 1 : Number(f.added));
}

/** Only a running paid subscription is ever charged. */
function matchesNext(r: Row, next: Filters['next']) {
  if (!next) return true;
  if (r.kind !== 'paid' || r.status !== 'active' || !r.nextBillingDate) return false;
  const days = daysUntil(r.nextBillingDate);
  if (next === 'overdue') return days < 0;
  if (next === 'week') return days >= 0 && days <= 7;
  return days === (next === 'today' ? 0 : 1);
}

function matchesFailures(count: number, wanted: Filters['failures']) {
  if (!wanted) return true;
  if (wanted === '1') return count === 1;
  if (wanted === '2-3') return count === 2 || count === 3;
  return count >= 4;
}

export function applyFilters<T extends Row>(rows: T[], f: Filters, twice: Set<string>): T[] {
  const nextTime = (r: Row) => (r.status === 'active' && r.kind === 'paid' && r.nextBillingDate ? new Date(r.nextBillingDate).getTime() : Infinity);
  return rows
    .filter(
      (r) =>
        matchesAdded(r, f) &&
        matchesNext(r, f.next) &&
        (!f.reason || (!!r.rejected[0] && rejectReason(r.rejected[0]) === f.reason)) &&
        (!f.tariff || tariffOf(r) === f.tariff) &&
        matchesFailures(r.rejected.length, f.failures) &&
        (!f.duplicates || (r.status === 'active' && twice.has(r.userId))),
    )
    .sort((a, b) => {
      // Duplicates sit next to each other, so the pair can be compared.
      if (f.duplicates && a.userId !== b.userId) return a.userId.localeCompare(b.userId);
      if (f.sort === 'total') return (b.totalPaid || 0) - (a.totalPaid || 0);
      if (f.sort === 'next') return nextTime(a) - nextTime(b) || 0;
      return addedAt(b) - addedAt(a);
    });
}
