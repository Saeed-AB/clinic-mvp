import { withSentryConfig } from "@sentry/nextjs/config";

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Type-checking runs in CI/locally via `npm run typecheck`; the Netlify build stays fast.
  typescript: { ignoreBuildErrors: true },
  eslint: { ignoreDuringBuilds: true },
};

export default withSentryConfig(nextConfig, {
  org: "saeed-beraia",
  project: "clinic-mvp",

  // يُرفع السورس ماب فقط إذا توفر SENTRY_AUTH_TOKEN (متغير بيئة سرّي في Netlify)؛
  // بدونه يستمر البناء عاديًا لكن الأخطاء تظهر بالكود المضغوط بدل الأصلي.
  authToken: process.env.SENTRY_AUTH_TOKEN,

  // لا نطبع سجلات الرفع إلا داخل CI لتبقى مخرجات البناء المحلي نظيفة.
  silent: !process.env.CI,

  // رفع مجموعة أوسع من الملفات لستاك تريس أوضح.
  widenClientFileUpload: true,
});
