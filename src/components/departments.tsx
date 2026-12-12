"use client";
import { usePaged } from "@/components/shared/pagination";
import { ConfirmDialog } from "@/components/shared/cancel-dialog";

import { useState, type FormEvent } from "react";
import { Check, ChevronsUpDown, Pencil, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetBody, SheetHeader, SheetTitle, SheetDescription, SheetContent, SheetFooter } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Table, TableHeader, TableBody, TableRow, Td, Th } from "@/components/ui/table";
import { errorMessage, post } from "@/lib/api/client";
import type { Lookups } from "@/lib/data/repository";
import { available, normalize, type Unit, type CenterData } from "@/lib/domain/center";
import { useLookups } from "@/stores/lookups";
import { useDrawers } from "@/stores/drawers";

type Props = { data: Lookups; center: CenterData };
function linked(c: CenterData, k?: Unit) {
  return c.doctors.filter((d) => c.links.some((l) => l.doctor_id === d.id && l.clinic_id === k?.id));
}
export function Departments({ data, center }: Props) {
  const [edit, setEdit] = useState<Unit | "new" | null>(null);
  const [showInactive, setShowInactive] = useState(false);
  const rows = center.clinics.filter((k) => showInactive || k.is_active);
  const pages = usePaged(rows, String(showInactive));
  const add = (
    <Button onClick={() => setEdit("new")}>
      <Plus />
      إضافة عيادة أو قسم
    </Button>
  );
  return (
    <Card>
      <CardHeader
        className="items-start flex-col lg:flex-row lg:items-center [&>div]:max-w-full"
        title="العيادات والأقسام"
        description="حدّد الأطباء ورسوم الدخول لكل عيادة أو قسم."
        actions={
          <div className="flex flex-wrap gap-2">
            {center.clinics.some((k) => !k.is_active) && (
              <Button variant="outline" aria-pressed={showInactive} onClick={() => setShowInactive(!showInactive)}>
                {showInactive ? "إخفاء الموقوفة" : "عرض الموقوفة"}
              </Button>
            )}
            {rows.length ? add : null}
          </div>
        }
      />
      {!rows.length ? (
        <div className="p-10 text-center space-y-4">
          <p className="text-sm text-muted-foreground">لا توجد عيادات أو أقسام فعالة.</p>
          {add}
        </div>
      ) : (
        <>
          {" "}
          <Table>
            <TableHeader>
              <TableRow>
                <Th>العيادة أو القسم</Th>
                <Th>الأطباء</Th>
                <Th>الخدمات</Th>
                <Th>رسوم الدخول</Th>
                <Th>الحالة</Th>
                <Th>الإجراءات</Th>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pages.slice.map((k) => (
                <TableRow key={k.id}>
                  <Td>
                    <strong>{k.name}</strong>
                    <p className="text-xs text-muted-foreground">{k.description}</p>
                  </Td>
                  <Td className="max-w-60 whitespace-normal">
                    {linked(center, k)
                      .map((d) => d.name)
                      .join("، ") || "بدون أطباء"}
                  </Td>
                  <Td>{data.services.filter((s) => available(center, k.id, s.id)).length}</Td>
                  <Td>{data.services.find((s) => s.id === k.entry_fee_service_id)?.name ?? "بدون رسوم"}</Td>
                  <Td>
                    <Badge className={k.is_active ? "bg-primary-soft text-primary" : "bg-muted text-muted-foreground"}>
                      {k.is_active ? "فعالة" : "موقوفة"}
                    </Badge>
                  </Td>
                  <Td>
                    <Button variant="ghost" size="sm" onClick={() => setEdit(k)} aria-label={"تعديل " + k.name}>
                      <Pencil />
                      تعديل
                    </Button>
                  </Td>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {pages.pager}
        </>
      )}
      {edit && <Editor center={center} data={data} unit={edit === "new" ? undefined : edit} close={() => setEdit(null)} />}
    </Card>
  );
}
function Toggle({
  title,
  hint,
  value,
  onChange,
}: {
  title: string;
  hint: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-4 py-3">
      <span className="text-sm font-medium">
        {title}
        <span className="block text-xs font-normal text-muted-foreground mt-1">{hint}</span>
      </span>
      <Switch aria-label={title} checked={value} onCheckedChange={onChange} />
    </label>
  );
}
function Editor({ center, data, unit, close }: Props & { unit?: Unit; close: () => void }) {
  const initial = linked(center, unit);
  const [ids, setIds] = useState(() => initial.map((d) => d.id));
  const [serviceIds, setServiceIds] = useState(() =>
    unit ? data.services.filter((s) => available(center, unit.id, s.id)).map((s) => s.id) : [],
  );
  const [filter, setFilter] = useState("");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [fee, setFee] = useState(unit?.entry_fee_service_id ?? "none");
  const [active, setActive] = useState(unit?.is_active ?? true),
    [visible, setVisible] = useState(unit?.visible ?? true),
    [required, setRequired] = useState(unit?.doctor_required ?? true);
  const [confirmRemoval, setConfirmRemoval] = useState(false);
  const removed = initial.filter((d) => !ids.includes(d.id));
  const options = center.doctors.filter(
    (d) =>
      (d.is_active || initial.some((i) => i.id === d.id)) && normalize(d.name + " " + d.specialty).includes(normalize(query)),
  );
  const toggle = (id: string) => {
    setConfirmRemoval(false);
    setIds((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]));
  };
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const f = new FormData(e.currentTarget);
    if (removed.length && !confirmRemoval) {
      setConfirmRemoval(true);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await post("/center", {
        action: "clinic",
        id: unit?.id ?? null,
        doctors: ids,
        services: serviceIds,
        values: {
          name: String(f.get("name")).trim(),
          description: String(f.get("description")).trim(),
          entry_fee_service_id: fee === "none" ? null : fee,
          doctor_required: required,
          visible,
          is_active: active,
        },
      });
      await useLookups.getState().load(true);
      useDrawers.getState().bump();
      toast.success(unit ? "حُفظت التعديلات" : "تمت الإضافة");
      close();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <SheetContent busy={busy}>
        <SheetHeader>
          <SheetTitle>{unit ? "تعديل " + unit.name : "إضافة عيادة أو قسم"}</SheetTitle>
          <SheetDescription>أدخل بيانات القسم وحدّد خيارات تسجيل الزيارات.</SheetDescription>
        </SheetHeader>
        <form id="department-editor" onSubmit={save} className="min-h-0 flex flex-1 flex-col">
          <SheetBody className="space-y-5">
            <Field htmlFor="unit-name" label="اسم العيادة أو القسم" required>
              <Input
                id="unit-name"
                name="name"
                autoFocus
                required
                maxLength={150}
                defaultValue={unit?.name}
                placeholder="عيادة الأسنان"
              />
            </Field>
            <Field htmlFor="unit-description" label="التخصص أو الوصف (اختياري)">
              <Input id="unit-description" name="description" maxLength={500} defaultValue={unit?.description ?? ""} />
            </Field>
            <Field
              label="الأطباء المرتبطون (اختياري)"
              htmlFor="unit-doctors"
              hint="يمكن اختيار أكثر من طبيب. اترك الحقل فارغًا للأقسام التي لا تتطلب طبيبًا."
            >
              <Popover onOpenChange={() => setQuery("")}>
                <PopoverTrigger asChild>
                  <Button type="button" variant="outline" id="unit-doctors" className="w-full justify-between">
                    {ids.length ? "عدد الأطباء المحددين " + ids.length : "اختر الأطباء"}
                    <ChevronsUpDown />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[var(--radix-popover-trigger-width)] space-y-2 p-2">
                  <Input
                    aria-label="بحث عن طبيب"
                    placeholder="ابحث بالاسم أو التخصص"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.preventDefault();
                    }}
                  />
                  <div className="max-h-48 overflow-auto" role="group" aria-label="قائمة الأطباء">
                    {options.map((d) => (
                      <Button
                        type="button"
                        key={d.id}
                        aria-pressed={ids.includes(d.id)}
                        className="w-full justify-between"
                        variant={ids.includes(d.id) ? "secondary" : "ghost"}
                        onClick={() => toggle(d.id)}
                      >
                        {d.name} {d.specialty}
                        {ids.includes(d.id) && <Check />}
                      </Button>
                    ))}
                    {!options.length && (
                      <p className="text-xs p-2 text-muted-foreground">
                        {query ? "لا توجد نتائج" : "أضف الأطباء أولًا من تبويب الأطباء"}
                      </p>
                    )}
                  </div>
                </PopoverContent>
              </Popover>
              <div className="flex gap-2 flex-wrap mt-2">
                {center.doctors
                  .filter((d) => ids.includes(d.id))
                  .map((d) => (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      key={d.id}
                      aria-label={"إزالة " + d.name}
                      onClick={() => toggle(d.id)}
                    >
                      {d.name}
                      <X />
                    </Button>
                  ))}
              </div>
            </Field>
            <Field
              label="خدمات العيادة"
              htmlFor="unit-services"
              hint="اختر الخدمات المتاحة عند تسجيل زيارة أو خدمة مباشرة بهذه العيادة."
            >
              <Popover onOpenChange={() => setFilter("")}>
                <PopoverTrigger asChild>
                  <Button id="unit-services" variant="outline" className="w-full justify-between">
                    {serviceIds.length ? "عدد الخدمات المحددة " + serviceIds.length : "اختر الخدمات"}
                    <ChevronsUpDown />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[var(--radix-popover-trigger-width)] space-y-2 p-2">
                  <Input
                    placeholder="ابحث باسم الخدمة"
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.preventDefault();
                    }}
                  />
                  <div className="max-h-48 overflow-auto">
                    {data.services
                      .filter((s) => (s.active || serviceIds.includes(s.id)) && normalize(s.name).includes(normalize(filter)))
                      .map((s) => (
                        <Button
                          key={s.id}
                          aria-pressed={serviceIds.includes(s.id)}
                          variant={serviceIds.includes(s.id) ? "secondary" : "ghost"}
                          className="w-full justify-between"
                          onClick={() => {
                            if (fee === s.id) setFee("none");
                            setServiceIds((prev) => (prev.includes(s.id) ? prev.filter((id) => id !== s.id) : [...prev, s.id]));
                          }}
                        >
                          {s.name} {serviceIds.includes(s.id) && <Check />}
                        </Button>
                      ))}
                    {!data.services.some((s) => s.active && normalize(s.name).includes(normalize(filter))) && (
                      <p className="p-2 text-sm text-muted-foreground">لا توجد خدمات مطابقة</p>
                    )}
                  </div>
                </PopoverContent>
              </Popover>
              <div className="mt-2 flex flex-wrap gap-2">
                {data.services
                  .filter((s) => serviceIds.includes(s.id))
                  .map((s) => (
                    <Button
                      key={s.id}
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        if (fee === s.id) setFee("none");
                        setServiceIds((prev) => prev.filter((id) => id !== s.id));
                      }}
                    >
                      {s.name}
                      <X />
                    </Button>
                  ))}
              </div>
            </Field>
            <Field label="خدمة رسوم الدخول" htmlFor="unit-fee" hint="تُضاف الخدمة تلقائيًا عند تسجيل زيارة في هذه العيادة.">
              <Select value={fee} onValueChange={setFee}>
                <SelectTrigger id="unit-fee">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">بدون رسوم دخول</SelectItem>
                  {data.services
                    .filter((s) => s.active && serviceIds.includes(s.id))
                    .map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name} · {s.defaultPrice} {data.clinic.currency}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </Field>
            <div className="divide-y border-t">
              {!!ids.length && (
                <Toggle
                  title="اختيار الطبيب إلزامي"
                  hint="يجب تحديد الطبيب عند تسجيل الزيارة."
                  value={required}
                  onChange={setRequired}
                />
              )}
              <Toggle title="العيادة فعالة" hint="تظهر ضمن خيارات الزيارة الجديدة." value={active} onChange={setActive} />
              <Toggle
                title="الظهور في الدليل العام"
                hint="تظهر عند نشر المركز إذا كانت فعالة."
                value={visible}
                onChange={setVisible}
              />
            </div>
            {error && (
              <p role="alert" className="text-debt">
                {error}
              </p>
            )}
          </SheetBody>
          <ConfirmDialog
            open={confirmRemoval}
            onOpenChange={setConfirmRemoval}
            title="تأكيد فك الارتباط"
            description={"سيتم حذف الدوامات والاستثناءات المرتبطة بهذه العيادة للأطباء " + removed.map((d) => d.name).join("، ")}
            confirmLabel="فك الارتباط والحفظ"
            danger
            onConfirm={() => {
              (document.getElementById("department-editor") as HTMLFormElement)?.requestSubmit();
            }}
          />
          <SheetFooter>
            <Button type="submit" loading={busy}>
              {unit ? "حفظ التعديلات" : "إضافة"}
            </Button>
            <Button type="button" disabled={busy} variant="outline" onClick={close}>
              إلغاء
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
