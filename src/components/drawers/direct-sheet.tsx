"use client";
import { PatientSection, usePatientSelection } from "./patient-section";
import { ServiceSection, PaymentSection, newKey, type Line } from "./billing-sections";
import { useState } from "react";
import { Plus } from "lucide-react";
import { formKeyHandler } from "@/lib/form-keys";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetBody, SheetFooter } from "@/components/ui/sheet";
import { Money } from "@/components/shared/money";
import { useLookups } from "@/stores/lookups";
import { useDrawers } from "@/stores/drawers";
import { available } from "@/lib/domain/center";
import { patientsService } from "@/lib/services/patients";
import { post, errorMessage } from "@/lib/api/client";
import type { Receipt } from "@/lib/direct";
import type { Lookups } from "@/lib/data/repository";

export function DirectSheet({
  look,
  row,
  close,
  initial,
}: {
  initial?: { id: string; name: string };
  look: Lookups;
  row?: Receipt;
  close: () => void;
}) {
  const center = look.center;
  const selection = usePatientSelection(row?.patient_id ?? initial?.id);
  const currency = row?.currency ?? look.clinic.currency;
  const [clinic, setClinic] = useState(row?.clinic_id ?? ""),
    [doctor, setDoctor] = useState(row?.doctor_id ?? "");
  const [lines, setLines] = useState<Line[]>(() => row?.lines.map(l => ({
    key: newKey(), serviceId: l.id, name: l.name, price: String(l.price),
  })) ?? []);
  const [discount, setDiscount] = useState(String(row?.discount ?? "")),
    [payment, setPayment] = useState<string | null>(row ? String(row.paid) : null);
  const [method, setMethod] = useState(row?.method_id ?? look.paymentMethods.find((m) => m.active)?.id ?? "");
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const net = lines.reduce((sum, l) => sum + Number(l.price), 0) - Number(discount);
  const paid = payment === null ? Math.max(net, 0) : Number(payment);
  const doctors = look.doctors.filter(
    (d) => d.active && (!clinic || center?.links.some((l) => l.clinic_id === clinic && l.doctor_id === d.id)),
  );
  const services = look.services.filter((s) => s.active && (!clinic || available(center, clinic, s.id)));
  async function save() {
    if (busy || selection.loadingPatient) return;
    setError("");
    const selected = selection.validate();
    if (!selected) return;
    if (!lines.length || lines.some((l) => !l.price)) return setError("اختر خدمة وحدّد سعرها");
    if (net < 0 || paid > net) return setError("راجع المبلغ المدفوع والخصم");

    if (paid && !method) return setError("اختر طريقة الدفع");
    let created = false;
    setBusy(true);
    try {
      const patient = selected.patient ?? await patientsService.create(selected.newPatient);
      if (selected.newPatient) {
        // Keep the new file selected if the receipt request needs to be retried.
        created = true;
        selection.select(patient);
        useDrawers.getState().bump();
      }
      await post("/direct-services", {
        id: row?.id,
        revision: row?.revision,
        patient: patient.id,
        name: patient.name.trim(),
        clinic: clinic || null,
        doctor: doctor || null,
        method: paid ? method : null,
        lines: lines.map((l) => ({ id: l.serviceId, price: Number(l.price) })),
        paid,
        discount: Number(discount),
      });
      useDrawers.getState().bump();
      toast.success(row ? "تم تعديل العملية" : "سُجلت الخدمة المباشرة");
      close();
    } catch (err) {
      setError((created ? "تم إنشاء ملف المريض. تعذّر حفظ الخدمة. " : "") + errorMessage(err));
      setBusy(false);
    }
  }
  return (
    <Sheet open onOpenChange={(v) => !v && !busy && close()}>
      <SheetContent busy={busy}>
        <SheetHeader>
          <SheetTitle>{row ? "تعديل الخدمة المباشرة" : "تسجيل خدمة مباشرة"}</SheetTitle>
          <SheetDescription>بدون زيارة أو رسوم دخول تلقائية. تُسجّل العملية في ملف المريض.</SheetDescription>
        </SheetHeader>
        <form noValidate onKeyDown={formKeyHandler(save)}
          onSubmit={e => { e.preventDefault(); void save(); }} className="flex flex-1 min-h-0 flex-col">
          <SheetBody className="space-y-5">
            {row && !row.patient_id && !selection.patient && <p>الاسم المسجل سابقًا · {row.patient_name}</p>}
            <PatientSection selection={selection} currency={currency} direct onChange={() => {
              setError("");
              if (selection.patient || selection.quickNew) {
                setLines([]);
                setDiscount("");
                setPayment(null);
                setMethod(look.paymentMethods.find((m) => m.active)?.id ?? "");
              }
            }} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="2. العيادة (اختياري)" htmlFor="dc">
                <Select
                  value={clinic || "none"}
                  onValueChange={(v) => {
                    const k = v === "none" ? "" : v;
                    if (k && lines.some((l) => !available(center, k, l.serviceId)))
                      return toast.error("أزل الخدمات غير المتاحة لهذه العيادة أولًا");
                    setClinic(k);
                    if (k && !center?.links.some((l) => l.clinic_id === k && l.doctor_id === doctor)) setDoctor("");
                  }}
                >
                  <SelectTrigger id="dc">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">بدون عيادة</SelectItem>
                    {center?.clinics
                      .filter((k) => k.is_active)
                      .map((k) => (
                        <SelectItem key={k.id} value={k.id}>
                          {k.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="3. الطبيب (اختياري)" htmlFor="dd">
                <Select value={doctor || "none"} onValueChange={(v) => setDoctor(v === "none" ? "" : v)}>
                  <SelectTrigger id="dd">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">بدون طبيب</SelectItem>
                    {doctors.map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>
            <ServiceSection activeServices={services} lines={lines} setLines={setLines} currency={currency} required />
            <PaymentSection kind="direct" currency={currency} activeMethods={look.paymentMethods.filter(m => m.active)}
              total={net} payAmount={payment ?? String(paid)} setPayAmount={setPayment}
              payMethod={method} setPayMethod={setMethod} discount={discount} setDiscount={setDiscount} />
          </SheetBody>
          {error && (
            <p role="alert" className="px-5 py-2 text-debt text-sm">
              {error}
            </p>
          )}
          <SheetFooter>
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs text-muted-foreground">الصافي بعد الخصم</p>
                <p className="text-lg font-bold"><Money value={net} currency={currency} /></p>
              </div>
              <Button type="submit" size="lg" loading={busy} disabled={selection.loadingPatient}>حفظ الخدمة</Button>
            </div>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

export function DirectAction({ initial }: { initial?: { id: string; name: string } }) {
  const look = useLookups((s) => s.data);
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button disabled={!look} variant="outline" className="justify-start" onClick={() => setOpen(true)}>
        <Plus />
        خدمة مباشرة
      </Button>
      {open && look && <DirectSheet look={look} initial={initial} close={() => setOpen(false)} />}
    </>
  );
}
