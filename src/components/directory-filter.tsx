"use client";

import { useState } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function DirectoryFilter({ name, label, initial = "", options }: {
  name: string;
  label: string;
  initial?: string;
  options: string[];
}) {
  const values = [...new Set([initial, ...options].filter(Boolean))];
  const [value, setValue] = useState(initial);
  return (
    <>
      <input type="hidden" name={name} value={value} />
      <Select dir="rtl" value={String(values.indexOf(value))} onValueChange={v => setValue(values[Number(v)] ?? "")}>
        <SelectTrigger aria-label={label} className="h-12 min-w-0 [&>span]:truncate"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="-1">{label}</SelectItem>
          {values.map((v, i) => <SelectItem key={v} value={String(i)}>{v}</SelectItem>)}
        </SelectContent>
      </Select>
    </>
  );
}
