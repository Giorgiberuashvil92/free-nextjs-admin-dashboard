"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { apiGetJson, apiPatch } from "@/lib/api";
import { Alert, Badge, Button, Drawer, PageHeader, Stats, Table, input, panel } from "@/components/panel/ui";

type Status = "new" | "processing" | "done";
type Item = { id?: string; title?: string; quantity?: number; price?: number };
type Order = {
  _id: string;
  firstName?: string;
  phone?: string;
  address?: string;
  userId?: string;
  productType?: string;
  productTitle?: string;
  itemDetails?: string;
  items?: Item[];
  totalPrice?: number;
  source?: string;
  status?: Status;
  adminNote?: string;
  createdAt?: string;
};

const labels: Record<Status, string> = { new: "ახალი", processing: "მუშავდება", done: "დასრულდა" };
const nextStatus: Partial<Record<Status, { value: Status; label: string }>> = {
  new: { value: "processing", label: "დამუშავების დაწყება" },
  processing: { value: "done", label: "დასრულებულად მონიშვნა" },
};
const tone = (status: Status) => (status === "done" ? "green" : status === "new" ? "orange" : "gray");
const statusOf = (order: Order): Status => (order.status && order.status in labels ? order.status : "new");
const money = (value: number) => `${value.toLocaleString("ka-GE", { maximumFractionDigits: 2 })} ₾`;
const itemsOf = (order: Order) => (order.items || []).filter((item) => item?.title);
const totalOf = (order: Order) =>
  Number(order.totalPrice) || itemsOf(order).reduce((sum, item) => sum + (item.price || 0) * (item.quantity || 1), 0);

/** The app writes "მანქანა: …" and "VIN: …" lines into itemDetails. */
function carOf(order: Order) {
  const text = order.itemDetails || "";
  const car = text.match(/მანქანა:\s*([^\n,]+)/)?.[1]?.trim();
  const vin = text.match(/VIN:\s*([A-HJ-NPR-Z0-9]{11,17})/i)?.[1]?.toUpperCase();
  return { car, vin };
}

function summary(order: Order) {
  const items = itemsOf(order);
  if (!items.length) return order.productTitle || order.itemDetails?.split("\n")[0] || "მიტანის მოთხოვნა";
  const first = items[0].title as string;
  return items.length > 1 ? `${first} და კიდევ ${items.length - 1}` : first;
}

function formatDate(value?: string) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("ka-GE", {
    timeZone: "Asia/Tbilisi", dateStyle: "medium", timeStyle: "short",
  }).format(date);
}

export default function ShopOrdersPage() {
  return (
    <Suspense>
      <ShopOrders />
    </Suspense>
  );
}

/** Shop orders (delivery leads). The status filter lives in the URL (?status=…), so the menu can link to "ახალი". */
function ShopOrders() {
  const router = useRouter();
  const pathname = usePathname();
  const requested = useSearchParams().get("status");
  const filter: "all" | Status = requested && requested in labels ? (requested as Status) : "all";
  const setFilter = (status: "all" | Status) =>
    router.replace(status === "all" ? pathname : `${pathname}?status=${status}`, { scroll: false });

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState("");
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiGetJson<{ data?: Order[] }>("/delivery-leads?limit=200");
      setOrders(Array.isArray(res.data) ? res.data : []);
    } catch {
      setError("შეკვეთები ვერ ჩაიტვირთა");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const counts = useMemo(() => {
    const result: Record<Status, number> = { new: 0, processing: 0, done: 0 };
    orders.forEach((order) => { result[statusOf(order)] += 1; });
    return result;
  }, [orders]);

  const stats = useMemo(() => {
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    const month = orders.filter((order) => order.createdAt && new Date(order.createdAt) >= monthStart);
    const priced = month.filter((order) => totalOf(order) > 0);
    const revenue = priced.reduce((sum, order) => sum + totalOf(order), 0);
    return { month: month.length, revenue, average: priced.length ? revenue / priced.length : 0 };
  }, [orders]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return orders.filter((order) => {
      if (filter !== "all" && statusOf(order) !== filter) return false;
      if (!needle) return true;
      return [order.firstName, order.phone, order.address, order.itemDetails, ...itemsOf(order).map((item) => item.title)]
        .some((value) => value?.toLowerCase().includes(needle));
    });
  }, [orders, filter, query]);

  const open = orders.find((order) => order._id === openId);
  const openOrder = (order: Order) => { setError(""); setNote(order.adminNote || ""); setOpenId(order._id); };

  const save = async (order: Order, body: { status?: Status; adminNote?: string }) => {
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      await apiPatch(`/delivery-leads/${order._id}`, body);
      setOrders((rows) => rows.map((row) => (row._id === order._id ? { ...row, ...body } : row)));
    } catch {
      setError("ცვლილება ვერ შეინახა");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader title="მაღაზიის შეკვეთები" description="ნაწილების კალათიდან და მიტანის მოთხოვნებიდან, ბოლო 200">
        <Button onClick={() => void load()} disabled={loading}>განახლება</Button>
      </PageHeader>

      <Stats items={[
        { label: "ახალი", value: counts.new, note: "ჯერ არავის დაურეკავს" },
        { label: "მუშავდება", value: counts.processing },
        { label: "ამ თვის შეკვეთები", value: stats.month },
        { label: "ამ თვის ბრუნვა", value: money(stats.revenue), note: stats.average ? `საშუალო ჩეკი ${money(stats.average)}` : undefined },
      ]} />

      <div className="flex flex-wrap items-center gap-2">
        {(["all", "new", "processing", "done"] as const).map((status) => (
          <Button key={status} small variant={filter === status ? "primary" : "secondary"} onClick={() => setFilter(status)}>
            {status === "all" ? "ყველა" : labels[status]} {status === "all" ? orders.length : counts[status]}
          </Button>
        ))}
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="სახელი, ტელეფონი ან ნაწილი"
          className={`${input} ml-auto w-full sm:w-72`}
        />
      </div>

      {error && !open && <Alert>{error}</Alert>}

      <div className={panel}>
        <Table
          head={["ვინ", "ტელეფონი", "შეკვეთა", "ჯამი", "მანქანა", "თარიღი", "სტატუსი"]}
          empty={visible.length ? undefined : loading ? "იტვირთება…" : "შეკვეთები არ მოიძებნა"}
        >
          {visible.map((order) => {
            const status = statusOf(order);
            const { car } = carOf(order);
            const total = totalOf(order);
            return (
              <tr key={order._id} className="cursor-pointer hover:bg-gray-50 dark:hover:bg-white/5" onClick={() => openOrder(order)}>
                <td className="font-medium">
                  <button type="button" className="text-left hover:text-brand-500">{order.firstName || "უცნობი"}</button>
                  {order.productType !== "cart_checkout" && <p className="text-xs font-normal text-gray-500">მოთხოვნა</p>}
                </td>
                <td className="whitespace-nowrap tabular-nums">
                  {order.phone
                    ? <a href={`tel:${order.phone}`} className="text-brand-500 hover:underline" onClick={(e) => e.stopPropagation()}>{order.phone}</a>
                    : "—"}
                </td>
                <td className="max-w-xs truncate">{summary(order)}</td>
                <td className="whitespace-nowrap tabular-nums">{total > 0 ? money(total) : "—"}</td>
                <td className="max-w-[180px] truncate">{car || "—"}</td>
                <td className="whitespace-nowrap">{formatDate(order.createdAt)}</td>
                <td><Badge tone={tone(status)}>{labels[status]}</Badge></td>
              </tr>
            );
          })}
        </Table>
      </div>

      {open && (() => {
        const status = statusOf(open);
        const items = itemsOf(open);
        const total = totalOf(open);
        const { car, vin } = carOf(open);
        const next = nextStatus[status];
        return (
          <Drawer title={open.firstName || "შეკვეთა"} onClose={() => setOpenId("")}>
            <div className="space-y-5 text-sm">
              {error && <Alert>{error}</Alert>}
              <div className="flex items-center gap-2">
                <Badge tone={tone(status)}>{labels[status]}</Badge>
                <span className="text-gray-500">{formatDate(open.createdAt)}</span>
              </div>

              {items.length > 0 ? (
                <div className="overflow-hidden rounded-xl border border-gray-200 dark:border-white/10">
                  {items.map((item, index) => (
                    <div key={`${item.id}-${index}`} className="flex items-start justify-between gap-3 border-b border-gray-100 px-4 py-3 last:border-b-0 dark:border-white/5">
                      <div className="min-w-0">
                        <p className="break-words text-gray-800 dark:text-white/90">{item.title}</p>
                        <p className="text-xs text-gray-500">{item.quantity || 1} ც{item.price ? ` × ${money(item.price)}` : ""}</p>
                      </div>
                      <p className="whitespace-nowrap tabular-nums">{item.price ? money(item.price * (item.quantity || 1)) : "—"}</p>
                    </div>
                  ))}
                  <div className="flex justify-between bg-gray-50 px-4 py-3 font-medium dark:bg-white/5">
                    <span>სულ</span>
                    <span className="tabular-nums">{total > 0 ? money(total) : "—"}</span>
                  </div>
                </div>
              ) : (
                open.itemDetails && <p className="whitespace-pre-line rounded-xl bg-gray-50 p-4 dark:bg-white/5">{open.itemDetails}</p>
              )}

              <dl className="space-y-3">
                {([
                  ["ტელეფონი", open.phone && <a href={`tel:${open.phone}`} className="text-brand-500 hover:underline">{open.phone}</a>],
                  ["მისამართი", open.address],
                  ["მანქანა", car],
                  ["VIN", vin && <span className="font-mono">{vin}</span>],
                  ["წყარო", open.productType === "cart_checkout" ? "კალათა" : open.productTitle || open.source],
                  ["User ID", open.userId],
                ] as [string, React.ReactNode][]).filter(([, value]) => value).map(([label, value]) => (
                  <div key={label}><dt className="text-gray-500">{label}</dt><dd className="break-words">{value}</dd></div>
                ))}
              </dl>

              <label className="block text-gray-500">შენიშვნა (მხოლოდ ადმინისთვის)
                <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={3} maxLength={1000} className={`${input} mt-1 w-full`} />
              </label>
              <div className="flex flex-wrap gap-2">
                {next && (
                  <Button variant="primary" disabled={saving} onClick={() => void save(open, { status: next.value })}>
                    {saving ? "ინახება…" : next.label}
                  </Button>
                )}
                <Button disabled={saving || note === (open.adminNote || "")} onClick={() => void save(open, { adminNote: note })}>
                  შენიშვნის შენახვა
                </Button>
              </div>
            </div>
          </Drawer>
        );
      })()}
    </div>
  );
}
