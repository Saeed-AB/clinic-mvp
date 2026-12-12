"use client";
import { useRef } from "react";
import { toast } from "sonner";
import { Camera, UserRound } from "lucide-react";
import { useLookups } from "@/stores/lookups";
import { Departments } from "./departments";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/ui/field";
export function CenterSettings({ tab }: { tab: string }) {
  const data = useLookups((s) => s.data);
  return tab === "units" && data?.center ? <Departments data={data} center={data.center} /> : null;
}
async function compress(file: File) {
  if (!file.size) throw new Error("ملف فارغ");
  const img = await createImageBitmap(file);
  const canvas = document.createElement("canvas"),
    ratio = Math.min(1, 640 / Math.max(img.width, img.height));
  canvas.width = Math.max(1, Math.max(1, Math.round(img.width * ratio)));
  canvas.height = Math.max(1, Math.max(1, Math.round(img.height * ratio)));
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  img.close();
  const data = canvas.toDataURL("image/webp", 0.79);
  if (!data.startsWith("data:image/webp") || data.length > 699070) throw new Error("تعذّر ضغط الصورة، اختر صورة أصغر");
  return data.split(",")[1];
}

export function DoctorProfile({
  form,
  set,
}: {
  form: Record<string, string | boolean>;
  set: (key: string, value: string | boolean) => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  const preview = form.photoData
    ? "data:image/webp;base64," + form.photoData
    : form.removePhoto
      ? ""
      : String(form.photoUrl || "");
  async function selectPhoto(image: File) {
    set("processing", true);
    try {
      const photo = await compress(image);
      if (file.current) {
        set("photoData", photo);
        set("removePhoto", false);
      }
    } catch {
      toast.error("تعذر قراءة الصورة. اختر صورة PNG أو JPEG أو WebP أخرى.");
    } finally {
      if (file.current) set("processing", false);
    }
  }
  return (
    <>
      <div className="space-y-2">
        <p className="text-sm font-medium">صورة الطبيب (اختياري)</p>
        <div className="flex items-center gap-3">
          {preview ? (
            <img className="size-16 shrink-0 rounded-full object-cover" alt="معاينة صورة الطبيب" src={preview} />
          ) : (
            <div className="grid size-16 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
              <UserRound />
            </div>
          )}
          <input
            ref={file}
            aria-label="ملف صورة الطبيب"
            type="file"
            hidden
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const img = e.target.files?.[0];
              e.target.value = "";
              if (img) void selectPhoto(img);
            }}
          />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" loading={!!form.processing} onClick={() => file.current?.click()}>
              <Camera />
              {preview ? "تغيير الصورة" : "إضافة صورة"}
            </Button>
            {preview && (
              <Button
                disabled={!!form.processing}
                size="sm"
                variant="ghost"
                className="text-debt"
                onClick={() => {
                  set("photoData", "");
                  set("removePhoto", true);
                }}
              >
                إزالة الصورة
              </Button>
            )}
          </div>
        </div>
      </div>
      <Field label="نبذة عن الطبيب (اختياري)" htmlFor="doc-bio" hint={String(form.bio).length + " / 500"}>
        <Textarea
          id="doc-bio"
          value={String(form.bio)}
          onChange={(e) => set("bio", e.target.value)}
          rows={3}
          maxLength={500}
          placeholder="اكتب نبذة مختصرة تظهر للزوار في الدليل"
        />
      </Field>
      <div className="flex items-center justify-between gap-4 border-t pt-4">
        <div>
          <label className="text-sm font-medium" htmlFor="doc-visible">
            إظهار الطبيب في الدليل العام
          </label>
          <p className="text-xs text-muted-foreground mt-1">يظهر الطبيب الفعّال عند نشر المركز وإظهاره ضمن عيادة منشورة.</p>
        </div>
        <Switch id="doc-visible" checked={!!form.visible} onCheckedChange={(v) => set("visible", v)} />
      </div>
    </>
  );
}
