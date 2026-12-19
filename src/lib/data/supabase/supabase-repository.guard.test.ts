// اختبار وقائي: كل .update(...) على جدول في Supabase لازم يكون مقيّدًا بشرط صف
// صريح (eq/in/match) قبل التنفيذ. بدونه، Postgres (عبر pg-safeupdate المفعّلة في
// المشروع) يرفض الطلب بخطأ "UPDATE requires a WHERE clause" — وهذا بالضبط ما
// كان يحصل في updateClinic() (تحديث إعدادات العيادة) قبل هذا الإصلاح. هذا
// الاختبار يمنع رجوع نفس الخطأ مستقبلًا في أي دالة جديدة.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

const file = path.join(__dirname, "supabase-repository.ts");
const src = readFileSync(file, "utf8");

test("كل .update() في supabase-repository.ts مقيّد بـ .eq()/.in()/.match()", () => {
  const offenders: string[] = [];
  let searchFrom = 0;
  for (;;) {
    const i = src.indexOf(".update(", searchFrom);
    if (i === -1) break;
    const end = src.indexOf(";", i);
    const statement = src.slice(i, end === -1 ? src.length : end);
    if (!/\.(eq|in|match)\(/.test(statement)) {
      const line = src.slice(0, i).split("\n").length;
      offenders.push(`line ${line}: ${statement.split("\n")[0].trim()}`);
    }
    searchFrom = i + ".update(".length;
  }
  assert.deepEqual(offenders, [], `وُجد .update() بدون شرط صف:\n${offenders.join("\n")}`);
});

test("failed detail read retries the same registration instead of reporting an empty bill", async () => {
  const { SupabaseRepository } = await import("./supabase-repository");
  const calls: string[] = [];
  const requestId = crypto.randomUUID();
  const client = {
    rpc(name: string, args: { p_request_id: string }) {
      calls.push(name);
      assert.equal(args.p_request_id, requestId);
      return { data: "visit", error: null };
    },
    from(table: string) {
      return { select: () => ({ eq: () => {
        if (table === "visits") return { maybeSingle: () => ({ data: { id: "visit" }, error: null }) };
        if (table === "visit_services") return { data: [], error: null };
        if (table === "payments") return { data: null, error: { message: "VALIDATION:تعذر تحميل الدفعات" } };
        throw new Error("unexpected read");
      } }) };
    },
  };
  const repo = new SupabaseRepository(client as unknown as ConstructorParameters<typeof SupabaseRepository>[0]);
  for (let i = 0; i < 2; i++) {
    await assert.rejects(repo.createVisit({ id: "u", role: "admin", name: "QA" }, {
      requestId, patientId: "p", clinicId: "c", doctorId: "d", date: "2026-12-19", services: [],
    }), /تعذر تحميل الدفعات/);
  }
  assert.deepEqual(calls, ["register_visit_once", "register_visit_once"]);
});

test("visit totals include all pages even if the API limits responses to two rows", async () => {
  const { SupabaseRepository } = await import("./supabase-repository");
  const ids = ["a", "b", "c"];
  const data: Record<string, { id: string }[]> = {
    visits: ids.map(id => ({ id, patient_id: id, status: "completed", created_at: "2026-12-19T10:00:00Z" })),
    patients: ids.map(id => ({ id, full_name: id })),
    payments: ids.map(id => ({ id, visit_id: id, amount: 500 })),
    visit_totals: ids.map(id => ({ id, visit_id: id, total: 3000 })),
  };
  const client = {
    from(table: string) {
      return {
        select() { return this; }, eq() { return this; }, in() { return this; }, order() { return this; },
        range(from: number, to: number) {
          const rows = data[table];
          return { data: rows.slice(from, Math.min(from + 2, to + 1)), count: rows.length, error: null };
        },
      };
    },
  };
  const repo = new SupabaseRepository(client as unknown as ConstructorParameters<typeof SupabaseRepository>[0]);
  const result = await repo.listVisits({ date: "2026-12-19" });
  assert.equal(result.total, 3);
  assert.equal(result.summary.collected, 1500);
  assert.deepEqual(result.rows.map(row => [row.patientName, row.remaining]), ids.map(id => [id, 2500]));
});
