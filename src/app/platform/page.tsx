"use client";

import { Building2, Copy, KeyRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

type Result = { clinicName: string; username: string; temporaryPassword: string };

export default function PlatformProvisionPage() {
  const [secret, setSecret] = useState("");
  const [clinicName, setClinicName] = useState("");
  const [username, setUsername] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/platform/provision-clinic", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ secret, clinicName, username }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "تعذّر إنشاء العيادة");
        return;
      }
      setResult(json.data);
      setClinicName("");
      setUsername("");
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setLoading(false);
    }
  };

  const copy = (text: string) => {
    navigator.clipboard?.writeText(text);
  };

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
            <Building2 className="size-6" />
          </div>
          <h1 className="text-2xl font-bold">إنشاء عيادة جديدة</h1>
          <p className="mt-1 text-sm text-muted-foreground">لوحة داخلية — لا تُشارك هذا الرابط مع العملاء</p>
        </div>

        {result ? (
          <Card className="p-5 sm:p-6">
            <div className="space-y-4">
              <p className="flex items-center gap-1.5 font-medium">
                <KeyRound className="size-4 text-primary" /> تم إنشاء العيادة
              </p>
              <p className="text-sm text-muted-foreground">أعط هذه البيانات للعميل. كلمة المرور لن تظهر مرة أخرى.</p>
              <div className="space-y-2 rounded-lg bg-muted p-3 text-sm">
                <Row label="العيادة" value={result.clinicName} />
                <Row label="اسم المستخدم" value={result.username} onCopy={() => copy(result.username)} />
                <Row label="كلمة المرور المؤقتة" value={result.temporaryPassword} onCopy={() => copy(result.temporaryPassword)} />
              </div>
              <Button variant="outline" className="w-full" onClick={() => setResult(null)}>
                إنشاء عيادة أخرى
              </Button>
            </div>
          </Card>
        ) : (
          <Card className="p-5 sm:p-6">
            <form onSubmit={onSubmit} noValidate className="space-y-4">
              {error ? (
                <p role="alert" className="rounded-lg bg-debt-soft px-3 py-2.5 text-sm text-debt">
                  {error}
                </p>
              ) : null}
              <Field label="مفتاح المنصة" htmlFor="secret" required>
                <Input id="secret" type="password" dir="ltr" className="text-start" autoComplete="off" value={secret} onChange={(e) => setSecret(e.target.value)} required />
              </Field>
              <Field label="اسم العيادة" htmlFor="clinicName" required>
                <Input id="clinicName" value={clinicName} onChange={(e) => setClinicName(e.target.value)} required />
              </Field>
              <Field label="اسم مستخدم المدير" htmlFor="username" required hint="حروف/أرقام إنجليزية فقط، بدون مسافات">
                <Input id="username" dir="ltr" className="text-start" autoComplete="off" value={username} onChange={(e) => setUsername(e.target.value)} required />
              </Field>
              <Button type="submit" className="w-full" size="lg" loading={loading}>
                إنشاء العيادة
              </Button>
            </form>
          </Card>
        )}
      </div>
    </main>
  );
}

function Row({ label, value, onCopy }: { label: string; value: string; onCopy?: () => void }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-muted-foreground">{label}</span>
      <span className="flex items-center gap-1.5">
        <span className="num font-medium">{value}</span>
        {onCopy ? (
          <button type="button" onClick={onCopy} className="rounded-md p-1 text-muted-foreground hover:bg-surface" aria-label={`نسخ ${label}`}>
            <Copy className="size-3.5" />
          </button>
        ) : null}
      </span>
    </div>
  );
}
