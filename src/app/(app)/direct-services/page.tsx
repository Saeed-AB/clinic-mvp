"use client";
import { usePaged } from "@/components/shared/pagination";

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

import { DirectSheet } from "@/components/drawers/direct-sheet";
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
  const pages = usePaged(rows, date + query);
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
              <>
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
                    {pages.slice.map((r) => (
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
                {pages.pager}
              </>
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
