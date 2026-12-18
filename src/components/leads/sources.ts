/** One description per request type, so all of them can share the same list. */
import { formatDate } from '@/components/panel/ui';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Raw = Record<string, any>;
export type State = 'new' | 'progress' | 'done';
export type Action = { label: string; body: Raw };

export type Lead = {
  id: string;
  /** Rows with the same key are the same person and change together. */
  key: string;
  name: string;
  phone: string;
  what: string;
  whatSub?: string;
  date?: string | number;
  state: State;
  stateLabel: string;
  image?: string;
  details: [string, string | undefined][];
  /** The one-click step shown in the list. */
  next?: Action;
  actions: Action[];
  /** Present only where the backend stores an admin note. */
  adminNote?: string;
  search: string;
};

export type Source = {
  endpoint: string;
  limit: number;
  paged?: boolean;
  statusPath?: string;
  map: (raw: Raw) => Lead;
};

const clean = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

export function formatPhone(phone?: string) {
  let digits = clean(phone).replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('995')) digits = digits.slice(3);
  if (digits.length === 9 && digits.startsWith('5')) return `+995 ${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
  return clean(phone);
}

export function phoneHref(phone?: string) {
  const digits = clean(phone).replace(/\D/g, '');
  if (digits.length === 9 && digits.startsWith('5')) return `tel:+995${digits}`;
  if (digits.length === 12 && digits.startsWith('995')) return `tel:+${digits}`;
  return phone ? `tel:${phone}` : '';
}

function parseDate(raw: unknown): string | number | undefined {
  if (typeof raw === 'string' || typeof raw === 'number') return raw;
  if (raw && typeof raw === 'object' && '$date' in raw) return (raw as { $date?: string | number }).$date;
  return undefined;
}

const base = (r: Raw) => {
  const id = String(r.id || r._id || '');
  return {
    id,
    key: id,
    phone: clean(r.phone),
    date: parseDate(r.createdAt),
    search: Object.values(r).filter((v) => typeof v === 'string' || typeof v === 'number').join(' ').toLowerCase(),
  };
};

const fullName = (r: Raw) => [r.firstName, r.lastName].map(clean).filter(Boolean).join(' ') || 'უცნობი';
const money = (v: unknown) => (v || v === 0 ? `${Number(v).toFixed(2)} ₾` : undefined);

/** Insurance, Auto1 and the exclusive offer only track whether we phoned. */
const calledState = (r: Raw) => {
  const toggle: Action = r.called
    ? { label: 'დასარეკად დაბრუნება', body: { called: false } }
    : { label: 'დავრეკე', body: { called: true } };
  return {
    state: (r.called ? 'done' : 'new') as State,
    stateLabel: r.called ? 'დარეკილია' : 'დასარეკია',
    next: r.called ? undefined : toggle,
    actions: [toggle],
    adminNote: String(r.adminNote || ''),
  };
};

const delivery: Source = {
  endpoint: '/delivery-leads',
  limit: 100,
  map: (r) => {
    const state: State = r.status === 'done' ? 'done' : r.status === 'processing' ? 'progress' : 'new';
    const processing = { label: 'დამუშავებაში', body: { status: 'processing' } };
    const done = { label: 'დასრულდა', body: { status: 'done' } };
    const items = (r.items || []) as { title?: string; quantity?: number; price?: number }[];
    return {
      ...base(r),
      name: clean(r.firstName) || 'უცნობი',
      what: r.productTitle || 'მიტანის მოთხოვნა',
      whatSub: r.itemDetails,
      state,
      stateLabel: { new: 'ახალი', progress: 'მუშავდება', done: 'დასრულდა' }[state],
      next: state === 'new' ? processing : state === 'progress' ? done : undefined,
      actions: [processing, done],
      details: [
        ['მისამართი', r.address],
        ['ჯამი', money(r.totalPrice || 0)],
        ['შეკვეთა', items.map((i) => `${i.title} × ${i.quantity || 1} · ${money(i.price || 0)}`).join('\n') || undefined],
        ['აღწერა', r.itemDetails],
      ],
    };
  },
};

const parts: Source = {
  endpoint: '/part-leads',
  limit: 100,
  statusPath: '/status',
  map: (r) => {
    const state: State = r.status === 'closed' ? 'done' : r.status === 'contacted' ? 'progress' : 'new';
    const contacted = { label: 'დაკავშირებულია', body: { status: 'contacted' } };
    const closed = { label: 'დაიხურა', body: { status: 'closed' } };
    return {
      ...base(r),
      name: r.userName || 'მომხმარებელი',
      phone: clean(r.userPhone),
      what: r.partTitle || 'ნაწილის მოთხოვნა',
      whatSub: [r.partBrand, r.partModel, r.partPrice].filter(Boolean).join(', '),
      image: r.partImage,
      state,
      stateLabel: { new: 'ახალი', progress: 'დაკავშირებული', done: 'დახურული' }[state],
      next: state === 'new' ? contacted : state === 'progress' ? closed : undefined,
      actions: [contacted, closed],
      details: [
        ['ფასი', r.partPrice],
        ['მარკა და მოდელი', [r.partBrand, r.partModel].filter(Boolean).join(' ')],
        ['კატეგორია', r.partCategory],
        ['ადგილი', r.partLocation],
        ['მომხმარებლის შენიშვნა', r.note],
        ['User ID', r.userId],
      ],
    };
  },
};

const productLabels: Record<string, string> = { motor: 'ავტოდაზღვევა', mtpl: 'MTPL', mtpl_premium: 'MTPL Premium' };

const insurance: Source = {
  endpoint: '/insurance-leads',
  limit: 200,
  map: (r) => ({
    ...base(r),
    ...calledState(r),
    name: fullName(r),
    what: productLabels[r.productType] || r.productType || 'დაზღვევა',
    whatSub: [r.planLabel || r.planKey, r.priceMonthly ? `${r.priceMonthly}₾/თვე` : ''].filter(Boolean).join(', '),
    details: [
      ['პაკეტი', r.planLabel || r.planKey],
      ['ფასი', [r.priceMonthly && `${r.priceMonthly}₾/თვე`, r.priceYearly && `${r.priceYearly}₾/წელი`].filter(Boolean).join(', ')],
      ['მანქანა', r.carInfo],
      ['პირადი №', r.personalId],
      ['ელ. ფოსტა', r.email],
      ['User ID', r.userId],
    ],
  }),
};

const auto1: Source = {
  endpoint: '/auto1-leads',
  limit: 200,
  map: (r) => ({
    ...base(r),
    ...calledState(r),
    name: fullName(r),
    what: 'Auto1-დან ჩამოყვანა',
    whatSub: r.note,
    details: [
      ['მომხმარებლის შენიშვნა', r.note],
      ['წყარო', r.source],
      ['User ID', r.userId],
    ],
  }),
};

const exclusive: Source = {
  endpoint: '/exclusive-offer-requests',
  limit: 50,
  paged: true,
  map: (r) => {
    const pid = String(r.personalId ?? '').replace(/\s/g, '');
    const b = base(r);
    return {
      ...b,
      ...calledState(r),
      key: pid ? `pid:${pid}` : `id:${b.id}`,
      name: fullName(r),
      what: 'საწვავის შეთავაზება',
      whatSub: r.personalId ? `პ/ნ ${r.personalId}` : undefined,
      details: [
        ['პირადი №', r.personalId],
        ['ელ. ფოსტა', r.email],
        ['გაგზავნის დრო', b.date ? new Date(b.date).toLocaleString('ka-GE', { timeZone: 'Asia/Tbilisi' }) : formatDate(b.date)],
        ['წყარო', r.source],
        ['User ID', r.userId],
      ],
    };
  },
};

export const sources = { delivery, parts, insurance, auto1, exclusive };
