"use client";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Duty } from "@/components/duty";
import { panel } from "@/components/center-settings";
import { useLookups } from "@/stores/lookups";
import { todayAden } from "@/lib/domain/dates";
import { days, doctorsFor, normalize, period, overlaps, type Slot } from "@/lib/domain/center";
import { post, errorMessage } from "@/lib/api/client";
import { Button } from "@/components/ui/button";
const minutes = (value: string) => {
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
};
export default function Schedules() {
  const { data, load } = useLookups(),
    r = data?.center;
  const [date, setDate] = useState(todayAden),
    [unit, setUnit] = useState(""),
    [query, setQuery] = useState(""),
    [doctor, setDoctor] = useState(""),
    [all, setAll] = useState(false),
    [busy, setBusy] = useState(false);
  if (!r) return <p>جارٍ تحميل الدوامات…</p>;
  const units = r.clinics.filter((k) => k.is_active),
    k = unit || units[0]?.id;
  const docs = doctorsFor(r, k);
  const label = (s: Slot) =>
    [r.clinics.find((c) => c.id === s.clinic_id)?.name ?? "المركز", r.doctors.find((d) => d.id === s.doctor_id)?.name]
      .filter(Boolean)
      .join(" · ");
  const match = (s: Slot) => (!unit || !s.clinic_id || s.clinic_id === unit) && normalize(label(s)).includes(normalize(query));
  async function save(payload: unknown) {
    setBusy(true);
    try {
      await post("/center", payload);
      await load(true);
      toast.success("تم تحديث الدوامات");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget),
      kind = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") ?? "weekly";
    const weekly = kind === "weekly",
      full = all || !["weekly", "extra"].includes(kind);
    const starts = full ? 0 : minutes(String(form.get("from"))),
      ends = full ? 1440 : minutes(String(form.get("to")));
    if (starts === ends) return toast.error("حدّد وقتين مختلفين أو اختر ٢٤ ساعة");
    const values = {
      weekday: Number(form.get("weekday")),
      starts,
      ends,
      doctor_id: ["center", "closed"].includes(kind) ? null : doctor || null,
      clinic_id: kind === "center" ? null : k,
      kind: kind === "center" ? "closed" : kind,
      day: date,
      reason: form.get("reason"),
    };
    if (
      doctor &&
      r &&
      (weekly || kind === "extra") &&
      r.slots.some(
        (s) =>
          s.doctor_id === doctor && overlaps(s, { ...values, weekday: weekly ? values.weekday : new Date(date).getUTCDay() }),
      ) &&
      !confirm("يتداخل هذا الدوام مع فترة مسجلة للطبيب. حفظ رغم التداخل؟")
    )
      return;
    void save({ action: weekly ? "weekly" : "exception", values });
  }
  function list(slots: Slot[], weekly: boolean) {
    return slots.filter(match).map((s) => (
      <div key={s.id} className="flex flex-wrap items-center gap-3 border-t py-2">
        <strong>{weekly ? days[s.weekday!] : s.day}</strong>
        {label(s)} <span>{s.kind === "closed" ? "مغلق" : s.kind === "absent" ? "غائب" : period(s)}</span>
        {s.reason}
        <button
          className="ms-auto text-red-700"
          disabled={busy}
          onClick={() => confirm("إلغاء هذا الموعد؟") && save({ action: "cancel", weekly, id: s.id })}
        >
          إلغاء
        </button>
      </div>
    ));
  }
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">الدوامات</h1>
      <div className={panel}>
        <div className="flex flex-wrap gap-3">
          <input placeholder="ابحث بالطبيب أو العيادة" value={query} onChange={(e) => setQuery(e.target.value)} />
          <input
            aria-label="التاريخ"
            type="date"
            value={date}
            min={todayAden()}
            onChange={(e) => setDate(e.target.value || todayAden())}
          />
          <select
            aria-label="تصفية العيادات"
            value={unit}
            onChange={(e) => {
              setUnit(e.target.value);
              setDoctor("");
            }}
          >
            <option value="">كل العيادات</option>
            {units.map((k) => (
              <option key={k.id} value={k.id}>
                {k.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      <Duty date={date} unit={unit} query={query} />
      {k ? (
        <section className={panel}>
          <h2 className="font-bold">إضافة فترة أو استثناء</h2>
          <form onSubmit={submit}>
            <div className="flex flex-wrap gap-3">
              <select
                aria-label="القسم"
                value={k}
                onChange={(e) => {
                  setUnit(e.target.value);
                  setDoctor("");
                }}
              >
                {units.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.name}
                  </option>
                ))}
              </select>
              <select aria-label="الطبيب" value={doctor} onChange={(e) => setDoctor(e.target.value)}>
                <option value="">ساعات العيادة</option>
                {docs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
              <label>
                <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
                ٢٤ ساعة
              </label>
              {!all && (
                <>
                  <label>
                    من
                    <input required type="time" name="from" defaultValue="08:00" />
                  </label>
                  <label>
                    إلى
                    <input required type="time" name="to" defaultValue="14:00" />
                  </label>
                </>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <select aria-label="يوم الأسبوع" name="weekday" defaultValue={new Date().getUTCDay()}>
                {days.map((d, i) => (
                  <option key={d} value={i}>
                    {d}
                  </option>
                ))}
              </select>
              <Button type="submit" disabled={busy} value="weekly">
                إضافة للجدول الأسبوعي
              </Button>
            </div>
            <p className="border-t pt-4">استثناء بتاريخ {date} · توقيت عدن</p>
            <div className="flex flex-wrap gap-2">
              <input name="reason" placeholder="السبب (داخلي فقط)" />
              {(doctor
                ? [
                    ["absent", "غياب الطبيب"],
                    ["extra", "دوام إضافي"],
                  ]
                : [
                    ["closed", "إغلاق العيادة"],
                    ["center", "إغلاق المركز"],
                  ]
              ).map(([value, title]) => (
                <Button type="submit" variant="outline" disabled={busy} key={value} value={value}>
                  {title}
                </Button>
              ))}
            </div>
          </form>
        </section>
      ) : (
        <p>أضف عيادة من الإعدادات أولًا.</p>
      )}
      <section className={panel}>
        <h2 className="font-bold">الجدول الأسبوعي</h2>
        {list(r.slots, true)}
      </section>
      <section className={panel}>
        <h2 className="font-bold">الاستثناءات القادمة</h2>
        {list(
          r.exceptions.filter((e) => e.day! >= todayAden()),
          false,
        )}
      </section>
    </div>
  );
}
