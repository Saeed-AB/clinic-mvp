// مخططات zod مشتركة بين النماذج في الواجهة والتحقق في الـ Route Handlers.

import { z } from "zod";

const money = z.coerce.number({ invalid_type_error: "أدخل رقمًا صحيحًا" }).int("المبلغ بدون كسور").min(0, "المبلغ لا يكون سالبًا");

const positiveMoney = z.coerce
  .number({ invalid_type_error: "أدخل رقمًا صحيحًا" })
  .int("المبلغ بدون كسور")
  .positive("المبلغ يجب أن يكون أكبر من صفر");

const optionalText = z
  .string()
  .trim()
  .max(500)
  .optional()
  .nullable()
  .transform((v) => (v ? v : null));

const optionalInt = z.preprocess(
  (v) => (v === "" || v === undefined || v === null ? null : Number(v)),
  z.number({ invalid_type_error: "أدخل رقمًا" }).int().nullable(),
);

export const phoneSchema = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((v) => (v ? v : null))
  .refine((v) => !v || /^[\d+\s-]{6,15}$/.test(v), "رقم الجوال غير صحيح");

export const patientSchema = z.object({
  name: z
    .string({ required_error: "الاسم مطلوب" })
    .trim()
    .min(1, "الاسم مطلوب")
    .refine((v) => v.split(/\s+/).filter(Boolean).length >= 2, "اكتب الاسم الرباعي (اسمان على الأقل)"),
  gender: z.enum(["male", "female"], { errorMap: () => ({ message: "اختر الجنس" }) }),
  age: optionalInt.refine((v) => v == null || (v >= 0 && v <= 120), "العمر بين 0 و 120"),
  phone: phoneSchema,
  area: optionalText,
  notes: optionalText,
  fileNumber: optionalInt.refine((v) => v == null || v > 0, "رقم الملف غير صحيح"),
});
export type PatientForm = z.input<typeof patientSchema>;

export const settlementEditSchema = z.object({
  reason: z.string().trim().max(300).optional(),
  amount: positiveMoney,
  methodId: z.string().min(1, "اختر طريقة الدفع"),
  receiptNo: optionalText,
  note: optionalText,
});

export const paymentSchema = settlementEditSchema.omit({ reason: true }).extend({ requestId: z.string().uuid() });

export const visitSchema = z
  .object({
    requestId: z.string().uuid("حدّث الصفحة ثم أعد فتح الزيارة"),
    patientId: z.string().optional().nullable(),
    newPatient: patientSchema.optional().nullable(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "التاريخ غير صحيح"),
    clinicId: z.string().uuid().optional(),
    doctorId: z.string(),
    services: z.array(z.object({ serviceId: z.string().min(1), price: money })).default([]),
    payment: paymentSchema.optional().nullable(),
  })
  .refine((v) => Boolean(v.patientId) !== Boolean(v.newPatient), { message: "اختر المريض أو أضف مريضًا جديدًا", path: ["patientId"] });

export const serviceLineSchema = z.object({ serviceId: z.string().min(1, "اختر الخدمة"), price: money });
export const priceSchema = z.object({ price: money });
export const reasonSchema = z.object({ reason: z.string().trim().min(3, "اذكر سبب الإلغاء (3 أحرف على الأقل)").max(300) });
export const moveVisitSchema = z.object({ direction: z.enum(["up", "down"]) });
export const reorderVisitSchema = z.object({
  prevVisitId: z
    .string()
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  nextVisitId: z
    .string()
    .nullable()
    .optional()
    .transform((v) => v ?? null),
});
export const discountSchema = z.object({
  value: z.coerce.number().min(0, "الخصم لا يكون سالبًا"),
  type: z.enum(["amount", "percent"]),
});
export const openingBalanceSchema = z.object({ amount: positiveMoney, note: optionalText });
export const loginSchema = z.object({
  username: z.string().trim().min(1, "اسم المستخدم مطلوب"),
  password: z.string().min(1, "كلمة المرور مطلوبة"),
});
/** تغيير المستخدم لكلمة مروره هو بنفسه، يتطلب كلمة المرور الحالية للتأكيد */
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "كلمة المرور الحالية مطلوبة"),
  newPassword: z.string().min(6, "كلمة المرور الجديدة 6 أحرف على الأقل"),
});

export const clinicSchema = z.object({
  mapUrl: z
    .union([z.literal(""), z.string().url("رابط الخريطة غير صالح").startsWith("https://", "استخدم رابطًا آمنًا يبدأ بـ https://")])
    .optional(),
  slug: z
    .string()
    .regex(/^(?:[a-z0-9][a-z0-9-]{1,62})?$/, "استخدم حرفين إلى 63 من الأحرف الإنجليزية الصغيرة والأرقام والشرطات")
    .optional(),
  published: z.boolean().optional(),
  name: z.string().trim().min(1, "اسم المركز مطلوب"),
  address: z.string().trim().default(""),
  phone: z.string().trim().default(""),
  currency: z.enum(["YER", "SAR", "USD"]),
  fileNumberStart: z.coerce.number().int().positive("رقم البداية غير صحيح"),
});

export const serviceSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, "اسم الخدمة مطلوب"),
  defaultPrice: money,
  active: z.boolean().optional(),
  isEntryFee: z.boolean().optional(),
});
export const doctorSchema = z.object({
  bio: z.string().trim().max(500).optional(),
  visible: z.boolean().optional(),
  photoData: z.string().min(1).max(700000).nullable().optional(),
  name: z.string().trim().min(1, "اسم الطبيب مطلوب"),
  specialty: z.string().trim().optional(),
  active: z.boolean().optional(),
});
export const paymentMethodSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, "الاسم مطلوب"),
  active: z.boolean().optional(),
});
export const userSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, "الاسم مطلوب"),
  username: z
    .string()
    .trim()
    .min(3, "اسم المستخدم 3 أحرف على الأقل")
    .regex(/^[a-zA-Z0-9._-]+$/, "حروف إنجليزية وأرقام فقط"),
  role: z.enum(["admin", "receptionist"]),
  active: z.boolean().optional(),
  password: z.string().min(6, "كلمة المرور 6 أحرف على الأقل").optional(),
});

export const importRowSchema = z.object({
  fileNumber: z.number().int().nullable().optional(),
  name: z.string().default(""),
  gender: z.string(),
  age: z.number().nullable().optional(),
  phone: z.string().nullable().optional(),
  amount: z.number(),
  note: z.string().nullable().optional(),
});
export const importSchema = z.object({ rows: z.array(importRowSchema).min(1, "لا توجد أسطر").max(2000) });
