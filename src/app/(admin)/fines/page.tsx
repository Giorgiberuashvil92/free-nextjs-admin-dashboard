'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiGet } from '@/lib/api';
import FinesPush from '@/components/fines/FinesPush';
import { Alert, Badge, Button, formatDate, input, PageHeader, panel, Stats, Table, Tabs } from '@/components/panel/ui';

const BACKEND_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  'https://marte-backend-production-90ea2225.up.railway.app';

function getClientApiBase(): string {
  if (typeof window !== 'undefined' && window.location.hostname === 'localhost') {
    return '/api/proxy';
  }
  return BACKEND_URL;
}

export default function FinesPage() {
  const [kind, setKind] = useState<'patrol' | 'municipal'>('patrol');
  return (
    <div className="space-y-6">
      <PageHeader title="ჯარიმები" description="რომელი მანქანები მოწმდება ჯარიმებზე და ვისია" />
      <Tabs value={kind} onChange={setKind} items={[{ key: 'patrol', label: 'საპატრულო' }, { key: 'municipal', label: 'მერია' }]} />
      {kind === 'patrol' ? <PatrolFines /> : <MunicipalFines />}
    </div>
  );
}

type SortKey = 'date' | 'fines';

/** ახალი თარიღი პირველი; უთარიღო ჩანაწერები ბოლოში */
function byNewest(a?: string, b?: string): number {
  return (Date.parse(b ?? '') || 0) - (Date.parse(a ?? '') || 0);
}

function SortSelect({ value, onChange, dateLabel }: { value: SortKey; onChange: (value: SortKey) => void; dateLabel: string }) {
  return (
    <select aria-label="დალაგება" value={value} onChange={(e) => onChange(e.target.value as SortKey)} className={`${input} dark:bg-gray-900`}>
      <option value="date">{dateLabel}</option>
      <option value="fines">ჯერ ყველაზე მეტი ჯარიმა</option>
    </select>
  );
}

interface SubscriptionRow {
  userId?: string;
  status?: string;
  planId?: string;
  nextBillingDate?: string;
  endDate?: string;
}

interface ActiveVehicleSA {
  id: number;
  vehicleNumber: string;
  techPassportNumber: string;
  addDate?: string;
}

interface SaRegistrationWithOwner {
  saVehicleId: number;
  userId: string;
  vehicleNumber: string;
  techPassportNumber: string;
  addDate?: string;
  owner?: { firstName?: string; lastName?: string } | null;
}

interface FineTotal {
  count: number;
  amount: number;
  checkedAt?: string;
}

function FineCell({ fines }: { fines?: FineTotal }) {
  if (!fines) return <span className="text-gray-400">—</span>;
  if (!fines.count) return <span className="text-gray-400">0</span>;
  return (
    <span className="whitespace-nowrap font-semibold text-error-600">
      {fines.count}
      {fines.amount > 0 && <span className="ml-1 text-xs font-normal">({Math.round(fines.amount * 100) / 100} ₾)</span>}
      {fines.checkedAt && <span className="block text-xs font-normal text-gray-500">{formatDate(fines.checkedAt)}</span>}
    </span>
  );
}

interface RegisteredVehicleWithOwner {
  fines?: FineTotal;
  _id: string;
  userId: string;
  vehicleNumber: string;
  techPassportNumber: string;
  saVehicleId: number;
  addDate?: string;
  isActive: boolean;
  mediaFile: boolean;
  createdAt: string;
  updatedAt: string;
  owner?: {
    id: string;
    phone: string;
    firstName?: string;
    lastName?: string;
    email?: string;
  } | null;
}

function normalizePlate(s: string): string {
  return (s || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

interface AdminDashboardResponse {
  active: ActiveVehicleSA[];
  vehicles: RegisteredVehicleWithOwner[];
  saRegistrations: SaRegistrationWithOwner[];
}

/** იგივე წესი, რაც ბექენდში: Premium გეგმა ან მოქმედი OBD, რომელიც Premium-საც შეიცავს */
function isPremiumSubscription(sub: SubscriptionRow): boolean {
  if (sub.status !== 'active') return false;
  const plan = (sub.planId || '').toLowerCase();
  if (plan === 'premium' || plan.startsWith('premium-')) return true;
  return plan.startsWith('obd') && Date.parse(sub.nextBillingDate || sub.endDate || '') > Date.now();
}

/** null: გამოწერები ვერ ჩაიტვირთა, ანუ Premium სტატუსი უცნობია */
async function fetchPremiumUserIds(): Promise<Set<string> | null> {
  try {
    const res = await fetch(`${getClientApiBase()}/subscriptions?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const raw = await res.json();
    const subs: SubscriptionRow[] = Array.isArray(raw) ? raw : raw?.data || [];
    return new Set(subs.filter(isPremiumSubscription).map((sub) => String(sub.userId ?? '')).filter(Boolean));
  } catch (e) {
    console.warn('Subscriptions fetch failed:', e);
    return null;
  }
}

function PremiumBadge({ userId, premiumUserIds }: { userId: string; premiumUserIds: Set<string> | null }) {
  if (!premiumUserIds) return <span className="text-gray-400">—</span>;
  const premium = premiumUserIds.has(userId);
  return <Badge tone={premium ? 'green' : 'orange'}>{premium ? 'Premium' : 'არა'}</Badge>;
}

function PatrolFines() {
  const [vehicles, setVehicles] = useState<RegisteredVehicleWithOwner[]>([]);
  const [activeSA, setActiveSA] = useState<ActiveVehicleSA[]>([]);
  const [saRegistrations, setSaRegistrations] = useState<SaRegistrationWithOwner[]>([]);
  const [loadedPremiumIds, setLoadedPremiumIds] = useState<Set<string> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [sort, setSort] = useState<SortKey>('date');
  /** ფილტრი: მხოლოდ არა-პრემიუმი + ჯარიმების მონიტორინგი ჩართული (isActive) */
  const [showNonPremiumMonitoredOnly, setShowNonPremiumMonitoredOnly] =
    useState(false);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [deleteSaId, setDeleteSaId] = useState('');
  const [deletingSaId, setDeletingSaId] = useState<number | null>(null);
  const [actionMessage, setActionMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const premiumUserIds = useMemo(() => loadedPremiumIds ?? new Set<string>(), [loadedPremiumIds]);

  const nonPremiumMonitoredStats = useMemo(() => {
    const list = vehicles.filter(
      (v) => v.isActive && !premiumUserIds.has(v.userId),
    );
    const userIds = new Set(list.map((v) => v.userId).filter(Boolean));
    return { vehicles: list.length, users: userIds.size };
  }, [vehicles, premiumUserIds]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [data, premiumIds] = await Promise.all([
        apiGet<AdminDashboardResponse>('/fines/vehicles/admin-dashboard'),
        fetchPremiumUserIds(),
      ]);

      setVehicles(Array.isArray(data?.vehicles) ? data.vehicles : []);
      setActiveSA(Array.isArray(data?.active) ? data.active : []);
      setSaRegistrations(Array.isArray(data?.saRegistrations) ? data.saRegistrations : []);
      setLoadedPremiumIds(premiumIds);
    } catch (e: unknown) {
      console.error('Error loading fines admin data:', e);
      setError(
        (e as Error)?.message ||
          'მონაცემების ჩატვირთვა ვერ მოხერხდა',
      );
      setVehicles([]);
      setActiveSA([]);
      setSaRegistrations([]);
      setLoadedPremiumIds(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const onFocus = () => load();
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', onFocus);
      return () => window.removeEventListener('focus', onFocus);
    }
  }, [load]);

  const isUserPremium = useCallback(
    (userId: string) => premiumUserIds.has(userId),
    [premiumUserIds],
  );

  const postSubscriptionAction = async (
    path: '/subscriptions/grant-premium' | '/subscriptions/revoke-premium',
    body: { phone?: string; userId: string; period?: 'monthly' | 'yearly' | 'lifetime' },
  ) => {
    const base = getClientApiBase();
    const response = await fetch(`${base}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.success === false) {
      throw new Error(result.message || result.error || 'მოთხოვნა ვერ შესრულდა');
    }
    return result;
  };

  const handleGrantPremium = async (vehicle: RegisteredVehicleWithOwner) => {
    const ownerLabel = vehicle.owner
      ? [vehicle.owner.firstName, vehicle.owner.lastName].filter(Boolean).join(' ') ||
        vehicle.owner.phone
      : vehicle.userId;

    if (
      !confirm(
        `ნამდვილად გსურთ Premium მიცემა?\n\nმფლობელი: ${ownerLabel}\nმანქანა: ${vehicle.vehicleNumber}`,
      )
    ) {
      return;
    }

    setBusyUserId(vehicle.userId);
    setActionMessage(null);
    try {
      await postSubscriptionAction('/subscriptions/grant-premium', {
        userId: vehicle.userId,
        phone: vehicle.owner?.phone,
        period: 'monthly',
      });
      setActionMessage({
        type: 'success',
        text: `Premium მიენიჭა: ${ownerLabel}`,
      });
      await load();
    } catch (e: unknown) {
      setActionMessage({
        type: 'error',
        text: (e as Error)?.message || 'Premium მიცემა ვერ მოხერხდა',
      });
    } finally {
      setBusyUserId(null);
    }
  };

  const handleRevokePremium = async (vehicle: RegisteredVehicleWithOwner) => {
    const ownerLabel = vehicle.owner
      ? [vehicle.owner.firstName, vehicle.owner.lastName].filter(Boolean).join(' ') ||
        vehicle.owner.phone
      : vehicle.userId;

    if (
      !confirm(
        `ნამდვილად გსურთ საბსქრიფშენის გაუქმება?\n\nმფლობელი: ${ownerLabel}\nმანქანა: ${vehicle.vehicleNumber}`,
      )
    ) {
      return;
    }

    setBusyUserId(vehicle.userId);
    setActionMessage(null);
    try {
      await postSubscriptionAction('/subscriptions/revoke-premium', {
        userId: vehicle.userId,
        phone: vehicle.owner?.phone,
      });
      setActionMessage({
        type: 'success',
        text: `საბსქრიფშენი გაუქმდა: ${ownerLabel}`,
      });
      await load();
    } catch (e: unknown) {
      setActionMessage({
        type: 'error',
        text: (e as Error)?.message || 'საბსქრიფშენის გაუქმება ვერ მოხერხდა',
      });
    } finally {
      setBusyUserId(null);
    }
  };

  const handleDeleteVehicleBySaId = async (saVehicleId?: number) => {
    const id = saVehicleId ?? Number(deleteSaId);
    if (!Number.isFinite(id) || id <= 0) {
      setActionMessage({
        type: 'error',
        text: 'შეიყვანე სწორი SA ID',
      });
      return;
    }

    if (!confirm(`ნამდვილად გსურს SA ID ${id}-ის წაშლა ჯარიმებიდან?`)) {
      return;
    }

    setDeletingSaId(id);
    setActionMessage(null);
    try {
      const base = getClientApiBase();
      const response = await fetch(`${base}/fines/vehicles/sa/${id}`, {
        method: 'DELETE',
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.success === false) {
        throw new Error(result.message || result.error || `HTTP error: ${response.status}`);
      }

      setActionMessage({
        type: 'success',
        text: `SA ID ${id} წაიშალა. SA delete: ${result.saDeleted ? 'კი' : 'არა'}, DB deactivated: ${result.dbDeactivated}, Subs cancelled: ${result.subscriptionsCancelled}`,
      });
      setDeleteSaId('');
      await load();
    } catch (e: unknown) {
      setActionMessage({
        type: 'error',
        text: (e as Error)?.message || 'SA ID-ით წაშლა ვერ შესრულდა',
      });
    } finally {
      setDeletingSaId(null);
    }
  };

  const filteredVehicles = vehicles.filter((vehicle) => {
    if (showNonPremiumMonitoredOnly) {
      if (!vehicle.isActive) return false;
      if (premiumUserIds.has(vehicle.userId)) return false;
    }
    const searchLower = searchTerm.toLowerCase();
    const ownerName = [vehicle.owner?.firstName, vehicle.owner?.lastName]
      .filter(Boolean)
      .join(' ');
    return (
      (vehicle.vehicleNumber || '').toLowerCase().includes(searchLower) ||
      (vehicle.techPassportNumber || '').toLowerCase().includes(searchLower) ||
      (vehicle.userId || '').toLowerCase().includes(searchLower) ||
      (vehicle.owner?.phone || '').toLowerCase().includes(searchLower) ||
      (ownerName || '').toLowerCase().includes(searchLower) ||
      (vehicle.owner?.email || '').toLowerCase().includes(searchLower)
    );
  }).sort((a, b) =>
    (sort === 'fines' ? (b.fines?.count ?? 0) - (a.fines?.count ?? 0) : 0) ||
    byNewest(a.addDate || a.createdAt, b.addDate || b.createdAt),
  );
  const sortedActiveSA = [...activeSA].sort((a, b) => byNewest(a.addDate, b.addDate));

  const getWhoAddedForSaVehicle = (saVehicleId: number): SaRegistrationWithOwner | null =>
    saRegistrations.find((r) => r.saVehicleId === saVehicleId) ?? null;

  const [view, setView] = useState<'vehicles' | 'sa'>('vehicles');
  const ownerName = (o?: { firstName?: string; lastName?: string } | null) => [o?.firstName, o?.lastName].filter(Boolean).join(' ');

  return (
    <div className="space-y-4">
      {actionMessage && <Alert tone={actionMessage.type === 'success' ? 'green' : 'red'}>{actionMessage.text}</Alert>}
      {error && <Alert>{error}</Alert>}
      <Stats
        items={[
          { label: 'რეგისტრირებული მანქანა', value: vehicles.length },
          { label: 'უფასოდ მონიტორინგზე', value: nonPremiumMonitoredStats.vehicles, note: `${nonPremiumMonitoredStats.users} მომხმარებელი Premium-ის გარეშე` },
          { label: 'SA-ში აქტიური', value: activeSA.length, note: 'სახელმწიფოს სისტემაში' },
          { label: 'სიაში ჩანს', value: view === 'sa' ? activeSA.length : filteredVehicles.length },
        ]}
      />

      <div className={panel}>
        <div className="flex flex-wrap items-center gap-3 p-4">
          <Button variant={view === 'vehicles' ? 'primary' : 'secondary'} onClick={() => setView('vehicles')}>ჩვენი ბაზა</Button>
          <Button variant={view === 'sa' ? 'primary' : 'secondary'} onClick={() => setView('sa')}>SA აქტივი</Button>
          {view === 'vehicles' && (
            <>
              <input aria-label="ძებნა" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="ნომერი, ტექ. პასპორტი, ტელეფონი, სახელი" className={`${input} min-w-64 flex-1`} />
              <SortSelect value={sort} onChange={setSort} dateLabel="ჯერ ახალი დამატებული" />
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input type="checkbox" checked={showNonPremiumMonitoredOnly} onChange={(e) => setShowNonPremiumMonitoredOnly(e.target.checked)} />
                მხოლოდ Premium-ის გარეშე, ჩართული მონიტორინგით
              </label>
            </>
          )}
          <Button onClick={load} disabled={loading} className="ml-auto">{loading ? 'იტვირთება...' : 'განახლება'}</Button>
        </div>

        {view === 'sa' ? (
          <Table head={['SA ID', 'ნომერი', 'ტექ. პასპორტი', 'დაემატა', 'ვინ დაამატა']} empty={!loading && !activeSA.length ? 'SA აქტივში ჩანაწერი არ არის' : undefined}>
            {sortedActiveSA.map((a) => {
              const reg = getWhoAddedForSaVehicle(a.id);
              return (
                <tr key={a.id}>
                  <td className="tabular-nums">{a.id}</td>
                  <td className="font-medium">{a.vehicleNumber}</td>
                  <td>{a.techPassportNumber}</td>
                  <td>{formatDate(a.addDate)}</td>
                  <td>{reg ? ownerName(reg.owner) || reg.userId : '—'}</td>
                </tr>
              );
            })}
          </Table>
        ) : (
          <Table head={['ნომერი', 'ტექ. პასპორტი', 'მფლობელი', 'ჯარიმა', 'SA ID', 'დაემატა', 'Premium', '']} empty={!loading && !filteredVehicles.length ? 'ჩანაწერები ვერ მოიძებნა' : undefined}>
            {filteredVehicles.map((vehicle) => {
              const premium = isUserPremium(vehicle.userId);
              const busy = busyUserId === vehicle.userId;
              return (
                <tr key={vehicle._id}>
                  <td className="whitespace-nowrap font-medium">{vehicle.vehicleNumber}</td>
                  <td>{vehicle.techPassportNumber}</td>
                  <td>
                    <div>{ownerName(vehicle.owner) || 'უსახელო'}</div>
                    <div className="text-xs text-gray-500">{vehicle.owner?.phone || vehicle.userId}</div>
                  </td>
                  <td className="tabular-nums"><FineCell fines={vehicle.fines} /></td>
                  <td className="tabular-nums">{vehicle.saVehicleId}</td>
                  <td>{formatDate(vehicle.addDate || vehicle.createdAt)}</td>
                  <td><PremiumBadge userId={vehicle.userId} premiumUserIds={loadedPremiumIds} /></td>
                  <td>
                    <div className="flex justify-end gap-2 whitespace-nowrap">
                      <Button small disabled={busy} onClick={() => (premium ? handleRevokePremium(vehicle) : handleGrantPremium(vehicle))}>
                        {busy ? '...' : premium ? 'Premium მოხსნა' : 'Premium მიცემა'}
                      </Button>
                      <a href={`/users?q=${encodeURIComponent(vehicle.userId)}`} className="rounded-lg border border-gray-300 px-2.5 py-1 text-xs font-medium dark:border-gray-700">მომხმარებელი</a>
                      <Button small variant="danger" disabled={deletingSaId === vehicle.saVehicleId} onClick={() => void handleDeleteVehicleBySaId(vehicle.saVehicleId)}>
                        {deletingSaId === vehicle.saVehicleId ? 'იშლება...' : 'წაშლა'}
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </Table>
        )}
      </div>

      <FinesPush
        kind="patrol"
        premiumUserIds={loadedPremiumIds}
        rows={filteredVehicles.map((v) => ({ userId: v.userId, name: v.owner?.firstName, count: v.fines?.count ?? 0, checkedAt: v.fines?.checkedAt }))}
      />

      <details className={`${panel} p-4 text-sm`}>
        <summary className="cursor-pointer font-medium">მანქანის წაშლა SA ID-ით</summary>
        <div className="mt-3 flex flex-wrap gap-3">
          <input aria-label="SA ID" type="number" value={deleteSaId} onChange={(e) => setDeleteSaId(e.target.value)} placeholder="SA ID" className={input} />
          <Button variant="danger" onClick={() => void handleDeleteVehicleBySaId()} disabled={deletingSaId !== null}>წაშლა</Button>
        </div>
      </details>
    </div>
  );
}

interface MunicipalVehicle {
  fines?: FineTotal;
  _id: string;
  userId: string;
  carId: string;
  vehicleNumber: string;
  isActive: boolean;
  lastSyncStatus: string;
  lastCheckedAt?: string;
  lastError?: string;
  owner?: { firstName?: string; lastName?: string; phone?: string } | null;
}

const statuses: Record<string, string> = {
  success: 'წარმატებული',
  not_found: 'ჯარიმა არ მოიძებნა',
  failed: 'შეცდომა',
  pending: 'მოლოდინში',
  refresh_due: 'განახლება საჭიროა',
};

function MunicipalFines() {
  const [vehicles, setVehicles] = useState<MunicipalVehicle[]>([]);
  const [premiumUserIds, setPremiumUserIds] = useState<Set<string> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState<SortKey>('date');
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [rows, premiumIds] = await Promise.all([
        apiGet<MunicipalVehicle[]>('/fines/protocol-fines/admin-vehicles'),
        fetchPremiumUserIds(),
      ]);
      setVehicles(rows);
      setPremiumUserIds(premiumIds);
    } catch {
      setError('მონაცემების ჩატვირთვა ვერ მოხერხდა. სცადეთ ხელახლა.');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return vehicles.filter((v) => (!status || v.lastSyncStatus === status) &&
      [v.vehicleNumber, v.userId, v.carId, v.owner?.firstName, v.owner?.lastName, v.owner?.phone]
        .some((value) => value?.toLowerCase().includes(query)));
  }, [vehicles, search, status]);
  const sorted = [...filtered].sort((a, b) =>
    (sort === 'fines' ? (b.fines?.count ?? 0) - (a.fines?.count ?? 0) : 0) ||
    byNewest(a.lastCheckedAt, b.lastCheckedAt),
  );
  const users = new Set(vehicles.map((v) => v.userId)).size;

  return (
    <div className="space-y-4">
      {error && <Alert>{error}</Alert>}
      <Stats
        items={[
          { label: 'მომხმარებელი', value: users },
          { label: 'მანქანის ჩანაწერი', value: vehicles.length },
          { label: 'აქტიური', value: vehicles.filter((v) => v.isActive).length },
          { label: 'შეცდომით', value: vehicles.filter((v) => v.lastSyncStatus === 'failed').length, note: 'ბოლო შემოწმება ვერ შესრულდა' },
        ]}
      />
      <div className={panel}>
        <div className="flex flex-wrap items-center gap-3 p-4">
          <input aria-label="ძებნა" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="სახელი, ტელეფონი, ნომერი" className={`${input} min-w-64 flex-1`} />
          <select aria-label="შემოწმების სტატუსი" value={status} onChange={(e) => setStatus(e.target.value)} className={`${input} dark:bg-gray-900`}>
            <option value="">ყველა სტატუსი</option>
            {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <SortSelect value={sort} onChange={setSort} dateLabel="ჯერ ახალი შემოწმებული" />
          <Button onClick={() => void load()} disabled={loading}>{loading ? 'იტვირთება...' : 'განახლება'}</Button>
        </div>
        <Table head={['ნომერი', 'მომხმარებელი', 'Premium', 'ჯარიმა', 'ჩანაწერი', 'ბოლო შედეგი', 'ბოლო შემოწმება']} empty={!loading && !filtered.length ? 'ჩანაწერები ვერ მოიძებნა' : undefined}>
          {sorted.map((v) => (
            <tr key={v._id}>
              <td className="whitespace-nowrap font-medium">{v.vehicleNumber}</td>
              <td>
                <div>{[v.owner?.firstName, v.owner?.lastName].filter(Boolean).join(' ') || 'უსახელო'}</div>
                <div className="text-xs text-gray-500">{v.owner?.phone || v.userId}</div>
              </td>
              <td><PremiumBadge userId={v.userId} premiumUserIds={premiumUserIds} /></td>
              <td className="tabular-nums"><FineCell fines={v.fines} /></td>
              <td><Badge tone={v.isActive ? 'green' : 'gray'}>{v.isActive ? 'აქტიური' : 'არააქტიური'}</Badge></td>
              <td>
                <Badge tone={v.lastSyncStatus === 'failed' ? 'red' : v.lastSyncStatus === 'success' ? 'green' : 'gray'}>{statuses[v.lastSyncStatus] || v.lastSyncStatus}</Badge>
                {v.lastError && <div className="mt-1 text-xs text-error-600">{v.lastError}</div>}
              </td>
              <td>{formatDate(v.lastCheckedAt)}</td>
            </tr>
          ))}
        </Table>
      </div>
      <FinesPush
        kind="municipal"
        premiumUserIds={premiumUserIds}
        rows={sorted.map((v) => ({ userId: v.userId, name: v.owner?.firstName, count: v.fines?.count ?? 0, checkedAt: v.lastCheckedAt }))}
      />
    </div>
  );
}
