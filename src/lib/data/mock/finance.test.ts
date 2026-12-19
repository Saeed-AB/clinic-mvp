import test from "node:test";
import assert from "node:assert/strict";
import { MockRepository } from "./mock-repository";
import { resetDb } from "./store";
import { adenDate, todayAden } from "../../domain/dates";
import { formatDateTime } from "../../format/date";

async function setup() {
  const db = resetDb();
  const repo = new MockRepository();
  const admin = db.users.find(u => u.role === "admin")!;
  const registrar = db.users.find(u => u.role === "receptionist")!;
  const { id } = await repo.createPatient(admin, { name: "اختبار حساب", gender: "male" });
  return { db, repo, admin, registrar, id };
}

test("price reductions cap the stored discount without erasing paid credit", async () => {
  const { repo, admin, id } = await setup();
  const { visit, services } = await repo.createVisit(admin, {
    requestId: crypto.randomUUID(), date: todayAden(), patientId: id, doctorId: "d_1", services: [{ serviceId: "s_entry", price: 3000 }],
  });
  await repo.setDiscount(admin, visit.id, { type: "amount", value: 2000 });
  const price = (price: number) => repo.updateVisitService(admin, visit.id, services[0].id, { price });
  assert.equal((await price(1000)).visit.discount, 1000);
  assert.equal((await repo.getPatient(id)).balance, 0);
  const input = { amount: 500, methodId: "pm_cash", requestId: crypto.randomUUID() };
  await repo.addVisitPayment(admin, visit.id, input);
  await repo.addVisitPayment(admin, visit.id, input);
  assert.equal((await repo.getPatient(id)).balance, -500);
  assert.equal((await price(3000)).visit.discount, 1000);
  assert.equal((await repo.getPatient(id)).balance, 1500);
});

test("prior-day settlement corrections need a manager and reason", async () => {
  const { repo, db, admin, registrar, id } = await setup();
  const input = { amount: 500, methodId: "pm_cash", requestId: crypto.randomUUID() };
  await repo.addSettlement(registrar, id, input);
  const payment = db.payments.at(-1)!;
  const edit = { amount: 800, methodId: input.methodId };
  await repo.editSettlement(registrar, payment.id, edit);
  payment.createdAt = "2020-01-01T00:00:00Z";
  await assert.rejects(repo.editSettlement(registrar, payment.id, input));
  await assert.rejects(repo.cancelPayment(registrar, payment.id, "تصحيح"));
  await assert.rejects(repo.editSettlement(admin, payment.id, input), /سبب/);
  assert.equal((await repo.getPatient(id)).balance, -800);
  await repo.editSettlement(admin, payment.id, { ...input, reason: "تصحيح" });
  await repo.cancelPayment(admin, payment.id, "تصحيح");
  await repo.addSettlement(registrar, id, input);
  assert.equal((await repo.getPatient(id)).balance, 0);
});

test("existing financial history locks currency", async () => {
  const { repo, admin } = await setup();
  await assert.rejects(repo.updateClinic(admin, { currency: "SAR" }), /العملة/);
});

test("Aden midnight is consistent and date-only values have no invented time", () => {
  assert.equal(adenDate("2026-12-18T20:59:59Z"), "2026-12-18");
  for (const t of ["21:00", "21:30", "23:59"]) assert.equal(adenDate("2026-12-18T" + t + ":00Z"), "2026-12-19");
  assert.equal(adenDate("2026-12-19T00:00:00Z"), "2026-12-19");
  assert.equal(formatDateTime("2026-12-19"), "19/12/2026");
});

test("failed visit creates no patient, service, receipt, audit record or sequence gap", async () => {
  const { db, repo, registrar } = await setup();
  const request = {
    requestId: crypto.randomUUID(), date: todayAden(), doctorId: "d_1",
    newPatient: { name: "اختبار معاملة", gender: "male" as const },
    services: [{ serviceId: "s_entry", price: 3000 }],
    payment: { amount: 1500, methodId: "pm_cash", requestId: crypto.randomUUID() },
  };
  const before = structuredClone(db);
  for (const bad of [
    { ...request, services: [...request.services, { serviceId: "missing", price: 100 }] },
    { ...request, payment: { ...request.payment, methodId: "missing" } },
    { ...request, date: "2099-12-19" },
  ]) {
    await assert.rejects(repo.createVisit(registrar, bad));
    assert.deepEqual(db, before);
  }
  const first = await repo.createVisit(registrar, request);
  const retry = await repo.createVisit(registrar, request);
  assert.equal(first.visit.id, retry.visit.id);
  assert.equal(first.payments[0].id, retry.payments[0].id);
  assert.equal(db.patients.length, before.patients.length + 1);
  assert.equal(db.payments.length, before.payments.length + 1);
  await assert.rejects(repo.createVisit(registrar, { ...request, payment: null }), /طلب مختلف/);
});
