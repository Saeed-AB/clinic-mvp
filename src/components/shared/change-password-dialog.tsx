"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { errorMessage } from "@/lib/api/client";
import { authService } from "@/lib/services/auth";

/** يتيح لأي مستخدم تغيير كلمة مروره بنفسه، بعد تأكيد كلمة المرور الحالية */
export function ChangePasswordDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setCurrent("");
      setNext("");
      setConfirm("");
      setErrors({});
      setServerError(null);
    }
  }, [open]);

  async function save() {
    const e: Record<string, string> = {};
    if (!current) e.current = "كلمة المرور الحالية مطلوبة";
    if (next.length < 6) e.next = "كلمة المرور الجديدة 6 أحرف على الأقل";
    if (confirm !== next) e.confirm = "كلمتا المرور غير متطابقتين";
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    setServerError(null);
    try {
      await authService.changePassword(current, next);
      toast.success("تم تغيير كلمة المرور");
      onOpenChange(false);
    } catch (err) {
      setServerError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent busy={busy}>
        <DialogHeader>
          <DialogTitle>تغيير كلمة المرور</DialogTitle>
          <DialogDescription>أدخل كلمة مرورك الحالية ثم كلمة المرور الجديدة.</DialogDescription>
        </DialogHeader>
        <div className="mt-4 space-y-3">
          {serverError ? (
            <p role="alert" className="rounded-lg bg-debt-soft px-3 py-2.5 text-sm text-debt">
              {serverError}
            </p>
          ) : null}
          <Field label="كلمة المرور الحالية" htmlFor="cp-current" required error={errors.current}>
            <Input
              id="cp-current"
              type="password"
              autoFocus
              dir="ltr"
              className="text-start"
              value={current}
              aria-invalid={!!errors.current}
              onChange={(e) => setCurrent(e.target.value)}
            />
          </Field>
          <Field label="كلمة المرور الجديدة" htmlFor="cp-next" required hint="6 أحرف على الأقل" error={errors.next}>
            <Input
              id="cp-next"
              type="password"
              dir="ltr"
              className="text-start"
              value={next}
              aria-invalid={!!errors.next}
              onChange={(e) => setNext(e.target.value)}
            />
          </Field>
          <Field label="تأكيد كلمة المرور الجديدة" htmlFor="cp-confirm" required error={errors.confirm}>
            <Input
              id="cp-confirm"
              type="password"
              dir="ltr"
              className="text-start"
              value={confirm}
              aria-invalid={!!errors.confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>
            تراجع
          </Button>
          <Button loading={busy} onClick={save}>
            حفظ كلمة المرور
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
