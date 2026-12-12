"use client";
import { useState, type FormEvent } from "react";
import { Plus, X, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetBody, SheetFooter } from "@/components/ui/sheet";
import { Money, Num } from "@/components/shared/money";
import { MoneyInput } from "@/components/shared/money-input";
import { useLookups } from "@/stores/lookups";
import { useDrawers } from "@/stores/drawers";
import { available, normalize } from "@/lib/domain/center";
import { toLatinDigits } from "@/lib/format/money";
import { patientsService } from "@/lib/services/patients";
import { get, post, errorMessage } from "@/lib/api/client";
import type { PatientSummary } from "@/lib/types";
import type { Lookups } from "@/lib/data/repository";
import { summary, type Receipt } from "@/lib/direct";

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
  const [patient, setPatient] = useState(row?.patient_id ?? initial?.id ?? null),
    [name, setName] = useState(row?.patient_name ?? initial?.name ?? "");
  const [term, setTerm] = useState(""),
    [results, setResults] = useState<PatientSummary[] | null>(null);
  const [clinic, setClinic] = useState(row?.clinic_id ?? ""),
    [doctor, setDoctor] = useState(row?.doctor_id ?? "");
  const [lines, setLines] = useState(() => row?.lines.map((l) => ({ ...l, price: String(l.price) })) ?? []);
  const [discount, setDiscount] = useState(String(row?.discount ?? "")),
    [payment, setPayment] = useState<string | null>(row ? String(row.paid) : null);
  const [method, setMethod] = useState(row?.method_id ?? look.paymentMethods.find((m) => m.active)?.id ?? "");
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [searching, setSearching] = useState(false);
  const net = lines.reduce((sum, l) => sum + Number(l.price), 0) - Number(discount);
  const paid = payment === null ? Math.max(net, 0) : Number(payment);
  const doctors = look.doctors.filter(
    (d) => d.active && (!clinic || center?.links.some((l) => l.clinic_id === clinic && l.doctor_id === d.id)),
  );
  const services = look.services.filter((s) => s.active && (!clinic || available(center, clinic, s.id)));
  async function search() {
    if (!term.trim() || searching) return;
    setSearching(true);
    try {
      const r = await patientsService.search(toLatinDigits(term.trim()));
      setResults([
        ...(r.byFileNumber ? [r.byFileNumber] : []),
        ...r.byPhone.filter((p) => p.id !== r.byFileNumber?.id),
        ...r.byName,
      ]);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSearching(false);
    }
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!patient) return setError("اختر ملف المريض أولًا");
    if (!lines.length || lines.some((l) => !l.price)) return setError("اختر خدمة وحدّد سعرها");
    if (net < 0 || paid > net) return setError("راجع المبلغ المدفوع والخصم");

    if (paid && !method) return setError("اختر طريقة الدفع");
    setBusy(true);
    try {
      await post("/direct-services", {
        id: row?.id,
        revision: row?.revision,
        patient,
        name: name.trim(),
        clinic: clinic || null,
        doctor: doctor || null,
        method: paid ? method : null,
        lines: lines.map((l) => ({ id: l.id, price: Number(l.price) })),
        paid,
        discount: Number(discount),
      });
      useDrawers.getState().bump();
      toast.success(row ? "تم تعديل العملية" : "سُجلت الخدمة المباشرة");
      close();
    } catch (err) {
      setError(errorMessage(err));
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
        <form onSubmit={save} className="flex flex-1 min-h-0 flex-col">
          <SheetBody className="space-y-4">
            {patient ? (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-muted p-3">
                <strong>{name}</strong>
                <Button
                  variant="outline"
                  onClick={() => {
                    setPatient(null);
                    setResults(null);
                    setTerm("");
                    setName("");
                  }}
                >
                  تغيير المريض
                </Button>
              </div>
            ) : (
              <Field label="ملف المريض" required htmlFor="find">
                {row && !row.patient_id && <p>الاسم المسجل سابقًا · {row.patient_name}</p>}
                <div className="flex gap-2">
                  <Input
                    id="find"
                    placeholder="الاسم أو رقم الملف أو الجوال"
                    value={term}
                    onChange={(e) => {
                      setTerm(e.target.value);
                      setResults(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void search();
                      }
                    }}
                  />
                  <Button loading={searching} variant="outline" onClick={search}>
                    <Search />
                    بحث
                  </Button>
                </div>
                {results?.map((p) => (
                  <Button
                    variant="ghost"
                    key={p.id}
                    className="w-full justify-start"
                    onClick={() => {
                      setError("");
                      setPatient(p.id);
                      setName(p.name);
                    }}
                  >
                    {p.name} · {p.fileNumber}
                  </Button>
                ))}
                {results?.length === 0 && <p className="text-sm">لم يُعثر على ملف.</p>}
                <QuickPatient
                  onCreated={(p) => {
                    setName(p.name);
                    setPatient(p.id);
                    setError("");
                    useDrawers.getState().bump();
                  }}
                />
              </Field>
            )}
            <div className="grid grid-cols-2 gap-3">
              <Field label="العيادة (اختياري)" htmlFor="dc">
                <Select
                  value={clinic || "none"}
                  onValueChange={(v) => {
                    const k = v === "none" ? "" : v;
                    if (k && lines.some((l) => !available(center, k, l.id)))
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
              <Field label="الطبيب (اختياري)" htmlFor="dd">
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
            <Field
              label="الخدمات"
              required
              htmlFor="ds"
              hint={services.length ? undefined : "لا توجد خدمات متاحة، راجع الإعدادات"}
            >
              <Select
                value=""
                onValueChange={(id) => {
                  const s = services.find((s) => s.id === id);
                  if (s) setLines([...lines, { id, name: s.name, price: String(s.defaultPrice) }]);
                }}
              >
                <SelectTrigger id="ds">
                  <SelectValue placeholder="إضافة خدمة" />
                </SelectTrigger>
                <SelectContent>
                  {services.map((s) => (
                    <SelectItem value={s.id} key={s.id}>
                      {s.name} · {s.defaultPrice}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            {lines.map((l, i) => (
              <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-center gap-2 text-sm">
                <span>{l.name}</span>
                <MoneyInput
                  aria-label={"سعر " + l.name}
                  value={l.price}
                  onChange={(e) => setLines(lines.map((x, j) => (i === j ? { ...x, price: e.target.value } : x)))}
                />
                <Button variant="ghost" aria-label="حذف الخدمة" onClick={() => setLines(lines.filter((_, j) => i !== j))}>
                  <X />
                </Button>
              </div>
            ))}
            <Field label="الخصم" htmlFor="discount">
              <MoneyInput id="discount" value={discount} placeholder="0" onChange={(e) => setDiscount(e.target.value)} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="المدفوع" htmlFor="paid">
                <MoneyInput id="paid" value={payment ?? String(paid)} onChange={(e) => setPayment(e.target.value)} />
              </Field>
              {!!paid && (
                <Field label="طريقة الدفع" htmlFor="pm">
                  <Select value={method} onValueChange={setMethod}>
                    <SelectTrigger id="pm">
                      <SelectValue placeholder="اختر الطريقة" />
                    </SelectTrigger>
                    <SelectContent>
                      {look.paymentMethods
                        .filter((m) => m.active)
                        .map((m) => (
                          <SelectItem key={m.id} value={m.id}>
                            {m.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </Field>
              )}
            </div>
            <div className="flex justify-between bg-muted rounded-xl p-3 text-sm">
              <span>
                الصافي <Money value={net} currency={row?.currency ?? look.clinic.currency} />
              </span>
              <span>
                المتبقي <Money value={net - paid} plain />
              </span>
            </div>
          </SheetBody>
          {error && (
            <p role="alert" className="px-5 py-2 text-debt text-sm">
              {error}
            </p>
          )}
          <SheetFooter>
            <Button type="submit" loading={busy}>
              حفظ الخدمة
            </Button>
            <Button variant="outline" disabled={busy} onClick={close}>
              إلغاء
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

function QuickPatient({ onCreated }: { onCreated: (p: PatientSummary) => void }) {
  const [adding, setAdding] = useState(false),
    [name, setName] = useState(""),
    [gender, setGender] = useState(""),
    [phone, setPhone] = useState(""),
    [busy, setBusy] = useState(false);
  if (!adding)
    return (
      <Button variant="link" onClick={() => setAdding(true)}>
        <Plus />
        ملف مريض جديد
      </Button>
    );
  return (
    <div className="space-y-2 border rounded-xl p-3 mt-2">
      <Input aria-label="اسم المريض" placeholder="اسم المريض" value={name} onChange={(e) => setName(e.target.value)} />
      <Select value={gender} onValueChange={setGender}>
        <SelectTrigger aria-label="الجنس">
          <SelectValue placeholder="الجنس" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="male">ذكر</SelectItem>
          <SelectItem value="female">أنثى</SelectItem>
        </SelectContent>
      </Select>
      <Input placeholder="الجوال (اختياري)" value={phone} onChange={(e) => setPhone(toLatinDigits(e.target.value))} />
      <Button
        loading={busy}
        disabled={!name.trim() || !gender}
        onClick={async () => {
          setBusy(true);
          try {
            const p = await patientsService.create({ name, gender: gender as "male" | "female", phone: phone || null });
            onCreated(p);
          } catch (e) {
            toast.error(errorMessage(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        إنشاء الملف وربطه
      </Button>{" "}
      <Button variant="ghost" onClick={() => setAdding(false)}>
        إلغاء
      </Button>
    </div>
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
