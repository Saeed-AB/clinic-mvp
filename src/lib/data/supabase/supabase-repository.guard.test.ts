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
