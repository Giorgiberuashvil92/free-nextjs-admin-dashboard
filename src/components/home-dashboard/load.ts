/** Everything the main page shows. Each source fails on its own, so one error never blanks the page. */
import { apiGetJson } from '@/lib/api';
import { sources } from '@/components/leads/sources';
import type { Color } from './Charts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

const list = (res: Any): Any[] => (Array.isArray(res) ? res : res?.data || res?.items || []);

async function own(url: string) {
  const res = await fetch(url, { cache: 'no-store' });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.message || `HTTP ${res.status}`);
  return json;
}

export type Task = { label: string; href: string; load: () => Promise<{ count: number; more?: boolean }> };

const count = (rows: Any[], test: (r: Any) => boolean, more = false) => ({ count: rows.filter(test).length, more });

const lead = (key: keyof typeof sources, label: string): Task => ({
  label,
  href: `/leads?tab=${key}`,
  load: async () => {
    const source = sources[key];
    const res = await apiGetJson<Any>(`${source.endpoint}?limit=${source.limit}`);
    const rows = list(res);
    return count(rows, (r) => source.map(r).state === 'new', (res?.total || 0) > rows.length);
  },
});

export const tasks: Task[] = [
  {
    label: 'საპორტის ჩატში პასუხს ელოდება',
    href: '/support-chat',
    load: async () => count(list(await own('/api/admin/support-chat/threads')), (t) => t.awaitingAgentReply === true),
  },
  {
    label: 'OBD შეკვეთა გასაგზავნია',
    href: '/obd-orders',
    load: async () => count(list(await own('/api/admin/obd-orders')), (o) => o.status === 'paid' || o.status === 'processing'),
  },
  {
    label: 'ქეშბექის ინვოისი შესამოწმებელია',
    href: '/leads?tab=cashback',
    load: async () => {
      const res = await own('/api/admin/cashback/invoices?status=pending&page=0');
      return count(list(res), () => true, !!res.hasMore);
    },
  },
  lead('delivery', 'მიტანის ახალი მოთხოვნა'),
  lead('parts', 'ნაწილის ახალი მოთხოვნა'),
  lead('insurance', 'დაზღვევაზე დასარეკი'),
  lead('auto1', 'Auto1-ზე დასარეკი'),
  lead('exclusive', 'საწვავის შეთავაზებაზე დასარეკი'),
  {
    label: 'განვადების ახალი განაცხადი',
    href: '/financing-leads',
    load: async () => count(list(await own('/api/financing/leads?limit=500')), (l) => (l.status || 'received') === 'received'),
  },
  {
    label: 'ახალი ბაგი',
    href: '/bugs',
    load: async () => count(list(await own('/api/bugs')), (b) => b.status === 'new'),
  },
];

export type Users = {
  totals: { users: number; unfinished: number; activeToday: number; active7: number; newToday: number; new7: number; sleeping: number; lost: number };
  versions: { version: string; users: number }[];
  daily: { day: string; fresh: number; returning: number }[];
};

export const loadUsers = async (): Promise<Users> => (await own('/api/admin/user-analytics')).data;

const dayKey = (time: number) => new Date(time).toLocaleDateString('en-CA', { timeZone: 'Asia/Tbilisi' });
const PAYMENT_LIMIT = 2000;

export type Money = {
  today: number;
  week: number;
  month: number;
  daily: { day: string; value: number }[];
  /** What people paid for in the last 30 days, biggest first. */
  sources: { label: string; value: number; color: Color }[];
  partial: boolean;
};

/** A colour belongs to the thing, not to its place in the ranking. */
const CONTEXTS: [RegExp, string, Color][] = [
  [/car_fines/, 'ჯარიმების გამოწერა', 'orange'],
  [/carfax/, 'CarFAX', 'aqua'],
  [/obd/, 'OBD სკანერი', 'yellow'],
  [/damage/, 'დაზიანების შეფასება', 'pink'],
  [/subscription|recurring|premium/, 'პრემიუმ საბსქრიფშენი', 'blue'],
  [/upgrade|renewal/, 'პარტნიორის განთავსება', 'violet'],
  [/test/, 'სატესტო', 'red'],
];
const contextOf = (context: string) => {
  const found = CONTEXTS.find(([re]) => re.test(context));
  return found ? { label: found[1], color: found[2] } : { label: context || 'სხვა', color: 'green' as Color };
};

export async function loadMoney(): Promise<Money> {
  const rows = list(await apiGetJson<Any>(`/api/payments?limit=${PAYMENT_LIMIT}`));
  // Older payments were saved twice, by the bank callback and by the app, so one order counts once.
  const counted = new Set<string>();
  const byDay = new Map<string, number>();
  const bySource = new Map<string, { value: number; color: Color }>();
  const monthStart = dayKey(Date.now() - 29 * 86_400_000);
  for (const p of rows) {
    if (p.status !== 'completed' && p.status !== 'success') continue;
    if (p.currency && p.currency !== 'GEL') continue;
    const time = new Date(p.paymentDate || p.createdAt).getTime();
    if (Number.isNaN(time)) continue;
    if (p.orderId) {
      if (counted.has(p.orderId)) continue;
      counted.add(p.orderId);
    }
    const day = dayKey(time);
    const amount = Number(p.amount) || 0;
    byDay.set(day, (byDay.get(day) || 0) + amount);
    if (day >= monthStart) {
      const { label, color } = contextOf(String(p.context || ''));
      bySource.set(label, { color, value: (bySource.get(label)?.value || 0) + amount });
    }
  }
  const now = Date.now();
  const daily = Array.from({ length: 30 }, (_, i) => {
    const day = dayKey(now - (29 - i) * 86_400_000);
    return { day, value: byDay.get(day) || 0 };
  });
  const sum = (days: number) => daily.slice(-days).reduce((s, d) => s + d.value, 0);
  const oldest = rows.length ? new Date(rows[rows.length - 1].paymentDate).getTime() : now;
  // Payments come newest first; if the page is full and doesn't reach back 30 days, the month is incomplete.
  const top = [...bySource].map(([label, v]) => ({ label, ...v })).sort((a, b) => b.value - a.value);
  return { today: sum(1), week: sum(7), month: sum(30), daily, sources: top, partial: rows.length === PAYMENT_LIMIT && oldest > now - 30 * 86_400_000 };
}
