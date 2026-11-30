"use client";

import { useRequestProgress } from "@/stores/request-progress";

/**
 * شريط تحميل علوي يظهر أثناء أي طلب GET جارٍ (بما فيها فتح أي Sheet وتحميل بياناته)،
 * حتى لا تبدو الشاشة متجمدة بلا تغيير. يُركّب مرة واحدة في الـ layout الرئيسي.
 */
export function TopProgressBar() {
  const active = useRequestProgress((s) => s.count > 0);
  if (!active) return null;
  return (
    <div
      role="status"
      aria-label="جاري التحميل"
      className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px] overflow-hidden bg-primary/15"
    >
      <div className="anim-progress h-full w-1/3 rounded-full bg-primary" />
    </div>
  );
}
