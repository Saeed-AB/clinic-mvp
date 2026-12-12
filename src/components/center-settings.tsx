"use client";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { post, errorMessage } from "@/lib/api/client";
import { useLookups } from "@/stores/lookups";
import { available } from "@/lib/domain/center";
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
  const c = d.center;
  function submit(action: string, id: string | null = null) {
    return async (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const form = e.currentTarget,
        f = new FormData(form),
        val = (key: string) => String(f.get(key) ?? "").trim(),
        has = (key: string) => f.has(key);
      setBusy(true);
      try {
        if (
          action === "clinic" &&
          id &&
          d?.links.some((l) => l.clinic_id === id && !f.getAll("doctor").includes(l.doctor_id)) &&
          !confirm("فك ارتباط الطبيب يحذف فترات دوامه واستثناءاته في هذه العيادة. متابعة؟")
        )
          return;
        const values =
          action === "clinic"
            ? {
                name: val("name"),
                description: val("description"),
                entry_fee_service_id: val("fee") || null,
                is_active: has("active"),
                visible: has("visible"),
                doctor_required: has("required"),
              }
            : {
                city: val("city"),
                area: val("area"),
                slug: val("slug") || null,
                map_url: val("map") || null,
                published: has("published"),
              };
        if (action === "directory" && values.published && !values.slug) throw new Error("أدخل رابط المركز قبل تفعيل النشر");
        await post("/center", {
          action,
          id,
          values,
          doctors: f.getAll("doctor"),
          units: f.getAll("unit"),
          all: has("all"),
          visible: has("visible"),
          bio: val("bio"),
          remove: has("remove"),
          photo: action === "doctor" ? await compress(f.get("photo") as File) : undefined,
        });
        if (!id && action === "clinic") form.reset();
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
  if (tab === "clinic")
    return (
      <details className={panel}>
        <summary>صفحة المركز في الدليل العام · {c.published ? "منشورة" : "مخفية"}</summary>
        <form onSubmit={submit("directory")}>
          <div className="flex flex-wrap gap-3">
            <input placeholder="المدينة" name="city" defaultValue={c.city ?? ""} />
            <input placeholder="المنطقة" name="area" defaultValue={c.area ?? ""} />
            <input placeholder="رابط الخريطة https://" type="url" name="map" defaultValue={c.map_url ?? ""} />
          </div>
          <label dir="ltr">
            /c/
            <input name="slug" placeholder="my-center" pattern="[a-z0-9][a-z0-9\-]{1,62}" defaultValue={c.slug ?? ""} />
          </label>
          <label>
            <input type="checkbox" name="published" defaultChecked={c.published} />
            إظهار المركز للعامة
          </label>
          {save}
          {c.published && (
            <a className="block text-primary" href={"/c/" + c.slug}>
              زيارة الصفحة العامة ↗
            </a>
          )}
        </form>
      </details>
    );
  if (tab === "units")
    return (
      <section className={panel}>
        <h2 className="font-bold">العيادات والأقسام · {d.clinics.length}</h2>
        {[null, ...d.clinics].map((k) => (
          <details className="border-t pt-3" key={k?.id ?? "new"} open={!k && !d.clinics.length}>
            <summary>{k ? k.name + (k.is_active ? "" : " · موقوفة") : "＋ إضافة عيادة أو قسم"}</summary>
            <form onSubmit={submit("clinic", k?.id)}>
              <div className="flex flex-wrap gap-3">
                <input required name="name" placeholder="اسم العيادة أو القسم" defaultValue={k?.name} />
                <input name="description" placeholder="التخصص أو الوصف" defaultValue={k?.description ?? ""} />
                <select aria-label="رسوم الدخول" name="fee" defaultValue={k?.entry_fee_service_id ?? ""}>
                  <option value="">بدون رسوم دخول</option>
                  {data.services
                    .filter((s) => s.active && available(d, k?.id ?? "", s.id))
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        رسوم الدخول · {s.name}
                      </option>
                    ))}
                </select>
              </div>
              <fieldset>
                <legend className="mb-2">الأطباء المرتبطون (اختياري)</legend>
                {d.doctors.map((doc) => (
                  <label key={doc.id}>
                    <input
                      type="checkbox"
                      name="doctor"
                      value={doc.id}
                      defaultChecked={d.links.some((l) => l.clinic_id === k?.id && l.doctor_id === doc.id)}
                    />
                    {doc.name}
                  </label>
                ))}
              </fieldset>
              <div>
                <label>
                  <input name="active" type="checkbox" defaultChecked={k?.is_active ?? true} />
                  فعالة
                </label>
                <label>
                  <input name="required" type="checkbox" defaultChecked={k?.doctor_required ?? true} />
                  إلزام اختيار طبيب عند وجود أطباء
                </label>
                <label>
                  <input type="checkbox" name="visible" defaultChecked={k?.visible ?? true} />
                  إظهار في الدليل
                </label>
              </div>
              {save}
            </form>
          </details>
        ))}
      </section>
    );
  if (tab === "services" || tab === "doctors")
    return (
      <details className={panel}>
        <summary>{tab === "services" ? "تحديد العيادات المتاحة لكل خدمة" : "صور الأطباء والنبذة والظهور في الدليل"}</summary>
        {tab === "services"
          ? data.services.map((s) => (
              <details key={s.id}>
                <summary>{s.name}</summary>
                <form onSubmit={submit("scope", s.id)}>
                  <label>
                    <input type="checkbox" name="all" defaultChecked={d.catalog.find((x) => x.id === s.id)?.available_in_all} />
                    كل العيادات (أزل العلامة للتخصيص)
                  </label>
                  <div>
                    {d.clinics.map((k) => (
                      <label key={k.id}>
                        <input
                          type="checkbox"
                          name="unit"
                          value={k.id}
                          defaultChecked={d.scope.some((l) => l.clinic_id === k.id && l.service_id === s.id)}
                        />
                        {k.name}
                      </label>
                    ))}
                  </div>
                  {save}
                </form>
              </details>
            ))
          : d.doctors.map((doc) => (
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
