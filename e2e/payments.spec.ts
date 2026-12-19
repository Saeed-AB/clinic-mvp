import { test, expect, type Page } from "@playwright/test";
import { createSeed } from "../src/lib/data/mock/seed";
import { addDays, todayAden } from "../src/lib/domain/dates";

async function login(page: Page, role: "admin" | "receptionist") {
  const account = createSeed().users.find(user => user.role === role)!;
  await page.route("**/*", route => new URL(route.request().url()).origin === "http://127.0.0.1:3011"
    ? route.continue() : route.abort());
  await page.goto("/login");
  await page.locator("input").first().fill(account.username);
  await page.locator('input[type="password"]').fill(account.password);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText(/البيانات وهمية/)).toBeVisible();
}

const click = (page: Page, name: string) => page.getByText(name, { exact: true }).last().click();

async function visit(page: Page) {
  await click(page, "زيارة جديدة");
  await click(page, "مريض جديد");
  await page.locator("#np-name").fill("مريض اختبار دفعات محلي");
  await click(page, "ذكر");
  await page.locator("#v-doctor").click();
  await page.getByRole("option").first().click();
}

test("receptionist: switching patients clears payment, receipt and rejection", async ({ page }) => {
  await login(page, "receptionist");
  await visit(page);
  await page.locator("#v-amount").fill("2500");
  await page.locator("#v-receipt").fill("345");
  await page.route("**/api/visits", route => route.fulfill({
    status: 400, json: { error: { code: "VALIDATION", message: "QA duplicate" } },
  }), { times: 1 });
  await click(page, "تسجيل الحضور");
  await expect(page.getByText("QA duplicate")).toBeVisible();
  await click(page, "إلغاء");
  await click(page, "مريض جديد");
  await expect(page.locator("#v-amount")).toHaveValue("");
  await expect(page.locator("#v-receipt")).toHaveValue("");
  await expect(page.getByText("QA duplicate")).toHaveCount(0);
});

test("receptionist: delayed patient load cannot replace a partial settlement", async ({ page }) => {
  await login(page, "receptionist");
  await visit(page);
  const created = page.waitForResponse(r => r.url().endsWith("/api/visits") && r.request().method() === "POST");
  await click(page, "تسجيل الحضور");
  const { patient } = (await (await created).json()).data;
  await page.goto("/patients/" + patient.id);
  await expect(page.getByText("تسجيل سداد", { exact: true }).first()).toBeVisible();
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/patients/" + patient.id, async route => {
    await gate;
    await route.continue();
  }, { times: 1 });
  const amount = page.locator("#s-amount");
  await click(page, "تسجيل سداد");
  try {
    await expect(amount).toBeDisabled();
    await expect(page.getByRole("button", { name: "حفظ السداد" })).toBeDisabled();
  } finally { release(); }
  await expect(amount).toHaveValue("3000");
  await amount.fill("500");
  const saved = page.waitForResponse(r => r.url().endsWith("/settlements") && r.request().method() === "POST");
  await click(page, "حفظ السداد");
  const result = await saved;
  expect(result.request().postDataJSON().amount).toBe(500);
  expect((await result.json()).data.balance).toBe(2500);
});

test("admin: leaving direct service patient clears payment and discount", async ({ page }) => {
  await login(page, "admin");
  await click(page, "خدمة مباشرة");
  await click(page, "مريض جديد");
  await page.locator('[aria-label="إضافة خدمة"]').click();
  await page.getByRole("option").first().click();
  await page.locator("#discount").fill("500");
  await page.locator("#v-amount").fill("1500");
  await page.getByRole("dialog").getByRole("button", { name: "إلغاء", exact: true }).click();
  await expect(page.locator("#v-amount")).toHaveValue("0");
  await expect(page.locator("#discount")).toHaveValue("");
});

test("admin: daily closing distinguishes general settlements", async ({ page }) => {
  await login(page, "admin");
  await page.goto("/daily-closing");
  await expect(page.getByText("تسديدات عامة ودفعات زيارات سابقة")).toBeVisible();
});

async function read(page: Page, path: string) {
  const response = await page.request.get("/api/" + path);
  expect(response.ok()).toBeTruthy();
  return (await response.json()).data;
}

async function newFile(page: Page) {
  const response = await page.request.post("/api/patients", {
    data: { name: "ملف اختبار مستقل", gender: "male" },
  });
  expect(response.ok()).toBeTruthy();
  return (await response.json()).data.id as string;
}

function appointment(patientId: string, offset = 0) {
  return {
    requestId: crypto.randomUUID(), patientId, date: addDays(todayAden(), offset), doctorId: "d_1",
    services: [{ serviceId: "s_entry", price: 3000 }],
  };
}

test("receptionist: full payment, close, reload and verify read-only visit", async ({ page }) => {
  await login(page, "receptionist");
  await visit(page);
  await click(page, "المبلغ كاملًا");
  await expect(page.locator("#v-amount")).toHaveValue("3000");
  const created = page.waitForResponse(r => r.url().endsWith("/api/visits") && r.request().method() === "POST");
  await click(page, "تسجيل الحضور");
  const { visit: saved, patient } = (await (await created).json()).data;
  expect(saved.status).toBe("open");
  await page.goto("/visits/" + saved.id);
  await click(page, "إغلاق الزيارة");
  await expect(page.getByText(/الزيارة مسددة بالكامل.*حساب المريض خالص/)).toBeVisible();
  await click(page, "إغلاق الزيارة");
  await expect(page.getByText(/الزيارة مغلقة/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/الزيارة مغلقة/)).toBeVisible();
  await expect(page.getByRole("button", { name: "إضافة دفعة" })).toHaveCount(0);
  expect((await read(page, "patients/" + patient.id)).balance).toBe(0);
  const payment = await page.request.post("/api/visits/" + saved.id + "/payments", {
    data: { amount: 100, requestId: crypto.randomUUID(), methodId: "pm_cash" },
  });
  expect(payment.status()).toBe(403);
  expect((await read(page, "patients/" + patient.id)).balance).toBe(0);
});

test("admin: credit, debt, settled account and daily closing reconcile", async ({ page }) => {
  await login(page, "admin");
  const id = await newFile(page);
  const before = await read(page, "daily-closing");
  const settle = async (amount: number) => {
    const response = await page.request.post("/api/patients/" + id + "/settlements", {
      data: { amount, requestId: crypto.randomUUID(), methodId: "pm_cash" },
    });
    expect(response.ok()).toBeTruthy();
  };
  await settle(500);
  await page.goto("/patients/" + id);
  await expect(page.getByText("له رصيد", { exact: true }).first()).toBeVisible();
  expect((await read(page, "patients/" + id)).balance).toBe(-500);
  const response = await page.request.post("/api/visits", {
    data: { ...appointment(id), payment: { amount: 1000, requestId: crypto.randomUUID(), methodId: "pm_cash" } },
  });
  const saved = (await response.json()).data.visit;
  const discount = await page.request.patch("/api/visits/" + saved.id + "/discount", {
    data: { type: "percent", value: 10 },
  });
  expect(discount.ok()).toBeTruthy();
  expect((await read(page, "patients/" + id)).balance).toBe(1200);
  await settle(1200);
  expect((await read(page, "patients/" + id)).balance).toBe(0);
  const after = await read(page, "daily-closing");
  expect(after.collected - before.collected).toBe(2700);
  expect(after.discountsTotal - before.discountsTotal).toBe(300);
  expect(after.servicesTotal - before.servicesTotal).toBe(3000);
  expect(after.transactions.filter((t: {patientId: string}) => t.patientId === id)
    .map((t: {amount: number}) => t.amount).sort((a: number,b: number) => a-b)).toEqual([500,1000,1200]);
});

test("concurrent submissions create only one visit and one payment", async ({ page }) => {
  await login(page, "receptionist");
  const id = await newFile(page);
  const data = { ...appointment(id), payment: { amount: 1000, requestId: crypto.randomUUID(), methodId: "pm_cash" } };
  const submit = () => page.request.post("/api/visits", { data });
  const results = await Promise.all([submit(), submit()]);
  expect(results.map(r => r.status())).toEqual([200, 200]);
  const [first, retry] = await Promise.all(results.map(async r => (await r.json()).data));
  expect(retry.visit.id).toBe(first.visit.id);
  expect(retry.payments[0].id).toBe(first.payments[0].id);
  const duplicate = await page.request.post("/api/visits", { data: appointment(id) });
  expect(duplicate.status()).toBe(400);
  expect((await duplicate.json()).error.message).toContain("مسجّل بالفعل");
  expect((await read(page, "patients/" + id)).balance).toBe(2000);
  const closing = await read(page, "daily-closing");
  expect(closing.transactions.filter((t: {patientId: string}) => t.patientId === id)).toHaveLength(1);
});

test("past dates rejected and tomorrow does not affect today's collections", async ({ page }) => {
  await login(page, "receptionist");
  const id = await newFile(page);
  const before = await read(page, "daily-closing");
  const past = await page.request.post("/api/visits", { data: appointment(id, -1) });
  expect(past.status()).toBe(400);
  const future = await page.request.post("/api/visits", { data: appointment(id, 1) });
  expect((await future.json()).data.visit.status).toBe("scheduled");
  expect((await read(page, "patients/" + id)).balance).toBe(0);
  const after = await read(page, "daily-closing");
  expect(after.collected).toBe(before.collected);
  expect(after.visitsCount).toBe(before.visitsCount);
});

for (const role of ["admin", "receptionist"] as const) {
  test(role + ": settings and historical closing follow role", async ({ page }) => {
    await login(page, role);
    const admin = role === "admin";
    await expect(page.getByRole("link", { name: "الإعدادات", exact: true })).toHaveCount(admin ? 1 : 0);
    expect((await page.request.get("/api/settings/users")).status()).toBe(admin ? 200 : 403);
    const yesterday = addDays(todayAden(), -1);
    expect((await read(page, "daily-closing?date=" + yesterday)).date).toBe(admin ? yesterday : todayAden());
  });
}

test("direct service: require patient, reject overpayment, submit discounted receipt once", async ({ page }) => {
  await login(page, "receptionist");
  const requests: unknown[] = [];
  // The direct receipt RPC is Supabase-only. Inspect submission without writing a receipt.
  await page.route("**/api/direct-services", async route => {
    requests.push(route.request().postDataJSON());
    await route.fulfill({ json: { data: {} } });
  });
  await click(page, "خدمة مباشرة");
  await click(page, "حفظ الخدمة");
  await expect(page.getByText("اختر المريض أو أضف مريضًا جديدًا")).toBeVisible();
  await click(page, "مريض جديد");
  await page.locator("#np-name").fill("مريض فحص الخدمة المباشرة");
  await click(page, "ذكر");
  await page.locator('[aria-label="إضافة خدمة"]').click();
  await page.getByRole("option", { name: /رسوم كشف/ }).click();
  await page.locator("#discount").fill("500");
  await page.locator("#v-amount").fill("2501");
  await click(page, "حفظ الخدمة");
  await expect(page.getByText("راجع المبلغ المدفوع والخصم")).toBeVisible();
  expect(requests).toHaveLength(0);
  await page.locator("#v-amount").fill("1500");
  await expect(page.getByText(/المتبقي على الخدمة/)).toContainText("1,000");
  await click(page, "حفظ الخدمة");
  await expect(page.getByText("سُجلت الخدمة المباشرة")).toBeVisible();
  expect(requests).toEqual([expect.objectContaining({
    patient: expect.any(String), clinic: null, doctor: null, paid: 1500, discount: 500,
    method: "pm_cash", lines: [{ id: "s_entry", price: 3000 }],
  })]);
});

test("logout removes access to dashboard and patient data", async ({ page }) => {
  await login(page, "receptionist");
  await page.getByRole("button", { name: "تسجيل الخروج" }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.goto("/patients");
  await expect(page).toHaveURL(/\/login/);
  expect((await page.request.get("/api/patients")).status()).toBe(401);
});

test("rapid double click on check-in sends one request while saving", async ({ page }) => {
  await login(page, "receptionist");
  await visit(page);
  let count = 0;
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/visits", async route => {
    count++;
    await gate;
    await route.continue();
  });
  const button = page.getByRole("button", { name: "تسجيل الحضور" });
  const created = page.waitForResponse(r => r.url().endsWith("/api/visits") && r.request().method() === "POST");
  try {
    await button.dblclick();
    await expect(button).toBeDisabled();
  } finally { release(); }
  expect((await created).ok()).toBeTruthy();
  await expect(page.locator("#np-name")).toBeHidden();
  expect(count).toBe(1);
});

test("close dialog separates visit remainder from global credit", async ({ page }) => {
  await login(page, "admin");
  const id = await newFile(page);
  const created = await page.request.post("/api/visits", {
    data: { ...appointment(id), payment: { amount: 1000, requestId: crypto.randomUUID(), methodId: "pm_cash" } },
  });
  const saved = (await created.json()).data.visit;
  const receipt = await page.request.post("/api/patients/" + id + "/settlements", {
    data: { amount: 2500, requestId: crypto.randomUUID(), methodId: "pm_cash" },
  });
  expect((await receipt.json()).data.balance).toBe(-500);
  await page.goto("/visits/" + saved.id);
  await click(page, "إغلاق الزيارة");
  await expect(page.getByText(/المتبقي على الزيارة وحدها 2,000.*رصيد دائن 500/)).toBeVisible();
  await click(page, "إغلاق الزيارة");
  await expect(page.getByText("مكتملة", { exact: true }).first()).toBeVisible();
  expect((await read(page, "patients/" + id)).balance).toBe(-500);
});

test("receptionist: retries count once, independent receipts count twice", async ({ page }) => {
  await login(page, "receptionist");
  const id = await newFile(page);
  const url = "/api/patients/" + id + "/settlements";
  const data = { amount: 500, methodId: "pm_cash", requestId: crypto.randomUUID() };
  const submit = () => page.request.post(url, { data });
  for (const response of await Promise.all([submit(), submit()])) expect(response.ok()).toBeTruthy();
  expect((await read(page, "patients/" + id)).balance).toBe(-500);
  expect((await page.request.post(url, { data: { ...data, amount: 501 } })).status()).toBe(409);
  expect((await page.request.post(url, { data: { ...data, requestId: crypto.randomUUID() } })).ok()).toBeTruthy();
  expect((await read(page, "patients/" + id)).balance).toBe(-1000);
});

test("lost registration response returns the original new patient, visit and receipt", async ({ page }) => {
  await login(page, "receptionist");
  await visit(page);
  await page.locator("#v-amount").fill("1500");
  let first: { patient: { id: string }; visit: { id: string }; payments: { id: string }[] };
  await page.route("**/api/visits", async route => {
    const response = await route.fetch();
    expect(response.ok()).toBeTruthy();
    first = (await response.json()).data;
    await route.abort("connectionfailed");
  }, { times: 1 });
  const failure = page.waitForEvent("requestfailed", r => r.url().endsWith("/api/visits"));
  await click(page, "تسجيل الحضور");
  await failure;
  await expect(page.locator("#v-amount")).toHaveValue("1500");
  const saved = page.waitForResponse(r => r.url().endsWith("/api/visits") && r.request().method() === "POST");
  await click(page, "تسجيل الحضور");
  const retry = (await (await saved).json()).data;
  expect(retry.visit.id).toBe(first!.visit.id);
  expect(retry.patient.id).toBe(first!.patient.id);
  expect(retry.payments[0].id).toBe(first!.payments[0].id);
  expect((await read(page, "patients/" + retry.patient.id)).balance).toBe(1500);
});

test("two registrar sessions with independent requests cannot duplicate a visit", async ({ page, browser }) => {
  const second = await browser.newPage({ baseURL: "http://127.0.0.1:3011" });
  try {
    await Promise.all([login(page, "receptionist"), login(second, "receptionist")]);
    const id = await newFile(page);
    const sessions = [page, second];
    const created = await Promise.all(sessions.map(p => p.request.post("/api/visits", { data: appointment(id) })));
    expect(created.map(r => r.status()).sort()).toEqual([200, 400]);
    const paid = await Promise.all(sessions.map(p => p.request.post("/api/patients/" + id + "/settlements", {
      data: { amount: 500, methodId: "pm_cash", requestId: crypto.randomUUID() },
    })));
    expect(paid.every(r => r.ok())).toBeTruthy();
    expect((await read(page, "patients/" + id)).balance).toBe(2000);
  } finally {
    await second.close();
  }
});

for (const lost of [false, true]) {
  test("retry interrupted settlement, already committed = " + lost, async ({ page }) => {
    await login(page, "receptionist");
    const id = await newFile(page);
    expect((await page.request.post("/api/visits", { data: appointment(id) })).ok()).toBeTruthy();
    await page.goto("/patients/" + id);
    await click(page, "تسجيل سداد");
    const amount = page.locator("#s-amount");
    await expect(amount).toHaveValue("3000");
    await amount.fill("500");
    let key = "";
    await page.route("**/api/patients/" + id + "/settlements", async route => {
      key = route.request().postDataJSON().requestId;
      if (lost) expect((await route.fetch()).ok()).toBeTruthy();
      await route.abort("connectionfailed");
    }, { times: 1 });
    const failure = page.waitForEvent("requestfailed", r => r.url().endsWith("/settlements"));
    await click(page, "حفظ السداد");
    await failure;
    await expect(amount).toHaveValue("500");
    expect((await read(page, "patients/" + id)).balance).toBe(lost ? 2500 : 3000);
    const saved = page.waitForResponse(r => r.url().endsWith("/settlements") && r.request().method() === "POST");
    await click(page, "حفظ السداد");
    const result = await saved;
    expect(result.request().postDataJSON().requestId).toBe(key);
    expect((await result.json()).data.balance).toBe(2500);
  });
}
