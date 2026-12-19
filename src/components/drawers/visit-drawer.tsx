"use client";

import { useRef } from "react";
import { ConfirmDialog } from "@/components/shared/cancel-dialog";

import { PatientSection, usePatientSelection } from "./patient-section";
import { ServiceSection, PaymentSection, newKey, type Line } from "./billing-sections";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { DateField } from "@/components/shared/date-field";
import { Money } from "@/components/shared/money";
import { errorMessage } from "@/lib/api/client";
import { formKeyHandler } from "@/lib/form-keys";
import { formatWeekday, todayAden } from "@/lib/format/date";
import { visitsService } from "@/lib/services/visits";
import { useDrawers } from "@/stores/drawers";
import { available, intervals } from "@/lib/domain/center";
import { useLookups } from "@/stores/lookups";
import { UnsavedGuard } from "./unsaved-guard";

export function VisitDrawer() {
  const router = useRouter();
  const { open, payload, close, bump } = useDrawers();
  const isOpen = open === "visit";
  const lookups = useLookups((s) => s.data);
  const loadLookups = useLookups((s) => s.load);

  const selection = usePatientSelection(isOpen ? payload.patientId ?? "" : undefined);
  const { patient, quickNew, loadingPatient } = selection;
  const [date, setDate] = useState(todayAden());
  const [doctorId, setDoctorId] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("");
  const [payReceipt, setPayReceipt] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const requestId = useRef("");
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [guard, setGuard] = useState(false);

  const today = todayAden();
  const isToday = date === today;
  const currency = lookups?.clinic.currency ?? "YER";
  const [pendingClinic, setPendingClinic] = useState("");
  const [clinicId, setClinic] = useState("");
  const center = lookups?.center;
  const units = center?.clinics.filter((k) => k.is_active) ?? [];
  const unit = units.find((k) => k.id === clinicId);
  const onDuty = (id: string) => !!(date && center && unit && intervals(center, unit, id, date).length);
  const activeDoctors =
    lookups?.doctors
      .filter((d) => d.active && (!center || center.links.some((l) => l.clinic_id === clinicId && l.doctor_id === d.id)))
      .sort((a, b) => Number(onDuty(b.id)) - Number(onDuty(a.id))) ?? [];
  const required = !center || (activeDoctors.length > 0 && unit?.doctor_required === true);
  const activeServices =
    lookups?.services.filter((s) => s.active && (!center || (unit && available(center, clinicId, s.id)))) ?? [];
  function selectClinic(id: string, l: NonNullable<typeof lookups>) {
    const c = l.center;
    setClinic(id);
    const docs = l.doctors.filter(
      (d) => d.active && (!c || c.links.some((link) => link.clinic_id === id && link.doctor_id === d.id)),
    );
    const k = c?.clinics.find((k) => k.id === id);
    setDoctorId(docs.length === 1 && (!c || k?.doctor_required) ? docs[0].id : "");
    const entry = l.services.find(
      (s) => s.active && (c ? s.id === k?.entry_fee_service_id && available(c, id, s.id) : s.isEntryFee),
    );
    setLines(entry ? [{ key: newKey(), serviceId: entry.id, name: entry.name, price: String(entry.defaultPrice) }] : []);
  }
  const activeMethods = lookups?.paymentMethods.filter((m) => m.active) ?? [];

  // تهيئة عند الفتح
  useEffect(() => {
    if (!isOpen) return;
    requestId.current = "";
    setDate(todayAden());
    setPayAmount("");
    setPayReceipt("");
    setErrors({});
    setServerError(null);
    setDirty(false);
    loadLookups(true).then((l) => {
      if (!l) return;
      const units = l.center?.clinics.filter((k) => k.is_active) ?? [];
      selectClinic(units.length === 1 ? units[0].id : "", l);
      setPayMethod(l.paymentMethods.find((m) => m.active)?.id ?? "");
    });
  }, [isOpen, payload.patientId, loadLookups]);

  const total = useMemo(() => lines.reduce((s, l) => s + (Number(l.price) || 0), 0), [lines]);

  function validate() {
    const e: Record<string, string> = {};
    if (center && !unit) e.clinic = "اختر العيادة";
    if (required && !doctorId) e.doctorId = "اختر الطبيب";
    if (date < today) e.date = "لا يمكن اختيار تاريخ سابق";
    const amount = Number(payAmount || 0);
    if (isToday && amount > 0 && !payMethod) e.payMethod = "اختر طريقة الدفع";
    setErrors(e);
    return Object.values(e).filter(Boolean).length === 0;
  }

  async function save() {
    setServerError(null);
    if (saving || loadingPatient) return;
    const selected = selection.validate();
    if (!validate() || !selected) return;
    setSaving(true);
    try {
      const amount = Number(payAmount || 0);
      const key = requestId.current ||= crypto.randomUUID();
      const v = await visitsService.create({
        requestId: key,
        patientId: selected.patient?.id ?? null,
        newPatient: selected.newPatient,
        date,
        clinicId: clinicId || undefined,
        doctorId,
        services: lines.map((l) => ({ serviceId: l.serviceId, price: Number(l.price) || 0 })),
        payment: isToday && amount > 0 ? { requestId: key, amount, methodId: payMethod, receiptNo: payReceipt || null } : null,
      });
      bump();
      setDirty(false);
      close();
      toast.success(v.visit.status === "open" ? `تم تسجيل حضور ${v.patient.name}` : `تمت جدولة زيارة ${v.patient.name}`, {
        description: quickNew ? `رقم الملف الجديد: ${v.patient.fileNumber}` : undefined,
        action: { label: "فتح تفاصيل الزيارة", onClick: () => router.push(`/visits/${v.visit.id}`) },
        duration: 8000,
      });
    } catch (e) {
      setServerError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  function requestClose(v: boolean) {
    if (v) return;
    if (saving) return;
    if (dirty) setGuard(true);
    else close();
  }

  return (
    <>
      <ConfirmDialog
        open={!!pendingClinic}
        onOpenChange={(v) => !v && setPendingClinic("")}
        title="تغيير العيادة؟"
        description="سيتم استبدال الخدمات الحالية بخدمات العيادة الجديدة."
        confirmLabel="تغيير العيادة"
        onConfirm={() => {
          if (lookups) selectClinic(pendingClinic, lookups);
        }}
      />
      <Sheet open={isOpen} onOpenChange={requestClose}>
        <SheetContent busy={saving}>
          <SheetHeader>
            <SheetTitle>زيارة جديدة</SheetTitle>
            <SheetDescription>تسجيل حضور مريض أو جدولة زيارة</SheetDescription>
          </SheetHeader>
          <SheetBody>
            <form
              noValidate
              onKeyDown={formKeyHandler(save)}
              onSubmit={(e) => e.preventDefault()}
              onChange={() => setDirty(true)}
              className="space-y-5"
            >
              {serverError ? (
                <p role="alert" className="rounded-lg bg-debt-soft px-3 py-2.5 text-sm text-debt">
                  {serverError}
                </p>
              ) : null}

              <PatientSection selection={selection} currency={currency} locked={!!payload.patientId}
                onChange={() => {
                  setDirty(true);
                  setServerError(null);
                  setErrors({});
                  setPayAmount("");
                  setPayReceipt("");
                  setPayMethod(activeMethods[0]?.id ?? "");
                }} />

              {/* 2. التاريخ + 3. الطبيب */}
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="2. التاريخ"
                  htmlFor="v-date"
                  error={errors.date}
                  hint={isToday ? "اليوم — تُسجل كزيارة مفتوحة" : `${formatWeekday(date)} — تُسجل كزيارة مجدولة`}
                >
                  <DateField value={date} onChange={setDate} min={today} className="w-full" />
                </Field>
                {center && units.length === 0 && <p role="alert">يجب أن يضيف مدير المركز عيادة فعالة من الإعدادات أولاً.</p>}
                {units.length > 1 && (
                  <Field label="العيادة" required error={errors.clinic}>
                    <Select
                      value={clinicId}
                      onValueChange={(v) => {
                        if (lines.length && clinicId) setPendingClinic(v);
                        else if (lookups) selectClinic(v, lookups);
                      }}
                    >
                      <SelectTrigger aria-label="العيادة">
                        <SelectValue placeholder="اختر العيادة" />
                      </SelectTrigger>
                      <SelectContent>
                        {units.map((k) => (
                          <SelectItem key={k.id} value={k.id}>
                            {k.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                )}
                {(!center || activeDoctors.length > 0) && (
                  <Field label="الطبيب" htmlFor="v-doctor" required={required} error={errors.doctorId}>
                    <Select value={doctorId || "none"} onValueChange={(v) => setDoctorId(v === "none" ? "" : v)}>
                      <SelectTrigger id="v-doctor" aria-invalid={!!errors.doctorId}>
                        <SelectValue placeholder="اختر الطبيب" />
                      </SelectTrigger>
                      <SelectContent>
                        {!required && <SelectItem value="none">بدون طبيب</SelectItem>}
                        {activeDoctors.map((d) => (
                          <SelectItem key={d.id} value={d.id}>
                            {d.name} — {d.specialty} {onDuty(d.id) ? " · مداوم" : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                )}
                {doctorId && center && !onDuty(doctorId) && (
                  <p className="text-sm text-amber-700">لا يوجد دوام مسجّل للطبيب في هذا اليوم. يمكنك المتابعة.</p>
                )}
              </div>

              <ServiceSection activeServices={activeServices} lines={lines} setLines={setLines}
                currency={currency} onChange={() => setDirty(true)} />
              <PaymentSection kind="visit" currency={currency} activeMethods={activeMethods} total={total}
                isToday={isToday} payAmount={payAmount} setPayAmount={setPayAmount}
                payMethod={payMethod} setPayMethod={setPayMethod} methodError={errors.payMethod}
                payReceipt={payReceipt} setPayReceipt={setPayReceipt} />

              {!patient && !quickNew ? null : (
                <p className="text-xs text-muted-foreground">
                  <kbd className="rounded border px-1">Ctrl</kbd>+<kbd className="rounded border px-1">Enter</kbd> للحفظ
                </p>
              )}
            </form>
          </SheetBody>
          <SheetFooter>
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs text-muted-foreground">إجمالي الخدمات</p>
                <p className="text-lg font-bold">
                  <Money value={total} currency={currency} />
                </p>
              </div>
              <Button size="lg" loading={saving} disabled={loadingPatient} onClick={save}>
                {isToday ? "تسجيل الحضور" : "جدولة الزيارة"}
              </Button>
            </div>
          </SheetFooter>
        </SheetContent>
      </Sheet>
      <UnsavedGuard open={guard} onOpenChange={setGuard} onDiscard={close} />
    </>
  );
}
