'use client';

import React, { useState } from 'react';
import { apiGetJson } from '@/lib/api';
import { Button } from '@/components/panel/ui';

type Row = { firstName: string; lastName: string; personalId: string; phone: string; email: string };
type Scope = 'all' | 'today' | 'yesterday';

const cell = (s: string) => {
  const t = String(s ?? '');
  return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};

/** UTF-8 BOM + `;` — Excel-ში (განსაკუთრებით EU ლოკალით) ქართული ტექსტი სწორად იხსნება. */
const toCsv = (rows: Row[]) =>
  `\uFEFF${[
    ['სახელი', 'გვარი', 'პირადი №', 'ტელეფონი', 'ელ. ფოსტა'].join(';'),
    ...rows.map((r) => [r.firstName, r.lastName, r.personalId, r.phone, r.email].map(cell).join(';')),
  ].join('\r\n')}`;

/** Downloads one row per person (unique personal number). */
export default function ExclusiveExport({ onError }: { onError: (message: string) => void }) {
  const [busy, setBusy] = useState<Scope | null>(null);

  const run = async (scope: Scope) => {
    setBusy(scope);
    onError('');
    try {
      const res = await apiGetJson<{ success: boolean; data: Row[] }>(`/exclusive-offer-requests/unique-list?scope=${scope}`);
      if (!res.success || !Array.isArray(res.data)) throw new Error('ექსპორტი ვერ მოხერხდა');
      const url = URL.createObjectURL(new Blob([toCsv(res.data)], { type: 'text/csv;charset=utf-8;' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `exclusive-offer-unique-${scope}-${new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Tbilisi' })}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      onError(e instanceof Error ? e.message : 'ექსპორტი ვერ მოხერხდა');
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      {([['all', 'CSV: ყველა'], ['today', 'CSV: დღეს'], ['yesterday', 'CSV: გუშინ']] as const).map(([scope, label]) => (
        <Button key={scope} disabled={busy !== null} onClick={() => run(scope)}>
          {busy === scope ? 'იწერება…' : label}
        </Button>
      ))}
    </>
  );
}
