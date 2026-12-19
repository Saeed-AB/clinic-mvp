import test from "node:test";
import assert from "node:assert/strict";
import { visitClosingMessage } from "./visit-closing";

test("general settlements can leave credit despite visit remainder", () => {
  const text = visitClosingMessage(2000, -500, "YER");
  assert.match(text, /الزيارة وحدها 2,000/);
  assert.match(text, /رصيد دائن 500/);
  assert.doesNotMatch(text, /دينًا|المستحق على/);
});

test("global debt and settled account are independent of visit payments", () => {
  assert.match(visitClosingMessage(0, 800, "SAR"), /المستحق على المريض 800 ر.س/);
  assert.match(visitClosingMessage(2000, 0, "YER"), /حساب المريض خالص/);
});
