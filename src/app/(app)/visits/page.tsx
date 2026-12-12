"use client";

import { CalendarPlus, FilterX, Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DateNav } from "@/components/shared/date-nav";
import { Money, Num } from "@/components/shared/money";
import { Pagination } from "@/components/shared/pagination";
import { EmptyState, ErrorState, LoadingRows, PageHeader, StatCard } from "@/components/shared/states";
import { STATUS_LABEL } from "@/components/shared/badges";
import { VisitsTable } from "@/components/shared/visits-table";
import { VisitDetailsSheet } from "@/components/visits/visit-details-sheet";
import { errorMessage } from "@/lib/api/client";
import { formatDate, todayAden } from "@/lib/format/date";
import { toLatinDigits } from "@/lib/format/money";
import { visitsService } from "@/lib/services/visits";
import type { VisitStatus } from "@/lib/types";
import { useApi } from "@/lib/use-api";
import { useDrawers } from "@/stores/drawers";
import { useLookups } from "@/stores/lookups";

function VisitsView() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const openDrawer = useDrawers((s) => s.openDrawer);
  const lookups = useLookups((s) => s.data);
  const currency = lookups?.clinic.currency;

  const date = params.get("date") || todayAden();
  const status = (params.get("status") || "") as VisitStatus | "";
  const units = lookups?.center?.clinics ?? [];
  const clinicId = params.get("clinic") || (units.length === 1 ? units[0].id : "");
  const doctorId = params.get("doctor") || "";
  const q = params.get("q") ?? "";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const visitId = params.get("visit");
  const isPastDate = date < todayAden();
  const [term, setTerm] = useState(q);

  useEffect(() => setTerm(q), [q]);

  const setParam = (key: string, value: string, resetPage = true) => {
    const next = new URLSearchParams(params.toString());
    if (key === "clinic") next.delete("doctor");
    if (value) next.set(key, value);
    else next.delete(key);
    if (resetPage && key !== "page") next.delete("page");
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  };

  // بحث أثناء الكتابة بتأخير بسيط
  useEffect(() => {
    const t = setTimeout(() => {
      const v = toLatinDigits(term).trim();
      if (v !== q) setParam("q", v);
    }, 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term]);

  const { data, error, loading, reload } = useApi(
    () => visitsService.list({ date, status, clinicId, doctorId, q, page }),
    [date, status, clinicId, doctorId, q, page],
  );
  const filtered = !!params.get("clinic") || !!status || !!doctorId || !!q;

  // تحريك الدور يكون واضحًا فقط عند تصفية طبيب واحد (حتى تتطابق الصفوف المتجاورة في الجدول مع دور نفس الطبيب فعليًا)
  // ولتاريخ اليوم أو القادم فقط. عندها تُرتَّب الصفوف نفسها حسب الدور لا الوقت، فيتطابق الترتيب الظاهر مع الأزرار/السحب.
  const canReorder = (lookups?.center ? !!clinicId && !doctorId : !!doctorId) && !status && !q && !isPastDate;
  const rows = data?.rows ?? [];
  const displayRows = canReorder
    ? [...rows].sort((a, b) => {
        if (a.queueNo != null && b.queueNo != null) return a.queueNo - b.queueNo;
        if (a.queueNo != null) return -1;
        if (b.queueNo != null) return 1;
        return a.time.localeCompare(b.time);
      })
    : rows;
  const move = async (id: string, direction: "up" | "down") => {
    try {
      await visitsService.move(id, direction);
      reload();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  const reorder = async (id: string, prevId: string | null, nextId: string | null) => {
    try {
      await visitsService.reorder(id, prevId, nextId);
      reload();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="الزيارات"
        description={formatDate(date)}
        actions={
          <Button onClick={() => openDrawer("visit")}>
            <CalendarPlus /> زيارة جديدة
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <DateNav value={date} onChange={(d) => setParam("date", d === todayAden() ? "" : d)} />
        <div className="flex flex-1 flex-wrap gap-2 sm:flex-none">
          <div className="relative min-w-48 flex-1 sm:w-56 sm:flex-none">
            <Search
              className="pointer-events-none absolute top-1/2 start-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              type="search"
              aria-label="بحث بالاسم أو رقم الملف"
              placeholder="بحث بالاسم أو رقم الملف"
              className="ps-9"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
            />
          </div>
          <div className="w-full min-w-36 sm:w-40">
            <Select value={status || "all"} onValueChange={(v) => setParam("status", v === "all" ? "" : v)}>
              <SelectTrigger aria-label="فلتر الحالة">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل الحالات</SelectItem>
                {(Object.keys(STATUS_LABEL) as VisitStatus[]).map((s) => (
                  <SelectItem key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="w-full min-w-40 sm:w-48">
            {units.length > 1 && (
              <Select
                value={clinicId || "all"}
                onValueChange={(v) => {
                  setParam("clinic", v === "all" ? "" : v);
                }}
              >
                <SelectTrigger aria-label="العيادة">
                  <SelectValue placeholder="اختر العيادة" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">كل العيادات</SelectItem>
                  {units.map((k) => (
                    <SelectItem key={k.id} value={k.id}>
                      {k.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
          <div className="w-full min-w-40 sm:w-48">
            <Select value={doctorId || "all"} onValueChange={(v) => setParam("doctor", v === "all" ? "" : v)}>
              <SelectTrigger aria-label="فلتر الطبيب">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل الأطباء</SelectItem>
                {lookups?.doctors
                  .filter((d) => !clinicId || lookups.center?.links.some((l) => l.clinic_id === clinicId && l.doctor_id === d.id))
                  .map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {!canReorder && !isPastDate && data && data.rows.some((r) => r.queueNo != null) ? (
        <p className="text-xs text-muted-foreground">لترتيب الدور اختر عيادة واحدة وأزل فلاتر الطبيب والحالة والبحث.</p>
      ) : null}

      <section aria-label="ملخص" className="grid grid-cols-3 gap-3">
        <StatCard label="عدد الزيارات" loading={loading && !data} value={<Num value={data?.summary.count ?? 0} />} />
        <StatCard
          label="منها مفتوحة"
          loading={loading && !data}
          tone={data && data.summary.open > 0 ? "warning" : "default"}
          value={<Num value={data?.summary.open ?? 0} />}
        />
        <StatCard
          label="إجمالي المحصّل"
          loading={loading && !data}
          tone="settled"
          value={<Money value={data?.summary.collected ?? 0} currency={currency} />}
        />
      </section>

      <Card>
        {loading && !data ? (
          <LoadingRows rows={6} />
        ) : error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : data && data.rows.length ? (
          <>
            <VisitsTable
              rows={displayRows}
              currency={currency}
              onRowClick={(id) => setParam("visit", id, false)}
              onMove={canReorder ? move : undefined}
              onReorder={canReorder ? reorder : undefined}
            />
            <Pagination
              page={data.page}
              pageCount={data.pageCount}
              total={data.total}
              onChange={(p) => setParam("page", String(p), false)}
            />
          </>
        ) : filtered ? (
          <EmptyState
            title="لا توجد زيارات تطابق الفلتر"
            icon={<FilterX className="size-6" />}
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setTerm("");
                  router.replace(`${pathname}${date !== todayAden() ? `?date=${date}` : ""}`);
                }}
              >
                مسح الفلاتر
              </Button>
            }
          />
        ) : (
          <EmptyState
            title="لا توجد زيارات في هذا اليوم"
            action={
              !isPastDate ? (
                <Button onClick={() => openDrawer("visit")}>
                  <CalendarPlus /> زيارة جديدة
                </Button>
              ) : undefined
            }
          />
        )}
      </Card>

      <VisitDetailsSheet visitId={visitId} onOpenChange={(open) => !open && setParam("visit", "", false)} />
    </div>
  );
}

export default function VisitsPage() {
  return (
    <Suspense fallback={<LoadingRows rows={6} />}>
      <VisitsView />
    </Suspense>
  );
}
