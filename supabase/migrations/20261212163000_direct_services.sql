-- An independent receipt. Never allocates a visit number or queue position.
create table public.direct_services(
 id uuid primary key default gen_random_uuid(),
 center_id uuid not null references public.centers, clinic_id uuid, doctor_id uuid,
 patient_id uuid references public.patients, patient_name text not null check(length(trim(patient_name)) between 1 and 150),
 lines jsonb not null, subtotal integer not null check(subtotal>=0),
 discount integer not null check(discount between 0 and subtotal),
 paid integer not null check(paid between 0 and subtotal-discount),
 currency public.currency_code not null, method_id uuid references public.payment_methods,
 created_at timestamptz not null default now(), created_by uuid not null references public.profiles,
 service_day date not null default (now() at time zone 'Asia/Aden')::date,
 revision integer not null default 1, cancelled boolean not null default false,cancel_reason text,
 check(patient_id is not null or paid=subtotal-discount),check((paid>0)=(method_id is not null)),
 foreign key(center_id,clinic_id) references public.clinics(center_id,id),
 foreign key(center_id,doctor_id) references public.doctors(center_id,id)
);
create index direct_by_day on public.direct_services(center_id,service_day,created_at desc);
create index direct_by_patient on public.direct_services(patient_id,created_at desc) where patient_id is not null;
alter table public.direct_services enable row level security;
revoke all on public.direct_services from public,anon,authenticated;
grant select on public.direct_services to authenticated;
create policy direct_read on public.direct_services for select to authenticated using(center_id=private.center_id());
create trigger direct_audit after insert or update on public.direct_services for each row execute function private.write_audit();

create function public.save_direct_service(payload jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare
 cid uuid:=private.center_id(); rid uuid:=(payload->>'id')::uuid; prior public.direct_services;
 pat uuid:=(payload->>'patient')::uuid; k uuid:=(payload->>'clinic')::uuid; doc uuid:=(payload->>'doctor')::uuid;
 pname text:=trim(payload->>'name'); method uuid:=(payload->>'method')::uuid;
 amount int:=(payload->>'paid')::int; reduction int:=(payload->>'discount')::int;
 item jsonb; sid uuid; title text; price int; total int:=0; snapshot jsonb:='[]';
begin
 if cid is null then raise exception 'FORBIDDEN'; end if;
 if rid is not null then
  if private.role() is distinct from 'admin' then raise exception 'FORBIDDEN'; end if;
  select * into prior from public.direct_services where id=rid and center_id=cid for update;
  if not found or prior.cancelled or prior.revision is distinct from (payload->>'revision')::int then raise exception 'تم تحديث العملية أو إلغاؤها، حدّث الصفحة'; end if;
 end if;
 if payload->>'reason' is not null then
  if rid is null or length(trim(payload->>'reason')) not between 3 and 300 then raise exception 'اذكر سبب الإلغاء'; end if;
  update public.direct_services set cancelled=true,cancel_reason=trim(payload->>'reason'),revision=revision+1 where id=rid;
  return rid;
 end if;
 if pat is not null then
  select full_name into pname from public.patients where id=pat and center_id=cid;
  if not found then raise exception 'ملف المريض غير متاح'; end if;
 end if;
 if pname is null or length(pname) not between 1 and 150 then raise exception 'أدخل اسم المريض';end if;
 if k is not null and not exists(select from public.clinics where id=k and center_id=cid and is_active) then raise exception 'العيادة غير متاحة'; end if;
 if doc is not null and not exists(select from public.doctors where id=doc and center_id=cid and is_active and (k is null or exists(select from public.doctor_clinics where clinic_id=k and doctor_id=doc))) then raise exception 'الطبيب غير متاح'; end if;
 if coalesce(jsonb_array_length(payload->'lines'),0) not between 1 and 50 then raise exception 'اختر خدمة واحدة على الأقل'; end if;
 for item in select jsonb_array_elements(payload->'lines') loop
  sid:=(item->>'id')::uuid; price:=(item->>'price')::int;
  select name into title from public.services where center_id=cid and id=sid and is_active and
    (k is null or available_in_all or exists(select from public.service_clinics where clinic_id=k and service_id=sid));
  if not found or price is null or price<0 then raise exception 'راجع الخدمة وسعرها'; end if;
  total:=total+price;
  snapshot:=snapshot||jsonb_build_array(jsonb_build_object('id',sid,'name',title,'price',price));
 end loop;
 if reduction is null or reduction not between 0 and total or amount is null or amount not between 0 and total-reduction then raise exception 'راجع الخصم والمبلغ المدفوع'; end if;
 if amount<total-reduction and pat is null then raise exception 'اربط الخدمة بملف المريض لحفظ الدين'; end if;
 if amount=0 then method:=null;
 elsif not exists(select from public.payment_methods where id=method and center_id=cid and is_active) then raise exception 'اختر طريقة دفع فعالة'; end if;
 if rid is null then
  insert into public.direct_services(center_id,clinic_id,doctor_id,patient_id,patient_name,lines,subtotal,discount,paid,currency,method_id,created_by)
  select cid,k,doc,pat,pname,snapshot,total,reduction,amount,base_currency,method,auth.uid() from public.centers where id=cid returning id into rid;
 else
  update public.direct_services set clinic_id=k,doctor_id=doc,patient_id=pat,patient_name=pname,lines=snapshot,subtotal=total,discount=reduction,paid=amount,method_id=method,revision=revision+1 where id=rid;
 end if;
 return rid;
end $$;
revoke all on function public.save_direct_service(jsonb) from public,anon;
grant execute on function public.save_direct_service(jsonb) to authenticated;
create or replace view public.patient_balances with(security_invoker=true) as
 SELECT center_id,
    patient_id,
    currency,
    sum(amount) AS balance
   FROM ( SELECT visit_totals.center_id,
            visit_totals.patient_id,
            visit_totals.currency,
            visit_totals.total AS amount
           FROM visit_totals
          WHERE (visit_totals.status = ANY (ARRAY['open'::visit_status, 'completed'::visit_status]))
        UNION ALL
         SELECT opening_balances.center_id,
            opening_balances.patient_id,
            opening_balances.currency,
            opening_balances.amount
           FROM opening_balances
          WHERE (NOT opening_balances.is_cancelled)
        UNION ALL
         SELECT payments.center_id,
            payments.patient_id,
            payments.currency,
            (- payments.amount)
           FROM payments
          WHERE (NOT payments.is_cancelled) union all select center_id,patient_id,currency,(subtotal-discount-paid)::bigint from public.direct_services where not cancelled and patient_id is not null) t
  GROUP BY center_id, patient_id, currency;
create or replace view public.patient_last_activity with(security_invoker=true) as
 SELECT id AS patient_id,
    center_id,
    ( SELECT max(v.visit_date) AS max
           FROM visits v
          WHERE ((v.patient_id = p.id) AND (v.status <> 'cancelled'::visit_status))) AS last_visit,
    greatest((select max(created_at) from public.direct_services where patient_id=p.id and paid>0 and not cancelled),( SELECT max(pay.created_at) AS max
           FROM payments pay
          WHERE ((pay.patient_id = p.id) AND (NOT pay.is_cancelled)))) AS last_payment
   FROM patients p;
CREATE OR REPLACE FUNCTION public.dashboard(p_date date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cid uuid; result jsonb; total_debts int; debtors_count int;
begin
  cid := private.center_id();
  if cid is null then raise exception 'FORBIDDEN'; end if;

  select jsonb_build_object(
    'visitsCount', count(*) filter (where status <> 'cancelled'),
    'openCount', count(*) filter (where status = 'open')
  ) into result
  from public.visits where center_id = cid and visit_date = p_date;

  result := result || jsonb_build_object(
    'collected', (select coalesce(sum(paid),0) from public.direct_services where center_id=cid and service_day=p_date and not cancelled)+(select coalesce(sum(amount), 0) from public.payments
                  where center_id = cid and not is_cancelled and (created_at at time zone 'Asia/Aden')::date = p_date)
  );

  if private.role() = 'admin' then
    select count(*) filter (where balance > 0), coalesce(sum(balance) filter (where balance > 0), 0)
      into debtors_count, total_debts
    from public.patients_overview where center_id = cid;
    result := result || jsonb_build_object('admin', jsonb_build_object('totalDebts', total_debts, 'debtorsCount', debtors_count));
  end if;

  return result;
end $function$
;
CREATE OR REPLACE FUNCTION public.patient_ledger(p_patient_id uuid)
 RETURNS TABLE(id uuid, entry_date date, entry_type text, doctor_name text, details text, debit integer, credit integer, balance_after integer, cancelled boolean, cancel_reason text, visit_id uuid)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with v as (
    select vi.id, vi.visit_date, coalesce(vi.checked_in_at, vi.created_at) as ts,
      vi.status, vi.discount_amount, vi.visit_no, concat_ws(' · ',cl.name,d.name) as doctor_name, vi.cancel_reason,
      (select coalesce(sum(vs.price) filter (where not vs.is_cancelled), 0) from public.visit_services vs where vs.visit_id = vi.id) as services_total,
      (select string_agg(vs.name_snapshot, '، ') from public.visit_services vs where vs.visit_id = vi.id and not vs.is_cancelled) as names
    from public.visits vi
    left join public.doctors d on d.id = vi.doctor_id join public.clinics cl on cl.id=vi.clinic_id
    where vi.patient_id = p_patient_id and vi.status <> 'scheduled'
  ),
  v_rows as (
    select id, visit_date::date as entry_date, 'visit'::text as entry_type, doctor_name,
      ('زيارة رقم ' || visit_no || case when names is not null then ' — ' || names else '' end
        || case when discount_amount > 0 then ' (خصم ' || discount_amount || ')' else '' end) as details,
      (case when status = 'cancelled' then 0 else services_total - discount_amount end)::int as debit,
      0::int as credit,
      (status = 'cancelled') as cancelled, cancel_reason, id as visit_id,
      (to_char(visit_date, 'YYYYMMDD') || to_char(ts, 'YYYYMMDDHH24MISSUS')) as sort_key
    from v
  ),
  p_rows as (
    select pay.id, pay.created_at::date as entry_date,
      (case when pay.kind = 'settlement' then 'settlement' else 'payment' end)::text as entry_type,
      null::text as doctor_name,
      (case when pay.kind = 'settlement' then 'سداد' else 'دفعة على زيارة ' || coalesce(vi.visit_no::text, '') end
        || ' — ' || pm.name || case when pay.receipt_no is not null then ' — سند ' || pay.receipt_no else '' end) as details,
      0::int as debit,
      (case when pay.is_cancelled then 0 else pay.amount end)::int as credit,
      pay.is_cancelled as cancelled, pay.cancel_reason, pay.visit_id,
      (to_char(pay.created_at, 'YYYYMMDD') || to_char(pay.created_at, 'YYYYMMDDHH24MISSUS')) as sort_key
    from public.payments pay
    join public.payment_methods pm on pm.id = pay.method_id
    left join public.visits vi on vi.id = pay.visit_id
    where pay.patient_id = p_patient_id
  ),
  o_rows as (
    select ob.id, ob.created_at::date as entry_date, 'opening'::text as entry_type,
      null::text as doctor_name,
      ('رصيد افتتاحي' || case when ob.note is not null then ' — ' || ob.note else '' end) as details,
      (case when ob.is_cancelled then 0 else ob.amount end)::int as debit,
      0::int as credit,
      ob.is_cancelled as cancelled, null::text as cancel_reason, null::uuid as visit_id,
      ('0000' || to_char(ob.created_at, 'YYYYMMDDHH24MISSUS')) as sort_key
    from public.opening_balances ob
    where ob.patient_id = p_patient_id
  ),
  merged as (
    select * from v_rows union all select x.id,x.service_day,'direct'::text,concat_ws(' · ',c.name,d.name),
    (select string_agg(i->>'name','، ') from jsonb_array_elements(x.lines)i)||case when x.discount>0 then ' (خصم '||x.discount||')' else '' end,
    case when cancelled then 0 else subtotal-discount end,case when cancelled then 0 else paid end,
    cancelled,cancel_reason,null::uuid,to_char(service_day,'YYYYMMDD')||to_char(x.created_at,'YYYYMMDDHH24MISSUS')
    from public.direct_services x left join public.clinics c on x.clinic_id=c.id left join public.doctors d on x.doctor_id=d.id
    where x.patient_id=p_patient_id
    union all select * from p_rows union all select * from o_rows
  ),
  ordered as (
    select *, sum(debit - credit) over (order by sort_key)::int as running
    from merged
  )
  select id, entry_date, entry_type, doctor_name, details, debit, credit, running as balance_after, cancelled, cancel_reason, visit_id
  from ordered
  order by sort_key desc;
$function$;
CREATE OR REPLACE FUNCTION public.daily_closing(p_date date,p_clinic_id uuid default null,p_doctor_id uuid default null)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cid uuid; is_today boolean; result jsonb;
begin
  cid := private.center_id();
  if cid is null then raise exception 'FORBIDDEN'; end if;
  is_today := p_date = (now() at time zone 'Asia/Aden')::date;
  if not is_today and private.role() <> 'admin' then raise exception 'FORBIDDEN'; end if;

  with direct as (
    select * from public.direct_services where center_id=cid and service_day=p_date
    and (p_clinic_id is null or clinic_id=p_clinic_id) and (p_doctor_id is null or doctor_id=p_doctor_id)
  ), day_visits as (
    select v.id,v.clinic_id,v.doctor_id,v.discount_amount,v.discount_by,vt.services_total,false as standalone
    from public.visits v
    join public.visit_totals vt on vt.visit_id = v.id
    where v.center_id = cid and v.visit_date = p_date and (p_clinic_id is null or v.clinic_id=p_clinic_id) and (p_doctor_id is null or v.doctor_id=p_doctor_id) and v.status in ('open', 'completed')
    union all select id,clinic_id,doctor_id,discount,created_by,subtotal,true from direct where not cancelled
  ),
  day_pays as (
    select p.id,p.method_id,p.created_at,p.created_by,p.visit_id,p.amount,p.is_cancelled,p.patient_id,p.kind::text,null::text as guest,
    (select v.clinic_id from public.visits v where v.id=p.visit_id) as clinic_id from public.payments p
    where p.center_id = cid and ((p_clinic_id is null and p_doctor_id is null) or exists(select from public.visits vv where vv.id=p.visit_id and (p_clinic_id is null or vv.clinic_id=p_clinic_id) and (p_doctor_id is null or vv.doctor_id=p_doctor_id))) and (p.created_at at time zone 'Asia/Aden')::date = p_date
    union all select id,method_id,created_at,created_by,id,paid,cancelled,patient_id,'direct',patient_name,clinic_id from direct where paid>0
  ),
  active_pays as (select * from day_pays where not is_cancelled),
  paid_per_visit as (
    select visit_id, coalesce(sum(amount), 0) as paid
    from active_pays where visit_id is not null
      and (created_at at time zone 'Asia/Aden')::date = p_date
    group by visit_id
  ),
  by_method as (
    select jsonb_agg(jsonb_build_object('methodId', pm.id, 'name', pm.name, 'amount', t.amount, 'count', t.count))
    from (select method_id, sum(amount) as amount, count(*) as count from active_pays group by method_id) t
    join public.payment_methods pm on pm.id = t.method_id
  ),
  by_doctor as (
    select jsonb_agg(jsonb_build_object('doctorId', d.id, 'name', d.name, 'visits', t.visits, 'services', t.services))
    from (select doctor_id, count(*) filter(where not standalone) as visits, sum(services_total) as services from day_visits group by doctor_id) t
    join public.doctors d on d.id = t.doctor_id
  ),
  by_user as (
    select jsonb_agg(jsonb_build_object('userId', pr.id, 'name', pr.full_name, 'amount', t.amount, 'count', t.count))
    from (select discount_by, sum(discount_amount) as amount, count(*) as count
          from day_visits where discount_amount > 0 and discount_by is not null group by discount_by) t
    join public.profiles pr on pr.id = t.discount_by
  ),
  transactions as (
    select jsonb_agg(jsonb_build_object(
      'id', p.id, 'time', to_char(p.created_at at time zone 'Asia/Aden', 'HH24:MI'),
      'type', case when p.kind='direct' then 'direct' when p.kind = 'settlement' then 'settlement' else 'payment' end,
      'patientId', p.patient_id, 'patientName', coalesce(pt.full_name,p.guest), 'fileNumber', pt.file_number,
      'amount', p.amount, 'methodName', pm.name, 'userName', pr.full_name, 'cancelled', p.is_cancelled
    ) order by p.created_at)
    from day_pays p
    left join public.patients pt on pt.id = p.patient_id
    join public.payment_methods pm on pm.id = p.method_id
    left join public.profiles pr on pr.id = p.created_by
  )
  select jsonb_build_object(
    'date', p_date,
    'directCount',(select count(*) from day_visits where standalone), 'visitsCount', (select count(*) from day_visits where not standalone),
    'servicesTotal', (select coalesce(sum(services_total), 0) from day_visits),
    'discountsTotal', (select coalesce(sum(discount_amount), 0) from day_visits),
    'collected', (select coalesce(sum(amount), 0) from active_pays),
    'collectedFromToday', (select coalesce(sum(amount), 0) from active_pays where visit_id in (select id from day_visits)),
    'collectedFromPrevious', (select coalesce(sum(amount), 0) from active_pays) - (select coalesce(sum(amount), 0) from active_pays where visit_id in (select id from day_visits)),
    'newDebts', (select coalesce(sum(greatest(0, dv.services_total - dv.discount_amount - coalesce(pv.paid, 0))), 0)
                 from day_visits dv left join paid_per_visit pv on pv.visit_id = dv.id),
    'byMethod', coalesce((select * from by_method), '[]'::jsonb),
    'settlements',(select coalesce(sum(amount),0) from public.payments where center_id=cid and kind='settlement' and not is_cancelled and (created_at at time zone 'Asia/Aden')::date=p_date),
    'byClinic',(select jsonb_agg(jsonb_build_object('name',c.name,'visits',(select count(*) from day_visits where not standalone and clinic_id=c.id),'services',(select coalesce(sum(services_total),0) from day_visits where clinic_id=c.id),'paid',(select coalesce(sum(p.amount),0) from active_pays p where p.clinic_id=c.id))) from public.clinics c where c.center_id=cid and (p_clinic_id is null or c.id=p_clinic_id)),
    'byDoctor', coalesce((select * from by_doctor), '[]'::jsonb),
    'discountsByUser', coalesce((select * from by_user), '[]'::jsonb),
    'transactions', coalesce((select * from transactions), '[]'::jsonb)
  ) into result;

  return result;
end $function$;

-- Materialize existing shared services once. New services are assigned in the clinic editor.
insert into public.service_clinics(center_id,clinic_id,service_id)
select s.center_id,c.id,s.id from public.services s join public.clinics c on c.center_id=s.center_id
where s.available_in_all on conflict do nothing;
update public.services set available_in_all=false where available_in_all;
alter table public.services alter column available_in_all set default false;
create function public.save_clinic_catalog(p_id uuid,p_values jsonb,p_doctors uuid[],p_services uuid[]) returns uuid
language plpgsql security invoker set search_path='' as $$
declare k uuid; fee uuid:=(p_values->>'entry_fee_service_id')::uuid;
begin
 if private.role() is distinct from 'admin' then raise exception 'FORBIDDEN'; end if;
 if fee is not null and not exists(select from public.services where id=fee and is_active and id=any(p_services)) then raise exception 'اختر رسوم الدخول من خدمات العيادة'; end if;
 k:=public.save_department(p_id,p_values-'entry_fee_service_id',p_doctors);
 delete from public.service_clinics where clinic_id=k and not(service_id=any(p_services));
 insert into public.service_clinics(center_id,clinic_id,service_id) select private.center_id(),k,unnest(p_services) on conflict do nothing;
 if fee is not null then update public.clinics set entry_fee_service_id=fee where id=k; end if;
 return k;
end $$;
revoke all on function public.save_clinic_catalog(uuid,jsonb,uuid[],uuid[]) from public,anon;
grant execute on function public.save_clinic_catalog(uuid,jsonb,uuid[],uuid[]) to authenticated;
