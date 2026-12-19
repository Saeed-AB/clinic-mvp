"use client";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/shared/cancel-dialog";
import { TimeField } from "@/components/shared/time-field";
import { DateField } from "@/components/shared/date-field";
import { ClinicScheduleSheet } from "@/components/drawers/clinic-schedule-sheet";
import { Duty } from "@/components/duty";
import { Card, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Field } from "@/components/ui/field";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetBody, SheetFooter } from "@/components/ui/sheet";
import { Select, SelectTrigger, SelectValue, SelectItem, SelectContent } from "@/components/ui/select";
import { PageHeader, EmptyState, ErrorState } from "@/components/shared/states";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { Plus, CalendarDays, Pencil, Search, Stethoscope, Clock3, Trash2, CalendarPlus } from "lucide-react";
import { useLookups } from "@/stores/lookups";
import { todayAden } from "@/lib/domain/dates";
import { days, doctorsFor, normalize, period, conflictsWithSchedule, type Slot, type Unit } from "@/lib/domain/center";
import { post, errorMessage } from "@/lib/api/client";
import { Button } from "@/components/ui/button";
export default function Schedules() {
  const { data, load, loading } = useLookups(),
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
  const [editing, setEditing] = useState<Slot | null>(null);
  const [editingClinic, setEditingClinic] = useState<Unit | null>(null);
  const [view, setView] = useState("week");
  if (!r) return loading ? <Skeleton className="h-72" /> :
    <ErrorState message="تعذر تحميل جدول الدوامات" onRetry={() => void load(true)} />;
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
    setEditing(null);
    setKind(exception ? (units.length ? "absent" : "center") : "weekly");
    setWeek([]);
    setTimes([0]);
    setDoctor(doc);
    setTarget(clinic || unit);
    setAll(false);
    setWhen(date);
    setOpen(true);
  }
  function edit(s: Slot) {
    setEditing(s);
    setKind(s.weekday != null ? "weekly" : !s.clinic_id ? "center" : s.kind!);
    setWeek(s.weekday != null ? [s.weekday] : []);
    setTimes([0]);
    setDoctor(s.doctor_id ?? "");
    setTarget(s.clinic_id ?? "");
    setAll(s.starts === 0 && s.ends === 1440);
    setWhen(s.day ?? date);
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
      const updated = await load(true);
      if (!pending?.cancel) {
        setQuery("");
        setUnit("");
        setView(editingClinic || weekly ? "week" : "exceptions");
      }
      setEditingClinic(null);
      setOpen(false);
      if (updated) toast.success("تم تحديث الدوامات");
      else toast.warning("تم الحفظ، تعذّر تحديث القائمة. أعد تحميل الصفحة.");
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
          starts: Number(form.get("from" + i)),
          ends: Number(form.get("to" + i)),
        }));
    if (ranges.some((x) => x.starts === x.ends)) return toast.error("حدّد وقتين مختلفين");
    if (weekly && !week.length) return toast.error("اختر يومًا على الأقل");
    const batch = (weekly ? week : [new Date(when).getUTCDay()]).flatMap((weekday) =>
      ranges.map((span) => ({ ...span, weekday, clinic_id: k, doctor_id: doctor })),
    );
    const payload = weekly
      ? { action: "weekly", id: editing?.id, values: batch }
      : {
          action: "exception",
          id: editing?.id,
          values: {
            ...ranges[0],
            clinic_id: kind === "center" ? null : k,
            doctor_id: byDoctor ? doctor : null,
            day: when,
            kind: kind === "center" ? "closed" : kind,
            reason: form.get("reason"),
          },
        };
    if (timed && conflictsWithSchedule(r?.slots ?? [], batch, weekly ? editing?.id : undefined))
      setPending({ cancel: false, payload });
    else void save(payload);
  }
  function actions(s: Slot) {
    return (
      <div className="flex items-center gap-1">
      {s.weekday == null && <Button variant="outline" size="sm" onClick={() => edit(s)} disabled={busy}>
        <Pencil /> تعديل
      </Button>}
      <Button
        aria-label="إلغاء الفترة"
        title="إلغاء الفترة"
        variant="ghost"
        size="sm"
        className="text-debt"
        disabled={busy}
        onClick={() => setPending({ cancel: true, payload: { action: "cancel", weekly: s.weekday != null, id: s.id } })}
      >
        <Trash2 />
      </Button>
      </div>
    );
  }
  const exceptions = r.exceptions.filter((e) => e.day! >= todayAden() && match(e));
  return (
    <div>
      <PageHeader title="دوامات الأطباء" description="جميع الفترات بتوقيت عدن"
        actions={<>
          <Button variant="outline" onClick={() => start("", "", true)}><CalendarPlus /> إضافة استثناء</Button>
          <Button disabled={!units.length} onClick={() => start()}><Plus /> إضافة دوام</Button>
        </>} />
      <Tabs value={view} onValueChange={setView} dir="rtl" className="space-y-4">
        <Card className="flex flex-wrap items-center justify-between gap-3 p-3">
          <TabsList className="max-w-full">
            <TabsTrigger value="week">الأسبوعي</TabsTrigger>
            <TabsTrigger value="day">اليومي</TabsTrigger>
            <TabsTrigger value="exceptions">الاستثناءات</TabsTrigger>
          </TabsList>
          <div className="flex flex-1 flex-wrap gap-2 sm:max-w-xl">
            <div className="relative min-w-48 flex-1">
              <Search className="absolute right-3 top-3 size-4 text-muted-foreground" />
              <Input className="pr-9" aria-label="بحث" placeholder="اسم الطبيب أو العيادة" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
            <Select dir="rtl" value={unit || "all"} onValueChange={(v) => setUnit(v === "all" ? "" : v)}>
              <SelectTrigger aria-label="تصفية العيادات" className="sm:w-44"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل العيادات</SelectItem>
                {units.filter(u => scheduled.includes(u) || unit === u.id || (view !== "week" && r.exceptions.some(e => e.clinic_id === u.id))).map(u =>
                  <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </Card>
        <TabsContent value="week" className="space-y-4">
          {!groups.length && <Card><EmptyState icon={<CalendarDays />} title={!units.length ? "اربط طبيبًا بعيادة من الإعدادات أولًا" : query || unit ? "لا توجد دوامات مطابقة" : "لم تُضف أي دوام أسبوعي بعد"} /></Card>}
          {groups.map(({u, entries}) => (
            <Card key={u.id} className="overflow-hidden">
              <CardHeader className="bg-primary-soft/70">
                <div><h2 className="flex items-center gap-2 font-bold text-primary"><Stethoscope className="size-5"/>{u.name}</h2>
                  {u.description && <p className="mt-1 text-sm text-muted-foreground">{u.description}</p>}
                </div>
                <Button variant="outline" size="sm" disabled={busy} onClick={() => setEditingClinic(u)}>
                  <Pencil /> تعديل دوامات العيادة
                </Button>
              </CardHeader>
              <div className="divide-y">
                {entries.map(doc => (
                  <section key={doc.id} className="grid gap-3 p-4 lg:grid-cols-[minmax(12rem,1fr)_3fr] lg:gap-6 lg:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 lg:block lg:space-y-3">
                      <div><h3 className="font-bold">{doc.name}</h3><p className="text-sm text-muted-foreground">{doc.specialty}</p></div>
                      <Button variant="secondary" size="sm" onClick={() => start(doc.id,u.id)}><Plus/> إضافة فترة</Button>
                    </div>
                    <div className="divide-y">
                      {r.slots.filter(s => s.clinic_id === u.id && s.doctor_id === doc.id)
                        .sort((a,b) => a.weekday! - b.weekday! || a.starts-b.starts).map(s => (
                        <div key={s.id} className="grid grid-cols-[1fr_auto] items-center gap-1 py-3 text-sm first:pt-0 last:pb-0 sm:grid-cols-[6rem_1fr_auto]">
                          <strong>{days[s.weekday!]}</strong>
                          <bdi dir="rtl" className="flex items-center gap-1.5 tabular-nums max-sm:row-start-2"><Clock3 className="hidden size-4 text-muted-foreground sm:block"/>{period(s)}</bdi>
                          <div className="max-sm:col-start-2 max-sm:row-span-2 max-sm:row-start-1">{actions(s)}</div>
                        </div>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            </Card>
          ))}
        </TabsContent>
        <TabsContent value="day" className="space-y-3">
          <div className="max-w-xs"><DateField value={date} onChange={setDate} min={todayAden()} /></div>
          <Duty date={date} unit={unit} query={query} />
        </TabsContent>
        <TabsContent value="exceptions">
          <Card className="divide-y">
            <CardHeader title="الاستثناءات القادمة" />
            {!exceptions.length && <EmptyState title={query || unit ? "لا توجد استثناءات مطابقة" : "لا توجد استثناءات قادمة"} />}
            {exceptions.sort((a,b) => a.day!.localeCompare(b.day!) || a.starts-b.starts).map(s => (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
                <div className="space-y-1">
                  <strong>{label(s)}</strong>
                  <p className="flex flex-wrap gap-2"><bdi>{s.day}</bdi> · {s.kind === "closed" ? "إغلاق" : s.kind === "absent" ? "غياب" : "دوام إضافي · " + period(s)}</p>
                  <p className="text-muted-foreground">{s.reason}</p>
                </div>
                {actions(s)}
              </div>
            ))}
          </Card>
        </TabsContent>
      </Tabs>
      {editingClinic && (
        <ClinicScheduleSheet clinic={editingClinic} roster={r} busy={busy}
          close={() => setEditingClinic(null)} save={save} />
      )}
      <Sheet open={open} onOpenChange={(v) => !busy && setOpen(v)}>
        <SheetContent busy={busy}>
          <SheetHeader>
            <SheetTitle>{editing ? (weekly ? "تعديل الدوام" : "تعديل الاستثناء") : weekly ? "إضافة دوام" : "إضافة استثناء"}</SheetTitle>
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
                <Field label={editing ? "اليوم" : "الأيام"} required>
                  <div className="flex flex-wrap gap-2">
                    {days.map((d, i) => (
                      <Button
                        type="button"
                        key={i}
                        size="sm"
                        aria-pressed={week.includes(i)}
                        variant={week.includes(i) ? "default" : "outline"}
                        onClick={() => setWeek((w) => editing ? [i] : (w.includes(i) ? w.filter((x) => x !== i) : [...w, i]))}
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
                          <TimeField name={"from" + i} label="من" defaultMinutes={editing?.starts ?? (i ? 16 : 8) * 60} />
                        </Field>
                        <Field label="إلى" htmlFor={"to" + i}>
                          <TimeField name={"to" + i} label="إلى" defaultMinutes={editing && editing.ends !== 1440 ? editing.ends : editing && editing.starts ? 0 : (i ? 20 : 14) * 60} />
                        </Field>
                        {weekly && times.length > 1 && (
                          <Button type="button" variant="ghost" onClick={() => setTimes(times.filter((t) => t !== i))}>
                            حذف الفترة
                          </Button>
                        )}
                      </div>
                    ))}
                  {weekly && !editing && !all && (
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
                  <Input id="reason" name="reason" defaultValue={editing?.reason} maxLength={250} />
                </Field>
              )}
            </SheetBody>
            <SheetFooter>
              <Button type="submit" disabled={kind !== "center" && !k} loading={busy}>
                {editing ? "حفظ التعديلات" : weekly ? "حفظ الدوام" : "حفظ الاستثناء"}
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
        danger={pending?.cancel}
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
