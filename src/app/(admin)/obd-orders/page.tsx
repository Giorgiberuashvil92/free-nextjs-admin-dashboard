"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Alert, Badge, Button, Drawer, PageHeader, Table, input, panel } from "@/components/panel/ui";

type Status = "pending_payment" | "paid" | "processing" | "shipped" | "delivered";
const carLabel = (order: { carMake?: string; carModel?: string; carYear?: number }) =>
  [order.carMake, order.carModel, order.carYear].filter(Boolean).join(" ");

type Order = {
  _id: string;
  userId: string;
  recipient: string;
  phone: string;
  city: string;
  address: string;
  notes?: string;
  carMake?: string;
  carModel?: string;
  carYear?: number;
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
  return (
    <Suspense>
      <ObdOrders />
    </Suspense>
  );
}

/** The status filter lives in the URL (?status=…), so the menu can link to "OBD მოთხოვნა". */
function ObdOrders() {
  const router = useRouter();
  const pathname = usePathname();
  const requested = useSearchParams().get("status");
  const filter: "all" | Status = requested && requested in labels ? (requested as Status) : "all";
  const setFilter = (status: "all" | Status) =>
    router.replace(status === "all" ? pathname : `${pathname}?status=${status}`, { scroll: false });
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [tracking, setTracking] = useState<Record<string, string>>({});
  const [openId, setOpenId] = useState("");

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

  const open = orders.find((order) => order._id === openId);
  const statusTone = (status: Status) => (status === "delivered" ? "green" : status === "paid" ? "orange" : "gray");

  return (
    <div className="space-y-5">
      <PageHeader title="OBD სკანერის შეკვეთები" description="ფიზიკური მოწყობილობების მიწოდება, ბოლო 200 შეკვეთა">
        <Button onClick={() => void load()} disabled={loading}>განახლება</Button>
      </PageHeader>
      <div className="flex flex-wrap gap-2">
        {(["all", "pending_payment", "paid", "processing", "shipped", "delivered"] as const).map((status) => (
          <Button key={status} small variant={filter === status ? "primary" : "secondary"} onClick={() => setFilter(status)}>
            {status === "all" ? "ყველა" : labels[status]} {status === "all" ? orders.length : orders.filter((order) => order.status === status).length}
          </Button>
        ))}
      </div>
      {error && !open && <Alert>{error}</Alert>}
      <div className={panel}>
        <Table head={["ვინ", "ტელეფონი", "მანქანა", "სად", "თარიღი", "სტატუსი"]} empty={visible.length ? undefined : loading ? "იტვირთება…" : "შეკვეთები არ მოიძებნა"}>
          {visible.map((order) => (
            <tr key={order._id} className="cursor-pointer hover:bg-gray-50 dark:hover:bg-white/5" onClick={() => { setError(""); setOpenId(order._id); }}>
              <td className="font-medium"><button type="button" className="text-left hover:text-brand-500">{order.recipient}</button></td>
              <td className="whitespace-nowrap tabular-nums"><a href={`tel:${order.phone}`} className="text-brand-500 hover:underline" onClick={(e) => e.stopPropagation()}>{order.phone}</a></td>
              <td className="whitespace-nowrap">{carLabel(order) || "—"}</td>
              <td className="max-w-xs truncate">{order.city}, {order.address}</td>
              <td className="whitespace-nowrap">{formatDate(order.createdAt)}</td>
              <td><Badge tone={statusTone(order.status)}>{labels[order.status] || order.status}</Badge></td>
            </tr>
          ))}
        </Table>
      </div>

      {open && (
        <Drawer title={open.recipient} onClose={() => setOpenId("")}>
          <div className="space-y-5 text-sm">
            {error && <Alert>{error}</Alert>}
            <Badge tone={statusTone(open.status)}>{labels[open.status] || open.status}</Badge>
            <dl className="space-y-3">
              {([
                ["ტელეფონი", open.phone],
                ["მანქანა", carLabel(open)],
                ["მისამართი", `${open.city}, ${open.address}`],
                ["მიწოდება", `${open.deliveryFee} ₾, ${open.zone === "tbilisi" ? "თბილისი" : "სხვა ქალაქი / სოფელი"}`],
                ["მითითება", open.notes],
                ["შეიკვეთა", formatDate(open.createdAt)],
                ["გადახდილია", open.paidAt && formatDate(open.paidAt)],
                ["გზავნილის ნომერი", open.tracking],
                ["User ID", open.userId],
              ] as [string, string | undefined][]).filter(([, value]) => value).map(([label, value]) => (
                <div key={label}><dt className="text-gray-500">{label}</dt><dd className="break-words">{value}</dd></div>
              ))}
            </dl>
            {open.status === "processing" && (
              <label className="block text-gray-500">გზავნილის ნომერი
                <input value={tracking[open._id] ?? open.tracking ?? ""} onChange={(event) => setTracking((prev) => ({ ...prev, [open._id]: event.target.value }))} maxLength={200} className={`${input} mt-1 w-full`} />
              </label>
            )}
            {nextStatus[open.status] && (
              <Button variant="primary" disabled={saving !== null} onClick={() => void update(open)}>
                {saving === open._id ? "ინახება…" : nextStatus[open.status]?.label}
              </Button>
            )}
          </div>
        </Drawer>
      )}
    </div>
  );
}
