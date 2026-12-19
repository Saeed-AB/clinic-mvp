"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetBody, SheetFooter } from "@/components/ui/sheet";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { TimeField } from "@/components/shared/time-field";
import { ConfirmDialog } from "@/components/shared/cancel-dialog";
import { days, doctorsFor, conflictsWithSchedule, type Roster, type Unit } from "@/lib/domain/center";
import { UnsavedGuard } from "./unsaved-guard";

type Period = {
  key: string;
  id?: string;
  doctor_id: string;
  weekday: number;
  starts: number;
  ends: number;
};

export function ClinicScheduleSheet({ clinic, roster, busy, close, save }: {
  clinic: Unit;
  roster: Roster;
  busy: boolean;
  close: () => void;
  save: (payload: unknown) => Promise<void>;
}) {
  const doctors = doctorsFor(roster, clinic.id);
  const [original] = useState<Period[]>(() => doctors.flatMap(doc =>
    roster.slots.filter(s => s.clinic_id === clinic.id && s.doctor_id === doc.id)
      .sort((a,b) => a.weekday! - b.weekday! || a.starts - b.starts)
      .map(s => ({ key: s.id, id: s.id, doctor_id: doc.id, weekday: s.weekday!, starts: s.starts, ends: s.ends })),
  ));
  const [rows, setRows] = useState(original);
  const [guard, setGuard] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const changes = rows.filter((s, i) => {
    const old = original[i];
    return !old || old.doctor_id !== s.doctor_id || old.weekday !== s.weekday ||
      old.starts !== s.starts || old.ends !== s.ends;
  });

  function patch(key: string, fields: Partial<Period>) {
    setRows(prev => prev.map(s => s.key === key ? { ...s, ...fields } : s));
  }
  function requestClose() {
    if (!busy) changes.length ? setGuard(true) : close();
  }
  function persist() {
    return save({
      action: "clinic-week",
      clinic_id: clinic.id,
      values: changes.map(({ id, doctor_id, weekday, starts, ends }) => ({ id, doctor_id, weekday, starts, ends })),
    });
  }
  function submit() {
    if (busy || !changes.length) return;
    if (changes.some(s => s.starts === s.ends)) return toast.error("حدّد وقتين مختلفين لكل فترة");
    const changedIds = new Set(changes.map(s => s.id));
    if (conflictsWithSchedule(roster.slots.filter(s => !changedIds.has(s.id)), changes)) setConfirm(true);
    else void persist();
  }

  return (
    <Sheet open onOpenChange={v => !v && requestClose()}>
      <SheetContent busy={busy} className="sm:max-w-3xl">
        <SheetHeader>
          <SheetTitle>تعديل دوامات العيادة · {clinic.name}</SheetTitle>
          <SheetDescription>كل الفترات الأسبوعية بتوقيت عدن. تُحفظ التعديلات معًا ولا تتغيّر الاستثناءات.</SheetDescription>
        </SheetHeader>
        <SheetBody className="space-y-3">
          {rows.map((row, i) => {
            const full = row.starts === 0 && row.ends === 1440;
            return (
              <fieldset key={row.key} disabled={busy} className="min-w-0 space-y-3 rounded-xl border p-3">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-sm">{row.id ? "الفترة" : "فترة جديدة"} {i + 1}</strong>
                  <label className="ms-auto flex items-center gap-2 text-sm">
                    دوام ٢٤ ساعة
                    <Switch checked={full} onCheckedChange={v => patch(row.key,
                      v ? { starts: 0, ends: 1440 } : { starts: 480, ends: 840 })} />
                  </label>
                  {!row.id && <Button size="sm" variant="ghost" aria-label="حذف الفترة الجديدة"
                    onClick={() => setRows(prev => prev.filter(s => s.key !== row.key))}><X /></Button>}
                </div>
                <div className="grid grid-cols-2 gap-3 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
                  <Field label="الطبيب">
                    <Select dir="rtl" value={row.doctor_id} onValueChange={doctor_id => patch(row.key, { doctor_id })}>
                      <SelectTrigger aria-label="الطبيب" className="min-w-0 [&>span]:truncate"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {doctors.map(d => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field label="اليوم">
                    <Select dir="rtl" value={String(row.weekday)} onValueChange={v => patch(row.key, { weekday: Number(v) })}>
                      <SelectTrigger aria-label="اليوم"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {days.map((day, j) => <SelectItem key={day} value={String(j)}>{day}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </Field>
                  {!full && <>
                    <Field label="من" htmlFor={"from-" + row.key}>
                      <TimeField name={"from-" + row.key} label="من" defaultMinutes={row.starts}
                        onValueChange={starts => patch(row.key, { starts })} />
                    </Field>
                    <Field label="إلى" htmlFor={"to-" + row.key}>
                      <TimeField name={"to-" + row.key} label="إلى" defaultMinutes={row.ends % 1440}
                        onValueChange={ends => patch(row.key, { ends })} />
                    </Field>
                  </>}
                </div>
                {!full && row.ends === row.starts && <p className="text-xs text-debt">حدّد وقتين مختلفين</p>}
                {!full && (row.ends < row.starts || row.ends === 1440) &&
                  <p className="text-xs text-muted-foreground">تنتهي الفترة في اليوم التالي</p>}
              </fieldset>
            );
          })}
          <Button variant="outline" disabled={busy} className="w-full" onClick={() => setRows(prev => [...prev, {
            key: crypto.randomUUID(), doctor_id: prev.at(-1)?.doctor_id ?? doctors[0].id,
            weekday: ((prev.at(-1)?.weekday ?? -1) + 1) % 7, starts: 480, ends: 840,
          }])}><Plus /> إضافة فترة</Button>
        </SheetBody>
        <SheetFooter className="flex gap-2">
          <Button loading={busy} disabled={!changes.length} onClick={submit}>حفظ التعديلات</Button>
          <Button variant="outline" disabled={busy} onClick={requestClose}>إلغاء</Button>
        </SheetFooter>
        <UnsavedGuard open={guard} onOpenChange={setGuard} onDiscard={close} />
        <ConfirmDialog open={confirm} onOpenChange={setConfirm} title="تداخل في دوام الطبيب"
          description="تتداخل إحدى الفترات مع فترة أخرى للطبيب. هل تريد المتابعة؟"
          confirmLabel="الحفظ رغم التداخل" onConfirm={persist} />
      </SheetContent>
    </Sheet>
  );
}
