"use client";
import { useState } from "react";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Num } from "@/components/shared/money";
import { cn } from "@/lib/utils";

/** تصفح صفحات بسيط: السابق/التالي + ترقيم مختصر، RTL. */
export function Pagination({
  page,
  pageCount,
  total,
  onChange,
  className,
}: {
  page: number;
  pageCount: number;
  total?: number;
  onChange: (page: number) => void;
  className?: string;
}) {
  if (pageCount <= 1) return null;

  const pages = pageNumbers(page, pageCount);

  return (
    <nav
      aria-label="تصفح الصفحات"
      className={cn("flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3", className)}
    >
      {total != null ? (
        <p className="text-xs text-muted-foreground">
          <Num value={total} /> نتيجة — صفحة <Num value={page} /> من <Num value={pageCount} />
        </p>
      ) : (
        <span />
      )}
      <div className="flex flex-wrap items-center gap-1">
        <Button variant="outline" size="icon" disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="الصفحة السابقة">
          <ChevronRight />
        </Button>
        {pages.map((p, i) =>
          p === "…" ? (
            <span key={`gap-${i}`} className="px-1.5 text-sm text-muted-foreground">
              …
            </span>
          ) : (
            <Button
              key={p}
              variant={p === page ? "default" : "outline"}
              size="icon"
              onClick={() => onChange(p)}
              aria-current={p === page ? "page" : undefined}
              aria-label={`الصفحة ${p}`}
            >
              <Num value={p} />
            </Button>
          ),
        )}
        <Button
          variant="outline"
          size="icon"
          disabled={page >= pageCount}
          onClick={() => onChange(page + 1)}
          aria-label="الصفحة التالية"
        >
          <ChevronLeft />
        </Button>
      </div>
    </nav>
  );
}

function pageNumbers(page: number, pageCount: number): (number | "…")[] {
  const out: (number | "…")[] = [];
  const add = (p: number) => out.push(p);
  const addGap = () => {
    if (out[out.length - 1] !== "…") out.push("…");
  };
  for (let p = 1; p <= pageCount; p++) {
    if (p === 1 || p === pageCount || Math.abs(p - page) <= 1) add(p);
    else addGap();
  }
  return out;
}

export function usePaged<T>(items: T[], key = "") {
  const [state, set] = useState({ key, page: 1 });
  const pageCount = Math.ceil(items.length / 10);
  const page = key === state.key ? Math.max(1, Math.min(state.page, pageCount)) : 1;
  if (state.key !== key || page !== state.page) set({ key, page });
  return {
    slice: items.slice((page - 1) * 10, page * 10),
    pager: <Pagination page={page} pageCount={pageCount} total={items.length} onChange={(page) => set({ page, key })} />,
  };
}
