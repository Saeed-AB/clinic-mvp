"use client";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/shared/cancel-dialog";
import { DateField } from "@/components/shared/date-field";
import { Duty } from "@/components/duty";
import { Card, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Field } from "@/components/ui/field";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetBody, SheetFooter } from "@/components/ui/sheet";
import { Select, SelectTrigger, SelectValue, SelectItem, SelectContent } from "@/components/ui/select";
import { Plus } from "lucide-react";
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
  const [kind, setKind] = useState("weekly");
  const [target, setTarget] = useState("");
  const [open, setOpen] = useState(false);
  const [when, setWhen] = useState(todayAden);
  const [week, setWeek] = useState<number[]>([]);
  const [times, setTimes] = useState([0]);
  const [pending, setPending] = useState<{ cancel: boolean; payload: unknown } | null>(null);
  if (!r) return <p>جارٍ تحميل الدوامات…</p>;
  const units = r.clinics.filter((u) => u.is_active && doctorsFor(r, u.id).length);
  const scheduled = units.filter((u) =>
    doctorsFor(r, u.id).some((d) => r.slots.some((s) => s.clinic_id === u.id && s.doctor_id === d.id)),
  );
  const weekly = kind === "weekly",
    byDoctor = weekly || kind === "extra" || kind === "absent",
    k = target;
  const docs = doctorsFor(r, target);
  const timed = weekly || kind === "extra";
  function start(doc = "", clinic = "", exception = false) {
    setKind(exception ? (units.length ? "absent" : "center") : "weekly");
    setWeek([]);
    setTimes([0]);
    setDoctor(doc);
    setTarget(clinic);
    setAll(false);
    setWhen(date);
    setOpen(true);
  }
  const groups = scheduled
    .filter((u) => !unit || u.id === unit)
    .map((u) => {
      const people = doctorsFor(r, u.id);
      const entries = people.filter(
        (d) =>
          r.slots.some((s) => s.clinic_id === u.id && s.doctor_id === d.id) &&
          normalize(u.name + " " + (d?.name ?? "")).includes(normalize(query)),
      );
      return { u, entries };
    })
    .filter((g) => g.entries.length);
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
      setOpen(false);
      toast.success("تم تحديث الدوامات");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    if (byDoctor && !doctor) return toast.error("اختر الطبيب");
    if (kind !== "center" && !k) return toast.error("اختر العيادة");
    const form = new FormData(e.currentTarget);
    const full = all || !timed;
    const ranges = full
      ? [{ starts: 0, ends: 1440 }]
      : (weekly ? times : [0]).map((i) => ({
          starts: minutes(String(form.get("from" + i))),
          ends: minutes(String(form.get("to" + i))),
        }));
    if (ranges.some((x) => x.starts === x.ends)) return toast.error("حدّد وقتين مختلفين");
    if (weekly && !week.length) return toast.error("اختر يومًا على الأقل");
    const batch = (weekly ? week : [new Date(when).getUTCDay()]).flatMap((weekday) =>
      ranges.map((span) => ({ ...span, weekday, clinic_id: k, doctor_id: doctor })),
    );
    const payload = weekly
      ? { action: "weekly", values: batch }
      : {
          action: "exception",
          values: {
            ...ranges[0],
            clinic_id: kind === "center" ? null : k,
            doctor_id: byDoctor ? doctor : null,
            day: when,
            kind: kind === "center" ? "closed" : kind,
            reason: form.get("reason"),
          },
        };
    if (
      timed &&
      batch.some(
        (v, i) => r?.slots.some((s) => s.doctor_id === doctor && overlaps(s, v)) || batch.slice(0, i).some((s) => overlaps(s, v)),
      )
    )
      setPending({ cancel: false, payload });
    else void save(payload);
  }
  function cancel(s: Slot) {
    return (
      <Button
        variant="ghost"
        size="sm"
        className="text-debt"
        disabled={busy}
        onClick={() => setPending({ cancel: true, payload: { action: "cancel", weekly: s.weekday != null, id: s.id } })}
      >
        إلغاء
      </Button>
    );
  }
  const exceptions = r.exceptions.filter((e) => e.day! >= todayAden() && match(e));
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">الدوامات</h1>
        <Button disabled={!units.length} onClick={() => start()}>
          <Plus />
          إضافة دوام
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Input placeholder="ابحث بالطبيب أو العيادة" value={query} onChange={(e) => setQuery(e.target.value)} />
        <DateField value={date} onChange={setDate} min={todayAden()} />
        {scheduled.length > 1 || unit ? (
          <Select value={unit || "all"} onValueChange={(v) => setUnit(v === "all" ? "" : v)}>
            <SelectTrigger aria-label="تصفية العيادات">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل العيادات</SelectItem>
              {scheduled.map((u) => (
                <SelectItem key={u.id} value={u.id}>
                  {u.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
      </div>
      <Duty date={date} unit={unit} query={query} />
      <h2 className="font-bold text-lg">الجدول الأسبوعي</h2>
      {!groups.length && <p>{units.length ? "لا توجد دوامات مطابقة" : "اربط طبيبًا بعيادة من الإعدادات أولًا"}</p>}
      {groups.map(({ u, entries }) => (
        <Card key={u.id}>
          <CardHeader title={u.name} description={u.description || undefined} />
          <div className="divide-y">
            {entries.map((doc) => {
              const slots = r.slots
                .filter((s) => s.clinic_id === u.id && s.doctor_id === (doc?.id ?? null))
                .sort((a, b) => a.weekday! - b.weekday! || a.starts - b.starts);
              return (
                <section key={doc?.id ?? "hours"} className="space-y-2 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="font-semibold">
                      {doc?.name ?? "ساعات القسم"} <span className="text-xs text-muted-foreground">{doc?.specialty}</span>
                    </h3>
                    <Button variant="outline" size="sm" onClick={() => start(doc?.id, u.id)}>
                      <Plus />
                      إضافة فترة
                    </Button>
                  </div>
                  {!slots.length && <p className="text-muted-foreground text-sm">لم يُحدّد دوام بعد</p>}
                  {slots.map((s) => (
                    <div key={s.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-muted px-3 py-1 text-sm">
                      <span className="w-16">{days[s.weekday!]}</span>
                      <bdi dir="ltr" className="flex-1">
                        {period(s)}
                      </bdi>
                      {cancel(s)}
                    </div>
                  ))}
                </section>
              );
            })}
          </div>
        </Card>
      ))}
      <Card>
        <CardHeader
          title="الاستثناءات القادمة"
          actions={
            <Button variant="outline" onClick={() => start("", "", true)}>
              إضافة استثناء
            </Button>
          }
        />
        {!exceptions.length && <p className="p-4 text-sm text-muted-foreground">لا توجد استثناءات</p>}
        {exceptions.map((s) => (
          <div key={s.id} className="flex flex-wrap items-center gap-3 border-t p-4 text-sm">
            <strong>{s.day}</strong>
            {label(s)} <span>{s.kind === "closed" ? "مغلق" : s.kind === "absent" ? "غائب" : period(s)}</span>
            {s.reason}
            {cancel(s)}
          </div>
        ))}
      </Card>
      <Sheet open={open} onOpenChange={(v) => !busy && setOpen(v)}>
        <SheetContent busy={busy}>
          <SheetHeader>
            <SheetTitle>{weekly ? "إضافة دوام" : "إضافة استثناء"}</SheetTitle>
            <SheetDescription>تُعرض الفترات بتوقيت عدن ولا تمنع تسجيل الزيارات.</SheetDescription>
          </SheetHeader>
          <form className="flex min-h-0 flex-1 flex-col" onSubmit={submit}>
            <SheetBody className="space-y-5">
              {!weekly && (
                <Field label="نوع الاستثناء">
                  <Select
                    value={kind}
                    onValueChange={(v) => {
                      setKind(v);
                      setAll(false);
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="absent">غياب طبيب</SelectItem>
                      <SelectItem value="extra">دوام إضافي</SelectItem>
                      <SelectItem value="closed">إغلاق عيادة</SelectItem>
                      <SelectItem value="center">إغلاق المركز</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              )}
              {kind !== "center" && (
                <Field label="العيادة" required>
                  <Select
                    value={target}
                    onValueChange={(v) => {
                      setTarget(v);
                      setDoctor("");
                    }}
                  >
                    <SelectTrigger aria-label="العيادة">
                      <SelectValue placeholder="اختر العيادة" />
                    </SelectTrigger>
                    <SelectContent>
                      {units.map((u) => (
                        <SelectItem key={u.id} value={u.id}>
                          {u.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              )}
              {byDoctor && (
                <Field label="الطبيب" required>
                  <Select disabled={!target} value={doctor} onValueChange={setDoctor}>
                    <SelectTrigger aria-label="الطبيب">
                      <SelectValue placeholder="اختر الطبيب" />
                    </SelectTrigger>
                    <SelectContent>
                      {docs.map((d) => (
                        <SelectItem key={d.id} value={d.id}>
                          {d.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              )}
              {weekly ? (
                <Field label="الأيام" required>
                  <div className="flex flex-wrap gap-2">
                    {days.map((d, i) => (
                      <Button
                        type="button"
                        key={i}
                        size="sm"
                        aria-pressed={week.includes(i)}
                        variant={week.includes(i) ? "default" : "outline"}
                        onClick={() => setWeek((w) => (w.includes(i) ? w.filter((x) => x !== i) : [...w, i]))}
                      >
                        {d}
                      </Button>
                    ))}
                  </div>
                </Field>
              ) : (
                <Field label="تاريخ الاستثناء">
                  <DateField value={when} onChange={setWhen} min={todayAden()} />
                </Field>
              )}
              {timed && (
                <>
                  <label className="flex justify-between">
                    دوام ٢٤ ساعة
                    <Switch checked={all} onCheckedChange={setAll} />
                  </label>
                  {!all &&
                    (weekly ? times : [0]).map((i) => (
                      <div key={i} className="grid grid-cols-2 gap-2">
                        <Field label="من" htmlFor={"from" + i}>
                          <Input type="time" required id={"from" + i} name={"from" + i} defaultValue={i ? "16:00" : "08:00"} />
                        </Field>
                        <Field label="إلى" htmlFor={"to" + i}>
                          <Input type="time" required id={"to" + i} name={"to" + i} defaultValue={i ? "20:00" : "14:00"} />
                        </Field>
                        {weekly && times.length > 1 && (
                          <Button type="button" variant="ghost" onClick={() => setTimes(times.filter((t) => t !== i))}>
                            حذف الفترة
                          </Button>
                        )}
                      </div>
                    ))}
                  {weekly && !all && (
                    <Button
                      type="button"
                      disabled={times.length >= 12}
                      variant="outline"
                      onClick={() => setTimes([...times, Math.max(...times) + 1])}
                    >
                      إضافة فترة
                    </Button>
                  )}
                </>
              )}
              {!weekly && (
                <Field label="السبب (داخلي فقط)" htmlFor="reason">
                  <Input id="reason" name="reason" maxLength={250} />
                </Field>
              )}
            </SheetBody>
            <SheetFooter>
              <Button type="submit" disabled={kind !== "center" && !k} loading={busy}>
                {weekly ? "حفظ الدوام" : "حفظ الاستثناء"}
              </Button>
              <Button variant="outline" disabled={busy} onClick={() => setOpen(false)}>
                إلغاء
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
      <ConfirmDialog
        open={!!pending}
        onOpenChange={(v) => !v && setPending(null)}
        title={pending?.cancel ? "إلغاء الفترة؟" : "تداخل في دوام الطبيب"}
        description={
          pending?.cancel ? "ستُحذف الفترة المحددة من الجدول." : "تتداخل إحدى الفترات مع فترة أخرى للطبيب. هل تريد المتابعة؟"
        }
        confirmLabel={pending?.cancel ? "إلغاء الفترة" : "الحفظ رغم التداخل"}
        onConfirm={() => save(pending?.payload)}
      />
    </div>
  );
}
