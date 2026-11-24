'use client';

import { useEffect, useRef, useState } from 'react';
import { uploadImageToCloudinary } from '@/lib/cloudinaryUpload';

export type OfferSection = {
  type: 'text' | 'benefits' | 'steps' | 'terms' | 'image';
  title: string;
  body: string;
};
export type OfferDetailPage = {
  enabled: boolean;
  premiumOnly: boolean;
  ctaLabel: string;
  ctaTarget: string;
  sections: OfferSection[];
};
export const emptyDetailPage = (): OfferDetailPage => ({
  enabled: true,
  premiumOnly: false,
  ctaLabel: '',
  ctaTarget: '',
  sections: [],
});
const labels = {
  text: 'ტექსტი',
  benefits: 'უპირატესობები',
  steps: 'ნაბიჯები',
  terms: 'პირობები',
  image: 'ფოტო',
};
const inputClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900';

export function OfferImageInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (url: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <div className="space-y-2">
      <input
        aria-label="სურათის მისამართი"
        className={inputClass}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="https://… სურათის მისამართი"
      />
      <label className="inline-flex cursor-pointer rounded-lg border px-3 py-2 text-sm">
        {busy ? 'ფოტო იტვირთება…' : 'ფოტოს ატვირთვა'}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          disabled={busy}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            if (
              !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
              file.size > 10 * 1024 * 1024
            ) {
              setError('აირჩიე JPG, PNG ან WebP, მაქსიმუმ 10 MB.');
              return;
            }
            setBusy(true);
            setError('');
            try {
              onChange(await uploadImageToCloudinary(file, 'carappx/offers'));
            } catch {
              setError('ატვირთვა ვერ მოხერხდა. სცადე ხელახლა.');
            } finally {
              setBusy(false);
            }
          }}
        />
      </label>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

const blockInfo: Record<OfferSection['type'], { icon: string; hint: string }> =
  {
    text: { icon: 'T', hint: 'თავისუფალი ტექსტი და აღწერა' },
    benefits: { icon: '✓', hint: 'შეთავაზების უპირატესობები' },
    steps: { icon: '1', hint: 'აქტივაციის მარტივი ნაბიჯები' },
    terms: { icon: '§', hint: 'პირობები და შეზღუდვები' },
    image: { icon: '▧', hint: 'ფოტო ან დამატებითი ბანერი' },
  };
type Intro = {
  title: string;
  subtitle: string;
  image: string;
  description: string;
};
type Selection = 'intro' | 'cta' | number;
const templates: {
  name: string;
  description: string;
  sections: OfferSection[];
}[] = [
  {
    name: 'მოკლე შეთავაზება',
    description: 'უპირატესობები და პირობები',
    sections: [
      {
        type: 'benefits',
        title: 'რას მიიღებ',
        body: 'ჩაწერე პირველი უპირატესობა\nჩაწერე მეორე უპირატესობა',
      },
      {
        type: 'terms',
        title: 'შეთავაზების პირობები',
        body: 'ჩაწერე მოქმედების პირობები და შეზღუდვები.',
      },
    ],
  },
  {
    name: 'აქტივაციის გზამკვლევი',
    description: 'აღწერა, ნაბიჯები და პირობები',
    sections: [
      {
        type: 'text',
        title: 'შეთავაზების შესახებ',
        body: 'მომხმარებელს მოუყევი შეთავაზების შესახებ.',
      },
      {
        type: 'steps',
        title: 'როგორ გავააქტიურო',
        body: 'შეავსე განაცხადი\nდაელოდე ჩვენი გუნდის პასუხს\nისარგებლე შეთავაზებით',
      },
      {
        type: 'terms',
        title: 'პირობები',
        body: 'ჩაწერე ვის შეუძლია შეთავაზებით სარგებლობა.',
      },
    ],
  },
];

function PreviewImage({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  return /^https?:\/\//.test(src) && !failed ? (
    <img
      src={src}
      alt={alt}
      onError={() => setFailed(true)}
      className="aspect-[1.9] w-full rounded-[20px] object-cover"
    />
  ) : (
    <div className="flex aspect-[1.9] items-center justify-center rounded-[20px] bg-indigo-50 text-sm text-slate-400">
      {src ? 'ფოტო ვერ ჩაიტვირთა' : 'დაამატე შეთავაზების ფოტო'}
    </div>
  );
}

export default function OfferPageBuilder({
  value,
  onChange,
  title,
  subtitle,
  image,
  description,
  onIntroChange,
  saving = false,
  saveError = '',
}: Intro & {
  value: OfferDetailPage;
  onChange: (page: OfferDetailPage) => void;
  onIntroChange: (patch: Partial<Intro>) => void;
  saving?: boolean;
  saveError?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const [previewOnly, setPreviewOnly] = useState(false);
  const [selected, setSelected] = useState<Selection>('intro');
  const [viewport, setViewport] = useState<'mobile' | 'wide'>('mobile');
  const [dragged, setDragged] = useState<number | null>(null);
  const [notice, setNotice] = useState('');
  const wasSaving = useRef(false);
  useEffect(() => {
    if (wasSaving.current && !saving && !saveError) {
      setExpanded(false);
      opener.current?.focus();
    }
    wasSaving.current = saving;
  }, [saving, saveError]);
  const workspace = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const inspector = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!expanded) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    workspace.current?.focus();
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setExpanded(false);
        opener.current?.focus();
      }
      if (event.key === 'Tab' && workspace.current) {
        const controls = Array.from(
          workspace.current.querySelectorAll<HTMLElement>(
            'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [tabindex="0"]',
          ),
        ).filter((el) => el.getClientRects().length);
        const first = controls[0],
          last = controls[controls.length - 1];
        if (
          event.shiftKey &&
          (document.activeElement === first ||
            document.activeElement === workspace.current)
        ) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener('keydown', keyboard);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener('keydown', keyboard);
    };
  }, [expanded]);
  const choose = (selection: Selection) => {
    setSelected(selection);
    setPreviewOnly(false);
  };
  const update = (index: number, patch: Partial<OfferSection>) =>
    onChange({
      ...value,
      sections: value.sections.map((section, i) =>
        i === index ? { ...section, ...patch } : section,
      ),
    });
  const moveTo = (from: number, to: number) => {
    if (from === to || to < 0 || to >= value.sections.length) return;
    const sections = [...value.sections];
    const [section] = sections.splice(from, 1);
    sections.splice(to, 0, section);
    onChange({ ...value, sections });
    setSelected(to);
  };
  const add = (type: OfferSection['type']) => {
    if (value.sections.length >= 30) return;
    onChange({
      ...value,
      sections: [...value.sections, { type, title: '', body: '' }],
    });
    choose(value.sections.length);
    inspector.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  const remove = (index: number) => {
    onChange({
      ...value,
      sections: value.sections.filter((_, i) => i !== index),
    });
    setSelected('intro');
  };
  const selectedBlock =
    typeof selected === 'number' ? value.sections[selected] : undefined;
  const selectionClass = (selection: Selection) =>
    !previewOnly && selected === selection
      ? 'ring-2 ring-indigo-500 ring-offset-4'
      : !previewOnly
        ? 'hover:ring-2 hover:ring-indigo-200 hover:ring-offset-4'
        : '';
  const canvas = (
    <div
      className={`mx-auto w-full transition-[max-width] ${viewport === 'mobile' ? 'max-w-[414px]' : 'max-w-[740px]'}`}
    >
      <div className="overflow-hidden rounded-[28px] border border-slate-200 bg-[#F7F8FC] shadow-[0_16px_60px_-24px_rgba(15,23,42,0.3)]">
        <div className="flex items-center justify-between border-b border-slate-100 bg-white px-6 py-4">
          <span className="text-lg text-slate-600">‹</span>
          <span className="truncate px-3 text-sm font-medium text-slate-800">
            {title || 'შეთავაზება'}
          </span>
          <span className="text-xs font-semibold tracking-widest text-indigo-500">
            MARTE
          </span>
        </div>
        <div className="space-y-4 p-5">
          <button
            type="button"
            disabled={previewOnly}
            onClick={() => choose('intro')}
            className={`block w-full rounded-[20px] text-left disabled:cursor-default ${selectionClass('intro')}`}
            aria-label="ბანერისა და სათაურის რედაქტირება"
          >
            {(image || !previewOnly) && (
              <PreviewImage src={image} alt="შეთავაზების ბანერი" />
            )}
            <div className="space-y-2 pt-5">
              <h2 className="break-words text-[26px] font-semibold leading-[36px] text-slate-900">
                {title || 'შეთავაზების სათაური'}
              </h2>
              <p className="break-words text-[19px] font-semibold leading-7 text-indigo-500">
                {subtitle || (!previewOnly ? 'მოკლე ქვესათაური' : '')}
              </p>
              <p className="whitespace-pre-wrap break-words text-sm leading-6 text-slate-500">
                {description ||
                  (!previewOnly ? 'აქ გამოჩნდება შეთავაზების აღწერა.' : '')}
              </p>
            </div>
          </button>
          {value.sections.map((section, index) => (
            <button
              type="button"
              disabled={previewOnly}
              key={index}
              onClick={() => choose(index)}
              className={`block w-full space-y-3 rounded-[20px] p-[18px] text-left disabled:cursor-default ${section.type === 'terms' ? 'bg-indigo-50' : 'bg-white'} ${selectionClass(index)}`}
              aria-label={`${labels[section.type]} — რედაქტირება`}
            >
              {(section.title || !previewOnly) && (
                <h3 className="break-words text-[17px] font-semibold leading-[26px] text-slate-900">
                  {section.title || labels[section.type]}
                </h3>
              )}
              {section.type === 'image' ? (
                <PreviewImage src={section.body} alt={section.title} />
              ) : section.type === 'steps' || section.type === 'benefits' ? (
                <div className="space-y-3">
                  {(
                    section.body ||
                    (!previewOnly ? 'ჩაწერე პუნქტები მარჯვენა პანელში' : '')
                  )
                    .split('\n')
                    .filter((line) => line.trim())
                    .map((line, i) => (
                      <div key={i} className="flex items-start gap-3">
                        <span className="flex h-7 min-w-7 items-center justify-center rounded-lg bg-indigo-50 text-sm font-semibold text-indigo-500">
                          {section.type === 'steps' ? i + 1 : '✓'}
                        </span>
                        <span className="min-w-0 break-words text-sm leading-6 text-slate-500">
                          {line}
                        </span>
                      </div>
                    ))}
                </div>
              ) : (
                <p className="whitespace-pre-wrap break-words text-sm leading-6 text-slate-500">
                  {section.body ||
                    (!previewOnly ? 'ჩაწერე ბლოკის ტექსტი…' : '')}
                </p>
              )}
            </button>
          ))}
          {!value.sections.length && !previewOnly && (
            <div className="rounded-2xl border border-dashed border-indigo-200 p-6 text-center text-sm leading-6 text-slate-400">
              დაიწყე მზა სტრუქტურით ან დაამატე პირველი ბლოკი მარცხენა პანელიდან.
            </div>
          )}
        </div>
        {((value.ctaLabel && value.ctaTarget) || !previewOnly) && (
          <button
            type="button"
            disabled={previewOnly}
            onClick={() => choose('cta')}
            className={`block w-full border-t border-slate-100 bg-white p-4 text-left disabled:cursor-default ${selectionClass('cta')}`}
            aria-label="ქვედა ღილაკის რედაქტირება"
          >
            <span className="flex items-center justify-center gap-3 rounded-2xl bg-indigo-500 px-4 py-[17px] text-center text-sm font-semibold text-white">
              {value.ctaLabel || 'დაამატე ღილაკი'} <span>→</span>
            </span>
            {value.premiumOnly && (
              <span className="mt-2 block text-center text-xs text-slate-400">
                მოითხოვს MARTE Premium-ს
              </span>
            )}
          </button>
        )}
      </div>
      <p className="mt-4 text-center text-xs text-slate-400">
        {viewport === 'mobile'
          ? 'ტელეფონის ხედი · სრული გვერდი'
          : 'ფართო ხედი · სრული გვერდი'}
        {!previewOnly && ' · ასარჩევად დააჭირე ბლოკს'}
      </p>
    </div>
  );
  const field = (label: string, content: React.ReactNode) => (
    <label className="block space-y-2">
      <span className="text-xs font-semibold text-slate-500">{label}</span>
      {content}
    </label>
  );
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <label className="flex items-center gap-3 font-semibold text-slate-900">
            <input
              type="checkbox"
              checked={value.enabled}
              onChange={(e) =>
                onChange({ ...value, enabled: e.target.checked })
              }
            />
            დეტალების გვერდი
          </label>
          <p className="mt-2 text-sm text-slate-500">
            ააწყვე გვერდი ვიზუალურად — ცვლილებები მაშინვე ჩანს.
          </p>
        </div>
        <button
          ref={opener}
          type="button"
          onClick={() => {
            setExpanded(true);
            setPreviewOnly(false);
          }}
          className="rounded-xl bg-indigo-600 px-5 py-3 text-sm font-medium text-white disabled:opacity-40"
          disabled={!value.enabled}
        >
          რედაქტორის გახსნა ↗
        </button>
      </div>
      {value.enabled && (
        <div
          ref={workspace}
          tabIndex={-1}
          role={expanded ? 'dialog' : undefined}
          aria-modal={expanded || undefined}
          aria-label="შეთავაზების გვერდის რედაქტორი"
          className={
            expanded
              ? 'fixed inset-0 z-[100000] flex flex-col bg-slate-100 outline-none'
              : 'outline-none'
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-y border-slate-200 bg-white px-5 py-3">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                ▧
              </span>
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {title || 'ახალი შეთავაზება'}
                </p>
                <p className="text-xs text-slate-400">
                  {value.sections.length} ბლოკი · ცვლილებების შესანახად დააჭირე
                  შენახვას
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-lg bg-slate-100 p-1">
                {(['mobile', 'wide'] as const).map((mode) => (
                  <button
                    type="button"
                    key={mode}
                    aria-pressed={viewport === mode}
                    onClick={() => setViewport(mode)}
                    className={`rounded-md px-3 py-1.5 text-xs ${viewport === mode ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
                  >
                    {mode === 'mobile' ? 'ტელეფონი' : 'ფართო'}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setPreviewOnly(!previewOnly)}
                aria-pressed={previewOnly}
                className="rounded-lg border px-3 py-2 text-xs text-slate-700"
              >
                {previewOnly ? '← რედაქტირება' : 'Preview'}
              </button>
              {expanded && (
                <>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    {saving ? 'ინახება…' : 'შენახვა'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExpanded(false);
                      opener.current?.focus();
                    }}
                    className="rounded-lg border px-3 py-2 text-xs text-slate-600"
                  >
                    დახურვა ×
                  </button>
                </>
              )}
            </div>
          </div>
          {saveError && (
            <p
              role="alert"
              className="border-b border-red-100 bg-red-50 px-5 py-3 text-sm text-red-700"
            >
              {saveError}
            </p>
          )}
          <div
            className={`${expanded ? 'min-h-0 flex-1 overflow-y-auto xl:overflow-hidden' : ''} ${previewOnly ? '' : 'grid xl:grid-cols-[220px_minmax(0,1fr)_300px]'}`}
          >
            {!previewOnly && (
              <aside
                className={`space-y-6 border-r border-slate-200 bg-white p-4 ${expanded ? 'xl:h-full xl:overflow-y-auto' : ''}`}
              >
                <div>
                  <p className="mb-3 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                    გვერდის სტრუქტურა
                  </p>
                  <button
                    type="button"
                    onClick={() => choose('intro')}
                    className={`mb-1 w-full rounded-lg px-3 py-2.5 text-left text-sm ${selected === 'intro' ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600'}`}
                  >
                    ▧ ბანერი და სათაური
                  </button>
                  {value.sections.map((section, index) => (
                    <div
                      key={index}
                      draggable
                      onDragStart={() => setDragged(index)}
                      onDragEnd={() => setDragged(null)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (dragged !== null) moveTo(dragged, index);
                        setDragged(null);
                      }}
                      className={`mb-1 flex items-center rounded-lg ${selected === index ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600'} ${dragged === index ? 'opacity-40' : ''}`}
                    >
                      <span
                        className="cursor-grab pl-2 text-slate-300"
                        aria-hidden
                      >
                        ⠿
                      </span>
                      <button
                        type="button"
                        onClick={() => choose(index)}
                        className="min-w-0 flex-1 truncate px-2 py-2.5 text-left text-xs"
                      >
                        {section.title || labels[section.type]}
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => choose('cta')}
                    className={`w-full rounded-lg px-3 py-2.5 text-left text-sm ${selected === 'cta' ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600'}`}
                  >
                    → ქვედა ღილაკი
                  </button>
                </div>
                <div>
                  <p className="mb-3 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                    ბლოკის დამატება
                  </p>
                  <div className="space-y-2">
                    {Object.entries(blockInfo).map(([type, info]) => (
                      <button
                        type="button"
                        disabled={value.sections.length >= 30}
                        key={type}
                        onClick={() => add(type as OfferSection['type'])}
                        className="flex w-full items-center gap-3 rounded-xl border border-slate-100 px-3 py-2.5 text-left hover:border-indigo-200 hover:bg-indigo-50 disabled:opacity-30"
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-sm font-semibold text-slate-500">
                          {info.icon}
                        </span>
                        <span>
                          <span className="block text-xs font-medium text-slate-700">
                            {labels[type as OfferSection['type']]}
                          </span>
                          <span className="block text-[10px] leading-4 text-slate-400">
                            {info.hint}
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="mb-3 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                    მზა სტრუქტურები
                  </p>
                  {templates.map((template) => (
                    <button
                      type="button"
                      disabled={
                        value.sections.length + template.sections.length > 30
                      }
                      key={template.name}
                      onClick={() => {
                        onChange({
                          ...value,
                          sections: [
                            ...value.sections,
                            ...template.sections.map((section) => ({
                              ...section,
                            })),
                          ],
                        });
                        choose(value.sections.length);
                        setNotice('სტრუქტურა დაემატა გვერდის ბოლოს.');
                      }}
                      className="mb-2 block w-full rounded-xl border border-dashed border-indigo-200 p-3 text-left disabled:opacity-30"
                    >
                      <span className="block text-xs font-medium text-indigo-700">
                        + {template.name}
                      </span>
                      <span className="mt-1 block text-[10px] text-slate-400">
                        {template.description}
                      </span>
                    </button>
                  ))}
                  <p role="status" className="text-xs text-indigo-600">
                    {notice}
                  </p>
                </div>
              </aside>
            )}
            <div
              className={`min-w-0 bg-[#EDF0F5] p-5 sm:p-8 ${expanded ? 'xl:h-full xl:overflow-y-auto' : 'max-h-[1000px] overflow-y-auto'}`}
            >
              {canvas}
            </div>
            {!previewOnly && (
              <aside
                ref={inspector}
                className={`border-l border-slate-200 bg-white p-5 ${expanded ? 'xl:h-full xl:overflow-y-auto' : ''}`}
              >
                <p className="mb-1 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  პარამეტრები
                </p>
                <h3 className="mb-6 text-lg font-semibold text-slate-900">
                  {selected === 'intro'
                    ? 'ბანერი და სათაური'
                    : selected === 'cta'
                      ? 'ქვედა ღილაკი'
                      : labels[selectedBlock?.type || 'text']}
                </h3>
                <div className="space-y-5">
                  {selected === 'intro' ? (
                    <>
                      {field(
                        'შეთავაზების სათაური',
                        <input
                          className={inputClass}
                          value={title}
                          onChange={(e) =>
                            onIntroChange({ title: e.target.value })
                          }
                        />,
                      )}
                      {field(
                        'ქვესათაური',
                        <input
                          className={inputClass}
                          value={subtitle}
                          onChange={(e) =>
                            onIntroChange({ subtitle: e.target.value })
                          }
                          placeholder="მაგ. −17 თეთრი ყოველ ლიტრზე"
                        />,
                      )}
                      {field(
                        'მთავარი ფოტო',
                        <OfferImageInput
                          value={image}
                          onChange={(image) => onIntroChange({ image })}
                        />,
                      )}
                      {field(
                        'შეთავაზების აღწერა',
                        <textarea
                          className={`${inputClass} min-h-40`}
                          value={description}
                          onChange={(e) =>
                            onIntroChange({ description: e.target.value })
                          }
                        />,
                      )}
                    </>
                  ) : selected === 'cta' ? (
                    <>
                      {field(
                        'ღილაკის ტექსტი',
                        <input
                          className={inputClass}
                          value={value.ctaLabel}
                          onChange={(e) =>
                            onChange({ ...value, ctaLabel: e.target.value })
                          }
                          placeholder="გააქტიურე შეთავაზება"
                        />,
                      )}
                      {field(
                        'სად გადავიდეს',
                        <input
                          className={inputClass}
                          value={value.ctaTarget}
                          onChange={(e) =>
                            onChange({ ...value, ctaTarget: e.target.value })
                          }
                          placeholder="აპის გვერდი ან https://…"
                        />,
                      )}
                      <p className="text-xs leading-5 text-slate-400">
                        საწვავის განაცხადისთვის გამოიყენე /exclusive-fuel-offer.
                        თუ ღილაკი არ გჭირდება, ორივე ველი ცარიელი დატოვე.
                      </p>
                      <label className="flex items-start gap-3 rounded-xl bg-indigo-50 p-3 text-xs leading-5 text-indigo-700">
                        <input
                          type="checkbox"
                          className="mt-1"
                          checked={value.premiumOnly}
                          onChange={(e) =>
                            onChange({
                              ...value,
                              premiumOnly: e.target.checked,
                            })
                          }
                        />
                        გაგრძელებას სჭირდება MARTE Premium
                      </label>
                    </>
                  ) : selectedBlock && typeof selected === 'number' ? (
                    <>
                      {field(
                        'ბლოკის სათაური',
                        <input
                          className={inputClass}
                          value={selectedBlock.title}
                          onChange={(e) =>
                            update(selected, { title: e.target.value })
                          }
                          placeholder="არასავალდებულო"
                        />,
                      )}
                      {selectedBlock.type === 'image'
                        ? field(
                            'ფოტო',
                            <OfferImageInput
                              value={selectedBlock.body}
                              onChange={(body) => update(selected, { body })}
                            />,
                          )
                        : field(
                            selectedBlock.type === 'steps' ||
                              selectedBlock.type === 'benefits'
                              ? 'თითო პუნქტი ახალ ხაზზე'
                              : 'ტექსტი',
                            <textarea
                              className={`${inputClass} min-h-64`}
                              value={selectedBlock.body}
                              onChange={(e) =>
                                update(selected, { body: e.target.value })
                              }
                              placeholder="ჩაწერე ტექსტი…"
                            />,
                          )}
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={selected === 0}
                          onClick={() => moveTo(selected, selected - 1)}
                          className="rounded-lg border px-3 py-2 text-xs disabled:opacity-30"
                        >
                          ↑ ზემოთ
                        </button>
                        <button
                          type="button"
                          disabled={selected === value.sections.length - 1}
                          onClick={() => moveTo(selected, selected + 1)}
                          className="rounded-lg border px-3 py-2 text-xs disabled:opacity-30"
                        >
                          ↓ ქვემოთ
                        </button>
                        <button
                          type="button"
                          disabled={value.sections.length >= 30}
                          onClick={() => {
                            const sections = [...value.sections];
                            sections.splice(selected + 1, 0, {
                              ...selectedBlock,
                            });
                            onChange({ ...value, sections });
                            setSelected(selected + 1);
                          }}
                          className="rounded-lg border px-3 py-2 text-xs disabled:opacity-30"
                        >
                          დუბლირება
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => remove(selected)}
                        className="w-full rounded-lg border border-red-100 px-3 py-2 text-xs text-red-600"
                      >
                        ბლოკის წაშლა
                      </button>
                    </>
                  ) : (
                    <p className="text-sm text-slate-400">
                      აირჩიე ბლოკი გვერდზე.
                    </p>
                  )}
                </div>
              </aside>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
