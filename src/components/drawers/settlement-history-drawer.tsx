"use client";

import { Pencil, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableHeader, TableRow, Td, Th } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { BalanceBadge, CancelledBadge, indicatorText } from "@/components/shared/badges";
import { CancelWithReasonDialog } from "@/components/shared/cancel-dialog";
import { Money } from "@/components/shared/money";
import { MoneyInput } from "@/components/shared/money-input";
import { EmptyState, ErrorState, LoadingRows } from "@/components/shared/states";
import { errorMessage } from "@/lib/api/client";
import { formatDateTime } from "@/lib/format/date";
import { CURRENCY_LABEL, toLatinDigits } from "@/lib/format/money";
import { patientsService } from "@/lib/services/patients";
import { visitsService } from "@/lib/services/visits";
import type { Currency, PatientSummary, PaymentView } from "@/lib/types";
import { cn } from "@/lib/utils";
import { can } from "@/lib/domain/permissions";
import { adenDate, todayAden } from "@/lib/domain/dates";
import { useSession } from "@/stores/session";
import { useDrawers } from "@/stores/drawers";
import { useLookups } from "@/stores/lookups";

export function SettlementHistoryDrawer() {
  const { open, payload, close, bump } = useDrawers();
  const role = useSession(s => s.user?.role);
  const isOpen = open === "settlementHistory";
  const lookups = useLookups((s) => s.data);
  const currency = lookups?.clinic.currency ?? "YER";

  const [patient, setPatient] = useState<PatientSummary | null>(null);
  const [rows, setRows] = useState<PaymentView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<PaymentView | null>(null);
  const [cancelling, setCancelling] = useState<PaymentView | null>(null);

  function reload() {
    if (!payload.patientId) return;
    setRows(null);
    setError(null);
    patientsService
      .settlements(payload.patientId)
      .then(setRows)
      .catch((e) => setError(errorMessage(e)));
  }

  useEffect(() => {
    if (!isOpen || !payload.patientId) return;
    setPatient(null);
    patientsService.get(payload.patientId).then(setPatient).catch(() => {});
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, payload.patientId]);

  return (
    <>
      <Sheet open={isOpen} onOpenChange={(v) => !v && close()}>
        <SheetContent className="sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>الدفعات السابقة</SheetTitle>
            <SheetDescription>سجل دفعات السداد العام لهذا المريض</SheetDescription>
          </SheetHeader>
          <SheetBody>
            {patient ? (
              <div className="mb-4 flex items-center justify-between rounded-lg border border-border bg-muted/40 p-3">
                <div>
                  <p className="font-medium">{patient.name}</p>
                  <p className="text-xs text-muted-foreground">
                    ملف <span className="num">{patient.fileNumber}</span>
                  </p>
                </div>
                <span className="flex items-center gap-2">
                  <Money value={Math.abs(patient.balance)} currency={currency} className={cn("text-lg font-bold", indicatorText[patient.indicator])} />
                  <BalanceBadge indicator={patient.indicator} />
                </span>
              </div>
            ) : null}

            {rows === null ? (
              <LoadingRows rows={4} />
            ) : error ? (
              <ErrorState message={error} onRetry={reload} />
            ) : rows.length === 0 ? (
              <EmptyState title="لا توجد دفعات سابقة" description="ستظهر هنا أي دفعة سداد عام تُسجَّل لهذا المريض." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <Th>التاريخ</Th>
                    <Th>طريقة الدفع</Th>
                    <Th className="max-sm:hidden">السند</Th>
                    <Th className="text-end">المبلغ</Th>
                    <Th>
                      <span className="sr-only">إجراءات</span>
                    </Th>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((p) => (
                    <TableRow key={p.id} className={cn(p.cancelled && "text-muted-foreground")}>
                      <Td className="text-xs whitespace-nowrap">{formatDateTime(p.createdAt)}</Td>
                      <Td className={cn(p.cancelled && "line-through")}>
                        {p.methodName}
                        {p.note ? <p className="text-xs text-muted-foreground">{p.note}</p> : null}
                      </Td>
                      <Td className="max-sm:hidden">{p.receiptNo ?? "—"}</Td>
                      <Td className={cn("text-end font-semibold", p.cancelled && "line-through")}>
                        <Money value={p.amount} currency={currency} plain />
                      </Td>
                      <Td className="text-end whitespace-nowrap">
                        {p.cancelled ? (
                          <CancelledBadge reason={p.cancelReason} />
                        ) : !can(role, "settlement.edit", { settlementDate: p.createdAt }) ? (
                          <span className="text-xs text-muted-foreground">للمدير فقط</span>
                        ) : (
                          <span className="flex items-center justify-end gap-1">
                            <Button variant="ghost" size="icon" aria-label="تعديل الدفعة" title="تعديل الدفعة" onClick={() => setEditing(p)}>
                              <Pencil className="text-muted-foreground" />
                            </Button>
                            <Button variant="ghost" size="icon" aria-label="إلغاء الدفعة" title="إلغاء الدفعة" onClick={() => setCancelling(p)}>
                              <X className="text-muted-foreground" />
                            </Button>
                          </span>
                        )}
                      </Td>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </SheetBody>
        </SheetContent>
      </Sheet>

      <EditSettlementDialog
        payment={editing}
        currency={currency}
        onOpenChange={(v) => !v && setEditing(null)}
        onSaved={() => {
          setEditing(null);
          reload();
          bump();
          toast.success("تم تعديل الدفعة");
        }}
      />

      <CancelWithReasonDialog
        open={!!cancelling}
        onOpenChange={(v) => !v && setCancelling(null)}
        title="إلغاء الدفعة"
        confirmLabel="إلغاء الدفعة"
        onConfirm={async (reason) => {
          await visitsService.cancelPayment(cancelling!.id, reason);
          reload();
          bump();
          toast.success("تم إلغاء الدفعة");
        }}
      />
    </>
  );
}

function EditSettlementDialog({
  payment,
  currency,
  onOpenChange,
  onSaved,
}: {
  payment: PaymentView | null;
  currency: Currency;
  onOpenChange: (v: boolean) => void;
  onSaved: () => void;
}) {
  const lookups = useLookups((s) => s.data);
  const methods = lookups?.paymentMethods.filter((m) => m.active) ?? [];

  const [amount, setAmount] = useState("");
  const [methodId, setMethodId] = useState("");
  const [receiptNo, setReceiptNo] = useState("");
  const [reason, setReason] = useState("");
  const historical = payment && adenDate(payment.createdAt) !== todayAden();
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!payment) return;
    setAmount(String(payment.amount));
    setMethodId(payment.methodId);
    setReceiptNo(payment.receiptNo ?? "");
    setReason("");
    setNote(payment.note ?? "");
    setErrors({});
    setServerError(null);
  }, [payment]);

  async function save() {
    if (!payment) return;
    const value = Number(amount) || 0;
    const e: Record<string, string> = {};
    if (!(value > 0)) e.amount = "أدخل مبلغًا أكبر من صفر";
    if (!methodId) e.methodId = "اختر طريقة الدفع";
    if (historical && reason.trim().length < 3) e.reason = "اذكر سبب التعديل (3 أحرف على الأقل)";
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    setServerError(null);
    try {
      await visitsService.editSettlement(payment.id, { reason: reason.trim() || undefined, amount: value, methodId, receiptNo: receiptNo || null, note: note || null });
      onSaved();
    } catch (err) {
      setServerError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={!!payment} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent busy={busy}>
        <DialogHeader>
          <DialogTitle>تعديل الدفعة</DialogTitle>
        </DialogHeader>
        <div className="mt-4 space-y-3">
          {serverError ? (
            <p role="alert" className="rounded-lg bg-debt-soft px-3 py-2.5 text-sm text-debt">
              {serverError}
            </p>
          ) : null}
          <Field label="المبلغ" htmlFor="es-amount" required error={errors.amount}>
            <MoneyInput id="es-amount" autoFocus value={amount} suffix={CURRENCY_LABEL[currency]} aria-invalid={!!errors.amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="طريقة الدفع" htmlFor="es-method" required error={errors.methodId}>
            <Select value={methodId} onValueChange={setMethodId}>
              <SelectTrigger id="es-method" aria-invalid={!!errors.methodId}>
                <SelectValue placeholder="اختر طريقة الدفع" />
              </SelectTrigger>
              <SelectContent>
                {methods.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="رقم السند (اختياري)" htmlFor="es-receipt">
            <Input id="es-receipt" dir="ltr" className="num text-start" value={receiptNo} onChange={(e) => setReceiptNo(toLatinDigits(e.target.value))} />
          </Field>
          {historical && (
            <Field label="سبب تعديل تسديد سابق" htmlFor="es-reason" error={errors.reason}>
              <Textarea id="es-reason" required maxLength={300} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
            </Field>
          )}
          <Field label="ملاحظات (اختياري)" htmlFor="es-note">
            <Textarea id="es-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>
            تراجع
          </Button>
          <Button loading={busy} onClick={save}>
            حفظ التعديل
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
