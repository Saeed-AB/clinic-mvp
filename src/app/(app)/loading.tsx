import { LoadingRows } from "@/components/shared/states";
import { Skeleton } from "@/components/ui/skeleton";

// Next.js يعرض هذا فورًا أثناء أي تنقّل بين الصفحات (الطلب يروح للسيرفر قبل
// ظهور الصفحة الجديدة)، حتى لا تبدو الشاشة متجمدة لحظة النقر على أحد الروابط
// في القائمة الجانبية. يبقى الشريط الجانبي ثابتًا، وتتغيّر منطقة المحتوى فقط.
export default function Loading() {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-7 w-40" />
          <Skeleton className="h-4 w-64" />
        </div>
        <Skeleton className="h-9 w-28" />
      </div>
      <LoadingRows rows={6} />
    </div>
  );
}
