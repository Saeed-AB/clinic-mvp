"use client";
import { useEffect, useState } from "react";
import { useLookups } from "@/stores/lookups";
import { todayAden } from "@/lib/domain/dates";
import { intervals, minuteNow, period, doctorsFor, normalize } from "@/lib/domain/center";
export function Duty({ date, query = "", unit = "" }: { date?: string; query?: string; unit?: string }) {
  const { data, load } = useLookups();
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => {
      tick(Date.now());
      void load(true);
    }, 60000);
    return () => clearInterval(t);
  }, [load]);
  const r = data?.center;
  if (!r) return null;
  const day = date || todayAden();
  const rows = r.clinics
    .filter((k) => k.is_active && (!unit || unit === k.id))
    .map((k) => {
      const entries = doctorsFor(r, k.id).flatMap((doc) => {
        if (!normalize(k.name + " " + (doc?.name ?? "")).includes(normalize(query))) return [];
        const spans = intervals(r, k, doc?.id ?? null, day);
        const now = day === todayAden() && spans.some(([a, b]) => a <= minuteNow() && minuteNow() < b);
        if (!spans.length) return [];
        return [
          <li key={doc?.id ?? "unit"} className="flex flex-wrap items-center gap-2 py-3">
            <span className="font-semibold">{doc.name}</span> {now && <strong className="rounded-full bg-settled-soft px-2 py-1 text-xs text-settled">مداوم الآن</strong>}{" "}
            <bdi dir="rtl" className="ms-auto tabular-nums">{spans.map(([starts, ends]) => period({ starts, ends })).join(" / ")}</bdi>
          </li>,
        ];
      });
      return entries.length ? (
        <div key={k.id} className="overflow-hidden rounded-lg border">
          <h3 className="bg-primary-soft/70 px-4 py-2 font-semibold text-primary">{k.name}</h3>
          <ul className="divide-y px-4">{entries}</ul>
        </div>
      ) : null;
    })
    .filter(Boolean);
  return (
    <section className="space-y-3 rounded-xl border bg-surface p-4 text-sm">
      <div className="flex justify-between">
        <h2 className="font-bold">{date ? "دوامات اليوم المختار" : "دوامات اليوم"}</h2>
        {!date && (
          <a className="text-primary" href="/schedules">
            جدول الدوامات ←
          </a>
        )}
      </div>
      {rows.length ? rows : <p>{date ? "لا توجد فترات مطابقة." : "لا توجد دوامات اليوم."}</p>}
    </section>
  );
}
