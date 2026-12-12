"use client";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { post, errorMessage } from "@/lib/api/client";
import { useLookups } from "@/stores/lookups";
import { Departments } from "./departments";
import { Button } from "@/components/ui/button";

async function compress(file: File) {
  if (!file.size) return;
  const img = await createImageBitmap(file);
  const canvas = document.createElement("canvas"),
    ratio = Math.min(1, 640 / Math.max(img.width, img.height));
  canvas.width = Math.max(1, Math.round(img.width * ratio));
  canvas.height = Math.max(1, Math.round(img.height * ratio));
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  img.close();
  const data = canvas.toDataURL("image/webp", 0.79);
  if (!data.startsWith("data:image/webp") || data.length > 699070) throw new Error("تعذّر ضغط الصورة، اختر صورة أصغر");
  return data.split(",")[1];
}
export const panel =
  "space-y-4 rounded-2xl border bg-card p-5 text-sm [&_summary]:cursor-pointer [&_summary]:font-bold [&_label]:inline-flex [&_label]:items-center [&_label]:gap-2 [&_label]:me-4 [&_input:not([type=checkbox])]:rounded-lg [&_input:not([type=checkbox])]:border [&_input]:p-2 [&_select]:rounded-lg [&_select]:border [&_select]:p-2 [&_form]:space-y-4 [&_form]:pt-3 [&_input]:max-w-full [&_select]:max-w-full";
export function CenterSettings({ tab }: { tab: string }) {
  const { data, load } = useLookups();
  const d = data?.center;
  const [busy, setBusy] = useState(false);
  if (!d || !data) return null;

  function submit(action: string, id: string | null = null) {
    return async (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const form = e.currentTarget,
        f = new FormData(form),
        val = (key: string) => String(f.get(key) ?? "").trim(),
        has = (key: string) => f.has(key);
      setBusy(true);
      try {
        await post("/center", {
          action,
          id,

          visible: has("visible"),
          bio: val("bio"),
          remove: has("remove"),
          photo: action === "doctor" ? await compress(f.get("photo") as File) : undefined,
        });

        await load(true);
        toast.success("تم الحفظ");
      } catch (err) {
        toast.error(errorMessage(err));
      } finally {
        setBusy(false);
      }
    };
  }
  const save = (
    <Button type="submit" disabled={busy}>
      حفظ
    </Button>
  );
  if (tab === "units") return <Departments data={data} center={d} />;
  if (tab === "doctors")
    return (
      <details className={panel}>
        <summary>صور الأطباء والنبذة والظهور في الدليل</summary>
        {d.doctors.map((doc) => (
          <details key={doc.id}>
            <summary>{doc.name}</summary>
            <form onSubmit={submit("doctor", doc.id)}>
              <input name="bio" maxLength={500} defaultValue={doc.bio ?? ""} placeholder="نبذة قصيرة" />{" "}
              <input name="photo" type="file" accept="image/png,image/webp,image/jpeg" />
              <div>
                <label>
                  <input name="visible" type="checkbox" defaultChecked={doc.visible} />
                  إظهار في الدليل
                </label>
                {doc.photo && (
                  <label>
                    <input type="checkbox" name="remove" />
                    إزالة الصورة
                  </label>
                )}
              </div>
              {save}
            </form>
          </details>
        ))}
      </details>
    );
  return null;
}
