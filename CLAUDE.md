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
- مفتاح service role لا يُستخدم إلا من src/lib/data/supabase/admin-client.ts (إنشاء مستخدم
  وإعادة تعيين كلمة مرور)، ولا يوضع أبدًا في متغير NEXT_PUBLIC_*.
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

## حسابات التجربة
- admin / admin123 (مدير) — reception / reception123 (مسجل)
- هذه الآن حسابات Supabase Auth حقيقية (بريد داخلي `username@clinic.internal`)، لا بيانات وهمية.

## متغيرات البيئة (DATA_SOURCE=supabase)
- NEXT_PUBLIC_SUPABASE_URL، NEXT_PUBLIC_SUPABASE_ANON_KEY، SUPABASE_SERVICE_ROLE_KEY (سرّي)،
  DATA_SOURCE=supabase، NEXT_PUBLIC_DATA_SOURCE=supabase (نسخة علنية تتحكم فقط بإخفاء قسم
  "إعادة ضبط التجربة" في الواجهة — لا قيمة حساسة فيها).
