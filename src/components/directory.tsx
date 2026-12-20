import Link from "next/link";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { mapEmbed } from "@/lib/domain/center-map";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/states";
import { DirectoryFilter } from "@/components/directory-filter";
import { createClient } from "@supabase/supabase-js";
import { notFound } from "next/navigation";
import { MapPin, Stethoscope, Phone, Search, ArrowLeft, Hospital, Clock3, CalendarDays, HeartPulse, UserRound, LogIn } from "lucide-react";
import { isSupabaseMode, supabaseAnonKey, supabaseUrl } from "@/lib/data/supabase/env";
import { createSupabaseAdminClient } from "@/lib/data/supabase/admin-client";
import { todayAden } from "@/lib/domain/dates";
import {
  days,
  doctorsFor,
  intervals,
  minuteNow,
  normalize,
  period,
  type Center,
  type Roster,
  type Unit,
} from "@/lib/domain/center";
export type SearchParams = Promise<{ q?: string; city?: string; specialty?: string }>;
async function directory(q: string, slug?: string) {
  const result: Roster & { centers: Center[] } = { centers: [], clinics: [], doctors: [], links: [], slots: [], exceptions: [] };
  if (!isSupabaseMode()) return result;
  const db = createClient(supabaseUrl(), supabaseAnonKey(), { auth: { persistSession: false } });
  const { data, error } = await db.rpc("filtered_directory", { q: slug ? "" : q, p_slug: slug ?? null });
  if (error) throw new Error("تعذر تحميل الدليل");
  for (const key of Object.keys(result) as (keyof typeof result)[]) result[key] = data[key] ?? [];
  return result;
}
export async function Directory({ slug, searchParams }: { slug?: string; searchParams: SearchParams }) {
  const params = await searchParams;
  const query = normalize(String(params.q ?? "")),
    specialty = slug ? "" : params.specialty;
  const r = await directory(query, slug);
  const selected = slug ? r.centers.find((c) => c.slug === slug) : undefined;
  const embed = mapEmbed(selected?.map_url);
  if (slug && !selected) notFound();
  const cityOf = (c: Center) => (c.address?.split(/[،,]/).length > 1 ? c.address.split(/[،,]/)[0].trim() : c.city);
  const candidates = selected ? [selected] : r.centers.filter((c) => !params.city || cityOf(c) === params.city);
  const items = candidates
    .map((c) => {
      const units = r.clinics
        .filter((k) => k.center_id === c.id)
        .map((k) => {
          const unitMatch = normalize([c.name, k.name, k.description].join(" ")).includes(query);
          const docs = doctorsFor(r, k.id).filter(
            (d) =>
              (!specialty || d.specialty === specialty) && (unitMatch || normalize(d.name + " " + d.specialty).includes(query)),
          );
          return { k, docs, show: docs.length || (unitMatch && !specialty) };
        })
        .filter((u) => u.show);
      return { c, units };
    })
    .filter(({ c, units }) => units.length || (!specialty && normalize(c.name).includes(query)));
  const paths = [
    ...new Set(
      items.flatMap(({ units }) =>
        units.flatMap(({ k, docs }) => docs.flatMap((d) => (d.photo?.startsWith(k.center_id + "/") ? [d.photo] : []))),
      ),
    ),
  ];
  const images = new Map<string, string>();
  if (paths.length) {
    const { data } = await createSupabaseAdminClient().storage.from("doctor-photos").createSignedUrls(paths, 600);
    for (const i of data ?? []) if (i.path && i.signedUrl) images.set(i.path, i.signedUrl);
  }
  const today = todayAden(),
    now = minuteNow();
  function hours(k: Unit, id: string | null) {
    const spans = intervals(r, k, id, today),
      active = spans.some(([a, b]) => a <= now && now < b);
    const off = r.exceptions.some(
      (e) =>
        e.center_id === k.center_id &&
        e.day === today &&
        (!e.clinic_id || e.clinic_id === k.id) &&
        (!e.doctor_id || e.doctor_id === id) &&
        e.kind !== "extra",
    );
    const weekly = r.slots.filter(s => s.clinic_id === k.id && s.doctor_id === id)
      .sort((a,b) => a.weekday! - b.weekday! || a.starts - b.starts);
    if (!weekly.length && !spans.length && !off) return null;
    const status = active ? (id ? "مداوم الآن" : "مفتوح الآن")
      : off ? (id ? "غير متواجد اليوم" : "مغلق اليوم")
      : !spans.length ? "لا يوجد دوام اليوم"
      : spans.some(([a]) => a > now) ? "يبدأ لاحقًا اليوم" : "انتهى دوام اليوم";
    return (
      <div className="mt-3 space-y-2 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className={active ? "rounded-full bg-settled-soft px-2.5 py-1 text-xs font-semibold text-settled" : "text-xs font-medium text-muted-foreground"}>
            {active && <span className="ml-1 inline-block size-1.5 rounded-full bg-current" />}{status}
          </span>
          {spans.map(([starts, ends], i) => (
            <bdi dir="rtl" key={i} className="inline-flex items-center gap-1.5 font-medium tabular-nums">
              <Clock3 className="size-3.5 text-primary" />{period({starts, ends})}
            </bdi>
          ))}
        </div>
        {!!weekly.length && (
          <Accordion type="single" collapsible>
            <AccordionItem value="weekly">
              <AccordionTrigger className="py-2 text-primary">
                <span className="flex items-center gap-2"><CalendarDays className="size-4" />الجدول الأسبوعي</span>
              </AccordionTrigger>
              <AccordionContent className="pb-1">
                <div className="divide-y rounded-lg bg-muted/60 px-3">
                  {weekly.map((s, i) => (
                    <div key={i} className="flex flex-wrap justify-between gap-1 py-2">
                      <span>{days[s.weekday!]}</span><bdi dir="rtl">{period(s)}</bdi>
                    </div>
                  ))}
                </div>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        )}
      </div>
    );
  }
  const filtered = query || (!slug && (params.city || specialty));
  const reset = slug ? "/c/" + slug : "/";
  function contact(c: Center) {
    const address = c.address || [c.city, c.area].filter(Boolean).join("، ");
    return (
      <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        {address && <span className="flex items-center gap-1.5 text-muted-foreground"><MapPin className="size-4 shrink-0" />{address}</span>}
        {c.phone && <a className="flex items-center gap-1.5 font-semibold text-primary hover:underline" href={"tel:" + c.phone}>
          <Phone className="size-4" /> اتصال <bdi dir="ltr">{c.phone}</bdi>
        </a>}
        {c.map_url?.startsWith("https://") && <a className="font-semibold text-primary hover:underline" href={embed ? "#location" : c.map_url}>عرض الخريطة</a>}
      </div>
    );
  }
  return (
    <main className="min-h-dvh pb-14">
      <nav className="border-b bg-surface">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-8">
          <Link href="/" className="flex items-center gap-2 text-xl font-bold text-primary">
            <span className="grid size-10 place-items-center rounded-xl bg-primary text-white"><HeartPulse /></span>
            كشفي <span className="mr-2 hidden border-r pr-4 text-sm font-medium text-muted-foreground sm:block">دليل المراكز والأطباء</span>
          </Link>
          <Button asChild variant="outline"><a href="/login"><LogIn />دخول الموظفين</a></Button>
        </div>
      </nav>
      <section className="relative isolate border-b bg-gradient-to-l from-primary-soft via-teal-50 to-cyan-100/60">
        <div aria-hidden className="absolute inset-0 -z-10 overflow-hidden">
          <div className="absolute -top-20 left-[12%] hidden size-80 place-items-center rounded-full border border-primary/10 shadow-[0_0_0_48px_#0f766e08,0_0_0_96px_#0f766e06] md:grid">
            <Stethoscope strokeWidth={1.2} className="size-32 -rotate-12 text-primary/20"/>
          </div>
        </div>
        <div className="mx-auto max-w-6xl px-4 pt-9 pb-16 sm:px-8 sm:pt-14 sm:pb-20">
          {selected && <Link href="/" className="mb-3 inline-block text-sm font-semibold text-primary hover:underline">دليل المراكز والأطباء</Link>}
          <h1 className="text-2xl font-bold leading-relaxed text-teal-950 sm:text-4xl">{selected?.name ?? "ابحث عن طبيب أو عيادة"}</h1>
          {selected ? contact(selected) : <p className="mt-3 text-sm text-teal-900 sm:text-base">اعرف مواعيد الدوام وموقع العيادة قبل زيارتك.</p>}
        </div>
      </section>
      <div className="relative mx-auto -mt-10 max-w-6xl space-y-6 px-4 sm:px-8">
        <form key={JSON.stringify(params)} action={reset} className="flex flex-col gap-2 rounded-2xl border bg-surface p-3 shadow-lg shadow-teal-950/5 md:flex-row md:items-center md:p-4">
          <div className="relative flex-1">
            <Search className="absolute right-4 top-3.5 size-5 text-muted-foreground" />
            <Input type="search" className="h-12 pr-12" name="q" defaultValue={params.q} aria-label="بحث" placeholder={slug ? "اسم الطبيب أو القسم" : "اسم المركز أو العيادة أو الطبيب"} />
          </div>
          {!slug && (
            <div className="grid grid-cols-2 gap-2 md:w-2/5">
              <DirectoryFilter name="city" label="كل المدن" initial={params.city} options={r.centers.map(cityOf)} />
              <DirectoryFilter name="specialty" label="كل التخصصات" initial={specialty} options={r.doctors.map(d => d.specialty)} />
            </div>
          )}
          <Button type="submit" size="lg" className="px-8"><Search />بحث</Button>
        </form>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            {filtered ? "نتائج البحث" : selected ? "العيادات والأطباء" : "المراكز الطبية"}
            <span className="rounded-full bg-secondary px-2.5 text-sm text-primary">{(selected ? items[0]?.units.length ?? 0 : items.length).toLocaleString("ar-YE")}</span>
          </h2>
          {filtered && <a className="text-sm font-semibold text-primary hover:underline" href={reset}>مسح البحث والفلاتر</a>}
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><CalendarDays className="size-4" />جميع الأوقات بتوقيت عدن</span>
        </div>
        {(!items.length || (selected && !items[0]?.units.length)) && (
          <Card><EmptyState icon={<Search />} title={filtered ? "لا توجد نتائج مطابقة" : selected ? "لا توجد عيادات منشورة حاليًا" : "لا توجد مراكز منشورة حاليًا"}
            description={filtered ? "جرّب اسمًا آخر أو غيّر خيارات البحث." : undefined} /></Card>
        )}
        {items.map(({c, units}) => (
          <article key={c.id} className="space-y-4">
            {!slug && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-5">
                <div className="flex items-start gap-3">
                  <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary-soft text-primary"><Hospital /></span>
                  <div><h3 className="text-xl font-bold"><a className="hover:text-primary" href={"/c/" + c.slug}>{c.name}</a></h3>{contact(c)}</div>
                </div>
                <Button asChild variant="outline" className="text-primary"><a href={"/c/" + c.slug}>صفحة المركز <ArrowLeft /></a></Button>
              </div>
            )}
            <div className="grid items-start gap-4 md:grid-cols-2 [&>*:only-child]:col-span-full">
              {units.map(({k, docs}) => (
                <Card key={k.id} className="divide-y overflow-hidden rounded-2xl">
                  <div className="bg-gradient-to-l from-primary-soft/60 to-surface p-5">
                    <h3 className="flex items-center gap-2 font-bold text-teal-950"><Stethoscope className="size-5 text-primary" />{k.name}</h3>
                    {k.description && <p className="mt-2 text-sm leading-6 text-muted-foreground">{k.description}</p>}
                    {hours(k,null)}
                  </div>
                  {docs.map(d => (
                    <div key={d.id} className="flex gap-3 p-4 sm:p-5">
                      {d.photo && images.has(d.photo) ?
                        <img src={images.get(d.photo)} alt="" className="size-12 shrink-0 rounded-full object-cover sm:size-14" /> :
                        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground sm:size-14"><UserRound /></span>}
                      <div className="min-w-0 flex-1">
                        <a className="font-bold hover:text-primary" href={"/c/" + c.slug + "#doctor-" + k.id + "-" + d.id} id={"doctor-" + k.id + "-" + d.id}>{d.name}</a>
                        <p className="mt-0.5 text-sm text-muted-foreground">{d.specialty}</p>
                        {slug && d.bio && <p className="mt-2 text-sm leading-6">{d.bio}</p>}
                        {hours(k, d.id)}
                      </div>
                    </div>
                  ))}
                </Card>
              ))}
            </div>
          </article>
        ))}
        {selected && embed && (
          <Card id="location" className="scroll-mt-4 overflow-hidden rounded-2xl">
            <h2 className="flex items-center gap-2 p-4 font-bold"><MapPin className="size-5 text-primary" />موقع المركز</h2>
            <iframe title={"موقع " + selected.name} src={embed} loading="lazy" allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin" className="h-72 w-full border-0 sm:h-96" />
          </Card>
        )}
      </div>
    </main>
  );
}
