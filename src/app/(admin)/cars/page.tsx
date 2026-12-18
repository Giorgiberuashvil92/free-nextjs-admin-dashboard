'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { API_BASE, apiGetJson } from '@/lib/api';
import { Alert, Badge, Button, Drawer, formatDate, input, PageHeader, panel, Stats, Table } from '@/components/panel/ui';

interface User {
  id?: string;
  phone?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
}
interface Reminder {
  id: string;
  title: string;
  reminderDate: string;
  isCompleted: boolean;
  isUrgent: boolean;
}
interface FuelEntry {
  id: string;
  date: string;
  liters: number;
  totalPrice: number;
  mileage: number;
}
interface Car {
  id?: string;
  _id?: string;
  userId?: string;
  make?: string;
  model?: string;
  year?: number;
  plateNumber?: string;
  imageUri?: string;
  lastService?: string;
  nextService?: string;
  mileage?: number;
  color?: string;
  vin?: string;
  isActive?: boolean;
  createdAt?: string;
  user?: User | null;
  reminders?: { list: Reminder[]; stats: { total: number; pending: number; urgent: number } };
  fuelEntries?: { list: FuelEntry[]; stats: { totalEntries: number; totalLiters: number; totalSpent: number } };
}

const PAGE = 50;
const PUSH_SCREEN_BY_TYPE = {
  fuel_discount: { screen: 'ExclusiveFuelOffer', label: 'საწვავის შეთავაზება' },
  new_offer: { screen: 'OfferDetails', label: 'შეთავაზებები' },
  garage_reminder: { screen: 'Garage', label: 'გარაჟი' },
  general: { screen: 'Notifications', label: 'შეტყობინებები' },
};
type PushType = keyof typeof PUSH_SCREEN_BY_TYPE;

const fullName = (user?: User | null) => [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim();
const carName = (car: Car) => `${car.make || '—'} ${car.model || ''}`.trim();

function fillTemplate(template: string, car: Car, user: User): string {
  const firstName = (user.firstName || '').trim();
  const patron = firstName || 'მომხმარებელო';
  const values: Record<string, string> = {
    firstName,
    lastName: (user.lastName || '').trim(),
    name: fullName(user) || patron,
    patronName: patron,
    make: (car.make || '').trim(),
    model: (car.model || '').trim(),
    brand: (car.make || '').trim(),
    year: car.year != null ? String(car.year) : '',
    plateNumber: (car.plateNumber || '').trim(),
  };
  return Object.entries(values).reduce((out, [key, value]) => out.split(`{{${key}}}`).join(value), template);
}

export default function CarsPage() {
  const [cars, setCars] = useState<Car[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [brand, setBrand] = useState('');
  const [shown, setShown] = useState(PAGE);
  const [selected, setSelected] = useState<Car | null>(null);
  const [campaign, setCampaign] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiGetJson<{ data?: Car[] } | Car[]>(`/garage/cars/all?t=${Date.now()}`);
      setCars(Array.isArray(res) ? res : res.data || []);
    } catch {
      setError('მანქანების ჩატვირთვა ვერ მოხერხდა');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const brands = useMemo(() => {
    const counts = new Map<string, number>();
    cars.forEach((c) => {
      const make = (c.make || '').trim();
      if (make) counts.set(make, (counts.get(make) || 0) + 1);
    });
    return [...counts].sort((a, b) => b[1] - a[1]);
  }, [cars]);

  const searched = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return cars;
    return cars.filter((c) =>
      [c.make, c.model, c.year, c.plateNumber, c.vin, c.userId, fullName(c.user), c.user?.phone, c.user?.email].some((v) =>
        String(v ?? '').toLowerCase().includes(q),
      ),
    );
  }, [cars, search]);
  const rows = brand ? searched.filter((c) => (c.make || '').trim() === brand) : searched;

  const owners = new Set(cars.map((c) => c.user?.id || c.userId).filter(Boolean)).size;
  const pending = cars.reduce((sum, c) => sum + (c.reminders?.stats.pending || 0), 0);
  const urgent = cars.reduce((sum, c) => sum + (c.reminders?.stats.urgent || 0), 0);
  const fuelEntries = cars.reduce((sum, c) => sum + (c.fuelEntries?.stats.totalEntries || 0), 0);
  const fuelSpent = cars.reduce((sum, c) => sum + (c.fuelEntries?.stats.totalSpent || 0), 0);

  return (
    <div className="space-y-6">
      <PageHeader title="მომხმარებლების მანქანები" description="ვის რა მანქანა ჰყავს, რა შეხსენებები და საწვავის ჩანაწერები აქვს">
        <Button onClick={load} disabled={loading}>{loading ? 'იტვირთება...' : 'განახლება'}</Button>
        <Button variant="primary" onClick={() => setCampaign(true)} disabled={!cars.length}>Push კამპანია</Button>
      </PageHeader>
      {error && <Alert>{error}</Alert>}

      <Stats
        items={[
          { label: 'მანქანა', value: cars.length, note: `აქტიური ${cars.filter((c) => c.isActive).length}` },
          { label: 'მფლობელი', value: owners, note: owners ? `საშუალოდ ${(cars.length / owners).toFixed(1)} მანქანა` : undefined },
          { label: 'შეუსრულებელი შეხსენება', value: pending, note: `გადაუდებელი ${urgent}` },
          { label: 'საწვავის ჩანაწერი', value: fuelEntries, note: `${Math.round(fuelSpent).toLocaleString('en-US')} ₾` },
        ]}
      />

      <div className={panel}>
        <div className="flex flex-wrap items-center gap-3 p-4">
          <input
            aria-label="ძებნა"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setShown(PAGE);
            }}
            placeholder="ნომერი, მოდელი, სახელი, ტელეფონი, VIN"
            className={`${input} min-w-64 flex-1`}
          />
          <select
            aria-label="ბრენდი"
            value={brand}
            onChange={(e) => {
              setBrand(e.target.value);
              setShown(PAGE);
            }}
            className={`${input} dark:bg-gray-900`}
          >
            <option value="">ყველა ბრენდი</option>
            {brands.map(([make, count]) => (
              <option key={make} value={make}>{make} ({count})</option>
            ))}
          </select>
          <span className="text-sm text-gray-500">ნაპოვნია {rows.length}</span>
        </div>
        <Table head={['მანქანა', 'ნომერი', 'მფლობელი', 'გარბენი', 'შეხსენებები', 'საწვავი', 'სტატუსი']} empty={!loading && !rows.length ? 'მანქანები ვერ მოიძებნა' : undefined}>
          {rows.slice(0, shown).map((car) => (
            <tr key={car.id || car._id} onClick={() => setSelected(car)} className="cursor-pointer hover:bg-gray-50 dark:hover:bg-white/5">
              <td>
                <div className="flex items-center gap-3">
                  {car.imageUri ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={car.imageUri} alt="" className="h-10 w-14 rounded-lg object-cover" />
                  ) : (
                    <div className="h-10 w-14 rounded-lg bg-gray-100 dark:bg-white/10" />
                  )}
                  <button type="button" className="text-left font-medium">
                    {carName(car)}
                    <div className="text-xs font-normal text-gray-500">{car.year || ''}</div>
                  </button>
                </div>
              </td>
              <td className="whitespace-nowrap">{car.plateNumber || '—'}</td>
              <td>
                <div>{fullName(car.user) || 'უსახელო'}</div>
                <div className="text-xs text-gray-500">{car.user?.phone || '—'}</div>
              </td>
              <td className="tabular-nums">{car.mileage ? `${car.mileage.toLocaleString('en-US')} კმ` : '—'}</td>
              <td>
                {car.reminders?.stats.urgent ? <Badge tone="red">გადაუდებელი {car.reminders.stats.urgent}</Badge> : car.reminders?.stats.total || '—'}
              </td>
              <td className="tabular-nums">{car.fuelEntries?.stats.totalSpent ? `${Math.round(car.fuelEntries.stats.totalSpent)} ₾` : '—'}</td>
              <td>{car.isActive === undefined ? '—' : <Badge tone={car.isActive ? 'green' : 'gray'}>{car.isActive ? 'აქტიური' : 'არააქტიური'}</Badge>}</td>
            </tr>
          ))}
        </Table>
        {shown < rows.length && (
          <button type="button" onClick={() => setShown((n) => n + PAGE)} className="p-4 text-sm text-brand-500">
            მეტის ჩვენება ({rows.length - shown})
          </button>
        )}
      </div>

      {selected && <CarDetails car={selected} others={cars.filter((c) => c !== selected && !!selected.userId && c.userId === selected.userId)} onOpen={setSelected} onClose={() => setSelected(null)} />}
      {campaign && <Campaign cars={searched} brands={brands.map(([make]) => make)} initial={brand} onClose={() => setCampaign(false)} />}
    </div>
  );
}

function Rows({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <dl className="divide-y divide-gray-100 text-sm dark:divide-gray-800">
      {items.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-4 py-2">
          <dt className="text-gray-500">{label}</dt>
          <dd className="break-all text-right">{value || '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

function CarDetails({ car, others, onOpen, onClose }: { car: Car; others: Car[]; onOpen: (c: Car) => void; onClose: () => void }) {
  return (
    <Drawer title={`${carName(car)} ${car.year || ''}`} onClose={onClose}>
      <div className="space-y-6">
        <Rows
          items={[
            ['მფლობელი', fullName(car.user)],
            ['ტელეფონი', car.user?.phone && <a className="text-brand-500" href={`tel:${car.user.phone}`}>{car.user.phone}</a>],
            ['ელფოსტა', car.user?.email],
            ['ნომერი', car.plateNumber],
            ['VIN', car.vin],
            ['ფერი', car.color],
            ['გარბენი', car.mileage ? `${car.mileage.toLocaleString('en-US')} კმ` : ''],
            ['ბოლო სერვისი', formatDate(car.lastService)],
            ['შემდეგი სერვისი', formatDate(car.nextService)],
            ['დაემატა', formatDate(car.createdAt)],
            ['მომხმარებლის ID', car.userId],
          ]}
        />
        {!!car.reminders?.list.length && (
          <section>
            <h3 className="mb-2 font-medium">შეხსენებები</h3>
            <ul className="space-y-2 text-sm">
              {car.reminders.list.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3">
                  <span>{r.title} <span className="text-gray-500">{formatDate(r.reminderDate)}</span></span>
                  <Badge tone={r.isCompleted ? 'green' : r.isUrgent ? 'red' : 'orange'}>{r.isCompleted ? 'შესრულდა' : r.isUrgent ? 'გადაუდებელი' : 'მოლოდინში'}</Badge>
                </li>
              ))}
            </ul>
          </section>
        )}
        {!!car.fuelEntries?.list.length && (
          <section>
            <h3 className="mb-2 font-medium">საწვავი</h3>
            <ul className="space-y-2 text-sm">
              {car.fuelEntries.list.map((f) => (
                <li key={f.id} className="flex justify-between gap-3 tabular-nums">
                  <span className="text-gray-500">{formatDate(f.date)}</span>
                  <span>{f.liters} ლ, {f.totalPrice} ₾</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {!!others.length && (
          <section>
            <h3 className="mb-2 font-medium">ამავე მფლობელის სხვა მანქანები</h3>
            <div className="flex flex-wrap gap-2">
              {others.map((c) => (
                <Button key={c.id || c._id} small onClick={() => onOpen(c)}>{carName(c)} {c.plateNumber}</Button>
              ))}
            </div>
          </section>
        )}
      </div>
    </Drawer>
  );
}

function Campaign({ cars, brands, initial, onClose }: { cars: Car[]; brands: string[]; initial: string; onClose: () => void }) {
  const [picked, setPicked] = useState<string[]>(initial ? [initial] : []);
  const [title, setTitle] = useState('შეთავაზება {{make}}-ის მფლობელებს');
  const [body, setBody] = useState('გამარჯობა {{patronName}}, გვინდა გაგიზიაროთ სპეციალური შეთავაზება შენს {{make}} {{model}}-ზე.');
  const [type, setType] = useState<PushType>('fuel_discount');
  const [excludePremium, setExcludePremium] = useState(false);
  const [sending, setSending] = useState(false);

  /** One message per owner, written from their first car of a chosen brand. */
  const recipients = useMemo(() => {
    const wanted = new Set(picked.map((b) => b.toLowerCase()));
    const byUser = new Map<string, { car: Car; user: User }>();
    for (const car of cars) {
      const make = (car.make || '').trim().toLowerCase();
      const userId = (car.userId || '').trim();
      if (!wanted.has(make) || !userId || !car.user || byUser.has(userId)) continue;
      byUser.set(userId, { car, user: car.user });
    }
    return [...byUser].map(([userId, value]) => ({ userId, ...value }));
  }, [cars, picked]);

  const send = async () => {
    if (!title.trim() || !body.trim()) return window.alert('შეიყვანე სათაური და ტექსტი.');
    const sample = recipients.slice(0, 2).map((r) => fillTemplate(body, r.car, r.user)).join('\n');
    if (!window.confirm(`გაიგზავნოს push ${recipients.length} მომხმარებელზე?\n\n${sample}`)) return;
    setSending(true);
    try {
      const res = await fetch(`${API_BASE}/notifications/broadcast-personalized`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: recipients.map((r) => ({ userId: r.userId, title: fillTemplate(title, r.car, r.user), body: fillTemplate(body, r.car, r.user) })),
          excludePremium,
          data: { type, screen: PUSH_SCREEN_BY_TYPE[type].screen, source: 'admin_garage_campaign', timestamp: new Date().toISOString() },
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.message || `HTTP ${res.status}`);
      window.alert(json.message || 'გაგზავნილია');
      onClose();
    } catch (e) {
      window.alert(e instanceof Error ? e.message : 'ვერ გაიგზავნა');
    } finally {
      setSending(false);
    }
  };

  return (
    <Drawer title="Push კამპანია ბრენდის მიხედვით" onClose={onClose}>
      <div className="space-y-4 text-sm">
        <div>
          <p className="mb-2 font-medium">ბრენდი</p>
          <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto">
            {brands.map((b) => (
              <Button key={b} small variant={picked.includes(b) ? 'primary' : 'secondary'} aria-pressed={picked.includes(b)} onClick={() => setPicked((p) => (p.includes(b) ? p.filter((x) => x !== b) : [...p, b]))}>
                {b}
              </Button>
            ))}
          </div>
        </div>
        <label className="block">
          <span className="mb-1 block font-medium">სათაური</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} className={`${input} w-full`} />
        </label>
        <label className="block">
          <span className="mb-1 block font-medium">ტექსტი</span>
          <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={4} className={`${input} w-full`} />
          <span className="mt-1 block text-xs text-gray-500">ცვლადები: {'{{patronName}} {{make}} {{model}} {{year}} {{plateNumber}}'}</span>
        </label>
        <label className="block">
          <span className="mb-1 block font-medium">დაჭერისას აპში გაიხსნას</span>
          <select value={type} onChange={(e) => setType(e.target.value as PushType)} className={`${input} w-full dark:bg-gray-900`}>
            {Object.entries(PUSH_SCREEN_BY_TYPE).map(([key, v]) => (
              <option key={key} value={key}>{v.label}</option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={excludePremium} onChange={(e) => setExcludePremium(e.target.checked)} />
          Premium მომხმარებლებს არ გაეგზავნოს
        </label>
        <p className="text-gray-500">მიმღები: {recipients.length}. ითვლება მხოლოდ სიაში ძებნით ნაჩვენები მანქანები.</p>
        <Button variant="primary" onClick={send} disabled={sending || !recipients.length}>{sending ? 'იგზავნება...' : 'გაგზავნა'}</Button>
      </div>
    </Drawer>
  );
}
