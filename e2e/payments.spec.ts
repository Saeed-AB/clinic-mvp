import { test, expect, type Page } from "@playwright/test";
import { createSeed } from "../src/lib/data/mock/seed";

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
