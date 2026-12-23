"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { apiPost } from "@/lib/api";
import { Alert, Badge, Button, Drawer, PageHeader, Table, input, panel } from "@/components/panel/ui";

type Outcome = "success" | "failed" | "pending";
type Totals = { revenue: number; payments: number; payingUsers: number; averageCheck: number; failed: number; failureRate: number };
type Analytics = {
  totals: Totals & { newRevenue: number; renewalRevenue: number; newUsers: number };
  previous: Totals;
  products: { key: string; label: string; revenue: number; payments: number; users: number; fresh: number; renewals: number }[];
  months: { month: string; revenue: number; payments: number; newRevenue: number }[];
  days: { day: string; revenue: number; payments: number; failed: number }[];
  failures: { reason: string; count: number }[];
  topPayers: { userId: string; name: string; phone: string; revenue: number; payments: number; lastPaidAt: string }[];
  subscriptions: { planId: string; active: number; autoRenew: number; mrr: number }[];
  productLabels: Record<string, string>;
  pending: number;
};
type Transaction = {
  id: string; orderId: string; userId: string; name: string; phone: string; amount: number; outcome: Outcome; status: string;
  product: string; productLabel: string; description: string; recurring: boolean; reason?: string; date: string;
};

const ACCENT = "#5b4fd6";
const OUTCOMES: Record<Outcome, { label: string; tone: "green" | "red" | "gray" }> = {
  success: { label: "წარმატებული", tone: "green" },
  failed: { label: "უარყოფილი", tone: "red" },
  pending: { label: "დაუსრულებელი", tone: "gray" },
};
const PLAN_LABELS: Record<string, string> = { premium: "Premium", obd: "OBD" };
const REASONS: Record<string, string> = {
  insufficient_funds: "ბარათზე არ არის საკმარისი თანხა",
  expired_card: "ბარათს ვადა გაუვიდა",
  card_expired: "ბარათს ვადა გაუვიდა",
  declined: "ბანკმა უარყო",
  canceled_by_user: "მომხმარებელმა გააუქმა",
  cancelled_by_user: "მომხმარებელმა გააუქმა",
  expired: "გადახდის დრო ამოიწურა",
};

const money = (value: number) => `${value.toLocaleString("ka-GE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₾`;
const shortMoney = (value: number) => `${Math.round(value).toLocaleString("ka-GE")} ₾`;
const day = (date: Date) => new Date(date.getTime() + 4 * 3600000).toISOString().slice(0, 10);
const MONTHS = ["იან", "თებ", "მარ", "აპრ", "მაი", "ივნ", "ივლ", "აგვ", "სექ", "ოქტ", "ნოე", "დეკ"];
const monthLabel = (month: string) => `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(2, 4)}`;
const dayLabel = (value: string) => `${Number(value.slice(8, 10))} ${MONTHS[Number(value.slice(5, 7)) - 1]}`;
const dateTime = (value: string) => new Intl.DateTimeFormat("ka-GE", { timeZone: "Asia/Tbilisi", dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
const reasonLabel = (reason: string) => REASONS[reason.toLowerCase()] || reason;

type Preset = "7d" | "30d" | "month" | "lastMonth" | "90d" | "year";
const PRESETS: { key: Preset; label: string }[] = [
  { key: "7d", label: "7 დღე" },
  { key: "30d", label: "30 დღე" },
  { key: "month", label: "ეს თვე" },
  { key: "lastMonth", label: "წინა თვე" },
  { key: "90d", label: "90 დღე" },
  { key: "year", label: "12 თვე" },
];
function presetRange(preset: Preset) {
  const today = day(new Date());
  const minus = (days: number) => day(new Date(Date.now() - days * 86400000));
  const [y, m] = today.split("-").map(Number);
  switch (preset) {
    case "7d": return { from: minus(6), to: today };
    case "30d": return { from: minus(29), to: today };
    case "90d": return { from: minus(89), to: today };
    case "year": return { from: minus(364), to: today };
    case "month": return { from: `${today.slice(0, 7)}-01`, to: today };
    case "lastMonth": {
      const start = new Date(Date.UTC(y, m - 2, 1));
      const end = new Date(Date.UTC(y, m - 1, 0));
      return { from: start.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10) };
    }
  }
}

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.message || `შეცდომა (${response.status})`);
  return body as T;
}

/** ზრდა წინა იმავე სიგრძის პერიოდთან. */
function Delta({ now, before, suffix = "%" }: { now: number; before: number; suffix?: string }) {
  if (!before) return <span className="text-gray-400">წინა პერიოდში 0</span>;
  const change = Math.round(((now - before) / before) * 1000) / 10;
  const up = change >= 0;
  return (
    <span className="text-gray-500 dark:text-gray-400">
      <span className={up ? "text-success-600" : "text-error-600"}>{up ? "↑" : "↓"} {Math.abs(change)}{suffix}</span> წინა პერიოდთან
    </span>
  );
}

function Kpi({ label, value, note }: { label: string; value: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div className={`${panel} p-5`}>
      <p className="text-sm text-gray-500 dark:text-gray-400">{label}</p>
      <p className="mt-2 text-[30px] leading-tight font-medium tracking-[-0.02em] tabular-nums text-gray-800 dark:text-white/90">{value}</p>
      {note && <p className="mt-1 text-xs">{note}</p>}
    </div>
  );
}

/** ერთი სერიის სვეტოვანი დიაგრამა: მიტანისას ჩანს თანხა და დეტალი. */
function Bars({ items }: { items: { key: string; label: string; value: number; detail: string }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(...items.map((item) => item.value), 1);
  const step = Math.max(1, Math.ceil(items.length / 12));
  const active = hover === null ? null : items[hover];
  return (
    <div>
      <div className="mb-2 h-10 text-sm">
        {active ? (
          <>
            <p className="font-medium tabular-nums text-gray-800 dark:text-white/90">{money(active.value)} · {active.label}</p>
            <p className="text-xs text-gray-500">{active.detail}</p>
          </>
        ) : (
          <p className="text-xs text-gray-400">მიიტანე სვეტზე დეტალისთვის · მაქსიმუმი {shortMoney(max)}</p>
        )}
      </div>
      <div className="flex h-48 items-end gap-[2px] border-b border-gray-200 dark:border-gray-800" onMouseLeave={() => setHover(null)}>
        {items.map((item, index) => (
          <div key={item.key} className="flex h-full flex-1 cursor-default items-end" onMouseEnter={() => setHover(index)}>
            <div
              className="w-full rounded-t-[4px] transition-opacity"
              style={{
                height: `${item.value > 0 ? Math.max(2, (item.value / max) * 100) : 0}%`,
                background: ACCENT,
                opacity: hover === null || hover === index ? 1 : 0.45,
              }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-[2px] text-[11px] text-gray-400">
        {items.map((item, index) => (
          <span key={item.key} className="flex-1 truncate text-center">{index % step === 0 ? item.label : ""}</span>
        ))}
      </div>
    </div>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className={`${panel} p-5`}>
      <div className="mb-4">
        <h2 className="text-base font-medium text-gray-800 dark:text-white/90">{title}</h2>
        {note && <p className="mt-0.5 text-xs text-gray-500">{note}</p>}
      </div>
      {children}
    </section>
  );
}

export default function PaymentsPage() {
  const [preset, setPreset] = useState<Preset | "custom">("30d");
  const [range, setRange] = useState(() => presetRange("30d"));
  const [data, setData] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [outcome, setOutcome] = useState<Outcome | "">("success");
  const [product, setProduct] = useState("");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<Transaction[]>([]);
  const [total, setTotal] = useState(0);
  const [rowsLoading, setRowsLoading] = useState(true);
  const [open, setOpen] = useState<Transaction | null>(null);
  const [creating, setCreating] = useState(false);

  const params = useMemo(() => new URLSearchParams({ from: range.from, to: range.to }).toString(), [range]);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const body = await getJson<{ data: Analytics }>(`/api/admin/payments/analytics?${params}`);
      setData(body.data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "ანალიტიკა ვერ ჩაიტვირთა");
    } finally {
      setLoading(false);
    }
  }, [params]);

  const loadRows = useCallback(async () => {
    setRowsLoading(true);
    try {
      const search_ = new URLSearchParams({ from: range.from, to: range.to, page: String(page) });
      if (outcome) search_.set("outcome", outcome);
      if (product) search_.set("product", product);
      if (search) search_.set("q", search);
      const body = await getJson<{ data: Transaction[]; total: number }>(`/api/admin/payments/transactions?${search_}`);
      setRows(body.data);
      setTotal(body.total);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "გადახდები ვერ ჩაიტვირთა");
    } finally {
      setRowsLoading(false);
    }
  }, [range, page, outcome, product, search]);

  useEffect(() => { void loadAnalytics(); }, [loadAnalytics]);
  useEffect(() => { void loadRows(); }, [loadRows]);
  useEffect(() => {
    const timer = setTimeout(() => { setSearch(query.trim()); setPage(1); }, 350);
    return () => clearTimeout(timer);
  }, [query]);

  const choosePreset = (key: Preset) => { setPreset(key); setRange(presetRange(key)); setPage(1); };
  const setCustom = (patch: Partial<{ from: string; to: string }>) => {
    setPreset("custom");
    setRange((current) => ({ ...current, ...patch }));
    setPage(1);
  };

  const createSubscription = async (row: Transaction) => {
    if (!confirm(`შევქმნათ გამოწერა ამ გადახდით?\n\n${row.name || row.userId} · ${money(row.amount)} · ${row.productLabel}`)) return;
    setCreating(true);
    try {
      await apiPost("/api/payments/create-subscription", { paymentId: row.id });
      alert("გამოწერა შეიქმნა");
      void loadAnalytics();
    } catch (cause) {
      alert(cause instanceof Error ? cause.message : "ვერ შეიქმნა");
    } finally {
      setCreating(false);
    }
  };

  const t = data?.totals;
  const mrr = data?.subscriptions.reduce((sum, plan) => sum + plan.mrr, 0) || 0;
  const activeSubs = data?.subscriptions.reduce((sum, plan) => sum + plan.active, 0) || 0;
  const topProduct = Math.max(...(data?.products.map((item) => item.revenue) || [1]), 1);
  const pages = Math.max(1, Math.ceil(total / 50));

  return (
    <div className="space-y-5">
      <PageHeader title="გადახდები" description="მხოლოდ წარმატებული გადახდები ითვლება შემოსავლად; ერთი შეკვეთა ერთხელ. დრო თბილისის.">
        <Button onClick={() => { void loadAnalytics(); void loadRows(); }} disabled={loading}>განახლება</Button>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-2">
        {PRESETS.map((item) => (
          <Button key={item.key} small variant={preset === item.key ? "primary" : "secondary"} onClick={() => choosePreset(item.key)}>{item.label}</Button>
        ))}
        <div className="ml-auto flex items-center gap-2 text-sm text-gray-500">
          <input type="date" value={range.from} max={range.to} onChange={(event) => event.target.value && setCustom({ from: event.target.value })} className={input} />
          <span>—</span>
          <input type="date" value={range.to} min={range.from} onChange={(event) => event.target.value && setCustom({ to: event.target.value })} className={input} />
        </div>
      </div>

      {error && <Alert>{error}</Alert>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="შემოსავალი" value={t ? money(t.revenue) : "…"} note={t && data && <Delta now={t.revenue} before={data.previous.revenue} />} />
        <Kpi label="წარმატებული გადახდა" value={t ? t.payments : "…"} note={t && data && <Delta now={t.payments} before={data.previous.payments} />} />
        <Kpi label="გადამხდელი მომხმარებელი" value={t ? t.payingUsers : "…"} note={t && <span className="text-gray-500">მათგან ახალი {t.newUsers}</span>} />
        <Kpi label="საშუალო ჩეკი" value={t ? money(t.averageCheck) : "…"} note={t && data && <Delta now={t.averageCheck} before={data.previous.averageCheck} />} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="ახალი გადამხდელებიდან" value={t ? money(t.newRevenue) : "…"} note={<span className="text-gray-500">პირველი გადახდა ამ პროდუქტზე</span>} />
        <Kpi label="განახლებიდან" value={t ? money(t.renewalRevenue) : "…"} note={<span className="text-gray-500">განმეორებითი გადახდები</span>} />
        <Kpi label="უარყოფილი" value={t ? `${t.failureRate}%` : "…"} note={t && <span className="text-gray-500">{t.failed} უარყოფილი · {data?.pending || 0} დაუსრულებელი</span>} />
        <Kpi label="თვიური შემოსავალი გამოწერებიდან" value={data ? money(mrr) : "…"} note={<span className="text-gray-500">{activeSubs} აქტიური გამოწერა, დღევანდელი მდგომარეობით</span>} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Section title="შემოსავალი თვეების მიხედვით" note="ბოლო 12 თვე, არჩეული პერიოდისგან დამოუკიდებლად">
          {data ? (
            <Bars items={data.months.map((item) => ({
              key: item.month,
              label: monthLabel(item.month),
              value: item.revenue,
              detail: `${item.payments} გადახდა · ახალი ${money(item.newRevenue)} · განახლება ${money(item.revenue - item.newRevenue)}`,
            }))} />
          ) : <p className="text-sm text-gray-400">იტვირთება…</p>}
        </Section>
        <Section title="შემოსავალი დღეების მიხედვით" note="არჩეული პერიოდი">
          {data?.days.length ? (
            <Bars items={data.days.map((item) => ({
              key: item.day,
              label: dayLabel(item.day),
              value: item.revenue,
              detail: `${item.payments} გადახდა${item.failed ? ` · ${item.failed} უარყოფილი` : ""}`,
            }))} />
          ) : <p className="text-sm text-gray-400">{data ? "დღიური ხედი 93 დღემდე პერიოდზე ჩანს" : "იტვირთება…"}</p>}
        </Section>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <Section title="პროდუქტების მიხედვით" note="რაზე იხდიან">
            {data && data.products.length ? (
              <div className="space-y-3">
                {data.products.map((item) => (
                  <button key={item.key} type="button" onClick={() => { setProduct(item.key); setPage(1); }} className="block w-full text-left">
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="text-gray-800 dark:text-white/90">{item.label}</span>
                      <span className="tabular-nums font-medium text-gray-800 dark:text-white/90">{money(item.revenue)}</span>
                    </div>
                    <div className="mt-1 h-2 rounded-full bg-gray-100 dark:bg-white/5">
                      <div className="h-2 rounded-full" style={{ width: `${(item.revenue / topProduct) * 100}%`, background: ACCENT }} />
                    </div>
                    <p className="mt-1 text-xs text-gray-500">
                      {item.payments} გადახდა · {item.users} მომხმარებელი · ახალი {item.fresh} · განახლება {item.renewals}
                    </p>
                  </button>
                ))}
              </div>
            ) : <p className="text-sm text-gray-400">{data ? "ამ პერიოდში გადახდა არ ყოფილა" : "იტვირთება…"}</p>}
          </Section>
        </div>
        <Section title="აქტიური გამოწერები" note="ავტოგანახლება = ბარათი შენახულია">
          {data?.subscriptions.length ? (
            <Table head={["პაკეტი", "აქტიური", "ავტო", "თვეში"]}>
              {data.subscriptions.map((plan) => (
                <tr key={plan.planId}>
                  <td>{PLAN_LABELS[plan.planId] || plan.planId}</td>
                  <td className="tabular-nums">{plan.active}</td>
                  <td className="tabular-nums">{plan.autoRenew}</td>
                  <td className="tabular-nums">{money(plan.mrr)}</td>
                </tr>
              ))}
            </Table>
          ) : <p className="text-sm text-gray-400">{data ? "აქტიური გამოწერა არ არის" : "იტვირთება…"}</p>}
        </Section>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Section title="ყველაზე მეტი გადაიხადეს" note="არჩეული პერიოდი">
          {data?.topPayers.length ? (
            <Table head={["ვინ", "გადახდა", "ჯამი", "ბოლოს"]}>
              {data.topPayers.map((payer) => (
                <tr key={payer.userId} className="cursor-pointer hover:bg-gray-50 dark:hover:bg-white/5" onClick={() => { setQuery(payer.userId); setOutcome(""); setProduct(""); }}>
                  <td>
                    <p className="text-gray-800 dark:text-white/90">{payer.name || "უსახელო"}</p>
                    <p className="text-xs text-gray-500">{payer.phone || payer.userId}</p>
                  </td>
                  <td className="tabular-nums">{payer.payments}</td>
                  <td className="tabular-nums">{money(payer.revenue)}</td>
                  <td className="whitespace-nowrap text-xs text-gray-500">{dateTime(payer.lastPaidAt)}</td>
                </tr>
              ))}
            </Table>
          ) : <p className="text-sm text-gray-400">{data ? "გადამხდელი არ არის" : "იტვირთება…"}</p>}
        </Section>
        <Section title="რატომ არ გავიდა გადახდა" note="ბანკის მიზეზები, არჩეული პერიოდი">
          {data?.failures.length ? (
            <ul className="space-y-2 text-sm">
              {data.failures.map((item) => (
                <li key={item.reason} className="flex justify-between gap-3 border-b border-gray-100 pb-2 last:border-b-0 dark:border-white/5">
                  <span className="text-gray-700 dark:text-gray-200">{reasonLabel(item.reason)}</span>
                  <span className="tabular-nums text-gray-500">{item.count}</span>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-gray-400">{data ? "უარყოფილი გადახდა არ ყოფილა" : "იტვირთება…"}</p>}
        </Section>
      </div>

      <section className={panel}>
        <div className="flex flex-wrap items-center gap-2 border-b border-gray-100 p-4 dark:border-white/5">
          <h2 className="mr-2 text-base font-medium text-gray-800 dark:text-white/90">ყველა გადახდა</h2>
          {(["success", "failed", "pending", ""] as const).map((key) => (
            <Button key={key || "all"} small variant={outcome === key ? "primary" : "secondary"} onClick={() => { setOutcome(key); setPage(1); }}>
              {key ? OUTCOMES[key].label : "ყველა"}
            </Button>
          ))}
          <select value={product} onChange={(event) => { setProduct(event.target.value); setPage(1); }} className={input}>
            <option value="">ყველა პროდუქტი</option>
            {Object.entries(data?.productLabels || {}).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="სახელი, ტელეფონი ან User ID" className={`${input} ml-auto w-full sm:w-64`} />
        </div>
        <Table
          head={["თარიღი", "ვინ", "პროდუქტი", "თანხა", "სტატუსი"]}
          empty={rows.length ? undefined : rowsLoading ? "იტვირთება…" : "გადახდა არ მოიძებნა"}
        >
          {rows.map((row) => (
            <tr key={row.id} className="cursor-pointer hover:bg-gray-50 dark:hover:bg-white/5" onClick={() => setOpen(row)}>
              <td className="whitespace-nowrap text-gray-500">{dateTime(row.date)}</td>
              <td>
                <p className="text-gray-800 dark:text-white/90">{row.name || "უსახელო"}</p>
                <p className="text-xs text-gray-500">{row.phone || row.userId}</p>
              </td>
              <td>
                {row.productLabel}
                {row.recurring && <span className="ml-1 text-xs text-gray-500">· ავტო</span>}
              </td>
              <td className="whitespace-nowrap tabular-nums">{money(row.amount)}</td>
              <td>
                <Badge tone={OUTCOMES[row.outcome].tone}>{OUTCOMES[row.outcome].label}</Badge>
                {row.reason && <p className="mt-0.5 max-w-[200px] truncate text-xs text-gray-500">{reasonLabel(row.reason)}</p>}
              </td>
            </tr>
          ))}
        </Table>
        <div className="flex items-center justify-between p-4 text-sm text-gray-500">
          <span>{total} გადახდა{product && ` · ${data?.productLabels[product] || product}`}</span>
          <div className="flex items-center gap-2">
            <Button small disabled={page <= 1} onClick={() => setPage(page - 1)}>წინა</Button>
            <span className="tabular-nums">{page} / {pages}</span>
            <Button small disabled={page >= pages} onClick={() => setPage(page + 1)}>შემდეგი</Button>
          </div>
        </div>
      </section>

      {open && (
        <Drawer title={open.name || "გადახდა"} onClose={() => setOpen(null)}>
          <div className="space-y-5 text-sm">
            <div className="flex items-center gap-2">
              <Badge tone={OUTCOMES[open.outcome].tone}>{OUTCOMES[open.outcome].label}</Badge>
              <span className="text-gray-500">{dateTime(open.date)}</span>
            </div>
            <p className="text-[28px] font-medium tabular-nums text-gray-800 dark:text-white/90">{money(open.amount)}</p>
            <dl className="space-y-3">
              {([
                ["პროდუქტი", open.productLabel + (open.recurring ? " · ავტომატური განახლება" : "")],
                ["აღწერა", open.description],
                ["უარის მიზეზი", open.reason && reasonLabel(open.reason)],
                ["ტელეფონი", open.phone],
                ["User ID", open.userId && <Link href={`/users?q=${encodeURIComponent(open.userId)}`} className="text-brand-500 hover:underline">{open.userId}</Link>],
                ["შეკვეთის ID", open.orderId && <span className="font-mono text-xs">{open.orderId}</span>],
                ["ბანკის სტატუსი", open.status],
              ] as [string, React.ReactNode][]).filter(([, value]) => value).map(([label, value]) => (
                <div key={label}><dt className="text-gray-500">{label}</dt><dd className="break-words">{value}</dd></div>
              ))}
            </dl>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => { setQuery(open.userId); setOutcome(""); setProduct(""); setOpen(null); }}>ამ მომხმარებლის გადახდები</Button>
              {open.outcome === "success" && (open.product === "premium" || open.product === "obd") && (
                <Button disabled={creating} onClick={() => void createSubscription(open)}>{creating ? "იქმნება…" : "გამოწერის შექმნა ამ გადახდით"}</Button>
              )}
            </div>
          </div>
        </Drawer>
      )}
    </div>
  );
}
