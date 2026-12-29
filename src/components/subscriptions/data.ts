/** Loading and the rules behind the subscriptions page. */
import { API_BASE, apiGetJson } from '@/lib/api';
import { formatPhone } from '@/components/leads/sources';

export type Subscription = {
  _id: string;
  userId: string;
  planId: string;
  planName: string;
  planPrice: number;
  currency: string;
  period: string;
  status: string;
  startDate: string;
  nextBillingDate?: string;
  orderId?: string;
  paymentMethod?: string;
  /** Who granted it: euroins, admin-obd-gift, bog … Old grants have none. */
  source?: string;
  totalPaid: number;
  billingCycles: number;
  createdAt: string;
  updatedAt: string;
};

export type Payment = {
  _id: string;
  userId: string;
  amount: number;
  currency: string;
  paymentMethod?: string;
  status: string;
  context: string;
  description?: string;
  paymentDate: string;
  createdAt?: string;
  isRecurring?: boolean;
  code?: string;
  codeDescription?: string;
  metadata?: { planId?: string; bogCallbackData?: { reject_reason?: string; order_status?: string } };
};

export type Person = { name: string; phone: string };
export type Group = 'problem' | 'active' | 'ended';
export type Kind = 'paid' | 'euroins' | 'gift';
export type Row = Subscription & {
  person?: Person;
  group: Group;
  /** Paid by the person, given through EUROINS, or given by us. */
  kind: Kind;
  /** Rejected charges with no successful one after them, newest first. */
  rejected: Payment[];
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const list = (res: any) => (Array.isArray(res) ? res : res?.data || []);

export const paid = (p: Payment) => p.status === 'completed' || p.status === 'success';
export const rejectReason = (p: Payment) =>
  p.codeDescription || p.metadata?.bogCallbackData?.reject_reason || p.code || p.metadata?.bogCallbackData?.order_status || 'მიზეზი არ ჩანს';
const isObd = (planId?: string) => planId === 'obd' || planId === 'obd-monthly';
export const belongsTo = (p: Payment, s: Subscription) =>
  p.context === 'subscription' || p.context === 'test_subscription' || p.metadata?.planId === s.planId;

export const daysUntil = (date: string) => {
  const day = (t: number) => Math.floor((t + 4 * 3_600_000) / 86_400_000); // Tbilisi calendar days
  return day(new Date(date).getTime()) - day(Date.now());
};

/** What one subscription is worth per month. */
export const monthly = (s: Subscription) => {
  const price = Number(s.planPrice) || 0;
  if (/year|annual/i.test(s.period)) return price / 12;
  if (/week/i.test(s.period)) return (price * 52) / 12;
  return price;
};

export function kindOf(s: Subscription): Kind {
  const manualFree = s.paymentMethod === 'manual' && !Number(s.planPrice);
  // Same rule as the backend: EUROINS grants made before `source` existed are free manual ones.
  if (s.source === 'euroins' || (!s.source && manualFree)) return 'euroins';
  if (s.source === 'admin-obd-gift' || manualFree || !Number(s.planPrice)) return 'gift';
  return 'paid';
}

export function buildRows(subs: Subscription[], payments: Payment[]): Row[] {
  return subs.map((s) => {
    const all = payments.filter((p) => p.userId === s.userId && belongsTo(p, s));
    const own = all.filter((p) => p.isRecurring === true);
    // A renewal the person makes in the app (say, with a new card) is not recurring, but it settles the debt too.
    // OBD is a separate product, so its payment does not settle Premium.
    const settles = (p: Payment) => paid(p) && (p.isRecurring === true || isObd(p.metadata?.planId) === isObd(s.planId));
    const lastPaid = Math.max(0, ...all.filter(settles).map((p) => new Date(p.paymentDate).getTime()));
    const rejected = own
      .filter((p) => p.status === 'rejected' && new Date(p.paymentDate).getTime() >= lastPaid)
      .sort((a, b) => new Date(b.paymentDate).getTime() - new Date(a.paymentDate).getTime());
    const overdue = !!s.nextBillingDate && daysUntil(s.nextBillingDate) < 0;
    const kind = kindOf(s);
    // Nothing is ever charged for a free subscription, so it cannot fail or be late.
    const group: Group = s.status !== 'active' ? 'ended' : kind === 'paid' && (rejected.length || overdue) ? 'problem' : 'active';
    return { ...s, rejected: kind === 'paid' ? rejected : [], group, kind };
  });
}

export async function loadSubscriptions() {
  const [subs, payments] = await Promise.all([
    apiGetJson(`/subscriptions?t=${Date.now()}`),
    // Failing to read payments only hides the rejection notes, so the list still loads.
    apiGetJson('/api/payments?limit=2000').then(list, () => null),
  ]);
  return { subs: list(subs) as Subscription[], payments: (payments || []) as Payment[], paymentsFailed: payments === null };
}

export async function loadPeople(ids: string[]) {
  const entries = await Promise.all(
    Array.from(new Set(ids)).map(async (id) => {
      try {
        const r = await fetch(`${API_BASE}/users/${encodeURIComponent(id)}`, { cache: 'no-store' });
        const json = r.ok ? await r.json() : null;
        const u = json?.data || json || {};
        const person: Person = { name: [u.firstName, u.lastName].filter(Boolean).join(' '), phone: formatPhone(u.phone) };
        return [id, person] as const;
      } catch {
        return [id, { name: '', phone: '' }] as const;
      }
    }),
  );
  return Object.fromEntries(entries);
}

export const loadHistory = async (s: Subscription): Promise<Payment[]> =>
  list(await apiGetJson(`/api/payments/user/${s.userId}?t=${Date.now()}`)).filter((p: Payment) => belongsTo(p, s));

export function downloadCsv(rows: Row[]) {
  const cell = (v: unknown) => {
    const t = String(v ?? '');
    return /[",\n\r;]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const head = ['სახელი', 'ტელეფონი', 'User ID', 'პლანი', 'ტიპი', 'თანხა', 'ვალუტა', 'პერიოდი', 'სტატუსი', 'დაწყების თარიღი', 'შემდეგი გადახდა', 'ციკლები', 'სულ გადახდილი', 'Plan ID', 'Order ID', 'Rejected გადახდები', 'Rejected მიზეზი', 'შექმნის თარიღი', 'განახლების თარიღი'];
  const lines = rows.map((r) =>
    [r.person?.name, r.person?.phone, r.userId, r.planName, { paid: 'ფასიანი', euroins: 'EUROINS', gift: 'ნაჩუქარი' }[r.kind], r.planPrice, r.currency, r.period, r.status, r.startDate, r.nextBillingDate, r.billingCycles, (r.totalPaid || 0).toFixed(2), r.planId, r.orderId, r.rejected.length, r.rejected[0] ? rejectReason(r.rejected[0]) : '', r.createdAt, r.updatedAt]
      .map(cell)
      .join(';'),
  );
  const url = URL.createObjectURL(new Blob([`\uFEFF${[head.join(';'), ...lines].join('\r\n')}`], { type: 'text/csv;charset=utf-8;' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `subscriptions_${new Date().toISOString().split('T')[0]}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
