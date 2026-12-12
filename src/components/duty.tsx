"use client";
import { useEffect, useState } from "react";
import { useLookups } from "@/stores/lookups";
import { todayAden } from "@/lib/domain/dates";
import { intervals, minuteNow, time, doctorsFor, normalize } from "@/lib/domain/center";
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
      const entries = [null, ...doctorsFor(r, k.id)].flatMap((doc) => {
        if (!normalize(k.name + " " + (doc?.name ?? "")).includes(normalize(query))) return [];
        const spans = intervals(r, k, doc?.id ?? null, day);
        const now = day === todayAden() && spans.some(([a, b]) => a <= minuteNow() && minuteNow() < b);
        if (!spans.length || (!date && !now)) return [];
        return [
          <li key={doc?.id ?? "unit"} className="flex flex-wrap gap-2">
            {doc?.name ?? "ساعات القسم"} {now && <strong className="text-primary">{doc ? "مداوم الآن" : "مفتوح الآن"}</strong>}{" "}
            <span dir="ltr">{spans.map(([a, b]) => time(a) + " – " + time(b)).join(" / ")}</span>
          </li>,
        ];
      });
      return entries.length ? (
        <div key={k.id}>
          <b>{k.name}</b>
          <ul>{entries}</ul>
        </div>
      ) : null;
    })
    .filter(Boolean);
  return (
    <section className="space-y-3 rounded-xl border bg-surface p-4 text-sm">
      <div className="flex justify-between">
        <h2 className="font-bold">{date ? "دوامات اليوم المختار" : "المداومون الآن"}</h2>
        {!date && (
          <a className="text-primary" href="/schedules">
            جدول الدوامات ←
          </a>
        )}
      </div>
      {rows.length ? rows : <p>لا توجد فترات مطابقة.</p>}
    </section>
  );
}
