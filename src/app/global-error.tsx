"use client";

import * as Sentry from "@sentry/nextjs";
import NextError from "next/error";
import { useEffect } from "react";

// يلتقط الأخطاء التي تحدث داخل الـ layout الرئيسي نفسه (نادر، لكن يستبدل
// الصفحة كلها عند حدوثه)؛ مختلف عن app/error.tsx الذي يغطي الصفحات الداخلية.
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html>
      <body>
        <NextError statusCode={0} />
      </body>
    </html>
  );
}
