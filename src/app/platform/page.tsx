"use client";

import { Building2, Copy, KeyRound, LogOut, Plus } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableHeader, TableRow, Td, Th } from "@/components/ui/table";
import { ConfirmDialog } from "@/components/shared/cancel-dialog";
import { EmptyState, ErrorState, LoadingRows, PageHeader } from "@/components/shared/states";

const SECRET_KEY = "platform_secret";

type Clinic = { id: string; clinicName: string; clientName: string; username: string; isActive: boolean; createdAt: string };
type TempPassword = { username: string; password: string };

async function platformFetch(secret: string, path: string, init?: RequestInit) {
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", "x-platform-secret": secret, ...(init?.headers ?? {}) },
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const message = json?.error?.message ?? "حدث خطأ غير متوقع";
    const err = new Error(message) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return json?.data;
}

export default function PlatformPage() {
  const [secret, setSecret] = useState<string | null>(null);

  useEffect(() => {
    setSecret(sessionStorage.getItem(SECRET_KEY));
  }, []);

  if (secret === null) {
    return <SecretGate onVerified={(s) => setSecret(s)} />;
  }

  return (
    <ClinicsDashboard
      secret={secret}
      onLogout={() => {
        sessionStorage.removeItem(SECRET_KEY);
        setSecret(null);
      }}
    />
  );
}

function SecretGate({ onVerified }: { onVerified: (secret: string) => void }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await platformFetch(value, "/api/platform/clinics");
      sessionStorage.setItem(SECRET_KEY, value);
      onVerified(value);
    } catch (err) {
      setError(err instanceof Error ? err.message : "مفتاح المنصة غير صحيح");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
            <Building2 className="size-6" />
          </div>
          <h1 className="text-2xl font-bold">لوحة المنصة</h1>
          <p className="mt-1 text-sm text-muted-foreground">داخلية — لا تُشارك هذا الرابط مع العملاء</p>
        </div>
        <Card className="p-5 sm:p-6">
          <form onSubmit={onSubmit} noValidate className="space-y-4">
            {error ? (
              <p role="alert" className="rounded-lg bg-debt-soft px-3 py-2.5 text-sm text-debt">
                {error}
              </p>
            ) : null}
            <Field label="مفتاح المنصة" htmlFor="secret" required>
              <Input
                id="secret"
                type="password"
                dir="ltr"
                className="text-start"
                autoComplete="off"
                autoFocus
                value={value}
                onChange={(e) => setValue(e.target.value)}
                required
              />
            </Field>
            <Button type="submit" className="w-full" size="lg" loading={loading}>
              دخول
            </Button>
          </form>
        </Card>
      </div>
    </main>
  );
}

function ClinicsDashboard({ secret, onLogout }: { secret: string; onLogout: () => void }) {
  const [clinics, setClinics] = useState<Clinic[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [suspendTarget, setSuspendTarget] = useState<Clinic | null>(null);
  const [resetTarget, setResetTarget] = useState<Clinic | null>(null);
  const [temp, setTemp] = useState<TempPassword | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const data = await platformFetch(secret, "/api/platform/clinics");
      setClinics(data);
    } catch (err) {
      if ((err as { status?: number }).status === 403) {
        onLogout();
        return;
      }
      setError(err instanceof Error ? err.message : "تعذّر التحميل");
    }
  }, [secret, onLogout]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:py-10">
      <PageHeader
        title="العملاء"
        description="مراكز المنصة — إنشاء مركز جديد وإدارة حساباتها"
        actions={
          <>
            <Button onClick={() => setAddOpen(true)}>
              <Plus /> إضافة عميل
            </Button>
            <Button variant="outline" onClick={onLogout}>
              <LogOut /> تسجيل خروج
            </Button>
          </>
        }
      />

      <Card className="overflow-hidden p-0">
        {clinics === null && !error ? (
          <LoadingRows />
        ) : error ? (
          <ErrorState message={error} onRetry={load} />
        ) : clinics!.length === 0 ? (
          <EmptyState
            title="لا يوجد عملاء بعد"
            description="ابدأ بإضافة أول مركز."
            action={<Button onClick={() => setAddOpen(true)}>إضافة عميل</Button>}
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <Th>المركز</Th>
                <Th>اسم العميل</Th>
                <Th>اسم المستخدم</Th>
                <Th>الحالة</Th>
                <Th />
              </TableRow>
            </TableHeader>
            <TableBody>
              {clinics!.map((c) => (
                <TableRow key={c.id}>
                  <Td className="font-medium">{c.clinicName}</Td>
                  <Td>{c.clientName || "—"}</Td>
                  <Td className="num">{c.username || "—"}</Td>
                  <Td>
                    <Badge variant={c.isActive ? "default" : "destructive"}>{c.isActive ? "نشطة" : "موقوفة"}</Badge>
                  </Td>
                  <Td>
                    <div className="flex justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`إعادة تعيين كلمة مرور ${c.clinicName}`}
                        title="إعادة تعيين كلمة المرور"
                        onClick={() => setResetTarget(c)}
                      >
                        <KeyRound />
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => setSuspendTarget(c)}>
                        {c.isActive ? "إيقاف" : "تفعيل"}
                      </Button>
                    </div>
                  </Td>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      <AddClientDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        onCreated={(result) => {
          setTemp({ username: result.username, password: result.temporaryPassword });
          load();
        }}
        secret={secret}
      />

      <ConfirmDialog
        open={!!suspendTarget}
        onOpenChange={(v) => !v && setSuspendTarget(null)}
        title={suspendTarget?.isActive ? `إيقاف "${suspendTarget?.clinicName}"؟` : `تفعيل "${suspendTarget?.clinicName}"؟`}
        description={
          suspendTarget?.isActive
            ? "يفقد كل مستخدمي هذا المركز القدرة على تسجيل الدخول فورًا."
            : "يستعيد مستخدمو هذا المركز القدرة على تسجيل الدخول."
        }
        confirmLabel={suspendTarget?.isActive ? "إيقاف" : "تفعيل"}
        danger={suspendTarget?.isActive}
        onConfirm={async () => {
          const next = !suspendTarget!.isActive;
          await platformFetch(secret, `/api/platform/clinics/${suspendTarget!.id}/suspend`, {
            method: "POST",
            body: JSON.stringify({ active: next }),
          });
          toast.success(next ? "تم التفعيل" : "تم الإيقاف");
          setSuspendTarget(null);
          load();
        }}
      />

      <ConfirmDialog
        open={!!resetTarget}
        onOpenChange={(v) => !v && setResetTarget(null)}
        title={`إعادة تعيين كلمة مرور ${resetTarget?.clinicName ?? ""}؟`}
        description="بتنشأ كلمة مرور مؤقتة تظهر مرة واحدة، وكلمة المرور القديمة تتوقف."
        confirmLabel="إعادة التعيين"
        onConfirm={async () => {
          const data = await platformFetch(secret, `/api/platform/clinics/${resetTarget!.id}/reset-password`, { method: "POST" });
          setTemp({ username: data.username, password: data.temporaryPassword });
          setResetTarget(null);
        }}
      />

      <TempPasswordDialog temp={temp} onClose={() => setTemp(null)} />
    </main>
  );
}

function AddClientDialog({
  open,
  onOpenChange,
  onCreated,
  secret,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onCreated: (result: { username: string; temporaryPassword: string }) => void;
  secret: string;
}) {
  const [clientName, setClientName] = useState("");
  const [clinicName, setClinicName] = useState("");
  const [username, setUsername] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setClientName("");
      setClinicName("");
      setUsername("");
      setError(null);
    }
  }, [open]);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!clientName.trim() || !clinicName.trim() || username.trim().length < 3) {
      setError("عبّئ كل الحقول — اسم المستخدم 3 أحرف على الأقل");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const data = await platformFetch(secret, "/api/platform/provision-clinic", {
        method: "POST",
        body: JSON.stringify({ clientName, clinicName, username }),
      });
      onOpenChange(false);
      onCreated(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذّر إنشاء المركز");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent busy={busy}>
        <form onSubmit={onSubmit} noValidate>
          <DialogHeader>
            <DialogTitle>إضافة عميل</DialogTitle>
            <DialogDescription>ينشئ مركزًا جديدًا وأول حساب مدير له.</DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-4">
            {error ? (
              <p role="alert" className="rounded-lg bg-debt-soft px-3 py-2.5 text-sm text-debt">
                {error}
              </p>
            ) : null}
            <Field label="اسم العميل" htmlFor="p-client" required>
              <Input id="p-client" autoFocus value={clientName} onChange={(e) => setClientName(e.target.value)} />
            </Field>
            <Field label="اسم المركز" htmlFor="p-clinic" required>
              <Input id="p-clinic" value={clinicName} onChange={(e) => setClinicName(e.target.value)} />
            </Field>
            <Field label="اسم مستخدم المدير" htmlFor="p-username" required hint="حروف/أرقام إنجليزية فقط، بدون مسافات">
              <Input
                id="p-username"
                dir="ltr"
                className="text-start"
                autoComplete="off"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </Field>
          </div>
          <DialogFooter className="mt-4">
            <Button type="button" variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>
              تراجع
            </Button>
            <Button type="submit" loading={busy}>
              إنشاء المركز
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function TempPasswordDialog({ temp, onClose }: { temp: TempPassword | null; onClose: () => void }) {
  return (
    <Dialog open={!!temp} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>كلمة المرور المؤقتة</DialogTitle>
          <DialogDescription>
            أعطها للعميل مع اسم المستخدم <span className="num font-medium">{temp?.username}</span>. لن تظهر مرة أخرى.
          </DialogDescription>
        </DialogHeader>
        <p className="num mt-4 w-full rounded-lg bg-muted py-4 text-center text-2xl font-bold tracking-widest">
          {temp?.password}
        </p>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => {
              navigator.clipboard?.writeText(temp?.password ?? "");
              toast.success("تم النسخ");
            }}
          >
            <Copy /> نسخ
          </Button>
          <Button onClick={onClose}>تم</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
