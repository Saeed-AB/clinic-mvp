"use client";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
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
  if (!r) return <p>جارٍ تحميل الدوامات…</p>;
  const units = r.clinics.filter((k) => k.is_active);
  const byDoctor = ["weekly", "extra", "absent"].includes(kind);
  const docs = r.doctors.filter(
    (d) => d.is_active && units.some((u) => r.links.some((l) => l.doctor_id === d.id && l.clinic_id === u.id)),
  );
  const choices = units.filter((u) =>
    byDoctor
      ? r.links.some((l) => l.clinic_id === u.id && l.doctor_id === doctor)
      : kind !== "hours" || !doctorsFor(r, u.id).length,
  );
  const k = choices.length === 1 ? choices[0].id : choices.find((u) => u.id === target)?.id;
  const weekly = kind === "weekly" || kind === "hours";
  const timed = weekly || kind === "extra";
  function start(doc = "", clinic = "") {
    setKind(doc ? "weekly" : clinic ? "hours" : docs.length ? "weekly" : "hours");
    setDoctor(doc);
    setTarget(clinic);
    setAll(false);
    setWhen(date);
    setOpen(true);
  }
  const groups = units
    .filter((u) => !unit || u.id === unit)
    .map((u) => {
      const people = doctorsFor(r, u.id);
      const entries = (people.length ? people : [null]).filter((d) =>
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
    const starts = full ? 0 : minutes(String(form.get("from"))),
      ends = full ? 1440 : minutes(String(form.get("to")));
    if (starts === ends) return toast.error("حدّد وقتين مختلفين أو اختر ٢٤ ساعة");
    const values = {
      weekday: Number(form.get("weekday")),
      starts,
      ends,
      doctor_id: byDoctor ? doctor : null,
      clinic_id: kind === "center" ? null : k,
      kind: kind === "center" ? "closed" : kind,
      day: when,
      reason: form.get("reason"),
    };
    if (
      byDoctor &&
      doctor &&
      r &&
      (weekly || kind === "extra") &&
      r.slots.some(
        (s) =>
          s.doctor_id === doctor && overlaps(s, { ...values, weekday: weekly ? values.weekday : new Date(when).getUTCDay() }),
      ) &&
      !confirm("يتداخل هذا الدوام مع فترة مسجلة للطبيب. حفظ رغم التداخل؟")
    )
      return;
    void save({ action: weekly ? "weekly" : "exception", values });
  }
  function cancel(s: Slot) {
    return (
      <Button
        variant="ghost"
        size="sm"
        className="text-debt"
        disabled={busy}
        onClick={() => confirm("إلغاء هذه الفترة؟") && save({ action: "cancel", weekly: s.weekday != null, id: s.id })}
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
          إضافة دوام أو استثناء
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Input placeholder="ابحث بالطبيب أو العيادة" value={query} onChange={(e) => setQuery(e.target.value)} />
        <Input
          aria-label="تاريخ العرض"
          type="date"
          min={todayAden()}
          value={date}
          onChange={(e) => setDate(e.target.value || todayAden())}
        />
        {units.length > 1 && (
          <Select value={unit || "all"} onValueChange={(v) => setUnit(v === "all" ? "" : v)}>
            <SelectTrigger aria-label="تصفية العيادات">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل العيادات</SelectItem>
              {units.map((u) => (
                <SelectItem key={u.id} value={u.id}>
                  {u.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
      <Duty date={date} unit={unit} query={query} />
      <h2 className="font-bold text-lg">الجدول الأسبوعي</h2>
      {!groups.length && <p>{units.length ? "لا توجد نتائج مطابقة" : "أضف عيادة من الإعدادات أولًا"}</p>}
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
        <CardHeader title="الاستثناءات القادمة" />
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
            <SheetTitle>إضافة دوام أو استثناء</SheetTitle>
            <SheetDescription>تُعرض الفترات بتوقيت عدن ولا تمنع تسجيل الزيارات.</SheetDescription>
          </SheetHeader>
          <form className="flex min-h-0 flex-1 flex-col" onSubmit={submit}>
            <SheetBody className="space-y-5">
              <Field label="نوع الدوام" htmlFor="kind">
                <Select
                  value={kind}
                  onValueChange={(v) => {
                    setKind(v);
                    setAll(false);
                  }}
                >
                  <SelectTrigger id="kind">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="weekly">دوام طبيب أسبوعي</SelectItem>
                    <SelectItem value="extra">دوام طبيب إضافي</SelectItem>
                    <SelectItem value="absent">غياب طبيب</SelectItem>
                    {units.some((u) => !doctorsFor(r, u.id).length) && (
                      <SelectItem value="hours">ساعات قسم بدون أطباء</SelectItem>
                    )}
                    <SelectItem value="closed">إغلاق عيادة</SelectItem>
                    <SelectItem value="center">إغلاق المركز</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              {byDoctor && (
                <Field
                  label="الطبيب"
                  required
                  htmlFor="physician"
                  hint={!docs.length ? "اربط طبيبًا بعيادة فعالة من الإعدادات أولًا." : undefined}
                >
                  <Select
                    value={doctor}
                    onValueChange={(v) => {
                      setDoctor(v);
                      setTarget("");
                    }}
                  >
                    <SelectTrigger id="physician">
                      <SelectValue placeholder="اختر الطبيب" />
                    </SelectTrigger>
                    <SelectContent>
                      {docs.map((d) => (
                        <SelectItem value={d.id} key={d.id}>
                          {d.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              )}
              {kind !== "center" && choices.length > 0 && (
                <Field label="العيادة أو القسم" required htmlFor="target">
                  <Select value={k ?? ""} disabled={choices.length === 1} onValueChange={setTarget}>
                    <SelectTrigger id="target">
                      <SelectValue placeholder="اختر العيادة" />
                    </SelectTrigger>
                    <SelectContent>
                      {choices.map((u) => (
                        <SelectItem key={u.id} value={u.id}>
                          {u.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              )}
              {weekly ? (
                <Field label="يوم الأسبوع" htmlFor="weekday">
                  <Select name="weekday" defaultValue={String(new Date(date).getUTCDay())}>
                    <SelectTrigger id="weekday">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {days.map((day, i) => (
                        <SelectItem key={day} value={String(i)}>
                          {day}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              ) : (
                <Field label="تاريخ الاستثناء" htmlFor="when">
                  <Input
                    type="date"
                    required
                    min={todayAden()}
                    id="when"
                    value={when}
                    onChange={(e) => setWhen(e.target.value)}
                  />
                </Field>
              )}
              {timed && (
                <>
                  <label className="flex items-center justify-between text-sm font-medium">
                    دوام ٢٤ ساعة
                    <Switch checked={all} onCheckedChange={setAll} />
                  </label>
                  {!all && (
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="من" htmlFor="from">
                        <Input id="from" name="from" type="time" required defaultValue="08:00" />
                      </Field>
                      <Field label="إلى" htmlFor="to">
                        <Input id="to" name="to" type="time" required defaultValue="14:00" />
                      </Field>
                    </div>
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
    </div>
  );
}
