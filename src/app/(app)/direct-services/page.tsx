"use client";
import { useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Plus, X, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetBody, SheetFooter } from "@/components/ui/sheet";
import { Table, TableHeader, TableBody, TableRow, Td, Th } from "@/components/ui/table";
import { CancelWithReasonDialog } from "@/components/shared/cancel-dialog";
import { PageHeader, StatCard, ErrorState, LoadingRows } from "@/components/shared/states";
import { DateNav } from "@/components/shared/date-nav";
import { Money, Num } from "@/components/shared/money";
import { MoneyInput } from "@/components/shared/money-input";
import { useLookups } from "@/stores/lookups";
import { useIsAdmin } from "@/stores/session";
import { useDrawers } from "@/stores/drawers";
import { todayAden } from "@/lib/domain/dates";
import { available, normalize } from "@/lib/domain/center";
import { toLatinDigits } from "@/lib/format/money";
import { patientsService } from "@/lib/services/patients";
import { get, post, errorMessage } from "@/lib/api/client";
import { useApi } from "@/lib/use-api";
import type { PatientSummary } from "@/lib/types";
import type { Lookups } from "@/lib/data/repository";
import { summary, type Receipt } from "@/lib/direct";

export default function DirectServices() {
  const params = useSearchParams(),
    router = useRouter();
  const today = todayAden();
  const [date, setDate] = useState(today),
    [query, setQuery] = useState("");
  const [edit, setEdit] = useState<Receipt | "new" | null>(params.get("new") === "1" ? "new" : null);
  const [cancel, setCancel] = useState<Receipt | null>(null);
  const { data, error, loading, reload } = useApi(() => get<Receipt[]>("/direct-services", { date }), [date]);
  const look = useLookups((s) => s.data),
    admin = useIsAdmin(),
    bump = useDrawers((s) => s.bump);
  const rows = (data ?? []).filter((r) =>
    normalize([r.patient_name, ...r.lines.map((l) => l.name)].join(" ")).includes(normalize(query)),
  );
  const totals = summary(rows);
  function close() {
    setEdit(null);
    if (params.has("new")) router.replace("/direct-services");
  }
  return (
    <div className="space-y-5">
      <PageHeader
        title="الخدمات المباشرة"
        description="الخدمات المسجّلة دون زيارة أو دور في الطابور."
        actions={
          <Button
            onClick={() => {
              setDate(today);
              setEdit("new");
            }}
          >
            <Plus />
            تسجيل خدمة مباشرة
          </Button>
        }
      />
      <div className="flex flex-wrap gap-3">
        <DateNav value={date} max={today} onChange={setDate} />
        <Button variant="outline" onClick={() => setDate(today)}>
          اليوم
        </Button>
        <Input
          className="sm:max-w-sm"
          placeholder="ابحث باسم المريض أو الخدمة"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : loading ? (
        <LoadingRows rows={4} />
      ) : (
        <>
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="عدد العمليات" value={<Num value={totals.count} />} />
            <StatCard label="بعد الخصم" value={<Money value={totals.total} currency={look?.clinic.currency} />} />
            <StatCard label="المحصّل" tone="settled" value={<Money value={totals.paid} currency={look?.clinic.currency} />} />
            <StatCard label="الديون الجديدة" value={<Money value={totals.debt} currency={look?.clinic.currency} />} />
          </section>
          <Card>
            {!rows.length ? (
              <div className="p-10 text-center text-sm text-muted-foreground">
                {query ? "لا توجد نتائج مطابقة" : "لا توجد خدمات مباشرة في هذا اليوم."}
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    {[
                      "الوقت",
                      "المريض",
                      "الخدمات",
                      "العيادة / الطبيب",
                      "الصافي",
                      "المدفوع",
                      "المتبقي",
                      "الحالة",
                      ...(admin ? ["الإجراءات"] : []),
                    ].map((h) => (
                      <Th key={h}>{h}</Th>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow key={r.id} className={r.cancelled ? "opacity-60" : ""}>
                      <Td dir="ltr">
                        {new Date(r.created_at).toLocaleTimeString("en-GB", {
                          timeZone: "Asia/Aden",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </Td>
                      <Td>
                        {r.patient_id ? (
                          <Link className="text-primary" href={"/patients/" + r.patient_id}>
                            {r.patient_name}
                          </Link>
                        ) : (
                          r.patient_name
                        )}
                      </Td>
                      <Td>
                        {r.lines.map((l, i) => (
                          <div key={i}>
                            {l.name} · <Money value={l.price} plain />
                          </div>
                        ))}
                        {r.discount > 0 && (
                          <small>
                            خصم <Money value={r.discount} plain />
                          </small>
                        )}
                      </Td>
                      <Td>
                        {[
                          look?.center?.clinics.find((k) => k.id === r.clinic_id)?.name,
                          look?.doctors.find((d) => d.id === r.doctor_id)?.name,
                        ]
                          .filter(Boolean)
                          .join(" · ") || "—"}
                      </Td>
                      <Td>
                        <Money value={r.subtotal - r.discount} currency={r.currency} />
                      </Td>
                      <Td>
                        <Money value={r.paid} plain />
                        <p className="text-xs">{look?.paymentMethods.find((m) => m.id === r.method_id)?.name}</p>
                      </Td>
                      <Td>
                        <Money value={r.subtotal - r.discount - r.paid} plain />
                      </Td>
                      <Td>
                        <Badge>{r.cancelled ? "ملغاة" : r.subtotal - r.discount === r.paid ? "مدفوعة" : "عليها دين"}</Badge>
                        <p className="text-xs">{r.cancel_reason}</p>
                      </Td>
                      {admin && (
                        <Td>
                          {!r.cancelled && (
                            <>
                              <Button variant="ghost" size="sm" onClick={() => setEdit(r)}>
                                تعديل
                              </Button>
                              <Button variant="ghost" size="sm" className="text-debt" onClick={() => setCancel(r)}>
                                إلغاء
                              </Button>
                            </>
                          )}
                        </Td>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        </>
      )}
      {look && edit && <DirectSheet look={look} row={edit === "new" ? undefined : edit} close={close} />}
      <CancelWithReasonDialog
        open={!!cancel}
        onOpenChange={(v) => !v && setCancel(null)}
        title="إلغاء الخدمة المباشرة"
        description="ستُستبعد العملية من الإقفال ورصيد المريض مع الاحتفاظ بالسجل."
        confirmLabel="تأكيد الإلغاء"
        onConfirm={async (reason) => {
          if (!cancel) return;
          await post("/direct-services", { id: cancel.id, revision: cancel.revision, reason });
          setCancel(null);
          bump();
          toast.success("أُلغيت العملية");
        }}
      />
    </div>
  );
}

function DirectSheet({ look, row, close }: { look: Lookups; row?: Receipt; close: () => void }) {
  const center = look.center;
  const [patient, setPatient] = useState(row?.patient_id ?? null),
    [name, setName] = useState(row?.patient_name ?? "");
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
      setResults([...(r.byFileNumber ? [r.byFileNumber] : []), ...r.byPhone.filter((p) => p.id !== r.byFileNumber?.id)]);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSearching(false);
    }
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!name.trim()) return setError("أدخل اسم المريض");
    if (!lines.length || lines.some((l) => !l.price)) return setError("اختر خدمة وحدّد سعرها");
    if (net < 0 || paid > net) return setError("راجع المبلغ المدفوع والخصم");
    if (!patient && paid < net) return setError("اربط العملية بملف المريض لحفظ الدين");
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
          <SheetDescription>بدون زيارة أو رسوم دخول تلقائية. يلزم ملف عند وجود مبلغ متبقٍ.</SheetDescription>
        </SheetHeader>
        <form onSubmit={save} className="flex flex-1 min-h-0 flex-col">
          <SheetBody className="space-y-4">
            <Field label="اسم المريض" htmlFor="guest" required>
              <Input
                id="guest"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                readOnly={!!patient}
                maxLength={150}
                placeholder="اكتب الاسم أو اختر ملفًا أدناه"
              />
            </Field>
            {patient ? (
              <Button
                variant="outline"
                onClick={() => {
                  setPatient(null);
                  setResults(null);
                  setTerm("");
                }}
              >
                إلغاء ربط الملف
              </Button>
            ) : (
              <Field label="ربط ملف مريض (اختياري)" htmlFor="find">
                <div className="flex gap-2">
                  <Input
                    id="find"
                    placeholder="رقم الملف أو الجوال"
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
                      setPatient(p.id);
                      setName(p.name);
                    }}
                  >
                    {p.name} · {p.fileNumber}
                  </Button>
                ))}
                {results?.length === 0 && (
                  <p className="text-sm">
                    لم يُعثر على ملف.{" "}
                    <Link className="text-primary" href="/patients" target="_blank">
                      فتح صفحة المرضى
                    </Link>
                  </p>
                )}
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
