"use client";

import { Download, HandCoins, History, Search } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SimpleTabs } from "@/components/ui/tabs";
import { Table, TableBody, TableHeader, TableRow, Td, Th } from "@/components/ui/table";
import { Money, Num } from "@/components/shared/money";
import { Pagination } from "@/components/shared/pagination";
import { EmptyState, ErrorState, LoadingRows, PageHeader, StatCard } from "@/components/shared/states";
import { errorMessage } from "@/lib/api/client";
import { exportSheet } from "@/lib/excel";
import { formatShortDate, todayAden } from "@/lib/format/date";
import { toLatinDigits } from "@/lib/format/money";
import { reportsService, type DebtorParams } from "@/lib/services/reports";
import { useApi } from "@/lib/use-api";
import { useDrawers } from "@/stores/drawers";
import { useLookups } from "@/stores/lookups";
import { useIsAdmin } from "@/stores/session";

type Kind = "debt" | "credit";

const KIND_TABS: { value: Kind; label: string }[] = [
  { value: "debt", label: "المدينون" },
  { value: "credit", label: "لهم رصيد" },
];

function DebtorsView() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const openDrawer = useDrawers((s) => s.openDrawer);
  const isAdmin = useIsAdmin();
  const lookups = useLookups((s) => s.data);
  const currency = useLookups((s) => s.data?.clinic.currency);

  const kind = (params.get("kind") === "credit" ? "credit" : "debt") as Kind;
  const q = params.get("q") ?? "";
  const sort = (params.get("sort") === "oldest" ? "oldest" : "amount") as "amount" | "oldest";
  const inactiveDays = kind === "debt" ? Number(params.get("inactive")) || 0 : 0;
  const page = Math.max(1, Number(params.get("page")) || 1);
  const [term, setTerm] = useState(q);
  const [exporting, setExporting] = useState(false);

  useEffect(() => setTerm(q), [q]);

  const setParam = (key: string, value: string, resetPage = true) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    if (resetPage && key !== "page") next.delete("page");
    router.replace(`${pathname}${next.toString() ? `?${next}` : ""}`, { scroll: false });
  };

  function setKind(k: Kind) {
    const next = new URLSearchParams();
    if (k === "credit") next.set("kind", "credit");
    router.replace(`${pathname}${next.toString() ? `?${next}` : ""}`, { scroll: false });
    setTerm("");
  }

  // بحث أثناء الكتابة بتأخير بسيط
  useEffect(() => {
    const t = setTimeout(() => {
      const v = toLatinDigits(term).trim();
      if (v !== q) setParam("q", v);
    }, 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term]);

  const query: DebtorParams = { q, sort, inactiveDays: inactiveDays || "", page, kind };
  const { data, error, loading, reload } = useApi(() => reportsService.debtors(query), [q, sort, inactiveDays, page, kind]);

  const isDebt = kind === "debt";
  const amountLabel = isDebt ? "المبلغ المستحق" : "الرصيد الدائن";
  const amountTone = isDebt ? "text-debt" : "text-credit";
  const sheetName = isDebt ? "المدينون" : "أصحاب الأرصدة";

  async function exportExcel() {
    setExporting(true);
    try {
      const res = await reportsService.debtorsExport(query);
      await exportSheet({
        filename: `${isDebt ? "debtors" : "credits"}-${todayAden()}.xlsx`,
        sheetName,
        columns: [
          { header: "رقم الملف", key: "fileNumber", width: 12 },
          { header: "الاسم", key: "name", width: 34 },
          { header: "الجوال", key: "phone", width: 16 },
          { header: amountLabel, key: "balance", width: 16, numFmt: "#,##0" },
          { header: "آخر زيارة", key: "lastVisit", width: 14 },
          { header: "آخر سداد", key: "lastPayment", width: 14 },
        ],
        rows: res.rows.map((r) => ({
          ...r,
          balance: Math.abs(r.balance),
          phone: r.phone ?? "",
          lastVisit: r.lastVisit ?? "",
          lastPayment: r.lastPayment ?? "لم يسدد",
        })),
        totalRow: { name: `الإجمالي (${res.rows.length} مريض)`, balance: res.rows.reduce((s, r) => s + Math.abs(r.balance), 0) },
      });
      toast.success("تم تصدير ملف الإكسل");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setExporting(false);
    }
  }

  const filtered = !!q || !!inactiveDays;

  return (
    <div className="space-y-5">
      <PageHeader
        title="المدينون والسداد"
        description={isDebt ? "المرضى الذين عليهم مبالغ مستحقة" : "المرضى الذين دفعوا أكثر من المستحق ولهم رصيد عند العيادة"}
        actions={
          isAdmin ? (
            <Button variant="outline" loading={exporting} onClick={exportExcel} disabled={!data?.rows.length}>
              <Download /> تصدير إلى إكسل
            </Button>
          ) : null
        }
      />

      <SimpleTabs value={kind} onChange={setKind} items={KIND_TABS} />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label={isDebt ? "ملخص الديون" : "ملخص الأرصدة الدائنة"}>
        <StatCard
          label={isDebt ? "إجمالي الديون" : "إجمالي الأرصدة الدائنة"}
          tone={isDebt ? "debt" : "credit"}
          loading={loading && !data}
          value={<Money value={Math.abs(data?.total ?? 0)} currency={currency} />}
        />
        <StatCard
          label={isDebt ? "عدد المرضى المدينين" : "عدد المرضى أصحاب الرصيد"}
          loading={loading && !data}
          value={<Num value={data?.count ?? 0} />}
        />
      </section>

      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-56 flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 start-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            aria-label="بحث برقم الملف أو الجوال"
            placeholder="بحث برقم الملف أو الجوال"
            className="ps-9"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
          />
        </div>
        <div className="w-44">
          <Select value={sort} onValueChange={(v) => setParam("sort", v === "oldest" ? "oldest" : "")}>
            <SelectTrigger aria-label="الترتيب">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="amount">{isDebt ? "الأعلى مبلغًا" : "الأكبر رصيدًا"}</SelectItem>
              <SelectItem value="oldest">الأقدم سدادًا</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {isDebt ? (
          <div className="w-52">
            <Select
              value={inactiveDays ? String(inactiveDays) : "all"}
              onValueChange={(v) => setParam("inactive", v === "all" ? "" : v)}
            >
              <SelectTrigger aria-label="فلتر الفترة">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل الفترات</SelectItem>
                <SelectItem value="30">لم يسدد منذ أكثر من شهر</SelectItem>
                <SelectItem value="60">لم يسدد منذ أكثر من شهرين</SelectItem>
                <SelectItem value="90">لم يسدد منذ أكثر من 3 أشهر</SelectItem>
              </SelectContent>
            </Select>
          </div>
        ) : null}
      </div>

      <Card>
        {loading && !data ? (
          <LoadingRows rows={8} />
        ) : error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : data && data.rows.length ? (
          <>
            {filtered ? (
              <p className="border-b border-border px-4 py-2.5 text-sm text-muted-foreground">
                <Num value={data.matchCount} /> نتيجة بمجموع{" "}
                <Money
                  value={Math.abs(data.rows.reduce((s, r) => s + r.balance, 0))}
                  currency={currency}
                  className="font-medium text-foreground"
                />
                {data.pageCount > 1 ? " في هذه الصفحة" : ""}
              </p>
            ) : null}
            <Table>
              <TableHeader>
                <TableRow>
                  <Th>رقم الملف</Th>
                  <Th>الاسم</Th>
                  <Th className="max-sm:hidden">الجوال</Th>
                  <Th className="text-end">{amountLabel}</Th>
                  <Th className="max-md:hidden">آخر زيارة</Th>
                  <Th className="max-md:hidden">آخر سداد</Th>
                  <Th>
                    <span className="sr-only">إجراءات</span>
                  </Th>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.rows.map((r) => (
                  <TableRow key={r.patientId} className="hover:bg-muted/50">
                    <Td>
                      <Num value={String(r.fileNumber)} />
                    </Td>
                    <Td className="font-medium">
                      <Link href={`/patients/${r.patientId}`} className="hover:text-primary hover:underline">
                        {r.name}
                      </Link>
                    </Td>
                    <Td className="max-sm:hidden">{r.phone ? <Num value={r.phone} /> : "—"}</Td>
                    <Td className={`text-end font-semibold ${amountTone}`}>
                      <Money value={Math.abs(r.balance)} plain />
                    </Td>
                    <Td className="text-muted-foreground max-md:hidden">
                      <Num value={formatShortDate(r.lastVisit)} />{" "}
                      {(lookups?.center?.clinics.length ?? 0) > 1 ? r.lastClinic : null}
                    </Td>
                    <Td className="text-muted-foreground max-md:hidden">
                      {r.lastPayment ? <Num value={formatShortDate(r.lastPayment)} /> : "لم يسدد"}
                    </Td>
                    <Td className="text-end">
                      <span className="flex items-center justify-end gap-1.5">
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label="سجل الدفعات"
                          title="سجل الدفعات"
                          onClick={() => openDrawer("settlementHistory", { patientId: r.patientId })}
                        >
                          <History />
                        </Button>
                        {isDebt ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => openDrawer("settlement", { patientId: r.patientId })}
                          >
                            <HandCoins /> سداد
                          </Button>
                        ) : (
                          <Link href={`/patients/${r.patientId}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                            عرض الملف
                          </Link>
                        )}
                      </span>
                    </Td>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pagination
              page={data.page}
              pageCount={data.pageCount}
              total={data.matchCount}
              onChange={(p) => setParam("page", String(p), false)}
            />
          </>
        ) : filtered ? (
          <EmptyState
            title="لا توجد نتائج"
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setTerm("");
                  router.replace(pathname);
                }}
              >
                مسح الفلاتر
              </Button>
            }
          />
        ) : isDebt ? (
          <EmptyState title="لا يوجد مرضى مدينون" description="كل المرضى خالصون. الدفع المقدّم يتسجل من ملف المريض." />
        ) : (
          <EmptyState
            title="لا يوجد مرضى لهم رصيد دائن"
            description="الرصيد الدائن ينشأ عند دفع مبلغ أكبر من المستحق على المريض."
          />
        )}
      </Card>
    </div>
  );
}

export default function DebtorsPage() {
  return (
    <Suspense fallback={<LoadingRows rows={8} />}>
      <DebtorsView />
    </Suspense>
  );
}
