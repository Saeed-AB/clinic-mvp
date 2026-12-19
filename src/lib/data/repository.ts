// العقد الوحيد بين الـ API ومصدر البيانات.
// اليوم ينفذه MockRepository، ولاحقًا SupabaseRepository بنفس الدوال، والواجهة لا تتغير.

import type {
  BalanceIndicator,
  Clinic,
  DailyClosing,
  DashboardData,
  DebtorRow,
  Doctor,
  Gender,
  ImportRow,
  ImportValidation,
  LedgerEntry,
  PatientSummary,
  PaymentMethod,
  PaymentView,
  PublicUser,
  Role,
  Service,
  VisitDetails,
  VisitRow,
  VisitStatus,
} from "../types";

/** الحد الأقصى لعدد العناصر في صفحة واحدة لأي قائمة (مرضى/زيارات/مديونون) */
export const PAGE_SIZE = 15;

export class AppError extends Error {
  constructor(
    public code: "NOT_FOUND" | "FORBIDDEN" | "CONFLICT" | "VALIDATION" | "UNAUTHORIZED",
    message: string,
  ) {
    super(message);
  }
}

export interface Actor {
  id: string;
  role: Role;
  name: string;
}

export interface PatientInput {
  name: string;
  gender: Gender;
  age?: number | null;
  phone?: string | null;
  area?: string | null;
  notes?: string | null;
  fileNumber?: number | null;
}

export interface PaymentInput {
  requestId?: string;
  reason?: string;
  amount: number;
  methodId: string;
  receiptNo?: string | null;
  note?: string | null;
}

export interface VisitInput {
  requestId: string;
  clinicId?: string;
  patientId?: string | null;
  newPatient?: PatientInput | null;
  date: string;
  doctorId: string;
  services: { serviceId: string; price: number }[];
  payment?: PaymentInput | null;
}

export interface VisitFilter {
  clinicId?: string;
  date: string;
  status?: VisitStatus | null;
  doctorId?: string | null;
  q?: string | null;
  page?: number | null;
}

export interface DebtorFilter {
  q?: string | null;
  sort?: "amount" | "oldest" | null;
  inactiveDays?: number | null;
  page?: number | null;
  /** تجاهل الصفحات وإرجاع كل النتائج (للتصدير فقط) */
  all?: boolean | null;
  /** المدينون (افتراضي) أو أصحاب الأرصدة الدائنة (مرضى دفعوا أكثر من المستحق) */
  kind?: "debt" | "credit" | null;
}

export interface PatientFilter {
  q?: string | null;
  gender?: Gender | null;
  indicator?: BalanceIndicator | null;
  sort?: "name" | "fileNumber" | "balance" | null;
  page?: number | null;
}

export interface Settings {
  clinic: Clinic;
  services: Service[];
  doctors: Doctor[];
  paymentMethods: PaymentMethod[];
  users: PublicUser[];
}

export interface Lookups {
  center?: import("../domain/center").CenterData;
  clinic: Clinic;
  services: Service[];
  doctors: Doctor[];
  paymentMethods: PaymentMethod[];
  nextFileNumber: number;
}

export interface Repository {
  authenticate(username: string, password: string): Promise<PublicUser>;
  getUser(id: string): Promise<PublicUser | null>;

  getLookups(): Promise<Lookups>;
  getDashboard(actor: Actor, date: string): Promise<DashboardData>;

  searchPatients(
    q: string,
  ): Promise<{ byFileNumber: PatientSummary | null; byPhone: PatientSummary[]; byName: PatientSummary[] }>;
  listPatients(filter: PatientFilter): Promise<{ rows: PatientSummary[]; total: number; page: number; pageCount: number }>;
  isFileNumberTaken(fileNumber: number, excludePatientId?: string): Promise<boolean>;
  createPatient(actor: Actor, input: PatientInput): Promise<PatientSummary>;
  updatePatient(actor: Actor, id: string, input: PatientInput): Promise<PatientSummary>;
  getPatient(id: string): Promise<PatientSummary>;
  getLedger(patientId: string): Promise<LedgerEntry[]>;
  addOpeningBalance(actor: Actor, patientId: string, input: { amount: number; note?: string | null }): Promise<PatientSummary>;
  addSettlement(actor: Actor, patientId: string, input: PaymentInput): Promise<PatientSummary>;
  /** سجل دفعات السداد العام لمريض معيّن (غير مرتبطة بزيارة)، من الأحدث للأقدم */
  listSettlements(patientId: string): Promise<PaymentView[]>;
  /** تعديل دفعة سداد عام غير ملغاة (المبلغ/طريقة الدفع/السند/الملاحظة) */
  editSettlement(actor: Actor, paymentId: string, input: PaymentInput): Promise<PatientSummary>;

  listVisits(filter: VisitFilter): Promise<{
    rows: VisitRow[];
    summary: { count: number; open: number; collected: number };
    total: number;
    page: number;
    pageCount: number;
  }>;
  createVisit(actor: Actor, input: VisitInput): Promise<VisitDetails>;
  getVisit(id: string): Promise<VisitDetails>;
  checkInVisit(actor: Actor, id: string): Promise<VisitDetails>;
  closeVisit(actor: Actor, id: string): Promise<VisitDetails>;
  cancelVisit(actor: Actor, id: string, reason: string): Promise<VisitDetails>;
  addVisitService(actor: Actor, visitId: string, input: { serviceId: string; price: number }): Promise<VisitDetails>;
  updateVisitService(actor: Actor, visitId: string, serviceRowId: string, input: { price: number }): Promise<VisitDetails>;
  cancelVisitService(actor: Actor, visitId: string, serviceRowId: string, reason: string): Promise<VisitDetails>;
  setDiscount(actor: Actor, visitId: string, input: { value: number; type: "amount" | "percent" }): Promise<VisitDetails>;
  addVisitPayment(actor: Actor, visitId: string, input: PaymentInput): Promise<VisitDetails>;
  cancelPayment(actor: Actor, paymentId: string, reason: string): Promise<{ patientId: string; visitId: string | null }>;
  moveVisit(actor: Actor, visitId: string, direction: "up" | "down"): Promise<void>;
  /** إعادة ترتيب الدور بالسحب والإفلات: وضع الزيارة بين زيارتين محددتين (أي منهما قد تكون null لحافة القائمة) */
  reorderVisit(actor: Actor, visitId: string, prevVisitId: string | null, nextVisitId: string | null): Promise<void>;

  /** قائمة المدينين، أو أصحاب الأرصدة الدائنة عند filter.kind === "credit" */
  listDebtors(
    filter: DebtorFilter,
  ): Promise<{ rows: DebtorRow[]; total: number; count: number; matchCount: number; page: number; pageCount: number }>;
  getDailyClosing(date: string, clinicId?: string, doctorId?: string): Promise<DailyClosing>;

  getSettings(): Promise<Settings>;
  updateClinic(actor: Actor, input: Partial<Omit<Clinic, "id">>): Promise<Clinic>;
  saveService(actor: Actor, input: Partial<Service> & { name: string; defaultPrice: number }): Promise<Service>;
  saveDoctor(actor: Actor, input: import("@/lib/types").DoctorInput): Promise<Doctor>;
  savePaymentMethod(actor: Actor, input: Partial<PaymentMethod> & { name: string }): Promise<PaymentMethod>;
  saveUser(
    actor: Actor,
    input: { id?: string; name: string; username: string; role: Role; active?: boolean; password?: string },
  ): Promise<PublicUser>;
  resetPassword(actor: Actor, userId: string): Promise<{ temporaryPassword: string }>;
  /** يغيّر المستخدم كلمة مروره بنفسه، بعد التحقق من كلمة المرور الحالية */
  changeOwnPassword(actor: Actor, currentPassword: string, newPassword: string): Promise<void>;

  validateImport(rows: ImportRow[]): Promise<ImportValidation>;
  runImport(actor: Actor, rows: ImportRow[]): Promise<{ imported: number; total: number }>;

  resetDemoData(): Promise<void>;
}
