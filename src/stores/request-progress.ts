"use client";

import { create } from "zustand";

interface RequestProgressState {
  /** عدد طلبات GET الجارية حاليًا عبر axios */
  count: number;
  start: () => void;
  done: () => void;
}

/** يقود شريط التحميل العلوي: يزيد عند بدء أي طلب GET وينقص عند انتهائه (نجاحًا أو فشلًا) */
export const useRequestProgress = create<RequestProgressState>((set) => ({
  count: 0,
  start: () => set((s) => ({ count: s.count + 1 })),
  done: () => set((s) => ({ count: Math.max(0, s.count - 1) })),
}));
