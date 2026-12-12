import { test } from "node:test";
import assert from "node:assert/strict";
import { directSchema, summary, type Receipt } from "./direct";
const id = "45678123-48f6-4d9d-9e03-711eea925218";
const receipt = {
  name: "مراجع",
  patient: null,
  clinic: null,
  doctor: null,
  lines: [
    { id, price: 600 },
    { id, price: 500 },
  ],
  method: id,
  discount: 100,
  paid: 1000,
};
test("walk-in needs name and payment but no visit, physician or department", () => {
  assert.ok(directSchema.safeParse(receipt).success);
  for (const change of [{ name: " " }, { paid: 900 }, { method: null }, { paid: 1100 }, { lines: [] }]) {
    assert.ok(!directSchema.safeParse({ ...receipt, ...change }).success);
  }
});
test("only linked files allow remaining debt", () => {
  assert.ok(directSchema.safeParse({ ...receipt, patient: id, paid: 500 }).success);
  assert.ok(directSchema.safeParse({ ...receipt, patient: id, paid: 0, method: null }).success);
});
test("daily totals exclude cancellations and apply discounts once", () => {
  const row = { cancelled: false, subtotal: 1100, discount: 100, paid: 800 } as Receipt;
  assert.deepEqual(summary([row, { ...row, cancelled: true }]), { count: 1, total: 1000, paid: 800, debt: 200 });
});
