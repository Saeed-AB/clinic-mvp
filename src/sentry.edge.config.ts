import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: "https://0ddb747c1b62ffe3d823a6cb83e50a1e@o4505260342902784.ingest.us.sentry.io/4512520849915904",
  environment: process.env.NODE_ENV,

  // تتبّع الأداء (Tracing): 100% في التطوير، 10% في الإنتاج
  tracesSampleRate: process.env.NODE_ENV === "development" ? 1.0 : 0.1,

  // لا نرسل عنوان IP أو هوية المستخدم تلقائيًا (بيانات عيادة حساسة)
  dataCollection: { userInfo: false },
});
