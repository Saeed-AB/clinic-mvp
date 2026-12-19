"use client";

import { useState } from "react";
import { Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { clockDigits, time } from "@/lib/domain/center";

const hours = Array.from({ length: 12 }, (_, i) => clockDigits(i + 1));
const minutes = Array.from({ length: 60 }, (_, i) => clockDigits(i));
const periods = ["صباحًا", "مساءً"];

function TimePart({ label, options, index, onChange }: {
  label: string;
  options: string[];
  index: number;
  onChange: (index: number) => void;
}) {
  return (
    <div className="space-y-1">
      <span className="text-xs text-muted-foreground">{label}</span>
      <Select dir="rtl" value={String(index)} onValueChange={(v) => onChange(Number(v))}>
        <SelectTrigger aria-label={label} className="gap-1 px-2">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="z-[90]">
          {options.map((option, i) => (
            <SelectItem key={i} value={String(i)}>{option}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function TimeField({ name, label, defaultMinutes, onValueChange }: {
  name: string;
  label: string;
  defaultMinutes: number;
  onValueChange?: (minutes: number) => void;
}) {
  const [value, setValue] = useState(defaultMinutes);
  const [open, setOpen] = useState(false);
  function change(minutes: number) {
    setValue(minutes);
    onValueChange?.(minutes);
  }
  const hour = Math.floor(value / 60);
  const minute = value % 60;
  const half = Math.floor(hour / 12);
  return (
    <>
      <input type="hidden" name={name} value={value} />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button id={name} variant="outline" aria-label={label + " " + time(value)}
            className="w-full justify-between px-3 font-normal tabular-nums">
            <bdi dir="rtl">{time(value)}</bdi>
            <Clock className="size-4 text-muted-foreground" aria-hidden />
          </Button>
        </PopoverTrigger>
        <PopoverContent aria-label={label} className="space-y-3">
          <div className="grid grid-cols-[4rem_4rem_6rem] gap-2">
            <TimePart label="الساعة" options={hours} index={(hour + 11) % 12}
              onChange={(i) => change((half * 12 + (i + 1) % 12) * 60 + minute)} />
            <TimePart label="الدقيقة" options={minutes} index={minute}
              onChange={(i) => change(hour * 60 + i)} />
            <TimePart label="الفترة" options={periods} index={half}
              onChange={(i) => change(i * 720 + value % 720)} />
          </div>
          <Button className="w-full" size="sm" onClick={() => setOpen(false)}>تم</Button>
        </PopoverContent>
      </Popover>
    </>
  );
}
