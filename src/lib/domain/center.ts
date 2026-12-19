export type Center = {
  id: string;
  name: string;
  phone: string;
  address: string;
  city: string;
  area: string;
  map_url: string | null;
  slug: string | null;
  published: boolean;
};
export type Unit = {
  id: string;
  center_id: string;
  name: string;
  description: string;
  is_active: boolean;
  doctor_required: boolean;
  entry_fee_service_id: string | null;
  visible: boolean;
};
export type Physician = {
  id: string;
  name: string;
  specialty: string;
  bio: string;
  photo: string | null;
  visible: boolean;
  is_active: boolean;
};
export type Slot = {
  id: string;
  clinic_id: string | null;
  doctor_id: string | null;
  starts: number;
  ends: number;
  weekday?: number;
  day?: string;
  kind?: "extra" | "absent" | "closed";
  reason?: string;
  center_id: string;
};
export type Roster = {
  clinics: Unit[];
  doctors: Physician[];
  links: { clinic_id: string; doctor_id: string }[];
  slots: Slot[];
  exceptions: Slot[];
};
export type CenterData = Roster & {
  center: Center;
  scope: { clinic_id: string; service_id: string }[];
  catalog: { id: string; available_in_all: boolean }[];
};
export function available(data: CenterData | undefined, k: string, id: string) {
  return (
    !data ||
    data.catalog.some((s) => s.id === id && s.available_in_all) ||
    data.scope.some((s) => s.clinic_id === k && s.service_id === id)
  );
}
const clockFormat = new Intl.NumberFormat("ar-YE-u-nu-arab", { minimumIntegerDigits: 2 });
export const clockDigits = (n: number) => clockFormat.format(n);

export function time(m: number) {
  const hour = Math.floor(m / 60) % 24;
  return `${clockDigits(hour % 12 || 12)}:${clockDigits(m % 60)} ${hour < 12 ? "ص" : "م"}`;
}
export function minuteNow() {
  const now = new Date();
  return ((now.getUTCHours() + 3) % 24) * 60 + now.getUTCMinutes();
}
export function intervals(r: Roster, k: Unit, doctor: string | null, date: string) {
  const yesterday = new Date(Date.parse(date) - 86400000).toISOString().slice(0, 10);
  const result: number[][] = [];
  for (const day of [yesterday, date]) {
    const matches = (s: Slot) => s.clinic_id === k.id && s.doctor_id === doctor;
    const closed = (d: string) =>
      r.exceptions.some(
        (e) =>
          e.day === d &&
          e.center_id === k.center_id &&
          ((e.kind === "closed" && (!e.clinic_id || e.clinic_id === k.id)) || (e.kind === "absent" && matches(e))),
      );
    if (closed(date) || closed(day)) continue;
    for (const s of [
      ...r.slots.filter((s) => s.weekday === new Date(day).getUTCDay()),
      ...r.exceptions.filter((s) => s.day === day && s.kind === "extra"),
    ].filter(matches)) {
      const end = s.ends + (s.ends < s.starts ? 1440 : 0);
      if (day === date) result.push([s.starts, Math.min(end, 1440)]);
      else if (end > 1440) result.push([0, end - 1440]);
    }
  }
  return result.sort((a, b) => a[0] - b[0]);
}
export function overlaps(a: Pick<Slot, "starts" | "ends" | "weekday">, b: Pick<Slot, "starts" | "ends" | "weekday">) {
  const start = (x: typeof a) => (x.weekday ?? 0) * 1440 + x.starts;
  const end = (x: typeof a) => start(x) + x.ends - x.starts + (x.ends < x.starts ? 1440 : 0);
  return [-10080, 0, 10080].some((offset) => start(a) < end(b) + offset && start(b) + offset < end(a));
}
export const days = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
export function period(s: Pick<Slot, "starts" | "ends">) {
  return s.starts === 0 && s.ends === 1440
    ? "٢٤ ساعة"
    : time(s.starts) + " – " + time(s.ends) + (s.ends < s.starts || s.ends === 1440 ? " (اليوم التالي)" : "");
}
export function normalize(text: string) {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[ـً-ْ]/g, "")
    .trim();
}
export function doctorsFor(r: Roster, id: string) {
  return r.doctors.filter((d) => d.is_active !== false && r.links.some((l) => l.doctor_id === d.id && l.clinic_id === id));
}

export function resolveSlug(
  current: { slug?: string | null; published?: boolean },
  input: { slug?: string; published?: boolean },
) {
  const value = input.slug === undefined ? current.slug : input.slug.trim();
  if (value) return value;
  return (input.published ?? current.published) ? "center-" + crypto.randomUUID().replaceAll("-", "").slice(0, 16) : null;
}

export function conflictsWithSchedule(
  slots: Slot[],
  proposed: Pick<Slot, "doctor_id" | "starts" | "ends" | "weekday">[],
  editingId?: string,
) {
  return proposed.some((value, i) =>
    slots.some(s => (!editingId || s.id !== editingId) && s.doctor_id === value.doctor_id && overlaps(s, value)) ||
    proposed.slice(0, i).some(s => s.doctor_id === value.doctor_id && overlaps(s, value)),
  );
}
