# نظام العيادات — واجهة MVP

## المرجعية
- المتطلبات: docs/requirements.md — عقد الـ API: docs/api.md
- لا تضف ميزات غير مذكورة في المتطلبات.

## قواعد ثابتة
- الباك اند الحقيقي على Supabase (مشروع kashfy)، DATA_SOURCE=supabase. التصميم الكامل في
  docs/Supabase_Clinic_System_Design.md. MockRepository (src/lib/data/mock) ما زال موجودًا
  للتطوير بدون شبكة فقط (DATA_SOURCE=mock)، ولا يُعدَّل بعد الآن كمصدر حقيقي.
- كل الكتابة الحساسة (مرضى، زيارات، خدمات، خصومات، دفعات، استيراد) عبر دوال RPC في Postgres
  (public.*) لا عبر insert/update مباشر من SupabaseRepository — القواعد والصلاحيات مفروضة
  هناك، لا في TypeScript. أي قاعدة جديدة تُضاف كـ migration + RPC، لا كشرط في الكود فقط.
- RLS مفعّل على كل جدول بلا استثناء؛ أي جدول جديد يحتاج سياسة select بالعيادة (private.clinic_id())
  قبل أي استخدام.
- لا حذف نهائيًا من القاعدة (trigger يرفض DELETE على جداول الحركات)؛ الإلغاء فقط.
- مفتاح service role لا يُستخدم إلا من src/lib/data/supabase/admin-client.ts (إنشاء مستخدم،
  إعادة تعيين كلمة مرور، وتزويد عيادة جديدة عبر src/app/api/platform/provision-clinic)، ولا
  يوضع أبدًا في متغير NEXT_PUBLIC_*.
- النظام SaaS متعدد العملاء (multi-tenant) على قاعدة بيانات واحدة: كل عيادة صف في clinics
  وكل مستخدم مربوط بـ clinic_id واحد عبر profiles، وRLS يعزل كل عيادة عن غيرها عبر
  private.clinic_id(). اسم المستخدم (profiles.username) فريد على مستوى المنصة كلها وليس
  لكل عيادة (migration 021)، لأن البريد الداخلي في Supabase Auth (username@clinic.internal)
  يجب أن يكون فريدًا عالميًا.
- إنشاء عيادة جديدة للعملاء يتم فقط عبر /platform (لوحة داخلية لصاحب المنصة فقط، محمية
  بـ PLATFORM_ADMIN_SECRET) — لا تُنشأ العيادات يدويًا بالـ SQL ولا تُشارك صفحة /platform
  مع العملاء.
- المكونات لا تستورد من lib/data مباشرة؛ تمر عبر lib/services (axios) ← /api ← Repository.
- أي حساب مالي مكانه lib/domain ومغطى باختبار (npm test).
- المبالغ أعداد صحيحة، وكل حركة مالية تحمل currency.
- لا حذف لأي حركة مالية: cancelled + cancelReason.
- الخصم على الزيارة كاملة: يُدخل كمبلغ أو نسبة ويُخزن كمبلغ.
- الأرقام لاتينية 0-9 مع فواصل الآلاف في كل مكان.
- كل التواريخ والأوقات بتوقيت Asia/Aden عبر lib/domain/dates.ts فقط.
- الواجهة RTL: استخدم خصائص منطقية (ms-/me-/ps-/pe-/start/end).
- الإجراءات السريعة في Sheet من جهة البداية (يمين).
- كل نصوص الواجهة بالعربية، والأزرار تبدأ بفعل.
- كل جدول: حالة تحميل + حالة فارغة + حالة خطأ.

## الأوامر
- npm run dev | build | typecheck | test

## متغيرات البيئة (DATA_SOURCE=supabase)
- NEXT_PUBLIC_SUPABASE_URL، NEXT_PUBLIC_SUPABASE_ANON_KEY، SUPABASE_SERVICE_ROLE_KEY (سرّي)،
  DATA_SOURCE=supabase، NEXT_PUBLIC_DATA_SOURCE=supabase (نسخة علنية تتحكم فقط بإخفاء قسم
  "إعادة ضبط التجربة" في الواجهة — لا قيمة حساسة فيها).
- PLATFORM_ADMIN_SECRET (سرّي، لا NEXT_PUBLIC): مفتاح لوحة /platform الداخلية لإنشاء عيادات
  جديدة. لا يُعطى لأي عميل.

## مراقبة الأخطاء (Sentry)
- مشروع Sentry: saeed-beraia/clinic-mvp (منظمة saeed-beraia، https://saeed-beraia.sentry.io).
- التهيئة في src/instrumentation-client.ts (المتصفح)، src/sentry.server.config.ts (Node)،
  src/sentry.edge.config.ts (middleware/Edge)، مربوطة عبر src/instrumentation.ts.
  src/app/error.tsx وsrc/app/global-error.tsx يرسلان الأخطاء بـ Sentry.captureException.
- الـ DSN علني (ليس سرًا) ومكتوب مباشرة في ملفات التهيئة الثلاثة.
- Session Replay وUser Feedback غير مفعّلة (بيانات مالية وشخصية للمرضى) — خطأ وأداء فقط،
  ودائمًا dataCollection.userInfo: false (لا نرسل IP/هوية تلقائيًا).
- SENTRY_AUTH_TOKEN (سرّي، اختياري): لرفع الـ source maps وقت البناء في next.config.mjs
  (withSentryConfig). بدونه يستمر البناء لكن الستاك تريس يظهر بالكود المضغوط.
