import { createClient } from "@supabase/supabase-js";
import { notFound } from "next/navigation";
import { MapPin, Stethoscope, Phone, Search } from "lucide-react";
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
    const weekly = r.slots.filter((s) => s.clinic_id === k.id && s.doctor_id === id).sort((a, b) => a.weekday! - b.weekday!);
    return (
      <div className="text-sm">
        {active ? (
          <b className="text-teal-700">● {id ? "مداوم الآن" : "مفتوح الآن"}</b>
        ) : off ? (
          id ? (
            "غير متواجد اليوم"
          ) : (
            "مغلق اليوم"
          )
        ) : spans.length ? (
          id ? (
            "مداوم اليوم"
          ) : (
            "مفتوح اليوم"
          )
        ) : null}
        {slug && !!spans.length && <p>اليوم · {spans.map(([starts, ends]) => period({ starts, ends })).join("، ")}</p>}
        {slug && !!weekly.length && (
          <details className="mt-2">
            <summary className="cursor-pointer text-teal-700">الجدول الأسبوعي</summary>
            {weekly.map((s, i) => (
              <p key={i}>
                {days[s.weekday!]} · {period(s)}
              </p>
            ))}
          </details>
        )}
      </div>
    );
  }
  return (
    <main className="mx-auto max-w-5xl space-y-6 p-4 pb-20 md:p-8">
      <nav className="flex items-center justify-between">
        <a href="/" className="flex gap-2 font-bold text-primary">
          <Stethoscope /> كشفي · دليل المراكز
        </a>
        <a href="/login" className="rounded-xl border bg-white px-4 py-2 text-sm">
          دخول الموظفين
        </a>
      </nav>
      <section className="space-y-5 rounded-3xl bg-teal-900 p-6 text-white md:p-10">
        <h1 className="text-3xl font-bold">{selected?.name ?? "ابحث عن طبيب أو عيادة"}</h1>
        {selected && (
          <div className="flex flex-wrap gap-4">
            <p>{selected.address || [selected.city, selected.area].filter(Boolean).join(" · ")}</p>
            {selected.phone && (
              <a href={"tel:" + selected.phone} className="flex gap-2">
                <Phone size={18} />
                اتصال <span dir="ltr">{selected.phone}</span>
              </a>
            )}
            {selected.map_url?.startsWith("https://") && (
              <a className="flex gap-2" href={selected.map_url}>
                <MapPin size={18} />
                الخريطة
              </a>
            )}
          </div>
        )}
        <form className="flex flex-wrap gap-2 text-slate-900">
          <input
            className="min-w-0 flex-auto rounded-xl bg-white p-3"
            name="q"
            defaultValue={params.q}
            aria-label="بحث"
            placeholder={slug ? "اسم الطبيب أو القسم" : "المركز أو العيادة أو الطبيب أو التخصص"}
          />
          {!slug &&
            (["city", "specialty"] as const).map((key) => (
              <select
                className="rounded-xl bg-white p-3"
                key={key}
                aria-label={key === "city" ? "المدينة" : "التخصص"}
                name={key}
                defaultValue={params[key]}
              >
                <option value="">{key === "city" ? "كل المدن" : "كل التخصصات"}</option>
                {[...new Set(key === "city" ? r.centers.map(cityOf) : r.doctors.map((d) => d.specialty))]
                  .filter(Boolean)
                  .map((s) => (
                    <option key={s}>{s}</option>
                  ))}
              </select>
            ))}
          <button className="flex items-center gap-2 rounded-xl bg-teal-200 px-5 py-3 font-bold">
            <Search size={18} />
            بحث
          </button>
        </form>
      </section>
      {!items.length && (
        <p className="rounded-xl border bg-white p-8 text-center">
          {r.centers.length ? "لا توجد نتائج مطابقة، جرّب اسمًا آخر." : "لا توجد مراكز منشورة حاليًا."}
        </p>
      )}
      {items.map(({ c, units }) => (
        <article key={c.id} className="space-y-4">
          {!slug && (
            <a href={"/c/" + c.slug} className="block border-b py-3">
              <h2 className="text-xl font-bold text-primary">{c.name} ←</h2>
              {c.address || [c.city, c.area].filter(Boolean).join(" · ")}
            </a>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            {units.map(({ k, docs }) => (
              <section key={k.id} className="space-y-3 rounded-2xl border bg-white p-5">
                <a className="text-lg font-bold" href={"/c/" + c.slug}>
                  {k.name}
                </a>
                <p>{k.description}</p>
                {hours(k, null)}
                {docs.map((d) => (
                  <div key={d.id} className="flex gap-4 border-t pt-4">
                    {d.photo && images.has(d.photo) && (
                      <img src={images.get(d.photo)} alt="" className="size-14 rounded-full object-cover" />
                    )}
                    <div>
                      <a href={"/c/" + c.slug} className="font-bold">
                        {d.name}
                      </a>
                      <p className="text-sm text-muted-foreground">{d.specialty}</p>
                      {slug && <p>{d.bio}</p>}
                      {hours(k, d.id)}
                    </div>
                  </div>
                ))}
              </section>
            ))}
          </div>
        </article>
      ))}
      <p className="text-center text-xs text-muted-foreground">جميع الأوقات بتوقيت عدن</p>
    </main>
  );
}
