import { z } from "zod";
import type { Currency } from "./types";
const id = z.string().uuid();
const money = z.number().int().min(0).max(2147483647);
const revision = z.number().int().positive();
export const directSchema = z.union([
  z.object({ id, revision, reason: z.string().trim().min(3).max(300) }).strict(),
  z
    .object({
      id: id.optional(),
      revision: revision.optional(),
      patient: id.nullable(),
      name: z.string().trim().min(1).max(150),
      clinic: id.nullable(),
      doctor: id.nullable(),
      method: id.nullable(),
      discount: money,
      paid: money,
      lines: z
        .array(z.object({ id, price: money }))
        .min(1)
        .max(50),
    })
    .refine((v) => {
      const net = v.lines.reduce((a, l) => a + l.price, 0) - v.discount;
      return (v.paid === net || (!!v.patient && v.paid < net)) && (!v.paid || !!v.method) && (!v.id || !!v.revision);
    }),
]);
export type Receipt = {
  id: string;
  patient_id: string | null;
  patient_name: string;
  clinic_id: string | null;
  doctor_id: string | null;
  method_id: string | null;
  lines: { name: string; id: string; price: number }[];
  created_at: string;
  revision: number;
  subtotal: number;
  discount: number;
  paid: number;
  currency: Currency;
  cancelled: boolean;
  cancel_reason: string | null;
};
export function summary(data: Receipt[]) {
  return data
    .filter((r) => !r.cancelled)
    .reduce(
      (a, r) => ({
        count: a.count + 1,
        total: a.total + r.subtotal - r.discount,
        paid: a.paid + r.paid,
        debt: a.debt + r.subtotal - r.discount - r.paid,
      }),
      { count: 0, total: 0, paid: 0, debt: 0 },
    );
}
