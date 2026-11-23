# تصميم الواجهة الخلفية لنظام العيادات على Supabase

2026-11-21 · ملحق لخطة تنفيذ واجهة نظام العيادات (MVP)

## 1. نظرة عامة

هذه الوثيقة تصف الباك اند الحقيقي الذي سيحل محل `MockRepository` عند ربط Supabase: تصميم قاعدة البيانات، حالات الاستخدام، مخططات سير العمل، وطريقة عمل كل جزء على Supabase. الهدف أن يتحقق الانتقال بكتابة `SupabaseRepository` فقط، دون لمس الصفحات ولا الـ services ولا مسارات الـ API.

### مبادئ التصميم

- **عيادة واحدة لكل حساب**، لكن كل جدول يحمل `clinic_id` ويُحمى بـ RLS، فيسهل التوسع لعيادات متعددة لاحقًا دون إعادة تصميم.
- **الرصيد لا يُخزن**؛ يُحسب دائمًا من الزيارات والدفعات والرصيد الافتتاحي عبر Views، فلا يختلف رقم بين شاشة وأخرى.
- **لا حذف لأي حركة مالية**: إلغاء مع سبب (`is_cancelled` + `cancel_reason`)، ويمنع الحذف trigger وصلاحيات.
- **المبالغ أعداد صحيحة** (`integer`) بدون كسور، وكل حركة مالية تحمل `currency`.
- **لقطة ثابتة للخدمات**: اسم الخدمة وسعرها يُنسخان إلى `visit_services` وقت الإضافة، فتغيير السعر لا يمس الزيارات القديمة.
- **التوقيت**: كل الأوقات `timestamptz` (UTC داخليًا)، وتاريخ الزيارة `date`، و"اليوم" يُحدد دائمًا بتوقيت Asia/Aden.
- **الكتابة الحساسة عبر دوال RPC** تنفذ القواعد والصلاحيات والتدقيق داخل معاملة واحدة، فلا تعتمد سلامة الأرقام على سلوك الواجهة.

## 2. تصميم قاعدة البيانات

### 2.1 مخطط العلاقات (ER)

&#91;embedded content: مخطط العلاقات · 9 جداول و8 علاقات\]

المريض يملك زيارات وأرصدة افتتاحية ودفعات (السداد)، والزيارة تملك خدمات ودفعات. الجدولان profiles (المستخدمون) وaudit\_log (التدقيق) يرتبطان بالعيادة نفسها ولم يُرسما للتبسيط.

### 2.2 الأنواع المعدودة (Enums)

| النوع | القيم |
| --- | --- |
| `user_role` | admin, receptionist |
| `gender` | male, female |
| `visit_status` | scheduled, open, completed, cancelled |
| `payment_kind` | visit\_payment (مرتبطة بزيارة), settlement (سداد على الرصيد العام) |
| `balance_source` | manual, import |

### 2.3 الجداول

| الجدول | الحقول الرئيسية | القيود والفهارس |
| --- | --- | --- |
| `clinics` | id, name, address, phone, base\_currency, file\_number\_start, next\_file\_number, next\_visit\_no | سجل واحد في الـ MVP؛ العدادان يُزادان داخل RPC بقفل صف |
| `profiles` | id (= auth.users.id), clinic\_id, full\_name, username, role, is\_active | unique (clinic\_id, username)؛ الإيقاف بدل الحذف |
| `doctors` | id, clinic\_id, name, specialty, is\_active | فهرس على (clinic\_id, is\_active) |
| `services` | id, clinic\_id, name, default\_price, is\_entry\_fee, is\_active | default\_price >= 0؛ فهرس فريد جزئي: خدمة واحدة فقط is\_entry\_fee لكل عيادة |
| `payment_methods` | id, clinic\_id, name, is\_active | unique (clinic\_id, name)؛ كل محفظة طريقة مستقلة |
| `patients` | id, clinic\_id, file\_number, full\_name, gender, birth\_year, phone, area, notes, created\_by, created\_at | unique (clinic\_id, file\_number)؛ فهرس غير فريد على phone (الجوال يتكرر)؛ فهرس بحث على الاسم |
| `visits` | id, clinic\_id, visit\_no, patient\_id, doctor\_id, visit\_date, checked\_in\_at, status, discount\_amount, currency, closed\_at, closed\_by, cancel\_reason, cancelled\_by, cancelled\_at, treatment\_plan\_id (null), created\_by | unique (clinic\_id, visit\_no)؛ discount\_amount >= 0؛ فهارس (clinic\_id, visit\_date, status) و(patient\_id) |
| `visit_services` | id, clinic\_id, visit\_id, service\_id, name\_snapshot, price, added\_by, added\_at, is\_cancelled, cancel\_reason, cancelled\_by | price >= 0؛ فهرس على visit\_id |
| `payments` | id, clinic\_id, patient\_id, visit\_id (null), kind, amount, currency, method\_id, receipt\_no, note, created\_by, created\_at, is\_cancelled, cancel\_reason, cancelled\_by, cancelled\_at | amount > 0؛ CHECK: (kind = visit\_payment) يساوي (visit\_id غير فارغ)؛ فهارس على patient\_id وعلى created\_at |
| `opening_balances` | id, clinic\_id, patient\_id, amount, currency, note, source, created\_by, created\_at | يُنشأ من ملف المريض أو من الاستيراد |
| `audit_log` | id, clinic\_id, user\_id, at, entity, entity\_id, action, before (jsonb), after (jsonb) | للكتابة فقط؛ لا سياسة قراءة للتطبيق، ولا واجهة له |

### 2.4 العروض والحسابات (Views)

الرصيد وإجمالي الزيارة يُحسبان في Views بخيار `security_invoker` حتى تُطبق سياسات RLS على المستخدم نفسه:

```sql
create view public.visit_totals with (security_invoker = true) as
select v.id as visit_id, v.clinic_id, v.patient_id, v.currency, v.status,
  coalesce(sum(vs.price) filter (where not vs.is_cancelled), 0) as services_total,
  coalesce(sum(vs.price) filter (where not vs.is_cancelled), 0) - v.discount_amount as total
from public.visits v
left join public.visit_services vs on vs.visit_id = v.id
group by v.id;

create view public.patient_balances with (security_invoker = true) as
select clinic_id, patient_id, currency, sum(amount) as balance
from (
  select clinic_id, patient_id, currency, total as amount
    from public.visit_totals where status in ('open', 'completed')
  union all
  select clinic_id, patient_id, currency, amount from public.opening_balances
  union all
  select clinic_id, patient_id, currency, -amount
    from public.payments where not is_cancelled
) t
group by clinic_id, patient_id, currency;
```

الموجب = عليه دين، الصفر = خالص، السالب = له رصيد. العرض يجمع حسب العملة، فيبقى صحيحًا حتى لو أُضيفت عملات لاحقًا. أما `buildLedger` (سجل الحركات مع الرصيد بعد كل حركة) فيُنفذ كـ View أو دالة تستخدم `sum() over (order by ...)` وتُرجع الأحدث أولًا.

### 2.5 قواعد تُفرض داخل القاعدة

- **منع الحذف**: `revoke delete` على كل جداول الحركات، وtrigger يرفع خطأ عند أي `DELETE` كحماية ثانية.
- **رقم الملف والزيارة**: الرقم التالي يُؤخذ بـ `update clinics set next_file_number = next_file_number + 1 ... returning`، فلا يتكرر مع الطلبات المتزامنة.
- **الخصم**: لا يتجاوز مجموع الخدمات غير الملغاة؛ يُفحص في كل RPC يغير الخدمات أو الخصم.
- **انتقالات الحالة**: scheduled إلى open (تسجيل الحضور)، open إلى completed (إغلاق)، وأي حالة إلى cancelled (مدير فقط مع سبب). أي انتقال آخر يُرفض.
- **التدقيق**: trigger عام على الجداول يكتب في `audit_log` القيمة قبل وبعد مع `auth.uid()`.
- **السداد والدفعة**: الدفعة المرتبطة بزيارة تأخذ `patient_id` من الزيارة نفسها (لا من المدخل)، فلا يختلف المريض بين الاثنين.

## 3. مخطط حالات الاستخدام (Use Case)

### 3.1 المخطط

&#91;embedded content: مخطط حالات الاستخدام · دوران و19 حالة\]

المدير يرث كل حالات المسجل ويضيف عليها الإلغاء والتعديل بعد الإغلاق والإعدادات والاستيراد، والمسجل يرى الإقفال ليومه فقط.

### 3.2 حالات الاستخدام حسب الدور

| حالة الاستخدام | المدير | المسجل | ملاحظة |
| --- | --- | --- | --- |
| تسجيل الدخول والخروج | نعم | نعم | حسابان في التجربة |
| عرض الرئيسية وملخص اليوم | نعم | نعم | إجمالي الديون للمدير فقط |
| البحث عن مريض (رقم ملف أو جوال) | نعم | نعم |  |
| إنشاء مريض وتعديل بياناته | نعم | نعم | تعديل رقم الملف للمدير فقط |
| إنشاء زيارة (اليوم أو مجدولة) | نعم | نعم |  |
| تسجيل الحضور (مجدولة إلى مفتوحة) | نعم | نعم |  |
| إضافة خدمة وتعديل سعرها وإضافة خصم | نعم | نعم | بعد الإغلاق للمدير فقط |
| إضافة دفعة | نعم | نعم | بعد الإغلاق للمدير فقط |
| إغلاق الزيارة | نعم | نعم |  |
| إلغاء زيارة أو خدمة أو دفعة | نعم | لا | سبب إجباري؛ المسجل قبل الإغلاق فقط حسب جدول الصلاحيات |
| تسجيل سداد على الرصيد | نعم | نعم |  |
| إضافة رصيد افتتاحي | نعم | لا |  |
| عرض المدينين | نعم | نعم |  |
| تصدير المدينين إلى إكسل | نعم | لا |  |
| الإقفال اليومي | أي يوم | اليوم فقط |  |
| إدارة الإعدادات والمستخدمين | نعم | لا | المدير لا يوقف نفسه |
| استيراد الأرصدة الافتتاحية | نعم | لا |  |

## 4. مخططات سير العمل (Flow Chart)

### 4.1 رحلة المريض في يوم الزيارة

&#91;embedded content: مسار المريض · 7 خطوات وقرار واحد\]

المتبقي بعد الإغلاق لا يُحذف: يبقى في رصيد المريض ويظهر في المدينين حتى يُسدد.

### 4.2 دورة حياة الزيارة

&#91;embedded content: دورة حياة الزيارة · 4 حالات\]

أي انتقال غير مرسوم يُرفض من دالة RPC، والإلغاء من أي حالة يحتاج دور المدير وسببًا إجباريًا.

### 4.3 مسار الطلب داخل النظام

&#91;embedded content: مسار الطلب · 4 طبقات وخدمة مصادقة\]

القراءة تمر عبر RLS مباشرة، أما الكتابة فتمر دائمًا عبر دوال RPC تنفذ الصلاحيات والقواعد، ثم يسجل الـ trigger التدقيق.

## 5. كيف يعمل الباك اند على Supabase

### 5.1 البنية

المتصفح يتحدث مع Next.js فقط، ولا يتصل بـ Supabase مباشرة. الطبقات بعد الانتقال:

1. الصفحات والمكونات ثم `services` (axios)، دون أي تغيير عن الـ MVP.
2. Route Handlers: تتحقق بـ zod ثم تستدعي `getRepository()`.
3. `SupabaseRepository` يستخدم `@supabase/ssr` بعميل يحمل جلسة المستخدم (JWT) فتُطبق سياسات RLS عليه.
4. Postgres في Supabase: الجداول والـ Views ودوال RPC وسياسات RLS والـ triggers.

مفتاح الخدمة (service role) لا يُستخدم إلا في مسارين على الخادم فقط: إنشاء مستخدم جديد وإعادة تعيين كلمة المرور (Admin API)، ولا يوضع أبدًا في متغير يبدأ بـ `NEXT_PUBLIC_`.

### 5.2 المصادقة والمستخدمون

- Supabase Auth يعتمد البريد، بينما النظام يدخل باسم مستخدم. الحل: لكل مستخدم بريد داخلي مولد مثل `username@clinic.internal` (لا يُرسل إليه شيء)، ومسار `POST /api/auth/login` يحول اسم المستخدم إلى هذا البريد ثم يستدعي `signInWithPassword`.
- جدول `profiles` يحمل الدور والعيادة والحالة. إيقاف المستخدم = `is_active = false` مع منعه في دوال الصلاحيات.
- على الخادم نستخدم `supabase.auth.getUser()` للتحقق من الجلسة وليس `getSession()` وحدها.
- إعادة تعيين كلمة المرور: المدير يطلبها، فيولد الخادم كلمة مؤقتة ويحدثها بـ Admin API ويعرضها مرة واحدة.
- الـ middleware يحدّث الجلسة ويحول غير المسجلين إلى `/login` ويمنع المسجل من `/settings` و`/import` كما في الـ MVP.

### 5.3 الصلاحيات (RLS)

دوال مساعدة في schema خاص غير مكشوف عبر الـ API:

```sql
create schema private;

create function private.clinic_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select clinic_id from public.profiles where id = auth.uid() and is_active
$$;

create function private.role() returns public.user_role
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = auth.uid() and is_active
$$;

alter table public.patients enable row level security;
create policy patients_select on public.patients
  for select to authenticated using (clinic_id = private.clinic_id());
```

القاعدة العامة:

- **القراءة**: كل جدول يقرأه المستخدم الفعّال من عيادته فقط.
- **جداول الإعدادات** (الخدمات، الأطباء، طرق الدفع، المستخدمون): سياسة إدخال وتعديل للمدير فقط، بدون سياسة حذف.
- **الحركات** (المرضى، الزيارات، الخدمات، الدفعات، الأرصدة): لا يوجد insert/update/delete مباشر للمستخدم؛ الكتابة عبر RPC فقط.
- `audit_log`: لا قراءة ولا كتابة مباشرة من التطبيق؛ يكتبه الـ trigger.

### 5.4 دوال الكتابة (RPC)

كل دالة `security definer` بـ `search_path = ''`، وتنفذ بالترتيب: التحقق من الدور والعيادة، قفل الصف `for update`، فحص حالة الزيارة والصلاحية (بما فيها قاعدة بعد الإغلاق للمدير فقط)، ثم الكتابة. الأخطاء تُرفع برموز واضحة (`NOT_FOUND`، `FORBIDDEN`، `CONFLICT`، `VALIDATION`) يحولها الـ Route Handler إلى 404 و403 و409 و400.

```sql
create function public.add_payment(
  p_visit_id uuid, p_amount int, p_method_id uuid,
  p_receipt_no text, p_note text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v public.visits; pid uuid;
begin
  select * into v from public.visits
   where id = p_visit_id and clinic_id = private.clinic_id() for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if v.status = 'cancelled' then raise exception 'CONFLICT'; end if;
  if v.status = 'completed' and private.role() <> 'admin' then
    raise exception 'FORBIDDEN';
  end if;
  insert into public.payments(clinic_id, patient_id, visit_id, kind, amount,
      currency, method_id, receipt_no, note, created_by)
  values (v.clinic_id, v.patient_id, v.id, 'visit_payment', p_amount,
      v.currency, p_method_id, p_receipt_no, p_note, auth.uid())
  returning id into pid;
  return pid;
end $$;
```

قائمة الدوال: `create_patient`، `update_patient`، `create_visit`، `check_in_visit`، `close_visit`، `cancel_visit`، `add_visit_service`، `update_visit_service_price`، `cancel_visit_service`، `set_visit_discount`، `add_payment`، `cancel_payment`، `add_settlement`، `add_opening_balance`، `import_opening_balances(jsonb)`، وللقراءة المجمعة `dashboard(date)` و`daily_closing(date)`.

دالة `daily_closing` ترفض (FORBIDDEN) طلب المسجل ليومٍ غير "اليوم" بتوقيت Asia/Aden، وتحسب "اليوم" بـ `(now() at time zone 'Asia/Aden')::date` داخل القاعدة فلا يتأثر بتوقيت الخادم.

### 5.5 ربط الـ Endpoints بما يقابلها في Supabase

| المورد | التنفيذ في Supabase |
| --- | --- |
| الدخول | Supabase Auth (`signInWithPassword`, `signOut`, `getUser`) مع profiles |
| الرئيسية | RPC: `dashboard(date)`؛ إجمالي الديون من `patient_balances` للمدير فقط |
| المرضى: بحث وتفاصيل | جدول `patients` مع `patient_balances`؛ البحث برقم الملف أو الجوال أو الاسم |
| المرضى: إنشاء وتعديل | RPC: `create_patient`, `update_patient` |
| فحص رقم الملف والجوال | استعلام على `patients` (unique و index) |
| سجل المريض | View/دالة السجل مع الرصيد بعد كل حركة |
| الزيارات: قائمة وتفاصيل | `visits` مع `visit_totals` وجداول الخدمات والدفعات |
| الزيارات: إنشاء وحالة | RPC: `create_visit`, `check_in_visit`, `close_visit`, `cancel_visit` |
| الخدمات والخصم | RPC: `add_visit_service`, `update_visit_service_price`, `cancel_visit_service`, `set_visit_discount` |
| الدفعات والسداد | RPC: `add_payment`, `cancel_payment`, `add_settlement` |
| المدينون | View: `patient_balances` حيث الرصيد أكبر من صفر مع آخر زيارة وآخر سداد |
| الإقفال اليومي | RPC: `daily_closing(date)` |
| الإعدادات | جداول الإعدادات مباشرة بسياسات المدير؛ المستخدمون عبر Admin API |
| الاستيراد | RPC: `import_opening_balances(jsonb)` (تحقق ثم حفظ في معاملة واحدة) |
| إعادة ضبط التجربة | يُحذف عند الانتقال |

### 5.6 الإعداد والبيئة

- **أدوات**: Supabase CLI؛ المخطط كله في `supabase/migrations/*.sql` تحت git، والتجربة المحلية بـ `supabase start`، والنشر بـ `supabase db push`.
- **الأنواع**: `supabase gen types typescript` لتوليد أنواع TypeScript ومقارنتها بـ `lib/types`.
- **البيانات الأولية**: `supabase/seed.sql` مبني من `seed.ts` للتجربة المحلية فقط، ولا يُشغَّل على الإنتاج.
- **متغيرات Netlify**: `DATA_SOURCE=supabase`، `NEXT_PUBLIC_SUPABASE_URL`، `NEXT_PUBLIC_SUPABASE_ANON_KEY` (أو ما يقابله من publishable key حسب نسخة المشروع)، و`SUPABASE_SERVICE_ROLE_KEY` (سري، للخادم فقط).
- **مشروعان**: واحد للتطوير والتجربة وآخر للإنتاج، ولكل منهما مفاتيحه.

### 5.7 خطوات الانتقال من الوهمي إلى Supabase

| الخطوة | المحتوى | معيار القبول |
| --- | --- | --- |
| S1 | كتابة الـ migrations: الأنواع والجداول والفهارس والقيود والـ Views | تنجح `supabase db reset` محليًا بلا أخطاء |
| S2 | RLS ودوال `private.*` والـ triggers (منع الحذف والتدقيق) | اختبارات SQL: مستخدم عيادة أخرى لا يرى شيئًا، والمسجل لا ينفذ عمليات المدير |
| S3 | دوال RPC وقواعد الحالات | نفس سيناريوهات اختبارات `domain` تنجح على القاعدة |
| S4 | `SupabaseRepository` والمصادقة داخل `withAuth` و`middleware` | اختبارات الـ Route Handlers تنجح على الـ mock وعلى Supabase |
| S5 | seed.sql وتجربة محلية كاملة، ثم تشغيل Playwright على Supabase | السيناريو الشامل ينجح، والأرصدة مطابقة في كل الشاشات |
| S6 | مشروع الإنتاج وتحويل `DATA_SOURCE` وحذف `/api/dev/reset` وشريط التجربة | رابط الإنتاج يعمل بالحسابين الحقيقيين |

### 5.8 الأمان والاستمرارية

- RLS مفعلة على كل جدول في schema العام دون استثناء، وتُراجع بـ Supabase Security Advisor قبل الإنتاج.
- كلمات المرور تدار بالكامل عند Supabase Auth ولا تُخزن في جداولنا.
- النسخ الاحتياطي اليومي، ومع بيانات مالية يُنصح بخطة تدعم الاستعادة إلى نقطة زمنية (PITR).
- تقييد معدل محاولات الدخول، وتسجيل الأخطاء في الخادم دون كتابة بيانات المرضى في السجلات.
- اختبار تكامل يتأكد أن مجموع الرصيد في `patient_balances` يساوي مجموع سجل الحركات لكل مريض.

## 6. قرارات وافتراضات في هذا التصميم

- **دفعة وسداد**: `payments.kind` يفرق بينهما؛ الدفعة مرتبطة بزيارة والسداد على الرصيد العام بلا توزيع على الزيارات.
- **العمر**: تُخزن `birth_year` (يُدخل العمر وتُحسب السنة) فيبقى العمر صحيحًا مع الزمن.
- **رقم الزيارة**: تسلسلي لكل عيادة، يعرض بصيغة V-000123 من `visit_no`.
- **وقت الزيارة**: `checked_in_at` وقت تسجيل الحضور، و`created_at` وقت الإنشاء؛ الواجهة تقرر أيهما تعرض.
- **العملات**: المخطط يدعم تعددها، لكن الـ MVP يعمل بعملة العيادة الأساسية. تغيير العملة الأساسية بعد وجود حركات يحتاج قرارًا منفصلًا (الأفضل منعه).
- **المحافظ**: كل محفظة صف مستقل في `payment_methods` يضيفه المدير.
- **الجدولة**: `treatment_plan_id` عمود جاهز للخطط العلاجية مستقبلًا وقيمته فارغة الآن.
