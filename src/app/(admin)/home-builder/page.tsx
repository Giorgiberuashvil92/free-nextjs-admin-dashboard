"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { OfferImageInput } from "@/components/offers/OfferPageBuilder";

type Banner = {
  id: string;
  title: string;
  subtitle: string;
  image: string;
  route: string;
  icon: string;
  isActive: boolean;
  defaultKey?: string;
};
type Category = {
  key: string;
  title: string;
  icon: string;
  color: string;
  route: string;
  isActive: boolean;
  badge?: "fines";
};
type Section = { key: string; title: string; isActive: boolean };
type HomeConfig = { banners: Banner[]; categories: Category[]; sections: Section[] };
type AdminPayload = { config: HomeConfig; defaults: HomeConfig; isCustom: boolean; updatedAt: string | null };

const SECTION_LABELS: Record<string, string> = {
  banners: "ზედა ბანერები",
  categories: "კატეგორიები",
  offers: "შეთავაზებები",
  nearby: "ჩემ გარშემო",
  community: "საზოგადოება (პოსტები / კლუბები)",
  activity: "ბოლო აქტივობები",
};

const APP_ROUTES = [
  "/(tabs)/garage",
  "/(tabs)/map",
  "/(tabs)/carwash",
  "/(tabs)/community",
  "/fuel-stations",
  "/insurance",
  "/ev-charging",
  "/radars",
  "/parts-browse",
  "/financing-info",
  "/premium-offers",
  "/exclusive-fuel-offer",
  "/delivery",
  "/towing",
  "/detailing",
];

const ICONS = [
  "document-text-outline", "flame-outline", "shield-outline", "shield-checkmark-outline",
  "flash-outline", "battery-charging-outline", "camera-outline", "water-outline",
  "cog-outline", "card-outline", "car-outline", "car-sport-outline", "build-outline",
  "location-outline", "gift-outline", "pricetag-outline", "star-outline", "speedometer-outline",
  "construct-outline", "bicycle-outline", "bus-outline", "cash-outline", "heart-outline",
];

const input =
  "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-white";
const btn = "rounded-lg border border-gray-300 px-3 py-2 text-xs disabled:opacity-30 dark:border-gray-700";

function move<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-gray-500 dark:text-gray-400">{label}</span>
      {children}
    </label>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

function ItemShell({
  index,
  total,
  title,
  isActive,
  onMove,
  onRemove,
  children,
}: {
  index: number;
  total: number;
  title: string;
  isActive: boolean;
  onMove: (to: number) => void;
  onRemove?: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className={`rounded-xl border p-4 dark:border-gray-800 ${isActive ? "border-gray-200" : "border-dashed border-gray-300 opacity-60"}`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-gray-800 dark:text-white">
          {index + 1}. {title || "უსათაურო"} {!isActive && <span className="ml-2 text-xs font-normal text-gray-500">(გამორთულია)</span>}
        </p>
        <div className="flex gap-2">
          <button type="button" className={btn} disabled={index === 0} onClick={() => onMove(index - 1)}>↑</button>
          <button type="button" className={btn} disabled={index === total - 1} onClick={() => onMove(index + 1)}>↓</button>
          {onRemove && (
            <button type="button" className={`${btn} text-red-600`} onClick={onRemove}>წაშლა</button>
          )}
        </div>
      </div>
      {children}
    </div>
  );
}

export default function HomeBuilderPage() {
  const [data, setData] = useState<AdminPayload | null>(null);
  const [draft, setDraft] = useState<HomeConfig | null>(null);
  const [tab, setTab] = useState<"sections" | "banners" | "categories">("sections");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/home-config", { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.message || `HTTP ${res.status}`);
      setData(json.data as AdminPayload);
      setDraft(json.data.config as HomeConfig);
    } catch (e) {
      setMessage({ type: "error", text: e instanceof Error ? e.message : "ჩატვირთვა ვერ მოხერხდა" });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const dirty = useMemo(
    () => !!data && !!draft && JSON.stringify(data.config) !== JSON.stringify(draft),
    [data, draft],
  );

  async function send(method: "PUT" | "DELETE", body?: HomeConfig) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/home-config", {
        method,
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = Array.isArray(json?.message) ? json.message.join(", ") : json?.message;
        throw new Error(msg || `HTTP ${res.status}`);
      }
      setData(json.data as AdminPayload);
      setDraft(json.data.config as HomeConfig);
      setMessage({ type: "ok", text: method === "PUT" ? "შენახულია — აპი განახლებას წუთში დაინახავს" : "დაბრუნდა ნაგულისხმევ კონფიგურაციაზე" });
    } catch (e) {
      setMessage({ type: "error", text: e instanceof Error ? e.message : "შენახვა ვერ მოხერხდა" });
    } finally {
      setBusy(false);
    }
  }

  if (!draft) {
    return <div className="p-6 text-sm text-gray-500">{message ? message.text : "იტვირთება…"}</div>;
  }

  const patchBanner = (i: number, patch: Partial<Banner>) =>
    setDraft({ ...draft, banners: draft.banners.map((b, idx) => (idx === i ? { ...b, ...patch } : b)) });
  const patchCategory = (i: number, patch: Partial<Category>) =>
    setDraft({ ...draft, categories: draft.categories.map((c, idx) => (idx === i ? { ...c, ...patch } : c)) });
  const patchSection = (i: number, patch: Partial<Section>) =>
    setDraft({ ...draft, sections: draft.sections.map((s, idx) => (idx === i ? { ...s, ...patch } : s)) });

  const tabs: [typeof tab, string][] = [
    ["sections", "სექციები და რიგი"],
    ["banners", `ბანერები (${draft.banners.length})`],
    ["categories", `კატეგორიები (${draft.categories.length})`],
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-4 md:p-6">
      <datalist id="home-routes">{APP_ROUTES.map((r) => <option key={r} value={r} />)}</datalist>
      <datalist id="home-icons">{ICONS.map((r) => <option key={r} value={r} />)}</datalist>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 dark:text-white">მთავარი გვერდის მართვა</h1>
          <p className="mt-1 text-sm text-gray-500">
            ბანერები, კატეგორიები და სექციების რიგი. {data?.isCustom ? "ამჟამად გამოიყენება შენი კონფიგურაცია." : "ამჟამად გამოიყენება ნაგულისხმევი."}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={busy || !data?.isCustom}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm disabled:opacity-40 dark:border-gray-700"
            onClick={() => {
              if (window.confirm("დაბრუნდეს ნაგულისხმევ კონფიგურაციაზე? შენი ცვლილებები წაიშლება.")) void send("DELETE");
            }}
          >
            ნაგულისხმევზე დაბრუნება
          </button>
          <button
            type="button"
            disabled={busy || !dirty}
            className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-medium text-white disabled:opacity-40"
            onClick={() => void send("PUT", draft)}
          >
            {busy ? "ინახება…" : "შენახვა"}
          </button>
        </div>
      </div>

      {message && (
        <div className={`rounded-lg px-4 py-3 text-sm ${message.type === "ok" ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
          {message.text}
        </div>
      )}

      <div className="flex gap-2 border-b border-gray-200 dark:border-gray-800">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm ${tab === key ? "border-indigo-600 font-medium text-indigo-600" : "border-transparent text-gray-500"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "sections" && (
        <div className="space-y-3">
          <p className="text-sm text-gray-500">ისრებით შეცვალე სექციების თანმიმდევრობა, გამორთე ან გადაარქვი სათაური.</p>
          {draft.sections.map((section, i) => (
            <ItemShell
              key={section.key}
              index={i}
              total={draft.sections.length}
              title={SECTION_LABELS[section.key] ?? section.key}
              isActive={section.isActive}
              onMove={(to) => setDraft({ ...draft, sections: move(draft.sections, i, to) })}
            >
              <div className="grid gap-3 md:grid-cols-[1fr_auto] md:items-end">
                {section.key === "banners" || section.key === "activity" || section.key === "community" ? (
                  <p className="text-xs text-gray-500">ამ სექციას საკუთარი სათაური აპში ფიქსირებულია.</p>
                ) : (
                  <Field label="სათაური აპში">
                    <input className={input} maxLength={40} value={section.title} onChange={(e) => patchSection(i, { title: e.target.value })} />
                  </Field>
                )}
                <Toggle checked={section.isActive} onChange={(v) => patchSection(i, { isActive: v })} label="ჩანს აპში" />
              </div>
            </ItemShell>
          ))}
        </div>
      )}

      {tab === "banners" && (
        <div className="space-y-3">
          {draft.banners.map((banner, i) => (
            <ItemShell
              key={banner.id}
              index={i}
              total={draft.banners.length}
              title={banner.title}
              isActive={banner.isActive}
              onMove={(to) => setDraft({ ...draft, banners: move(draft.banners, i, to) })}
              onRemove={() => setDraft({ ...draft, banners: draft.banners.filter((_, idx) => idx !== i) })}
            >
              <div className="grid gap-3 md:grid-cols-2">
                <Field label="სათაური">
                  <input className={input} maxLength={60} value={banner.title} onChange={(e) => patchBanner(i, { title: e.target.value })} />
                </Field>
                <Field label="ქვესათაური ({finesCount} = მომხმარებლის ჯარიმების რაოდენობა)">
                  <input className={input} maxLength={120} value={banner.subtitle} onChange={(e) => patchBanner(i, { subtitle: e.target.value })} />
                </Field>
                <Field label="გადასვლა აპში (გზა)">
                  <input className={input} list="home-routes" value={banner.route} onChange={(e) => patchBanner(i, { route: e.target.value })} placeholder="/insurance" />
                </Field>
                <Field label="ხატულა (Ionicons)">
                  <input className={input} list="home-icons" value={banner.icon} onChange={(e) => patchBanner(i, { icon: e.target.value })} />
                </Field>
              </div>
              <div className="mt-3 space-y-2">
                <span className="text-xs font-medium text-gray-500">
                  სურათი {banner.defaultKey ? "(ცარიელი = აპში ჩაშენებული სურათი)" : "(სავალდებულო)"}
                </span>
                <OfferImageInput value={banner.image} onChange={(image) => patchBanner(i, { image })} />
                {banner.image.startsWith("https://") && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={banner.image} alt="" className="h-24 rounded-lg object-cover" />
                )}
              </div>
              <div className="mt-3">
                <Toggle checked={banner.isActive} onChange={(v) => patchBanner(i, { isActive: v })} label="ჩანს აპში" />
              </div>
            </ItemShell>
          ))}
          <button
            type="button"
            disabled={draft.banners.length >= 12}
            className="rounded-lg border border-dashed border-gray-400 px-4 py-3 text-sm text-gray-600 disabled:opacity-40"
            onClick={() =>
              setDraft({
                ...draft,
                banners: [
                  ...draft.banners,
                  { id: `banner-${Date.now().toString(36)}`, title: "", subtitle: "", image: "", route: "/premium-offers", icon: "star-outline", isActive: true },
                ],
              })
            }
          >
            + ახალი ბანერი
          </button>
        </div>
      )}

      {tab === "categories" && (
        <div className="space-y-3">
          <p className="text-sm text-gray-500">აპში კატეგორიები ჩანს 4-4 რიგში, ამ თანმიმდევრობით.</p>
          {draft.categories.map((category, i) => (
            <ItemShell
              key={`${category.key}-${i}`}
              index={i}
              total={draft.categories.length}
              title={category.title}
              isActive={category.isActive}
              onMove={(to) => setDraft({ ...draft, categories: move(draft.categories, i, to) })}
              onRemove={() => setDraft({ ...draft, categories: draft.categories.filter((_, idx) => idx !== i) })}
            >
              <div className="grid gap-3 md:grid-cols-2">
                <Field label="სათაური">
                  <input className={input} maxLength={30} value={category.title} onChange={(e) => patchCategory(i, { title: e.target.value })} />
                </Field>
                <Field label="გადასვლა აპში (გზა)">
                  <input className={input} list="home-routes" value={category.route} onChange={(e) => patchCategory(i, { route: e.target.value })} />
                </Field>
                <Field label="ხატულა (Ionicons)">
                  <input className={input} list="home-icons" value={category.icon} onChange={(e) => patchCategory(i, { icon: e.target.value })} />
                </Field>
                <Field label="ფერი">
                  <div className="flex gap-2">
                    <input type="color" aria-label="ფერი" className="h-10 w-12 rounded border" value={/^#[0-9a-fA-F]{6}$/.test(category.color) ? category.color : "#5862FB"} onChange={(e) => patchCategory(i, { color: e.target.value.toUpperCase() })} />
                    <input className={input} value={category.color} maxLength={7} onChange={(e) => patchCategory(i, { color: e.target.value })} />
                  </div>
                </Field>
                <Field label="ტექნიკური key (უნიკალური, ლათინური)">
                  <input className={input} value={category.key} maxLength={30} onChange={(e) => patchCategory(i, { key: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "") })} />
                </Field>
              </div>
              <div className="mt-3 flex flex-wrap gap-5">
                <Toggle checked={category.isActive} onChange={(v) => patchCategory(i, { isActive: v })} label="ჩანს აპში" />
                <Toggle checked={category.badge === "fines"} onChange={(v) => patchCategory(i, { badge: v ? "fines" : undefined })} label="აჩვენოს ჯარიმების რაოდენობა" />
              </div>
            </ItemShell>
          ))}
          <button
            type="button"
            disabled={draft.categories.length >= 24}
            className="rounded-lg border border-dashed border-gray-400 px-4 py-3 text-sm text-gray-600 disabled:opacity-40"
            onClick={() =>
              setDraft({
                ...draft,
                categories: [
                  ...draft.categories,
                  { key: `custom_${Date.now().toString(36)}`, title: "", icon: "star-outline", color: "#5862FB", route: "/premium-offers", isActive: true },
                ],
              })
            }
          >
            + ახალი კატეგორია
          </button>
        </div>
      )}
    </div>
  );
}
