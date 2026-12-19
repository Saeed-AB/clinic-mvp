"use client";

import type { Dispatch, SetStateAction } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { Currency } from "@/lib/types";
import type { Lookups } from "@/lib/data/repository";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Money } from "@/components/shared/money";
import { MoneyInput } from "@/components/shared/money-input";
import { CURRENCY_LABEL, formatMoney, toLatinDigits } from "@/lib/format/money";

export interface Line {
  key: string;
  serviceId: string;
  name: string;
  price: string;
}

let lineSeq = 0;
export const newKey = () => `l${++lineSeq}`;

export function ServiceSection({ activeServices, currency, lines, setLines, required = false, onChange }: {
  activeServices: Lookups["services"];
  currency: Currency;
  lines: Line[];
  setLines: Dispatch<SetStateAction<Line[]>>;
  required?: boolean;
  onChange?: () => void;
}) {
  function addLine(serviceId: string) {
    const s = activeServices.find((x) => x.id === serviceId);
    if (!s) return;
    setLines((ls) => [...ls, { key: newKey(), serviceId: s.id, name: s.name, price: String(s.defaultPrice) }]);
    onChange?.();
  }
  return (
    <section aria-labelledby="v-services" className="space-y-2">
      <h3 id="v-services" className="text-sm font-semibold">
        4. الخدمات {required && <span className="text-debt">*</span>}
      </h3>
      {lines.length ? (
        <ul className="space-y-2">
          {lines.map((l) => (
            <li key={l.key} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-sm">{l.name}</span>
              <div className="w-32">
                <MoneyInput
                  aria-label={`سعر ${l.name}`}
                  value={l.price}
                  onChange={(e) =>
                    setLines((ls) => ls.map((x) => (x.key === l.key ? { ...x, price: e.target.value } : x)))
                  }
                />
              </div>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`حذف ${l.name}`}
                onClick={() => {
                  setLines((ls) => ls.filter((x) => x.key !== l.key));
                  onChange?.();
                }}
              >
                <Trash2 className="text-muted-foreground" />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          {required
            ? activeServices.length ? "اختر خدمة واحدة على الأقل." : "لا توجد خدمات متاحة، راجع الإعدادات."
            : "لا توجد خدمات بعد. يمكن إضافتها الآن أو لاحقًا بعد خروج المريض من الطبيب."}
        </p>
      )}
      <div className="flex gap-2">
        <Select value="" onValueChange={addLine}>
          <SelectTrigger aria-label="إضافة خدمة" className="flex-1">
            <SelectValue placeholder="+ إضافة خدمة" />
          </SelectTrigger>
          <SelectContent>
            {activeServices.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.name} — {formatMoney(s.defaultPrice, currency)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </section>
  );
}

type PaymentProps = {
  currency: Currency;
  activeMethods: Lookups["paymentMethods"];
  total: number;
  payAmount: string;
  setPayAmount: (value: string) => void;
  payMethod: string;
  setPayMethod: (value: string) => void;
  methodError?: string;
  isToday?: boolean;
} & (
  | { kind: "visit"; payReceipt: string; setPayReceipt: (value: string) => void }
  | { kind: "direct"; discount: string; setDiscount: (value: string) => void }
);

export function PaymentSection(props: PaymentProps) {
  const { currency, activeMethods, total, payAmount, setPayAmount, payMethod, setPayMethod, methodError, isToday = true } = props;
  return (
    <section aria-labelledby="v-pay" className="space-y-3">
      <h3 id="v-pay" className="text-sm font-semibold">
        5. الدفع <span className="font-normal text-muted-foreground">(اختياري)</span>
      </h3>
      {isToday ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label="المبلغ المدفوع" htmlFor="v-amount">
              <MoneyInput
                id="v-amount"
                value={payAmount}
                suffix={CURRENCY_LABEL[currency]}
                onChange={(e) => setPayAmount(e.target.value)}
              />
            </Field>
            <Field label="طريقة الدفع" htmlFor="v-method" error={methodError}>
              <Select value={payMethod} onValueChange={setPayMethod}>
                <SelectTrigger id="v-method" aria-invalid={!!methodError}>
                  <SelectValue placeholder="اختر طريقة الدفع" />
                </SelectTrigger>
                <SelectContent>
                  {activeMethods.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <div className="flex items-end gap-3">
            {props.kind === "visit" ? (
              <Field label="رقم السند (اختياري)" htmlFor="v-receipt" className="flex-1">
                <Input
                  id="v-receipt"
                  dir="ltr"
                  className="num text-start"
                  value={props.payReceipt}
                  onChange={(e) => props.setPayReceipt(toLatinDigits(e.target.value))}
                />
              </Field>
            ) : (
              <Field label="الخصم" htmlFor="discount" className="flex-1">
                <MoneyInput id="discount" value={props.discount} placeholder="0"
                  onChange={e => props.setDiscount(e.target.value)} />
              </Field>
            )}
            {total > 0 ? (
              <Button variant="outline" className="mb-0" onClick={() => setPayAmount(String(total))}>
                <Plus /> المبلغ كاملًا
              </Button>
            ) : null}
          </div>
          {props.kind === "direct" || (Number(payAmount) > 0 && total > Number(payAmount)) ? (
            <p className="text-sm text-muted-foreground">
              {props.kind === "direct" ? "المتبقي على الخدمة" : "المتبقي على الزيارة"}{" "}
              <Money value={total - Number(payAmount)} currency={currency} className={total === Number(payAmount) ? "font-medium" : "font-medium text-debt"} />
            </p>
          ) : null}
        </>
      ) : (
        <p className="text-sm text-muted-foreground">الدفع يكون عند حضور المريض في يوم الموعد.</p>
      )}
    </section>
  );
}
