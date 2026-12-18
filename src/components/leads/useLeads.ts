'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiGetJson, apiPatch } from '@/lib/api';
import type { Lead, Raw, Source } from './sources';

const message = (e: unknown) => (e && typeof e === 'object' && 'message' in e ? String((e as { message?: string }).message) : 'შეცდომა');

export function useLeads(source: Source) {
  const [rows, setRows] = useState<Raw[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<Raw>();
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const page = source.paged ? `&offset=${offset}` : '';
      const res = await apiGetJson<{ success?: boolean; data?: Raw[]; total?: number; stats?: Raw }>(`${source.endpoint}?limit=${source.limit}${page}`);
      if (res.success === false) throw new Error('ჩატვირთვა ვერ მოხერხდა');
      setRows(res.data || []);
      setTotal(res.total ?? res.data?.length ?? 0);
      setStats(res.stats);
    } catch (e) {
      setError(message(e));
    } finally {
      setLoading(false);
    }
  }, [source, offset]);

  useEffect(() => {
    load();
  }, [load]);

  const leads = rows
    .map(source.map)
    .sort((a, b) => new Date(b.date ?? 0).getTime() - new Date(a.date ?? 0).getTime());

  /** Returns true when saved. A status change uses the source's status route; a note never does. */
  const save = async (lead: Lead, body: Raw) => {
    if (!lead.id) return false;
    setBusy(lead.id);
    setError('');
    try {
      await apiPatch(`${source.endpoint}/${lead.id}${'status' in body ? source.statusPath || '' : ''}`, body);
      setRows((list) => list.map((r) => (source.map(r).key === lead.key ? { ...r, ...body } : r)));
      return true;
    } catch (e) {
      setError(message(e));
      return false;
    } finally {
      setBusy('');
    }
  };

  return { source, leads, total, stats, offset, setOffset, loading, busy, error, setError, load, save };
}

export type LeadsState = ReturnType<typeof useLeads>;
