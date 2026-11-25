"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type Status = "pending_payment" | "paid" | "processing" | "shipped" | "delivered";
type Order = {
  _id: string;
  userId: string;
  recipient: string;
  phone: string;
  city: string;
  address: string;
  notes?: string;
  zone: "tbilisi" | "outside";
  deliveryFee: number;
  status: Status;
  tracking?: string;
  paidAt?: string;
  createdAt?: string;
};

const labels: Record<Status, string> = {
  pending_payment: "გადახდის მოლოდინში",
  paid: "გადახდილია",
  processing: "მზადდება",
  shipped: "გზაშია",
  delivered: "ჩაბარებულია",
};
const nextStatus: Partial<Record<Status, { value: Status; label: string }>> = {
  paid: { value: "processing", label: "მომზადების დაწყება" },
  processing: { value: "shipped", label: "გაგზავნილად მონიშვნა" },
  shipped: { value: "delivered", label: "ჩაბარებულად მონიშვნა" },
};
function formatDate(value?: string) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("ka-GE", {
    timeZone: "Asia/Tbilisi", dateStyle: "medium", timeStyle: "short",
  }).format(date);
}

export default function ObdOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [filter, setFilter] = useState<"all" | Status>("all");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [tracking, setTracking] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/obd-orders", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok || !Array.isArray(data)) throw new Error(data.message || "შეკვეთები ვერ ჩაიტვირთა");
      setOrders(data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "შეკვეთები ვერ ჩაიტვირთა");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const visible = useMemo(() => filter === "all" ? orders : orders.filter((order) => order.status === filter), [orders, filter]);
  const update = async (order: Order) => {
    const next = nextStatus[order.status];
    if (!next || saving) return;
    const parcel = (tracking[order._id] ?? order.tracking ?? "").trim();
    if (next.value === "shipped" && !parcel) { setError("გაგზავნამდე მიუთითე გზავნილის ნომერი."); return; }
    setSaving(order._id);
    setError("");
    try {
      const response = await fetch(`/api/admin/obd-orders/${order._id}/status`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next.value, ...(next.value === "shipped" ? { tracking: parcel } : {}) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "სტატუსი ვერ შეიცვალა");
      setOrders((rows) => rows.map((row) => row._id === order._id ? data : row));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "სტატუსი ვერ შეიცვალა");
    } finally {
      setSaving(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-2xl font-semibold text-gray-900 dark:text-white">OBD სკანერის შეკვეთები</h1><p className="mt-1 text-sm text-gray-500">ფიზიკური მოწყობილობების მიწოდება · ბოლო 200 შეკვეთა</p></div>
        <button type="button" onClick={() => void load()} className="rounded-lg border border-gray-200 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">განახლება</button>
      </div>
      <div className="flex flex-wrap gap-2">
        {(["all", "pending_payment", "paid", "processing", "shipped", "delivered"] as const).map((status) => (
          <button key={status} type="button" onClick={() => setFilter(status)} className={`rounded-full border px-3 py-1.5 text-sm ${filter === status ? "border-indigo-600 bg-indigo-600 text-white" : "border-gray-200 bg-white text-gray-600"}`}>
            {status === "all" ? "ყველა" : labels[status]} ({status === "all" ? orders.length : orders.filter((order) => order.status === status).length})
          </button>
        ))}
      </div>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {loading ? <p className="text-sm text-gray-500">იტვირთება…</p> : visible.length === 0 ? <p className="rounded-2xl border border-gray-200 bg-white p-6 text-sm text-gray-500">შეკვეთები არ მოიძებნა.</p> : (
        <div className="grid gap-4 xl:grid-cols-2">
          {visible.map((order) => <article key={order._id} className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div><h2 className="font-semibold text-gray-900 dark:text-white">{order.recipient}</h2><p className="text-xs text-gray-500">{formatDate(order.createdAt)} · {order.userId}</p></div>
              <span className={`rounded-full px-3 py-1 text-xs font-medium ${order.status === "pending_payment" ? "bg-amber-50 text-amber-700" : order.status === "delivered" ? "bg-green-50 text-green-700" : "bg-indigo-50 text-indigo-700"}`}>{labels[order.status] || order.status}</span>
            </div>
            <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-gray-500">ტელეფონი</dt><dd><a href={`tel:${order.phone}`} className="font-medium text-indigo-600">{order.phone}</a></dd></div>
              <div><dt className="text-gray-500">მიწოდება</dt><dd className="font-medium text-gray-900 dark:text-white">{order.deliveryFee} ₾ · {order.zone === "tbilisi" ? "თბილისი" : "სხვა ქალაქი / სოფელი"}</dd></div>
              <div className="sm:col-span-2"><dt className="text-gray-500">მისამართი</dt><dd className="font-medium text-gray-900 dark:text-white">{order.city}, {order.address}</dd></div>
              {order.notes && <div className="sm:col-span-2"><dt className="text-gray-500">მითითება</dt><dd className="text-gray-900 dark:text-white">{order.notes}</dd></div>}
              {order.paidAt && <div><dt className="text-gray-500">გადახდილია</dt><dd>{formatDate(order.paidAt)}</dd></div>}
              {order.tracking && <div><dt className="text-gray-500">გზავნილის ნომერი</dt><dd>{order.tracking}</dd></div>}
            </dl>
            {nextStatus[order.status] && <div className="mt-4 flex flex-wrap items-end gap-2 border-t border-gray-100 pt-4">
              {order.status === "processing" && <label className="flex-1 text-xs text-gray-500">გზავნილის ნომერი<input value={tracking[order._id] ?? order.tracking ?? ""} onChange={(event) => setTracking((prev) => ({ ...prev, [order._id]: event.target.value }))} maxLength={200} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-900" /></label>}
              <button type="button" disabled={saving !== null} onClick={() => void update(order)} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">{saving === order._id ? "ინახება…" : nextStatus[order.status]?.label}</button>
            </div>}
          </article>)}
        </div>
      )}
    </div>
  );
}
