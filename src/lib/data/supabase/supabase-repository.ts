import { resolveSlug } from "../../domain/center";
import { centerData } from "./center";
// تنفيذ الـ Repository فوق Supabase الحقيقي. الحسابات المالية البحتة من lib/domain (نفس الكود
// المستخدم مع MockRepository)، والقواعد الحساسة (الصلاحيات، منع الحذف، التسلسل) داخل دوال RPC
// في القاعدة نفسها — هذا الملف ينسّق النداءات ويحوّل الأشكال فقط، لا يعيد تنفيذ القواعد.

import type { SupabaseClient } from "@supabase/supabase-js";
import { clampDiscount, countsInBalance, paymentsTotal, servicesTotal, visitTotal } from "../../domain/balance";
import { ageFromBirthYear, diffDays, todayAden } from "../../domain/dates";
import type {
  BalanceIndicator,
  Clinic,
  DailyClosing,
  DashboardData,
  DebtorRow,
  Doctor,
  ImportRow,
  ImportValidation,
  LedgerEntry,
  Patient,
  PatientSummary,
  Payment,
  PaymentKind,
  PaymentMethod,
  PaymentView,
  PublicUser,
  Service,
  Visit,
  VisitDetails,
  VisitRow,
  VisitService,
  VisitServiceView,
} from "../../types";
import {
  AppError,
  PAGE_SIZE,
  type Actor,
  type DebtorFilter,
  type Lookups,
  type PatientFilter,
  type PatientInput,
  type PaymentInput,
  type Repository,
  type Settings,
  type VisitFilter,
  type VisitInput,
} from "../repository";
import { createSupabaseAdminClient, generateTemporaryPassword, usernameToEmail } from "./admin-client";
import type { Database } from "./database.types";

type DB = Database;
type Row<T extends keyof DB["public"]["Tables"]> = DB["public"]["Tables"][T]["Row"];
type PatientsOverviewRow = DB["public"]["Views"]["patients_overview"]["Row"];

type PageResult<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null; count: number | null }>;

// Respect smaller API row limits by advancing only by the actual response length.
async function readPages<T>(load: (from: number, to: number) => PageResult<T>): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error, count } = await load(rows.length, rows.length + 499);
    if (error) throw toAppError(error);
    if (count === null || !data || (!data.length && count > rows.length))
      throw new AppError("CONFLICT", "تعذر تحميل جميع البيانات، أعد المحاولة");
    rows.push(...data);
    if (rows.length >= count) return rows;
  }
}

// Keep UUID filters within URL limits even for busy days.
async function byIds<T>(ids: string[], load: (batch: string[], from: number, to: number) => PageResult<T>): Promise<T[]> {
  const unique = [...new Set(ids)];
  const rows: T[] = [];
  for (let i = 0; i < unique.length; i += 100) {
    const batch = unique.slice(i, i + 100);
    rows.push(...await readPages<T>((from, to) => load(batch, from, to)));
  }
  return rows;
}

const timeFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Aden", hour: "2-digit", minute: "2-digit", hour12: false });
const timeOf = (iso: string) => timeFmt.format(new Date(iso));

const DEFAULT_MESSAGE: Record<AppError["code"], string> = {
  VALIDATION: "البيانات غير صحيحة",
  UNAUTHORIZED: "انتهت الجلسة، سجّل الدخول مرة أخرى",
  FORBIDDEN: "هذه العملية غير متاحة لصلاحيتك",
  NOT_FOUND: "العنصر غير موجود",
  CONFLICT: "تعارض في البيانات",
};

const CODES: AppError["code"][] = ["VALIDATION", "UNAUTHORIZED", "FORBIDDEN", "NOT_FOUND", "CONFLICT"];

/** يحوّل خطأ Postgres/PostgREST (من RPC أو استعلام) إلى AppError بالشكل الذي تتوقعه الواجهة */
function toAppError(err: { message?: string; code?: string } | null): AppError {
  const raw = err?.message ?? "";
  const i = raw.indexOf(":");
  const maybeCode = i >= 0 ? raw.slice(0, i) : raw;
  if (CODES.includes(maybeCode as AppError["code"])) {
    const rest = i >= 0 ? raw.slice(i + 1) : "";
    return new AppError(maybeCode as AppError["code"], rest || DEFAULT_MESSAGE[maybeCode as AppError["code"]]);
  }
  if (err?.code === "23505") return new AppError("CONFLICT", "القيمة مستخدمة مسبقًا");
  if (err?.code === "PGRST116" || err?.code === "PGRST204") return new AppError("NOT_FOUND", DEFAULT_MESSAGE.NOT_FOUND);
  if (err?.code === "42501") return new AppError("FORBIDDEN", DEFAULT_MESSAGE.FORBIDDEN);
  return new AppError("VALIDATION", raw || "حدث خطأ غير متوقع");
}

function assertNoError<T>(res: { data: T; error: { message?: string; code?: string } | null }): T {
  if (res.error) throw toAppError(res.error);
  return res.data;
}

function patientPattern(term: string) {
  return "%" + term.replace(/[\\%_*]/g, "\\$&").replace(/\s+/g, "%") + "%";
}
function mapClinic(r: Row<"centers">): Clinic {
  return {
    mapUrl: r.map_url ?? "",
    slug: r.slug ?? "",
    published: r.published,
    id: r.id,
    name: r.name,
    address: r.address,
    phone: r.phone,
    currency: r.base_currency,
    fileNumberStart: r.file_number_start,
  };
}

function mapDoctor(r: Row<"doctors">): Doctor {
  return { id: r.id, name: r.name, specialty: r.specialty, active: r.is_active };
}

function mapService(r: Row<"services">): Service {
  return { id: r.id, name: r.name, defaultPrice: r.default_price, active: r.is_active, isEntryFee: r.is_entry_fee };
}

function mapMethod(r: Row<"payment_methods">): PaymentMethod {
  return { id: r.id, name: r.name, active: r.is_active };
}

function mapProfile(r: Row<"profiles">): PublicUser {
  return { id: r.id, name: r.full_name, username: r.username, role: r.role, active: r.is_active };
}

function mapPatientOverview(r: PatientsOverviewRow): PatientSummary {
  return {
    id: r.id!,
    fileNumber: r.file_number!,
    name: r.full_name!,
    gender: r.gender!,
    birthYear: r.birth_year,
    phone: r.phone,
    area: r.area,
    notes: r.notes,
    createdAt: r.created_at!,
    createdBy: r.created_by ?? "",
    age: ageFromBirthYear(r.birth_year),
    balance: Number(r.balance ?? 0),
    indicator: (r.indicator ?? "settled") as BalanceIndicator,
  };
}

function mapPatient(r: Row<"patients">): Patient {
  return {
    id: r.id,
    fileNumber: r.file_number,
    name: r.full_name,
    gender: r.gender,
    birthYear: r.birth_year,
    phone: r.phone,
    area: r.area,
    notes: r.notes,
    createdAt: r.created_at,
    createdBy: r.created_by ?? "",
  };
}

function mapVisit(r: Row<"visits">): Visit {
  return {
    id: r.id,
    number: r.visit_no,
    patientId: r.patient_id,
    clinicId: r.clinic_id,
    doctorId: r.doctor_id ?? "",
    date: r.visit_date,
    status: r.status,
    discount: r.discount_amount,
    discountBy: r.discount_by,
    currency: r.currency,
    createdAt: r.created_at,
    createdBy: r.created_by ?? "",
    checkedInAt: r.checked_in_at,
    closedAt: r.closed_at,
    cancelledAt: r.cancelled_at,
    cancelReason: r.cancel_reason,
    cancelledBy: r.cancelled_by,
    treatmentPlanId: r.treatment_plan_id,
  };
}

function mapVisitService(r: Row<"visit_services">): VisitService {
  return {
    id: r.id,
    visitId: r.visit_id,
    serviceId: r.service_id,
    name: r.name_snapshot,
    price: r.price,
    addedBy: r.added_by ?? "",
    addedAt: r.added_at,
    cancelled: r.is_cancelled,
    cancelReason: r.cancel_reason,
  };
}

function mapPayment(r: Row<"payments">): Payment {
  return {
    id: r.id,
    patientId: r.patient_id,
    visitId: r.visit_id,
    kind: (r.kind === "settlement" ? "settlement" : "visit") as PaymentKind,
    amount: r.amount,
    currency: r.currency,
    methodId: r.method_id,
    receiptNo: r.receipt_no,
    note: r.note,
    createdAt: r.created_at,
    createdBy: r.created_by ?? "",
    cancelled: r.is_cancelled,
    cancelReason: r.cancel_reason,
    cancelledBy: r.cancelled_by,
  };
}

export class SupabaseRepository implements Repository {
  constructor(private db: SupabaseClient<DB>) {}

  // ———— مصادقة ————
  // المصادقة الفعلية (Supabase Auth) تتم في مسار /api/auth/login نفسه؛ هذه الدوال
  // تُستخدم فقط لقراءة ملف المستخدم الحالي من profiles.

  async authenticate(): Promise<PublicUser> {
    throw new AppError("VALIDATION", "استخدم Supabase Auth مباشرة لتسجيل الدخول");
  }

  async getUser(id: string): Promise<PublicUser | null> {
    const { data } = await this.db.from("profiles").select("*").eq("id", id).eq("is_active", true).maybeSingle();
    return data ? mapProfile(data) : null;
  }

  // ———— عيادة وقوائم مرجعية ————

  private clinicCache: Clinic | null = null;
  private async getClinicRow(): Promise<Row<"centers">> {
    const { data, error } = await this.db.from("centers").select("*").single();
    if (error || !data) throw toAppError(error ?? { message: "NOT_FOUND:تعذر العثور على بيانات العيادة" });
    return data;
  }
  private async getClinic(): Promise<Clinic> {
    if (this.clinicCache) return this.clinicCache;
    this.clinicCache = mapClinic(await this.getClinicRow());
    return this.clinicCache;
  }

  private doctorsCache: Row<"doctors">[] | null = null;
  private async getDoctorRows(): Promise<Row<"doctors">[]> {
    if (this.doctorsCache) return this.doctorsCache;
    const { data } = await this.db.from("doctors").select("*");
    const rows = data ?? [];
    this.doctorsCache = rows;
    return rows;
  }
  private async doctorName(id: string): Promise<string> {
    return (await this.getDoctorRows()).find((d) => d.id === id)?.name ?? "—";
  }

  private servicesCache: Row<"services">[] | null = null;
  private async getServiceRows(): Promise<Row<"services">[]> {
    if (this.servicesCache) return this.servicesCache;
    const { data } = await this.db.from("services").select("*");
    const rows = data ?? [];
    this.servicesCache = rows;
    return rows;
  }

  private methodsCache: Row<"payment_methods">[] | null = null;
  private async getMethodRows(): Promise<Row<"payment_methods">[]> {
    if (this.methodsCache) return this.methodsCache;
    const { data } = await this.db.from("payment_methods").select("*");
    const rows = data ?? [];
    this.methodsCache = rows;
    return rows;
  }
  private async methodName(id: string): Promise<string> {
    return (await this.getMethodRows()).find((m) => m.id === id)?.name ?? "—";
  }

  private profilesCache: Row<"profiles">[] | null = null;
  private async getProfileRows(): Promise<Row<"profiles">[]> {
    if (this.profilesCache) return this.profilesCache;
    const { data } = await this.db.from("profiles").select("*");
    const rows = data ?? [];
    this.profilesCache = rows;
    return rows;
  }
  private async userName(id: string | null): Promise<string> {
    if (!id) return "—";
    return (await this.getProfileRows()).find((p) => p.id === id)?.full_name ?? "—";
  }

  async getLookups(): Promise<Lookups> {
    const [clinicRow, doctors, services, methods, center] = await Promise.all([
      this.getClinicRow(),
      this.getDoctorRows(),
      this.getServiceRows(),
      this.getMethodRows(),
      centerData(this.db),
    ]);
    return {
      center,
      clinic: mapClinic(clinicRow),
      doctors: doctors.map(mapDoctor),
      services: services.map(mapService),
      paymentMethods: methods.map(mapMethod),
      nextFileNumber: clinicRow.next_file_number,
    };
  }

  // ———— الرئيسية ————

  async getDashboard(actor: Actor, date: string): Promise<DashboardData> {
    const agg = await this.db.rpc("dashboard", { p_date: date });
    const visitsRows = await this.db.from("visits").select("*").eq("visit_date", date);
    const data = assertNoError(agg) as {
      visitsCount: number;
      openCount: number;
      collected: number;
      admin?: { totalDebts: number; debtorsCount: number };
    };
    const rows = await this.toVisitRows(visitsRows.data ?? []);
    const dashboard: DashboardData = {
      date,
      visitsCount: data.visitsCount,
      openCount: data.openCount,
      collected: data.collected,
      newDebts: 0,
      todayVisits: rows.sort((a, b) => a.time.localeCompare(b.time)),
    };
    if (actor.role === "admin" && data.admin) dashboard.admin = data.admin;
    // newDebts الدقيق محسوب داخل daily_closing؛ الرئيسية تعرض closing.newDebts نفسه
    const closing = await this.getDailyClosing(date);
    dashboard.newDebts = closing.newDebts;
    return dashboard;
  }

  private async toVisitRows(rows: Row<"visits">[]): Promise<VisitRow[]> {
    if (rows.length === 0) return [];
    const ids = rows.map((v) => v.id);
    const [totals, pays, patients] = await Promise.all([
      byIds(ids, (batch, from, to) => this.db.from("visit_totals").select("visit_id,total", { count: "exact" })
        .in("visit_id", batch).order("visit_id").range(from, to)),
      byIds(ids, (batch, from, to) => this.db.from("payments").select("visit_id,amount", { count: "exact" })
        .in("visit_id", batch).eq("is_cancelled", false).order("id").range(from, to)),
      byIds(rows.map(v => v.patient_id), (batch, from, to) => this.db.from("patients").select("*", { count: "exact" })
        .in("id", batch).order("id").range(from, to)),
    ]);
    const totalsMap = new Map<string, { total: number }>((totals ?? []).map((t) => [t.visit_id ?? "", { total: t.total ?? 0 }]));
    const paidMap = new Map<string, number>();
    for (const p of pays ?? []) paidMap.set(p.visit_id!, (paidMap.get(p.visit_id!) ?? 0) + p.amount);
    const patMap = new Map<string, Row<"patients">>((patients ?? []).map((p: Row<"patients">) => [p.id, p]));

    // ترتيب الدور: يُحسب من كل زيارات اليوم (هذا الطابور) قبل أي فلترة بحث أو تصفّح صفحات،
    // فيبقى ثابتًا وصحيحًا مهما كان البحث الحالي أو رقم الصفحة المعروضة.
    const queueNoMap = new Map<string, number>();
    const units = await this.db.from("clinics").select("id,name");
    const byDoctor = new Map<string, Row<"visits">[]>();
    for (const v of rows) {
      if (v.status !== "scheduled" && v.status !== "open") continue;
      const arr = byDoctor.get(v.clinic_id) ?? [];
      arr.push(v);
      byDoctor.set(v.clinic_id, arr);
    }
    for (const arr of byDoctor.values()) {
      arr.sort((a, b) => a.queue_position - b.queue_position);
      arr.forEach((v, i) => queueNoMap.set(v.id, i + 1));
    }

    const out: VisitRow[] = [];
    for (const v of rows) {
      const t = totalsMap.get(v.id);
      const total = t ? t.total : 0;
      const paid = paidMap.get(v.id) ?? 0;
      const pat = patMap.get(v.patient_id);
      out.push({
        id: v.id,
        number: v.visit_no,
        date: v.visit_date,
        time: timeOf(v.checked_in_at ?? v.created_at),
        status: v.status,
        patientId: v.patient_id,
        patientName: pat?.full_name ?? "—",
        fileNumber: pat?.file_number ?? 0,
        doctorId: v.doctor_id ?? "",
        clinicName: (units.data?.length ?? 0) > 1 ? units.data?.find((k) => k.id === v.clinic_id)?.name : undefined,
        doctorName: v.doctor_id ? await this.doctorName(v.doctor_id) : "—",
        total,
        paid,
        remaining: total - paid,
        queueNo: queueNoMap.get(v.id) ?? null,
      });
    }
    return out;
  }

  // ———— المرضى ————

  async searchPatients(q: string) {
    const term = q.trim();
    if (!term) return { byFileNumber: null, byPhone: [], byName: [] };
    const digits = term.replace(/[^\d]/g, "");
    let byFileNumber: PatientSummary | null = null;
    if (/^\d{1,7}$/.test(digits)) {
      const { data } = await this.db.from("patients_overview").select("*").eq("file_number", Number(digits)).maybeSingle();
      byFileNumber = data ? mapPatientOverview(data) : null;
    }
    let byPhone: PatientSummary[] = [];
    if (digits.length >= 6) {
      const { data } = await this.db.from("patients_overview").select("*").ilike("phone", `%${digits}`);
      byPhone = (data ?? []).map(mapPatientOverview);
    }
    const byName: PatientSummary[] = [];
    if (/\p{L}/u.test(term)) {
      const { data, error } = await this.db
        .from("patients_overview")
        .select("*")
        .ilike("full_name", patientPattern(term))
        .order("full_name")
        .limit(50);
      if (error) throw toAppError(error);
      byName.push(
        ...(data ?? []).map(mapPatientOverview).filter((p) => p.id !== byFileNumber?.id && !byPhone.some((b) => b.id === p.id)),
      );
    }
    return { byFileNumber, byPhone, byName };
  }
  async listPatients(filter: PatientFilter) {
    let query = this.db.from("patients_overview").select("*", { count: "exact" });
    const q = filter.q?.trim();
    if (q) {
      const digits = q.replace(/[^\d]/g, "");
      if (/\p{L}/u.test(q)) query = query.ilike("full_name", patientPattern(q));
      else if (!digits) return { rows: [], total: 0, page: 1, pageCount: 1 };
      else
        query =
          digits.length <= 7 ? query.or(`file_number.eq.${digits},phone.ilike.%${digits}%`) : query.ilike("phone", `%${digits}%`);
    }
    if (filter.gender) query = query.eq("gender", filter.gender);
    if (filter.indicator) query = query.eq("indicator", filter.indicator);
    const sort = filter.sort ?? "name";
    if (sort === "fileNumber") query = query.order("file_number", { ascending: true });
    else if (sort === "balance") query = query.order("balance", { ascending: false });
    else query = query.order("full_name", { ascending: true });

    const page = Math.max(1, filter.page ?? 1);
    const { data, error, count } = await query.range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
    if (error) throw toAppError(error);
    const rows = (data ?? []).map(mapPatientOverview);
    const total = count ?? rows.length;
    return { rows, total, page, pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
  }

  async isFileNumberTaken(fileNumber: number, excludePatientId?: string) {
    let query = this.db.from("patients").select("id").eq("file_number", fileNumber);
    if (excludePatientId) query = query.neq("id", excludePatientId);
    const { data } = await query;
    return (data ?? []).length > 0;
  }

  async createPatient(_actor: Actor, input: PatientInput) {
    const age = input.age ?? undefined;
    const res = await this.db.rpc("create_patient", {
      p_full_name: input.name,
      p_gender: input.gender,
      p_age: age,
      p_phone: input.phone ?? undefined,
      p_area: input.area ?? undefined,
      p_notes: input.notes ?? undefined,
      p_file_number: input.fileNumber ?? undefined,
    });
    const row = assertNoError(res) as Row<"patients">;
    return this.getPatient(row.id);
  }

  async updatePatient(_actor: Actor, id: string, input: PatientInput) {
    const res = await this.db.rpc("update_patient", {
      p_patient_id: id,
      p_full_name: input.name,
      p_gender: input.gender,
      p_age: input.age ?? undefined,
      p_phone: input.phone ?? undefined,
      p_area: input.area ?? undefined,
      p_notes: input.notes ?? undefined,
      p_file_number: input.fileNumber ?? undefined,
    });
    const row = assertNoError(res) as Row<"patients">;
    return this.getPatient(row.id);
  }

  async getPatient(id: string): Promise<PatientSummary> {
    const { data, error } = await this.db.from("patients_overview").select("*").eq("id", id).maybeSingle();
    if (error || !data) throw toAppError(error ?? { message: "NOT_FOUND:المريض غير موجود" });
    return mapPatientOverview(data);
  }

  async getLedger(patientId: string): Promise<LedgerEntry[]> {
    const res = await this.db.rpc("patient_ledger", { p_patient_id: patientId });
    const rows = assertNoError(res) as {
      id: string;
      entry_date: string;
      entry_type: LedgerEntry["type"];
      doctor_name: string | null;
      details: string;
      debit: number;
      credit: number;
      balance_after: number;
      cancelled: boolean;
      cancel_reason: string | null;
      visit_id: string | null;
    }[];
    return rows.map((r) => ({
      id: r.id,
      date: r.entry_date,
      type: r.entry_type,
      doctorName: r.doctor_name,
      details: r.details,
      debit: r.debit,
      credit: r.credit,
      balanceAfter: r.balance_after,
      cancelled: r.cancelled,
      cancelReason: r.cancel_reason,
      visitId: r.visit_id,
    }));
  }

  async addOpeningBalance(_actor: Actor, patientId: string, input: { amount: number; note?: string | null }) {
    const res = await this.db.rpc("add_opening_balance", {
      p_patient_id: patientId,
      p_amount: input.amount,
      p_note: input.note ?? undefined,
    });
    assertNoError(res);
    return this.getPatient(patientId);
  }

  async addSettlement(_actor: Actor, patientId: string, input: PaymentInput) {
    const res = await this.db.rpc("add_settlement_once", {
      p_request_id: input.requestId!,
      p_patient_id: patientId,
      p_amount: input.amount,
      p_method_id: input.methodId,
      p_receipt_no: input.receiptNo ?? undefined,
      p_note: input.note ?? undefined,
    });
    assertNoError(res);
    return this.getPatient(patientId);
  }

  async listSettlements(patientId: string): Promise<PaymentView[]> {
    const { data, error } = await this.db
      .from("payments")
      .select("*")
      .eq("patient_id", patientId)
      .eq("kind", "settlement")
      .order("created_at", { ascending: false });
    if (error) throw toAppError(error);
    const out: PaymentView[] = [];
    for (const r of data ?? []) {
      const p = mapPayment(r);
      out.push({ ...p, methodName: await this.methodName(p.methodId), createdByName: await this.userName(p.createdBy) });
    }
    return out;
  }

  async editSettlement(_actor: Actor, paymentId: string, input: PaymentInput) {
    const res = await this.db.rpc("correct_settlement", {
      p_reason: input.reason ?? undefined,
      p_payment_id: paymentId,
      p_amount: input.amount,
      p_method_id: input.methodId,
      p_receipt_no: input.receiptNo ?? undefined,
      p_note: input.note ?? undefined,
    });
    const patientId = assertNoError(res) as unknown as string;
    return this.getPatient(patientId);
  }

  // ———— الزيارات ————

  async listVisits(filter: VisitFilter) {
    const all = await readPages((from, to) => {
      let query = this.db.from("visits").select("*", { count: "exact" }).eq("visit_date", filter.date);
      if (filter.clinicId) query = query.eq("clinic_id", filter.clinicId);
      return query.order("id").range(from, to);
    });
    const data = (all ?? []).filter(
      (v) => (!filter.status || v.status === filter.status) && (!filter.doctorId || v.doctor_id === filter.doctorId),
    );
    const ids = new Set(data.map((v) => v.id));
    let rows = (await this.toVisitRows(all ?? []))
      .filter((v) => ids.has(v.id))
      .sort((a, b) => (filter.clinicId ? (a.queueNo ?? Infinity) - (b.queueNo ?? Infinity) : a.time.localeCompare(b.time)));

    const q = filter.q?.trim();
    if (q) {
      const digits = q.replace(/[^\d]/g, "");
      rows = rows.filter((r) => String(r.fileNumber) === digits || r.patientName.includes(q));
    }

    // محصّل اليوم هنا = دفعات زيارات اليوم المعروضة فقط (بنفس فلتر الطبيب/الحالة)، وليس كل دفعات
    // العيادة في هذا التاريخ — سداد الديون العامة (settlement) له رقمه الخاص في الإقفال اليومي.
    const collected = rows.reduce((sum, row) => sum + row.paid, 0);

    const total = rows.length;
    const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const page = Math.min(Math.max(1, filter.page ?? 1), pageCount);
    const paged = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    return {
      rows: paged,
      summary: {
        count: rows.filter((v) => v.status !== "cancelled").length,
        open: rows.filter((v) => v.status === "open").length,
        collected,
      },
      total,
      page,
      pageCount,
    };
  }

  async createVisit(_actor: Actor, input: VisitInput): Promise<VisitDetails> {
    if (!input.clinicId) throw new AppError("VALIDATION", "اختر العيادة");
    const { requestId, ...payload } = input;
    const visitId = assertNoError(await this.db.rpc("register_visit_once", {
      p_request_id: requestId,
      p_input: payload as unknown as import("./database.types").Json,
    }));
    return this.details(visitId as string);
  }

  private async details(visitId: string): Promise<VisitDetails> {
    const { data: visitRow, error } = await this.db.from("visits").select("*").eq("id", visitId).maybeSingle();
    if (error || !visitRow) throw toAppError(error ?? { message: "NOT_FOUND:الزيارة غير موجودة" });
    const serviceRows = assertNoError(await this.db.from("visit_services").select("*").eq("visit_id", visitId));
    const paymentRows = assertNoError(await this.db.from("payments").select("*").eq("visit_id", visitId));
    const clinic = await this.getClinic();
    const visit = mapVisit(visitRow);
    const patient = await this.getPatient(visit.patientId);
    const doctorRow = (await this.getDoctorRows()).find((d) => d.id === visit.doctorId);
    const doctor = doctorRow ? mapDoctor(doctorRow) : { id: visit.doctorId, name: "—", specialty: "", active: false };

    const services: VisitServiceView[] = [];
    for (const r of serviceRows ?? []) services.push({ ...mapVisitService(r), addedByName: await this.userName(r.added_by) });
    const payments: PaymentView[] = [];
    for (const r of paymentRows ?? []) {
      const p = mapPayment(r);
      payments.push({ ...p, methodName: await this.methodName(p.methodId), createdByName: await this.userName(p.createdBy) });
    }

    const sTotal = servicesTotal(services);
    const discount = clampDiscount(visit.discount, sTotal);
    const total = visitTotal(visit, services);
    const paid = paymentsTotal(payments);

    let queueNo: number | null = null;
    if (visit.status === "scheduled" || visit.status === "open") {
      const { data: siblings } = await this.db
        .from("visits")
        .select("id, queue_position")
        .eq("clinic_id", visitRow.clinic_id)
        .eq("visit_date", visit.date)
        .in("status", ["scheduled", "open"]);
      const sorted = (siblings ?? []).slice().sort((a, b) => a.queue_position - b.queue_position);
      const idx = sorted.findIndex((s) => s.id === visit.id);
      queueNo = idx >= 0 ? idx + 1 : null;
    }

    return {
      visit,
      patient,
      doctor,
      services,
      payments,
      totals: { services: sTotal, discount, total, paid, remaining: total - paid },
      createdByName: await this.userName(visit.createdBy),
      clinic,
      queueNo,
    };
  }

  async getVisit(id: string) {
    return this.details(id);
  }

  async checkInVisit(_actor: Actor, id: string) {
    assertNoError(await this.db.rpc("check_in_visit", { p_visit_id: id }));
    return this.details(id);
  }

  async moveVisit(_actor: Actor, visitId: string, direction: "up" | "down") {
    assertNoError(await this.db.rpc("move_visit", { p_visit_id: visitId, p_direction: direction }));
  }

  async reorderVisit(_actor: Actor, visitId: string, prevVisitId: string | null, nextVisitId: string | null) {
    assertNoError(
      await this.db.rpc("reorder_visit", { p_visit_id: visitId, p_prev_visit_id: prevVisitId, p_next_visit_id: nextVisitId }),
    );
  }

  async closeVisit(_actor: Actor, id: string) {
    assertNoError(await this.db.rpc("close_visit", { p_visit_id: id }));
    return this.details(id);
  }

  async cancelVisit(_actor: Actor, id: string, reason: string) {
    assertNoError(await this.db.rpc("cancel_visit", { p_visit_id: id, p_reason: reason }));
    return this.details(id);
  }

  async addVisitService(_actor: Actor, visitId: string, input: { serviceId: string; price: number }) {
    assertNoError(
      await this.db.rpc("add_visit_service", { p_visit_id: visitId, p_service_id: input.serviceId, p_price: input.price }),
    );
    return this.details(visitId);
  }

  async updateVisitService(_actor: Actor, visitId: string, serviceRowId: string, input: { price: number }) {
    assertNoError(
      await this.db.rpc("update_visit_service_price", { p_visit_id: visitId, p_row_id: serviceRowId, p_price: input.price }),
    );
    return this.details(visitId);
  }

  async cancelVisitService(_actor: Actor, visitId: string, serviceRowId: string, reason: string) {
    assertNoError(await this.db.rpc("cancel_visit_service", { p_visit_id: visitId, p_row_id: serviceRowId, p_reason: reason }));
    return this.details(visitId);
  }

  async setDiscount(_actor: Actor, visitId: string, input: { value: number; type: "amount" | "percent" }) {
    assertNoError(await this.db.rpc("set_visit_discount", { p_visit_id: visitId, p_value: input.value, p_type: input.type }));
    return this.details(visitId);
  }

  async addVisitPayment(_actor: Actor, visitId: string, input: PaymentInput) {
    assertNoError(
      await this.db.rpc("add_payment_once", {
        p_request_id: input.requestId!,
        p_visit_id: visitId,
        p_amount: input.amount,
        p_method_id: input.methodId,
        p_receipt_no: input.receiptNo ?? undefined,
        p_note: input.note ?? undefined,
      }),
    );
    return this.details(visitId);
  }

  async cancelPayment(_actor: Actor, paymentId: string, reason: string) {
    const res = await this.db.rpc("cancel_payment", { p_payment_id: paymentId, p_reason: reason });
    const rows = assertNoError(res) as { patient_id: string; visit_id: string | null }[];
    const row = rows[0];
    return { patientId: row.patient_id, visitId: row.visit_id };
  }

  // ———— المدينون ————

  async listDebtors(filter: DebtorFilter) {
    const today = todayAden();
    const kind = filter.kind === "credit" ? "credit" : "debt";
    const { data, error } = await this.db.from("patients_overview").select("*").eq("indicator", kind);
    if (error) throw toAppError(error);
    const all: DebtorRow[] = (data ?? []).map((r) => ({
      patientId: r.id!,
      fileNumber: r.file_number!,
      name: r.full_name!,
      phone: r.phone,
      balance: Number(r.balance ?? 0),
      lastVisit: r.last_visit,
      lastClinic: r.last_clinic,
      lastPayment: r.last_payment,
    }));
    const total = all.reduce((s, r) => s + r.balance, 0);
    const count = all.length;

    let list = all;
    const q = filter.q?.trim();
    if (q) {
      const digits = q.replace(/[^\d]/g, "");
      list = list.filter(
        (r) => String(r.fileNumber) === digits || (digits.length >= 4 && (r.phone ?? "").includes(digits)) || r.name.includes(q),
      );
    }
    if (filter.inactiveDays) {
      const n = filter.inactiveDays;
      list = list.filter((r) => {
        const ref = r.lastPayment ?? r.lastVisit;
        return !ref || diffDays(ref, today) > n;
      });
    }
    // الديون: الأعلى مبلغًا أولًا (balance موجب). الأرصدة الدائنة: الأكبر دائنيةً أولًا (balance سالب فيُرتب تصاعديًا)
    list =
      filter.sort === "oldest"
        ? [...list].sort((a, b) => (a.lastPayment ?? "0000").localeCompare(b.lastPayment ?? "0000"))
        : kind === "credit"
          ? [...list].sort((a, b) => a.balance - b.balance)
          : [...list].sort((a, b) => b.balance - a.balance);

    const matchCount = list.length;
    if (filter.all) return { rows: list, total, count, matchCount, page: 1, pageCount: 1 };
    const pageCount = Math.max(1, Math.ceil(matchCount / PAGE_SIZE));
    const page = Math.min(Math.max(1, filter.page ?? 1), pageCount);
    const paged = list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    return { rows: paged, total, count, matchCount, page, pageCount };
  }

  // ———— الإقفال اليومي ————

  async getDailyClosing(date: string, clinicId?: string, doctorId?: string): Promise<DailyClosing> {
    const res = await this.db.rpc("daily_closing", { p_date: date, p_clinic_id: clinicId, p_doctor_id: doctorId });
    const r = assertNoError(res) as {
      date: string;
      visitsCount: number;
      servicesTotal: number;
      discountsTotal: number;
      collected: number;
      collectedFromToday: number;
      collectedFromPrevious: number;
      newDebts: number;
      byMethod: { methodId: string; name: string; amount: number; count: number }[];
      byDoctor: { doctorId: string; name: string; visits: number; services: number }[];
      discountsByUser: { userId: string; name: string; amount: number; count: number }[];
      directCount: number;
      transactions: DailyClosing["transactions"];
      byClinic: DailyClosing["byClinic"];
      settlements: number;
    };
    const openRows = await readPages((from, to) => this.db.from("visits").select("*", { count: "exact" })
      .eq("visit_date", date).eq("status", "open").order("id").range(from, to));
    const openVisits = await this.toVisitRows(
      (openRows ?? []).filter((v) => (!clinicId || v.clinic_id === clinicId) && (!doctorId || v.doctor_id === doctorId)),
    );
    return {
      date: r.date,
      byClinic: r.byClinic,
      settlements: r.settlements,
      visitsCount: r.visitsCount,
      servicesTotal: r.servicesTotal,
      discountsTotal: r.discountsTotal,
      collected: r.collected,
      collectedFromToday: r.collectedFromToday,
      collectedFromPrevious: r.collectedFromPrevious,
      newDebts: r.newDebts,
      byMethod: r.byMethod ?? [],
      discountsByUser: r.discountsByUser ?? [],
      byDoctor: r.byDoctor ?? [],
      openVisits,
      directCount: r.directCount,
      transactions: r.transactions ?? [],
    };
  }

  // ———— الإعدادات ————

  async getSettings(): Promise<Settings> {
    const [clinicRow, doctors, services, methods, profiles] = await Promise.all([
      this.getClinicRow(),
      this.getDoctorRows(),
      this.getServiceRows(),
      this.getMethodRows(),
      this.getProfileRows(),
    ]);
    const paths = doctors.flatMap((d) => (d.photo?.startsWith(clinicRow.id + "/") ? [d.photo] : []));
    const urls = new Map<string, string>();
    if (paths.length) {
      const signed = await this.db.storage.from("doctor-photos").createSignedUrls(paths, 3600);
      for (const item of signed.data ?? []) if (item.path && item.signedUrl) urls.set(item.path, item.signedUrl);
    }
    return {
      clinic: mapClinic(clinicRow),
      doctors: doctors.map((d) => ({
        ...mapDoctor(d),
        bio: d.bio ?? "",
        visible: d.visible,
        photoUrl: d.photo ? urls.get(d.photo) : undefined,
      })),
      services: services.map(mapService),
      paymentMethods: methods.map(mapMethod),
      users: profiles.map(mapProfile),
    };
  }

  async updateClinic(_actor: Actor, input: Partial<Omit<Clinic, "id">>) {
    const patch: Partial<Row<"centers">> = {};
    if (input.name !== undefined) patch.name = input.name;
    if (input.address !== undefined) patch.address = input.address;
    if (input.mapUrl !== undefined) patch.map_url = input.mapUrl || null;
    if (input.published !== undefined) patch.published = input.published;
    if (input.phone !== undefined) patch.phone = input.phone;
    if (input.currency !== undefined) patch.base_currency = input.currency;
    if (input.fileNumberStart !== undefined) patch.file_number_start = input.fileNumberStart;
    // لازم .eq("id", ...) صريح: بدون أي شرط WHERE يرفضه Postgres (إضافة أمان ضد
    // تحديث كل الصفوف بالخطأ)، وأيضًا نحصر التحديث بعيادة الـ actor الحالية فقط
    // بدل الاعتماد على RLS وحدها لعملية UPDATE.
    const current = await this.getClinicRow();
    if (input.slug !== undefined || input.published !== undefined) patch.slug = resolveSlug(current, input);
    const { data, error } = await this.db.from("centers").update(patch).eq("id", current.id).select("*").single();
    if (error?.code === "23505") throw new AppError("CONFLICT", "رابط المركز مستخدم، اختر رابطًا آخر");
    if (error || !data) throw toAppError(error ?? { message: "NOT_FOUND" });
    this.clinicCache = null;
    return mapClinic(data);
  }

  async saveService(_actor: Actor, input: Partial<Service> & { name: string; defaultPrice: number }) {
    this.servicesCache = null;
    if (input.id) {
      const patch: Partial<Row<"services">> = { name: input.name, default_price: input.defaultPrice };
      if (input.active !== undefined) patch.is_active = input.active;
      const { data, error } = await this.db.from("services").update(patch).eq("id", input.id).select("*").single();
      if (error || !data) throw toAppError(error);
      if (input.isEntryFee) assertNoError(await this.db.rpc("set_entry_fee", { p_service_id: input.id }));
      const { data: fresh } = await this.db.from("services").select("*").eq("id", input.id).single();
      return mapService(fresh ?? data);
    }
    const clinic = await this.getClinicRow();
    const { data, error } = await this.db
      .from("services")
      .insert({ center_id: clinic.id, name: input.name, default_price: input.defaultPrice, is_active: input.active ?? true })
      .select("*")
      .single();
    if (error || !data) throw toAppError(error);
    if (input.isEntryFee) {
      assertNoError(await this.db.rpc("set_entry_fee", { p_service_id: data.id }));
      const { data: fresh } = await this.db.from("services").select("*").eq("id", data.id).single();
      return mapService(fresh ?? data);
    }
    return mapService(data);
  }

  async saveDoctor(_actor: Actor, input: import("@/lib/types").DoctorInput) {
    const center = await this.getClinicRow();
    const storage = this.db.storage.from("doctor-photos");
    const patch: Partial<Row<"doctors">> = {
      name: input.name,
      specialty: input.specialty,
      is_active: input.active,
      bio: input.bio,
      visible: input.visible,
    };
    let previous: string | null = null;
    if (input.photoData !== undefined) {
      if (input.id) {
        const old = await this.db.from("doctors").select("photo").eq("id", input.id).single();
        if (old.error || !old.data) throw toAppError(old.error);
        previous = old.data.photo;
      }
      patch.photo = null;
      if (input.photoData) {
        const bytes = Buffer.from(input.photoData, "base64");
        if (bytes.toString("ascii", 0, 4) !== "RIFF" || bytes.toString("ascii", 8, 12) !== "WEBP" || bytes.length > 524288)
          throw new AppError("VALIDATION", "الصورة غير صالحة");
        patch.photo = center.id + "/" + crypto.randomUUID() + ".webp";
        const upload = await storage.upload(patch.photo, bytes, { contentType: "image/webp" });
        if (upload.error) throw new AppError("VALIDATION", "تعذّر رفع الصورة");
      }
    }
    const query = input.id
      ? this.db.from("doctors").update(patch).eq("id", input.id)
      : this.db.from("doctors").insert({ ...patch, center_id: center.id, name: input.name });
    const { data, error } = await query.select("*").single();
    if (error || !data) {
      if (patch.photo) await storage.remove([patch.photo]);
      throw toAppError(error);
    }
    if (previous?.startsWith(center.id + "/")) await storage.remove([previous]);
    this.doctorsCache = null;
    return mapDoctor(data);
  }

  async savePaymentMethod(_actor: Actor, input: Partial<PaymentMethod> & { name: string }) {
    this.methodsCache = null;
    if (input.id) {
      const patch: Partial<Row<"payment_methods">> = { name: input.name };
      if (input.active !== undefined) patch.is_active = input.active;
      const { data, error } = await this.db.from("payment_methods").update(patch).eq("id", input.id).select("*").single();
      if (error || !data) throw toAppError(error);
      return mapMethod(data);
    }
    const clinic = await this.getClinicRow();
    const { data, error } = await this.db
      .from("payment_methods")
      .insert({ center_id: clinic.id, name: input.name, is_active: input.active ?? true })
      .select("*")
      .single();
    if (error || !data) throw toAppError(error);
    return mapMethod(data);
  }

  async saveUser(
    actor: Actor,
    input: { id?: string; name: string; username: string; role: "admin" | "receptionist"; active?: boolean; password?: string },
  ) {
    if (input.id && input.id === actor.id && (input.active === false || input.role !== "admin")) {
      throw new AppError("CONFLICT", "لا يمكنك إيقاف حسابك أو تغيير صلاحيتك");
    }
    const admin = createSupabaseAdminClient();
    const username = input.username.trim().toLowerCase();

    if (input.id) {
      const { data, error } = await this.db
        .from("profiles")
        .update({
          full_name: input.name.trim(),
          username,
          role: input.role,
          ...(input.active !== undefined ? { is_active: input.active } : {}),
        })
        .eq("id", input.id)
        .select("*")
        .single();
      if (error || !data) throw toAppError(error);
      this.profilesCache = null;
      return mapProfile(data);
    }

    if (!input.password || input.password.length < 6) throw new AppError("VALIDATION", "كلمة المرور 6 أحرف على الأقل");
    const clinic = await this.getClinicRow();
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email: usernameToEmail(username),
      password: input.password,
      email_confirm: true,
    });
    if (createErr || !created?.user)
      throw toAppError({
        message: createErr?.message?.includes("already") ? "CONFLICT:اسم المستخدم مستخدم مسبقًا" : createErr?.message,
      });
    const { data: profile, error: profileErr } = await admin
      .from("profiles")
      .insert({
        id: created.user.id,
        center_id: clinic.id,
        full_name: input.name.trim(),
        username,
        role: input.role,
        is_active: input.active ?? true,
      })
      .select("*")
      .single();
    if (profileErr || !profile) throw toAppError(profileErr);
    this.profilesCache = null;
    return mapProfile(profile);
  }

  async resetPassword(_actor: Actor, userId: string) {
    const admin = createSupabaseAdminClient();
    const temporaryPassword = generateTemporaryPassword();
    const { error } = await admin.auth.admin.updateUserById(userId, { password: temporaryPassword });
    if (error) throw toAppError({ message: "NOT_FOUND:المستخدم غير موجود" });
    return { temporaryPassword };
  }

  // يغيّر المستخدم كلمة مروره بنفسه عبر جلسته الخاصة (بدون مفتاح الخدمة): نتحقق من
  // كلمة المرور الحالية بإعادة تسجيل الدخول بها، ثم نحدّث الجلسة نفسها بالجديدة.
  async changeOwnPassword(actor: Actor, currentPassword: string, newPassword: string) {
    const { data: profile } = await this.db.from("profiles").select("username").eq("id", actor.id).maybeSingle();
    if (!profile) throw new AppError("NOT_FOUND", "المستخدم غير موجود");
    const { error: verifyErr } = await this.db.auth.signInWithPassword({
      email: usernameToEmail(profile.username),
      password: currentPassword,
    });
    if (verifyErr) throw new AppError("UNAUTHORIZED", "كلمة المرور الحالية غير صحيحة");
    const { error: updateErr } = await this.db.auth.updateUser({ password: newPassword });
    if (updateErr) throw toAppError(updateErr);
  }

  // ———— الاستيراد ————

  async validateImport(rows: ImportRow[]): Promise<ImportValidation> {
    const { data: existing } = await this.db.from("patients").select("file_number");
    const existingSet = new Set((existing ?? []).map((p) => p.file_number));
    const seen = new Map<number, number>();
    rows.forEach((r) => {
      if (r.fileNumber != null) seen.set(r.fileNumber, (seen.get(r.fileNumber) ?? 0) + 1);
    });
    const out = rows.map((row, index) => {
      const errors: string[] = [];
      if (!row.name?.trim()) errors.push("الاسم مطلوب");
      if (row.gender !== "male" && row.gender !== "female") errors.push("الجنس مطلوب (ذكر / أنثى)");
      if (!Number.isInteger(row.amount) || row.amount <= 0) errors.push("المبلغ يجب أن يكون رقمًا أكبر من صفر");
      if (row.age != null && (row.age < 0 || row.age > 120)) errors.push("العمر غير منطقي");
      if (row.fileNumber != null) {
        if (!Number.isInteger(row.fileNumber) || row.fileNumber <= 0) errors.push("رقم الملف غير صحيح");
        else if ((seen.get(row.fileNumber) ?? 0) > 1) errors.push(`رقم الملف ${row.fileNumber} مكرر داخل الملف`);
        else if (existingSet.has(row.fileNumber)) errors.push(`رقم الملف ${row.fileNumber} موجود مسبقًا في النظام`);
      }
      return { index, row, errors };
    });
    const invalidCount = out.filter((r) => r.errors.length).length;
    return { rows: out, validCount: out.length - invalidCount, invalidCount };
  }

  async runImport(_actor: Actor, rows: ImportRow[]) {
    const v = await this.validateImport(rows);
    const valid = v.rows.filter((r) => !r.errors.length).map((r) => r.row);
    const res = await this.db.rpc("import_opening_balances", { p_rows: valid as unknown as import("./database.types").Json });
    const r = assertNoError(res) as { imported: number; total: number };
    return { imported: r.imported, total: v.rows.length };
  }

  async resetDemoData(): Promise<void> {
    throw new AppError("VALIDATION", "إعادة ضبط التجربة غير متاحة في وضع Supabase");
  }
}
