import type { Currency } from "../types";
import { formatMoney } from "./money";

export function visitClosingMessage(remaining: number, balance: number, currency: Currency) {
  const visit = remaining > 0
    ? `المتبقي على الزيارة وحدها ${formatMoney(remaining, currency)}`
    : "الزيارة مسددة بالكامل";
  const amount = formatMoney(Math.abs(balance), currency);
  const account = balance > 0
    ? `إجمالي المستحق على المريض ${amount}`
    : balance < 0 ? `للمريض رصيد دائن ${amount}` : "حساب المريض خالص";
  return `${visit}. ${account}. بعد الإغلاق التعديل للمدير فقط.`;
}
