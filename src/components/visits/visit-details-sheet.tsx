"use client";

import { Sheet, SheetBody, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { VisitDetailsContent } from "./visit-details-content";

/** يعرض تفاصيل زيارة محددة داخل Sheet جانبي، دون مغادرة صفحة الزيارات. */
export function VisitDetailsSheet({ visitId, onOpenChange }: { visitId: string | null; onOpenChange: (open: boolean) => void }) {
  return (
    <Sheet open={!!visitId} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-3xl">
        <SheetHeader>
          <SheetTitle>تفاصيل الزيارة</SheetTitle>
        </SheetHeader>
        <SheetBody>{visitId ? <VisitDetailsContent id={visitId} /> : null}</SheetBody>
      </SheetContent>
    </Sheet>
  );
}
