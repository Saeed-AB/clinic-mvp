"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Search, UserPlus, X } from "lucide-react";
import type { Currency, PatientSummary } from "@/lib/types";
import { formatMoney, toLatinDigits } from "@/lib/format/money";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { BalanceBadge } from "@/components/shared/badges";
import { errorMessage } from "@/lib/api/client";
import { patientSchema } from "@/lib/schemas";
import { patientsService } from "@/lib/services/patients";
import { GenderField } from "./gender-field";

const emptyDraft = { name: "", gender: "" as "" | "male" | "female", phone: "", age: "" };

export function usePatientSelection(initialId?: string | null) {
  const [patient, setPatient] = useState<PatientSummary | null>(null);
  const [quickNew, setQuickNew] = useState(false);
  const [np, setNp] = useState(emptyDraft);
  const [loadingPatient, setLoadingPatient] = useState(!!initialId);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    let current = true;
    setPatient(null);
    setQuickNew(false);
    setNp(emptyDraft);
    setErrors({});
    setLoadingPatient(!!initialId);
    if (initialId) {
      patientsService.get(initialId)
        .then(p => { if (current) setPatient(p); })
        .catch(e => { if (current) setErrors({ patient: errorMessage(e) }); })
        .finally(() => { if (current) setLoadingPatient(false); });
    }
    return () => { current = false; };
  }, [initialId]);

  function select(p: PatientSummary | null) {
    setPatient(p);
    setQuickNew(false);
    setNp(emptyDraft);
    setErrors({});
  }

  function validate() {
    if (loadingPatient) return null;
    if (patient) return { patient, newPatient: null };
    if (!quickNew) {
      setErrors({ patient: "اختر المريض أو أضف مريضًا جديدًا" });
      return null;
    }
    const result = patientSchema.safeParse(np);
    if (result.success) return { patient: null, newPatient: result.data };
    const fields: Record<string, string> = {};
    for (const issue of result.error.issues) fields["np." + issue.path[0]] ??= issue.message;
    setErrors(fields);
    return null;
  }

  return { patient, select, quickNew, setQuickNew, np, setNp, errors, setErrors, loadingPatient, validate };
}

export function PatientSection({ selection, currency, locked, onChange, direct = false }: {
  selection: ReturnType<typeof usePatientSelection>;
  currency: Currency;
  locked?: boolean;
  onChange: () => void;
  direct?: boolean;
}) {
  const { patient, select, quickNew, setQuickNew, np, setNp, errors, setErrors, loadingPatient } = selection;
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PatientSummary[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const request = useRef(0);
  useEffect(() => {
    if (!loadingPatient && !patient && !quickNew) searchRef.current?.focus();
    return () => { request.current++; };
  }, [loadingPatient, patient, quickNew]);

  function pickPatient(p: PatientSummary | null) {
    select(p);
    setPickerOpen(false);
    setResults(null);
    setQuery("");
    onChange();
  }

  async function runSearch() {
    const q = toLatinDigits(query).trim();
    if (!q || searching) return;
    const id = ++request.current;
    setSearching(true);
    setErrors({});
    try {
      const r = await patientsService.search(q);
      if (id !== request.current) return;
      const matches = [...(r.byFileNumber ? [r.byFileNumber] : []), ...r.byPhone, ...r.byName];
      const list = [...new Map(matches.map(p => [p.id, p])).values()];
      setResults(list);
      if (list.length === 1) pickPatient(list[0]);
      else if (list.length > 1) setPickerOpen(true);
    } catch (e) {
      if (id === request.current) setErrors({ patient: errorMessage(e) });
    } finally {
      if (id === request.current) setSearching(false);
    }
  }

  return (
    <>
      <section aria-labelledby="v-patient" className="space-y-2">
        <h3 id="v-patient" className="text-sm font-semibold">
          1. المريض <span className="text-debt">*</span>
        </h3>
        {loadingPatient ? (
          <Skeleton className="h-16 w-full" />
        ) : patient ? (
          <div className="rounded-lg border border-border bg-muted/40 p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-medium">{patient.name}</p>
                <p className="text-xs text-muted-foreground">
                  ملف <span className="num">{patient.fileNumber}</span>
                  {patient.phone ? (
                    <>
                      {" "}
                      · <span className="num">{patient.phone}</span>
                    </>
                  ) : null}
                  {patient.age != null ? ` · ${patient.age} سنة` : ""}
                </p>
              </div>
              {!locked ? (
                <Button variant="ghost" size="sm" onClick={() => pickPatient(null)}>
                  تغيير
                </Button>
              ) : null}
            </div>
            {patient.balance > 0 ? (
              <p
                role="alert"
                className="mt-2 flex items-center gap-1.5 rounded-md bg-debt-soft px-2.5 py-2 text-sm font-medium text-debt"
              >
                <AlertTriangle className="size-4 shrink-0" />
                على المريض رصيد سابق: {formatMoney(patient.balance, currency)}
              </p>
            ) : patient.balance < 0 ? (
              <p className="mt-2 text-sm text-credit">للمريض رصيد دائن: {formatMoney(-patient.balance, currency)}</p>
            ) : null}
          </div>
        ) : quickNew ? (
          <div className="space-y-3 rounded-lg border border-primary/30 bg-primary-soft/40 p-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">{direct ? "مريض جديد (يُنشأ الملف عند الحفظ)" : "مريض جديد (ينحفظ مع الزيارة)"}</p>
              <Button variant="ghost" size="sm" onClick={() => pickPatient(null)}>
                <X /> إلغاء
              </Button>
            </div>
            <Field label="الاسم الرباعي" htmlFor="np-name" required error={errors["np.name"]}>
              <Input
                id="np-name"
                autoFocus
                value={np.name}
                aria-invalid={!!errors["np.name"]}
                onChange={(e) => setNp({ ...np, name: e.target.value })}
              />
            </Field>
            <Field label="الجنس" required error={errors["np.gender"]}>
              <GenderField
                value={np.gender}
                onChange={(g) => setNp({ ...np, gender: g })}
                invalid={!!errors["np.gender"]}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="الجوال" htmlFor="np-phone" error={errors["np.phone"]}>
                <Input
                  id="np-phone"
                  type="tel"
                  dir="ltr"
                  className="num text-start"
                  value={np.phone}
                  onChange={(e) => setNp({ ...np, phone: toLatinDigits(e.target.value) })}
                />
              </Field>
              <Field label="العمر" htmlFor="np-age" error={errors["np.age"]}>
                <Input
                  id="np-age"
                  inputMode="numeric"
                  dir="ltr"
                  className="num text-start"
                  value={np.age}
                  onChange={(e) => setNp({ ...np, age: toLatinDigits(e.target.value).replace(/[^\d]/g, "") })}
                />
              </Field>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute top-1/2 start-3 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden
                />
                <Input
                  ref={searchRef}
                  type="search"
                  aria-label="البحث عن المريض بالاسم أو رقم الملف أو الجوال"
                  placeholder="الاسم أو رقم الملف أو الجوال"
                  className="ps-9"
                  value={query}
                  aria-invalid={!!errors.patient}
                  onChange={(e) => {
                      request.current++;
                      setSearching(false);
                      setResults(null);
                      setQuery(e.target.value);
                      setErrors({});
                    }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.ctrlKey && !e.metaKey) {
                      e.preventDefault();
                      e.stopPropagation();
                      runSearch();
                    }
                  }}
                />
              </div>
              <Button variant="outline" onClick={runSearch} loading={searching}>
                بحث
              </Button>
            </div>
            {errors.patient ? <p className="text-xs text-debt">{errors.patient}</p> : null}
            {results && results.length === 0 ? (
              <p className="text-sm text-muted-foreground">لم يُعثر على مريض مطابق.</p>
            ) : null}
            <Button
              variant="secondary"
              className="w-full"
              onClick={() => {
                setSearching(false);
                  setErrors({});
                  setQuickNew(true);
                  onChange();
                const digits = toLatinDigits(query).replace(/[^\d]/g, "");
                if (digits.length >= 7) setNp((n) => ({ ...n, phone: digits }));
              }}
            >
              <UserPlus /> مريض جديد
            </Button>
          </div>
        )}
      </section>
      <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>اختر المريض</DialogTitle>
            <DialogDescription>عدة مرضى مطابقون لبحثك — اختر الصحيح</DialogDescription>
          </DialogHeader>
          <ul
            className="mt-4 max-h-80 divide-y divide-border overflow-y-auto rounded-lg border border-border"
            aria-label="نتائج البحث"
          >
            {(results ?? []).map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => pickPatient(p)}
                  className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-start hover:bg-muted"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{p.name}</span>
                    <span className="text-xs text-muted-foreground">
                      ملف <span className="num">{p.fileNumber}</span>
                      {p.age != null ? ` · ${p.age} سنة` : ""}
                    </span>
                  </span>
                  <BalanceBadge indicator={p.indicator} />
                </button>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  );
}
