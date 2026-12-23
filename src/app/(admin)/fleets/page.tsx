'use client';

import { useCallback, useEffect, useState } from 'react';

interface Company {
  _id: string; name: string; taxId?: string; cars: number; carLimit: number;
  finesEnabled: boolean; smsEnabled?: boolean; isActive: boolean; ownerPhone?: string; ownerName?: string; createdAt: string;
  offerRequests?: { _id: string; title: string; createdAt?: string }[];
}
type Change = Partial<Pick<Company, 'finesEnabled' | 'smsEnabled' | 'isActive' | 'carLimit'>>;

async function api<T>(path = '', method = 'GET', data?: unknown): Promise<T> {
  const response = await fetch(`/api/fleet-companies${path}`, {
    method, headers: { 'Content-Type': 'application/json' },
    body: data ? JSON.stringify(data) : undefined, cache: 'no-store',
  });
  const result = await response.json();
  if (!response.ok) throw new Error(Array.isArray(result.message) ? result.message.join(', ') : result.message || 'მოქმედება ვერ შესრულდა');
  return result;
}

function Toggle({ on, label, disabled, onChange }: { on: boolean; label: string; disabled: boolean; onChange: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={onChange}
      className={`relative h-6 w-11 rounded-full transition-colors disabled:opacity-50 ${on ? 'bg-brand-500' : 'bg-gray-300 dark:bg-gray-700'}`}>
      <span className={`absolute left-0.5 top-0.5 size-5 rounded-full bg-white transition-transform ${on ? 'translate-x-5' : ''}`} />
    </button>
  );
}

export default function FleetsPage() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setCompanies(await api<Company[]>()); }
    catch (e) { setError(e instanceof Error ? e.message : 'ჩატვირთვა ვერ მოხერხდა'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function change(company: Company, data: Change) {
    setBusy(company._id); setError('');
    try {
      await api(`/${company._id}`, 'PATCH', data);
      setCompanies((current) => current.map((c) => (c._id === company._id ? { ...c, ...data } : c)));
    } catch (e) { setError(e instanceof Error ? e.message : 'შენახვა ვერ მოხერხდა'); }
    finally { setBusy(null); }
  }

  async function called(company: Company, id: string) {
    setBusy(company._id); setError('');
    try {
      await api(`/offer-requests/${id}`, 'PATCH', { called: true });
      setCompanies((current) => current.map((c) => (c._id === company._id ? { ...c, offerRequests: c.offerRequests?.filter((r) => r._id !== id) } : c)));
    } catch (e) { setError(e instanceof Error ? e.message : 'შენახვა ვერ მოხერხდა'); }
    finally { setBusy(null); }
  }
  const requests = companies.flatMap((company) => (company.offerRequests ?? []).map((request) => ({ company, request })));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">ავტოპარკები</h1>
        <p className="mt-1 text-sm text-gray-500">კომპანიები, რომლებიც ბიზნეს პანელში დარეგისტრირდნენ. ჯარიმების შემოწმება მხოლოდ აქედან ირთვება.</p>
      </div>
      {error && <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {requests.length > 0 && (
        <section className="rounded-xl border border-gray-200 bg-white p-4 text-sm text-gray-800 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-200">
          <h2 className="mb-2 text-base font-semibold">დასარეკია: შეთავაზებით დაინტერესდნენ ({requests.length})</h2>
          <ul className="divide-y divide-gray-100 dark:divide-gray-800">
            {requests.map(({ company, request }) => (
              <li key={request._id} className="flex flex-wrap items-center gap-x-5 gap-y-1 py-2.5">
                <span className="font-semibold">{company.name}</span>
                <a href={`tel:${company.ownerPhone}`} className="text-brand-500">{company.ownerPhone}</a>
                <span className="flex-1">{request.title}</span>
                {request.createdAt && <span className="text-gray-500">{new Date(request.createdAt).toLocaleDateString('ka-GE', { timeZone: 'Asia/Tbilisi' })}</span>}
                <button type="button" disabled={busy === company._id} onClick={() => void called(company, request._id)} className="rounded-lg border border-gray-300 px-3 py-1.5 font-medium disabled:opacity-50 dark:border-gray-700">დავრეკე</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {loading ? <p className="text-gray-500">იტვირთება...</p> : companies.length === 0 ? (
        !error && <p className="rounded-xl border border-dashed border-gray-300 p-10 text-center text-gray-500 dark:border-gray-700">ჯერ არცერთი კომპანია არ დარეგისტრირებულა.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
          <table className="w-full text-left text-sm text-gray-800 dark:text-gray-200">
            <thead className="border-b border-gray-200 text-gray-500 dark:border-gray-800">
              <tr>{['კომპანია', 'მფლობელი', 'მანქანები', 'ლიმიტი', 'ჯარიმები', 'SMS', 'წვდომა', 'თარიღი'].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {companies.map((c) => (
                <tr key={c._id}>
                  <td className="px-4 py-3"><span className="font-semibold">{c.name}</span>{c.taxId && <span className="block text-gray-500">{c.taxId}</span>}</td>
                  <td className="px-4 py-3">{c.ownerName}<span className="block text-gray-500">{c.ownerPhone}</span></td>
                  <td className="px-4 py-3">{c.cars}</td>
                  <td className="px-4 py-3">
                    <input type="number" min={0} max={5000} defaultValue={c.carLimit} aria-label={`${c.name}: მანქანების ლიმიტი`} disabled={busy === c._id}
                      onBlur={(e) => { const carLimit = Number(e.target.value); if (e.target.value && carLimit !== c.carLimit) void change(c, { carLimit }); }}
                      className="w-20 rounded-lg border border-gray-300 bg-transparent px-2 py-1.5 dark:border-gray-700" />
                  </td>
                  <td className="px-4 py-3"><Toggle on={c.finesEnabled} label={`${c.name}: ჯარიმების შემოწმება`} disabled={busy === c._id} onChange={() => void change(c, { finesEnabled: !c.finesEnabled })} /></td>
                  <td className="px-4 py-3"><Toggle on={Boolean(c.smsEnabled)} label={`${c.name}: SMS შეხსენებები`} disabled={busy === c._id} onChange={() => void change(c, { smsEnabled: !c.smsEnabled })} /></td>
                  <td className="px-4 py-3"><Toggle on={c.isActive} label={`${c.name}: პანელზე წვდომა`} disabled={busy === c._id} onChange={() => void change(c, { isActive: !c.isActive })} /></td>
                  <td className="px-4 py-3 whitespace-nowrap">{new Date(c.createdAt).toLocaleDateString('ka-GE', { timeZone: 'Asia/Tbilisi' })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
