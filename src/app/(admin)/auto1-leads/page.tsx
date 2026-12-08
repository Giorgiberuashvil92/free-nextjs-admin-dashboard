"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { apiGetJson, apiPatch } from "@/lib/api";

type Auto1Lead = {
  id?: string;
  _id?: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
  note?: string;
  userId?: string;
  source?: string;
  adminNote?: string;
  called?: boolean;
  createdAt?: string;
};

type ListResponse = {
  success: boolean;
  data: Auto1Lead[];
  total: number;
  limit: number;
  offset: number;
};

const leadId = (lead: Auto1Lead) => String(lead.id || lead._id || "");

function formatDate(raw?: string) {
  if (!raw) return "-";
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("ka-GE", {
    timeZone: "Asia/Tbilisi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export default function Auto1LeadsPage() {
  const [rows, setRows] = useState<Auto1Lead[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState<Record<string, boolean>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiGetJson<ListResponse>("/auto1-leads?limit=200");
      if (!res.success) {
        setError("ჩატვირთვა ვერ მოხერხდა");
        return;
      }
      setRows((res.data || []).map((lead) => ({ ...lead, id: lead.id || lead._id })));
      setTotal(res.total || 0);
      setNoteDrafts({});
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "ჩატვირთვა ვერ მოხერხდა");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filteredRows = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter((lead) =>
      [
        lead.firstName,
        lead.lastName,
        lead.phone,
        lead.note,
        lead.userId,
        lead.source,
        lead.adminNote,
      ].some((value) => String(value || "").toLowerCase().includes(term)),
    );
  }, [query, rows]);

  const setCalled = async (lead: Auto1Lead, called: boolean) => {
    const id = leadId(lead);
    if (!id) return;
    setSaving((prev) => ({ ...prev, [`called:${id}`]: true }));
    setError("");
    try {
      await apiPatch(`/auto1-leads/${id}`, { called });
      setRows((list) => list.map((item) => (leadId(item) === id ? { ...item, called } : item)));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "შენახვა ვერ მოხერხდა");
    } finally {
      setSaving((prev) => {
        const next = { ...prev };
        delete next[`called:${id}`];
        return next;
      });
    }
  };

  const saveNote = async (lead: Auto1Lead) => {
    const id = leadId(lead);
    if (!id) return;
    const adminNote = noteDrafts[id] ?? lead.adminNote ?? "";
    setSaving((prev) => ({ ...prev, [`note:${id}`]: true }));
    setError("");
    try {
      await apiPatch(`/auto1-leads/${id}`, { adminNote });
      setRows((list) => list.map((item) => (leadId(item) === id ? { ...item, adminNote } : item)));
      setNoteDrafts((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "შენახვა ვერ მოხერხდა");
    } finally {
      setSaving((prev) => {
        const next = { ...prev };
        delete next[`note:${id}`];
        return next;
      });
    }
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900 dark:text-white">
            Auto1 მოთხოვნები
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Marte აპიდან გამოგზავნილი Auto1.Ge ტრანსპორტირების განაცხადები.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="ძებნა: სახელი, ტელეფონი..."
            className="w-72 rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-blue-500 dark:border-gray-700 dark:bg-gray-900"
          />
          <button
            type="button"
            onClick={load}
            className="rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200"
          >
            განახლება
          </button>
          <span className="rounded-full bg-gray-100 px-3 py-1 text-sm text-gray-700 dark:bg-gray-800 dark:text-gray-200">
            {loading ? "იტვირთება..." : `${filteredRows.length}/${total} მოთხოვნა`}
          </span>
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-left text-gray-600 dark:bg-gray-800 dark:text-gray-300">
            <tr>
              <th className="px-4 py-3">თარიღი</th>
              <th className="px-4 py-3">კონტაქტი</th>
              <th className="px-4 py-3">კომენტარი</th>
              <th className="px-4 py-3">სტატუსი</th>
              <th className="px-4 py-3">შენიშვნა</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
            {loading ? (
              <tr>
                <td className="px-4 py-8 text-center text-gray-500" colSpan={5}>
                  იტვირთება...
                </td>
              </tr>
            ) : filteredRows.length === 0 ? (
              <tr>
                <td className="px-4 py-8 text-center text-gray-500" colSpan={5}>
                  მოთხოვნები ჯერ არ არის
                </td>
              </tr>
            ) : (
              filteredRows.map((lead) => {
                const id = leadId(lead);
                const fullName = [lead.firstName, lead.lastName].filter(Boolean).join(" ");
                const calledSaving = saving[`called:${id}`];
                const noteSaving = saving[`note:${id}`];

                return (
                  <tr key={id} className={lead.called ? "bg-emerald-50/40 dark:bg-emerald-950/10" : ""}>
                    <td className="whitespace-nowrap px-4 py-3 text-gray-600 dark:text-gray-300">
                      {formatDate(lead.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-gray-900 dark:text-white">
                        {fullName || "უცნობი"}
                      </div>
                      {lead.phone ? (
                        <a href={`tel:${lead.phone}`} className="text-blue-600 hover:underline">
                          {lead.phone}
                        </a>
                      ) : (
                        <div className="text-gray-400">ტელეფონი არ არის</div>
                      )}
                      {lead.userId ? (
                        <div className="text-xs text-gray-400">userId: {lead.userId}</div>
                      ) : null}
                      {lead.source ? (
                        <div className="text-xs text-gray-400">{lead.source}</div>
                      ) : null}
                    </td>
                    <td className="max-w-xs px-4 py-3 text-gray-700 dark:text-gray-200">
                      {lead.note?.trim() ? lead.note : <span className="text-gray-400">—</span>}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        disabled={calledSaving}
                        onClick={() => setCalled(lead, !lead.called)}
                        className={`rounded-lg px-3 py-2 text-xs font-medium ${
                          lead.called
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-red-50 text-red-700"
                        } disabled:opacity-60`}
                      >
                        {calledSaving ? "ინახება..." : lead.called ? "დარეკილია" : "დასარეკია"}
                      </button>
                    </td>
                    <td className="min-w-72 px-4 py-3">
                      <textarea
                        value={noteDrafts[id] ?? lead.adminNote ?? ""}
                        onChange={(event) =>
                          setNoteDrafts((prev) => ({ ...prev, [id]: event.target.value }))
                        }
                        rows={2}
                        className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-blue-500 dark:border-gray-700 dark:bg-gray-950"
                        placeholder="Admin note..."
                      />
                      <button
                        type="button"
                        disabled={noteSaving}
                        onClick={() => saveNote(lead)}
                        className="mt-2 rounded-lg bg-black px-3 py-2 text-xs font-medium text-white disabled:opacity-60 dark:bg-white dark:text-black"
                      >
                        {noteSaving ? "ინახება..." : "შენახვა"}
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
