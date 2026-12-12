"use client";

import { ChevronDown, ChevronLeft, ChevronUp, GripVertical } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type DragEvent } from "react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableHeader, TableRow, Td, Th } from "@/components/ui/table";
import type { Currency, VisitRow } from "@/lib/types";
import { cn } from "@/lib/utils";
import { VisitStatusBadge } from "./badges";
import { Money, Num } from "./money";

/** جدول الزيارات: جدول على الشاشات الكبيرة وبطاقات على الجوال. الزيارات المفتوحة بارزة */
export function VisitsTable({
  rows,
  currency,
  compact,
  onRowClick,
  onMove,
  onReorder,
}: {
  rows: VisitRow[];
  currency?: Currency;
  compact?: boolean;
  /** عند تمريرها تُفتح تفاصيل الزيارة في Sheet بدل الانتقال لصفحة منفصلة */
  onRowClick?: (id: string) => void;
  /** عند تمريرها تظهر أزرار تحريك الدور لأعلى/لأسفل (تُعرض فقط عند تصفية طبيب واحد) */
  onMove?: (id: string, direction: "up" | "down") => void;
  /** عند تمريرها يمكن سحب صف الدور وإفلاته في أي مكان، لتحريكه عدة مراتب دفعة واحدة */
  onReorder?: (id: string, prevId: string | null, nextId: string | null) => void;
}) {
  const router = useRouter();
  const go = (id: string) => (onRowClick ? onRowClick(id) : router.push(`/visits/${id}`));

  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const [overPos, setOverPos] = useState<"before" | "after" | null>(null);

  const reorderable = rows.filter((r) => r.queueNo != null);

  function resetDrag() {
    setDragId(null);
    setOverId(null);
    setOverPos(null);
  }

  function handleDragOver(e: DragEvent<HTMLTableRowElement>, id: string) {
    if (!dragId) return;
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    setOverId(id);
    setOverPos(e.clientY - rect.top > rect.height / 2 ? "after" : "before");
  }

  function handleDrop(e: DragEvent<HTMLTableRowElement>, id: string) {
    e.preventDefault();
    const dragged = dragId;
    const pos = overPos;
    resetDrag();
    if (!dragged || !onReorder || dragged === id) return;
    const order = reorderable.filter((r) => r.id !== dragged).map((r) => r.id);
    const targetIdx = order.indexOf(id);
    if (targetIdx === -1) return;
    const insertIdx = pos === "after" ? targetIdx + 1 : targetIdx;
    const prevId = insertIdx > 0 ? order[insertIdx - 1] : null;
    const nextId = insertIdx < order.length ? order[insertIdx] : null;
    onReorder(dragged, prevId, nextId);
  }

  return (
    <>
      <div className="hidden md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <Th>الدور</Th>
              <Th>الوقت</Th>
              <Th>رقم الملف</Th>
              <Th>الاسم</Th>
              {rows.some((r) => r.clinicName) && <Th>العيادة</Th>}
              <Th>الطبيب</Th>
              <Th>الحالة</Th>
              {!compact ? (
                <>
                  <Th className="text-end">الإجمالي</Th>
                  <Th className="text-end">المدفوع</Th>
                </>
              ) : null}
              <Th className="text-end">المتبقي</Th>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow
                key={r.id}
                onClick={() => go(r.id)}
                onDragOver={onReorder && r.queueNo != null ? (e) => handleDragOver(e, r.id) : undefined}
                onDrop={onReorder && r.queueNo != null ? (e) => handleDrop(e, r.id) : undefined}
                onDragEnd={resetDrag}
                className={cn(
                  "cursor-pointer transition-colors hover:bg-muted/60",
                  r.status === "open" && "bg-open-soft/50 shadow-[inset_-3px_0_0_var(--color-open)]",
                  r.status === "cancelled" && "text-muted-foreground",
                  dragId === r.id && "opacity-40",
                  overId === r.id && overPos === "before" && "shadow-[inset_0_2px_0_0_var(--color-primary)]",
                  overId === r.id && overPos === "after" && "shadow-[inset_0_-2px_0_0_var(--color-primary)]",
                )}
              >
                <Td>
                  {r.queueNo != null ? (
                    <div className="flex items-center gap-1">
                      {onReorder ? (
                        <span
                          draggable
                          onDragStart={(e) => {
                            e.stopPropagation();
                            e.dataTransfer.effectAllowed = "move";
                            e.dataTransfer.setData("text/plain", r.id);
                            setDragId(r.id);
                          }}
                          onClick={(e) => e.stopPropagation()}
                          className="cursor-grab text-muted-foreground active:cursor-grabbing"
                          aria-label="اسحب لتغيير الترتيب"
                        >
                          <GripVertical className="size-4" />
                        </span>
                      ) : null}
                      <Num value={String(r.queueNo)} className="w-4 text-center font-medium text-muted-foreground" />
                      {onMove ? (
                        <div className="flex flex-col">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-5"
                            aria-label="تحريك لأعلى"
                            onClick={(e) => {
                              e.stopPropagation();
                              onMove(r.id, "up");
                            }}
                          >
                            <ChevronUp className="size-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-5"
                            aria-label="تحريك لأسفل"
                            onClick={(e) => {
                              e.stopPropagation();
                              onMove(r.id, "down");
                            }}
                          >
                            <ChevronDown className="size-3.5" />
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </Td>
                <Td>
                  <Num value={r.time} className="text-muted-foreground" />
                </Td>
                <Td>
                  <Num value={String(r.fileNumber)} />
                </Td>
                <Td className="font-medium">
                  <Link
                    href={`/visits/${r.id}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (onRowClick) {
                        e.preventDefault();
                        onRowClick(r.id);
                      }
                    }}
                    className={cn("hover:underline", r.status === "cancelled" && "line-through")}
                  >
                    {r.patientName}
                  </Link>
                </Td>
                {rows.some((v) => v.clinicName) && <Td>{r.clinicName}</Td>}
                <Td className="whitespace-nowrap text-muted-foreground">{r.doctorName}</Td>
                <Td>
                  <VisitStatusBadge status={r.status} />
                </Td>
                {!compact ? (
                  <>
                    <Td className="text-end">
                      <Money value={r.total} currency={currency} plain />
                    </Td>
                    <Td className="text-end">
                      <Money value={r.paid} currency={currency} plain />
                    </Td>
                  </>
                ) : null}
                <Td className={cn("text-end font-medium", r.remaining > 0 && "text-debt")}>
                  <Money value={r.remaining} currency={currency} plain />
                </Td>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <ul className="divide-y divide-border md:hidden">
        {rows.map((r) => (
          <li key={r.id}>
            <Link
              href={`/visits/${r.id}`}
              onClick={(e) => {
                if (onRowClick) {
                  e.preventDefault();
                  onRowClick(r.id);
                }
              }}
              className={cn(
                "flex items-center gap-3 px-4 py-3 hover:bg-muted/60",
                r.status === "open" && "bg-open-soft/50 shadow-[inset_-3px_0_0_var(--color-open)]",
              )}
            >
              {r.queueNo != null ? (
                <div className="flex flex-col items-center gap-0.5">
                  <span className="num text-sm font-semibold text-muted-foreground">{r.queueNo}</span>
                  {onMove ? (
                    <div className="flex flex-col">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-5"
                        aria-label="تحريك لأعلى"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          onMove(r.id, "up");
                        }}
                      >
                        <ChevronUp className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-5"
                        aria-label="تحريك لأسفل"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          onMove(r.id, "down");
                        }}
                      >
                        <ChevronDown className="size-3.5" />
                      </Button>
                    </div>
                  ) : null}
                </div>
              ) : null}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className={cn("truncate font-medium", r.status === "cancelled" && "text-muted-foreground line-through")}>
                    {r.patientName}
                  </span>
                  <VisitStatusBadge status={r.status} />
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  <Num value={r.time} /> · ملف <Num value={String(r.fileNumber)} /> · {r.clinicName} {r.doctorName}
                </p>
              </div>
              <div className="text-end">
                <p className={cn("text-sm font-semibold", r.remaining > 0 ? "text-debt" : "text-muted-foreground")}>
                  <Money value={r.remaining} currency={currency} plain />
                </p>
                <p className="text-[11px] text-muted-foreground">متبقي</p>
              </div>
              <ChevronLeft className="size-4 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
