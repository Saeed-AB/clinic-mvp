-- Upgrade the existing clinic schema in place. IDs, profile memberships and balances stay intact.
alter table public.clinics rename to centers;
alter table public.centers rename constraint clinics_pkey to centers_pkey;
alter function private.clinic_id() rename to center_id;
do $$
declare r record;
begin
 for r in select table_name,table_type from information_schema.tables t where table_schema='public' and exists
 (select from information_schema.columns c where c.table_schema='public' and c.table_name=t.table_name and column_name='clinic_id') loop
 execute format('alter %s public.%I rename column clinic_id to center_id',case when r.table_type='VIEW' then 'view' else 'table' end,r.table_name);
 end loop;
 -- Stored PL/pgSQL bodies are textual. Existing RLS/FKs already track the renamed objects by OID.
 for r in select pg_get_functiondef(p.oid) def from pg_proc p join pg_namespace n on n.oid=pronamespace
 where nspname in ('private','public') and prokind='f' and (prosrc like '%clinic_id%' or prosrc like '%public.clinics%') loop
 execute replace(replace(r.def,'clinic_id','center_id'),'public.clinics','public.centers');
 end loop;
end $$;
alter table public.centers add city text default '', add area text default '', add map_url text check(map_url is null or map_url ~ '^https://'),
 add slug text unique check(slug ~ '^[a-z0-9][a-z0-9-]{1,62}$'), add published boolean not null default false, add check(not published or slug is not null);
alter table public.doctors add bio text, add photo text, add visible boolean not null default true, add unique(center_id,id);
alter table public.services add available_in_all boolean not null default true, add unique(center_id,id);
create table public.clinics(
 id uuid primary key default gen_random_uuid(), center_id uuid not null references public.centers,
 name text not null check(length(trim(name))>0), description text, is_active boolean not null default true,
 visible boolean not null default true, doctor_required boolean not null default true, entry_fee_service_id uuid,
 unique(center_id,id), unique(center_id,name), foreign key(center_id,entry_fee_service_id) references public.services(center_id,id));
insert into public.clinics(id,center_id,name,entry_fee_service_id)
 select c.id,c.id,c.name,s.id from public.centers c left join public.services s on s.center_id=c.id and s.is_entry_fee;
create table public.doctor_clinics(
 id uuid primary key default gen_random_uuid(),center_id uuid not null,clinic_id uuid not null,doctor_id uuid not null,
 foreign key(center_id,clinic_id) references public.clinics(center_id,id), foreign key(center_id,doctor_id) references public.doctors(center_id,id),unique(clinic_id,doctor_id));
insert into public.doctor_clinics(center_id,clinic_id,doctor_id) select center_id,center_id,id from public.doctors;
create table public.service_clinics(
 id uuid primary key default gen_random_uuid(),center_id uuid not null,clinic_id uuid not null,service_id uuid not null,
 foreign key(center_id,clinic_id) references public.clinics(center_id,id), foreign key(center_id,service_id) references public.services(center_id,id),unique(clinic_id,service_id));
alter table public.visits add clinic_id uuid, alter doctor_id drop not null;
alter table public.visits disable trigger visits_audit;
update public.visits set clinic_id=center_id;
alter table public.visits enable trigger visits_audit;
alter table public.visits alter clinic_id set not null, add foreign key(center_id,clinic_id) references public.clinics(center_id,id);
alter table public.visits add legacy_duplicate boolean not null default false;
with ranked as (select id,row_number() over(partition by clinic_id,patient_id,visit_date,doctor_id order by visit_no) n from public.visits where status <> 'cancelled') update public.visits set legacy_duplicate=true where id in(select id from ranked where n>1);
create unique index visit_once on public.visits(clinic_id,patient_id,visit_date,doctor_id) nulls not distinct where not legacy_duplicate and status <> 'cancelled';
create index clinic_queue on public.visits(clinic_id,visit_date,queue_position);
create table public.schedules(
 id uuid primary key default gen_random_uuid(),center_id uuid not null,clinic_id uuid not null,doctor_id uuid,
 weekday int not null check(weekday between 0 and 6),starts int not null check(starts between 0 and 1439),ends int not null check(ends between 0 and 1440 and ends<>starts),
 foreign key(center_id,clinic_id) references public.clinics(center_id,id), foreign key(clinic_id,doctor_id) references public.doctor_clinics(clinic_id,doctor_id) on delete cascade);
create table public.schedule_exceptions(
 id uuid primary key default gen_random_uuid(),center_id uuid not null references public.centers,clinic_id uuid,doctor_id uuid,
 day date not null,reason text,kind text not null check(kind in ('closed','absent','extra')),
 starts int not null default 0 check(starts between 0 and 1439),ends int not null default 1440 check(ends between 0 and 1440 and ends<>starts),
 check((kind='closed' and doctor_id is null) or (kind<>'closed' and clinic_id is not null and doctor_id is not null)),
 foreign key(center_id,clinic_id) references public.clinics(center_id,id),foreign key(clinic_id,doctor_id) references public.doctor_clinics(clinic_id,doctor_id) on delete cascade);
create index exceptions_dates on public.schedule_exceptions(center_id,day);
do $$
declare t text; rule text;
begin
 foreach t in array array['clinics','doctor_clinics','service_clinics','schedules','schedule_exceptions'] loop
 rule:='center_id=private.center_id()';
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from anon,authenticated',t);
 execute format('grant select,insert,update on public.%I to authenticated',t);
 if t<>'clinics' then execute format('grant delete on public.%I to authenticated',t); end if;
 execute format('create policy internal_read on public.%I for select to authenticated using (%s)',t,rule);
 if t not in ('schedules','schedule_exceptions') then rule:=rule||' and private.role()=''admin'''; end if;
 execute format('create policy internal_write on public.%I for all to authenticated using (%s) with check (%s)',t,rule,rule);
 execute format('create trigger audit_changes after insert or update or delete on public.%I for each row execute function private.write_audit()',t);
 end loop;
end $$;
grant update(city,area,map_url,slug,published) on public.centers to authenticated;
grant update(bio,photo,visible) on public.doctors to authenticated;
grant update(available_in_all) on public.services to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('doctor-photos','doctor-photos',false,524288,array['image/webp']) on conflict do nothing;
create policy manage_photos on storage.objects for all to authenticated using
(bucket_id='doctor-photos' and split_part(name,'/',1)=private.center_id()::text and private.role()='admin')
with check(bucket_id='doctor-photos' and split_part(name,'/',1)=private.center_id()::text and private.role()='admin');
drop function public.create_visit(uuid,uuid,date);
drop function public.daily_closing(date);
CREATE OR REPLACE FUNCTION public.add_visit_service(p_visit_id uuid, p_service_id uuid, p_price integer)
 RETURNS visits
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cid uuid; v public.visits; svc record;
begin
  cid := private.center_id();
  select * into v from public.visits where id = p_visit_id and center_id = cid for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  perform private.assert_visit_editable(v);
  select id, name, is_active into svc from public.services where id = p_service_id and center_id = cid and (available_in_all or exists(select from public.service_clinics where service_id=p_service_id and clinic_id=v.clinic_id));
  if svc.id is null then raise exception 'VALIDATION:الخدمة غير موجودة'; end if;
  if not svc.is_active then raise exception 'VALIDATION:الخدمة موقوفة'; end if;
  if p_price is null or p_price < 0 then raise exception 'VALIDATION:سعر الخدمة غير صحيح'; end if;
  insert into public.visit_services (center_id, visit_id, service_id, name_snapshot, price, added_by)
  values (cid, p_visit_id, p_service_id, svc.name, p_price, auth.uid());
  return v;
end $function$
;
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

  with day_visits as (
    select v.*, vt.services_total
    from public.visits v
    join public.visit_totals vt on vt.visit_id = v.id
    where v.center_id = cid and v.visit_date = p_date and (p_clinic_id is null or v.clinic_id=p_clinic_id) and (p_doctor_id is null or v.doctor_id=p_doctor_id) and v.status in ('open', 'completed')
  ),
  day_pays as (
    select p.* from public.payments p
    where p.center_id = cid and ((p_clinic_id is null and p_doctor_id is null) or exists(select from public.visits vv where vv.id=p.visit_id and (p_clinic_id is null or vv.clinic_id=p_clinic_id) and (p_doctor_id is null or vv.doctor_id=p_doctor_id))) and (p.created_at at time zone 'Asia/Aden')::date = p_date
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
    from (select doctor_id, count(*) as visits, sum(services_total) as services from day_visits group by doctor_id) t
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
      'type', case when p.kind = 'settlement' then 'settlement' else 'payment' end,
      'patientId', p.patient_id, 'patientName', pt.full_name, 'fileNumber', pt.file_number,
      'amount', p.amount, 'methodName', pm.name, 'userName', pr.full_name, 'cancelled', p.is_cancelled
    ) order by p.created_at)
    from day_pays p
    join public.patients pt on pt.id = p.patient_id
    join public.payment_methods pm on pm.id = p.method_id
    left join public.profiles pr on pr.id = p.created_by
  )
  select jsonb_build_object(
    'date', p_date,
    'visitsCount', (select count(*) from day_visits),
    'servicesTotal', (select coalesce(sum(services_total), 0) from day_visits),
    'discountsTotal', (select coalesce(sum(discount_amount), 0) from day_visits),
    'collected', (select coalesce(sum(amount), 0) from active_pays),
    'collectedFromToday', (select coalesce(sum(amount), 0) from active_pays where visit_id in (select id from day_visits)),
    'collectedFromPrevious', (select coalesce(sum(amount), 0) from active_pays) - (select coalesce(sum(amount), 0) from active_pays where visit_id in (select id from day_visits)),
    'newDebts', (select coalesce(sum(greatest(0, dv.services_total - dv.discount_amount - coalesce(pv.paid, 0))), 0)
                 from day_visits dv left join paid_per_visit pv on pv.visit_id = dv.id),
    'byMethod', coalesce((select * from by_method), '[]'::jsonb),
    'settlements',(select coalesce(sum(amount),0) from public.payments where center_id=cid and kind='settlement' and not is_cancelled and (created_at at time zone 'Asia/Aden')::date=p_date),
    'byClinic',(select jsonb_agg(jsonb_build_object('name',c.name,'visits',(select count(*) from day_visits where clinic_id=c.id),'services',(select coalesce(sum(services_total),0) from day_visits where clinic_id=c.id),'paid',(select coalesce(sum(p.amount),0) from active_pays p join public.visits v on v.id=p.visit_id where v.clinic_id=c.id))) from public.clinics c where c.center_id=cid and (p_clinic_id is null or c.id=p_clinic_id)),
    'byDoctor', coalesce((select * from by_doctor), '[]'::jsonb),
    'discountsByUser', coalesce((select * from by_user), '[]'::jsonb),
    'transactions', coalesce((select * from transactions), '[]'::jsonb)
  ) into result;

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
    select * from v_rows union all select * from p_rows union all select * from o_rows
  ),
  ordered as (
    select *, sum(debit - credit) over (order by sort_key)::int as running
    from merged
  )
  select id, entry_date, entry_type, doctor_name, details, debit, credit, running as balance_after, cancelled, cancel_reason, visit_id
  from ordered
  order by sort_key desc;
$function$
;
CREATE OR REPLACE FUNCTION public.create_visit(p_patient_id uuid, p_doctor_id uuid, p_date date,p_clinic_id uuid)
 RETURNS visits
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cid uuid; today date; vno int; result public.visits; cur public.currency_code;
begin
  cid := private.center_id();
  if cid is null then raise exception 'FORBIDDEN'; end if;
  today := (now() at time zone 'Asia/Aden')::date;
  if p_date < today then raise exception 'VALIDATION:لا يمكن تسجيل زيارة بتاريخ سابق'; end if;
  if not exists (select 1 from public.patients where id = p_patient_id and center_id = cid) then raise exception 'NOT_FOUND:المريض غير موجود'; end if;
  if not exists(select from public.clinics where id=p_clinic_id and center_id=cid and is_active) then raise exception 'VALIDATION:اختر عيادة فعالة'; end if;
  if p_doctor_id is not null then
   if not exists(select from public.doctor_clinics dc join public.doctors d on d.id=dc.doctor_id where dc.clinic_id=p_clinic_id and d.id=p_doctor_id and d.is_active) then raise exception 'VALIDATION:الطبيب غير متاح في هذه العيادة'; end if;
  elsif exists(select from public.clinics c join public.doctor_clinics dc on dc.clinic_id=c.id join public.doctors d on d.id=dc.doctor_id where c.id=p_clinic_id and c.doctor_required and d.is_active) then raise exception 'VALIDATION:اختر الطبيب'; end if;
  if exists (
    select 1 from public.visits
    where center_id = cid and patient_id = p_patient_id and clinic_id=p_clinic_id and doctor_id is not distinct from p_doctor_id
      and visit_date = p_date and status <> 'cancelled'
  ) then
    raise exception 'VALIDATION:هذا المريض مسجّل بالفعل عند هذا الطبيب في نفس اليوم';
  end if;

  select base_currency into cur from public.centers where id = cid;
  update public.centers set next_visit_no = next_visit_no + 1 where id = cid returning next_visit_no - 1 into vno;

  insert into public.visits (clinic_id, center_id, visit_no, queue_position, patient_id, doctor_id, visit_date, status, checked_in_at, currency, created_by)
  values (p_clinic_id,cid, vno, vno::double precision, p_patient_id, p_doctor_id, p_date,
          (case when p_date = today then 'open' else 'scheduled' end)::public.visit_status,
          case when p_date = today then now() else null end,
          cur, auth.uid())
  returning * into result;
  return result;
end $function$
;
CREATE OR REPLACE FUNCTION public.move_visit(p_visit_id uuid, p_direction text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  cid uuid;
  v public.visits;
  neighbor public.visits;
begin
  cid := private.center_id();
  if cid is null then raise exception 'FORBIDDEN'; end if;
  if p_direction not in ('up', 'down') then raise exception 'VALIDATION:اتجاه غير صحيح'; end if;

  select * into v from public.visits where id = p_visit_id and center_id = cid;
  if not found then raise exception 'NOT_FOUND:الزيارة غير موجودة'; end if;
  if v.status not in ('scheduled', 'open') then
    raise exception 'VALIDATION:لا يمكن إعادة ترتيب زيارة مكتملة أو ملغاة';
  end if;

  if p_direction = 'up' then
    select * into neighbor from public.visits
      where center_id = cid and clinic_id = v.clinic_id and visit_date = v.visit_date
        and status in ('scheduled', 'open') and queue_position < v.queue_position
      order by queue_position desc
      limit 1;
  else
    select * into neighbor from public.visits
      where center_id = cid and clinic_id = v.clinic_id and visit_date = v.visit_date
        and status in ('scheduled', 'open') and queue_position > v.queue_position
      order by queue_position asc
      limit 1;
  end if;

  if not found then return; end if;

  update public.visits set queue_position = neighbor.queue_position where id = v.id;
  update public.visits set queue_position = v.queue_position where id = neighbor.id;
end $function$
;
CREATE OR REPLACE FUNCTION public.reorder_visit(p_visit_id uuid, p_prev_visit_id uuid, p_next_visit_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  cid uuid;
  v public.visits;
  prev public.visits;
  next public.visits;
  new_pos double precision;
begin
  cid := private.center_id();
  if cid is null then raise exception 'FORBIDDEN'; end if;

  select * into v from public.visits where id = p_visit_id and center_id = cid;
  if not found then raise exception 'NOT_FOUND:الزيارة غير موجودة'; end if;
  if v.status not in ('scheduled', 'open') then
    raise exception 'VALIDATION:لا يمكن إعادة ترتيب زيارة مكتملة أو ملغاة';
  end if;

  if p_prev_visit_id is not null then
    select * into prev from public.visits
      where id = p_prev_visit_id and center_id = cid and clinic_id = v.clinic_id and visit_date = v.visit_date;
    if not found then raise exception 'VALIDATION:زيارة مرجعية غير صحيحة'; end if;
  end if;
  if p_next_visit_id is not null then
    select * into next from public.visits
      where id = p_next_visit_id and center_id = cid and clinic_id = v.clinic_id and visit_date = v.visit_date;
    if not found then raise exception 'VALIDATION:زيارة مرجعية غير صحيحة'; end if;
  end if;

  if prev.id is not null and next.id is not null then
    new_pos := (prev.queue_position + next.queue_position) / 2;
  elsif prev.id is not null then
    new_pos := prev.queue_position + 1;
  elsif next.id is not null then
    new_pos := next.queue_position - 1;
  else
    new_pos := 0;
  end if;

  update public.visits set queue_position = new_pos where id = v.id;
end $function$
;
revoke all on function public.create_visit(uuid,uuid,date,uuid),public.daily_closing(date,uuid,uuid) from public,anon;
grant execute on function public.create_visit(uuid,uuid,date,uuid),public.daily_closing(date,uuid,uuid) to authenticated;
-- Public projection never exposes profiles, visit data or internal reasons
create function public.center_directory() returns jsonb language sql stable security definer set search_path='' as $$
with c as (select id,name,address,phone,city,area,map_url,slug from public.centers where published),
k as (select id,center_id,name,description from public.clinics where center_id in (select id from c) and is_active and visible),
d as (select id,center_id,name,specialty,bio,photo from public.doctors where center_id in (select id from c) and is_active and visible),
l as (select clinic_id,doctor_id from public.doctor_clinics where clinic_id in(select id from k) and doctor_id in(select id from d)),
s as (select clinic_id,doctor_id,weekday,starts,ends from public.schedules where clinic_id in(select id from k) and (doctor_id is null or (clinic_id,doctor_id) in(select * from l))),
e as (select center_id,clinic_id,doctor_id,day,kind,starts,ends from public.schedule_exceptions where center_id in(select id from c) and day between (now() at time zone 'Asia/Aden')::date-1 and (now() at time zone 'Asia/Aden')::date+30 and (clinic_id is null or clinic_id in(select id from k)) and (doctor_id is null or (clinic_id,doctor_id) in(select * from l)))
select jsonb_build_object('centers',(select jsonb_agg(c) from c),'clinics',(select jsonb_agg(k) from k),'doctors',(select jsonb_agg(d) from d where id in(select doctor_id from l)),'links',(select jsonb_agg(l) from l),'slots',(select jsonb_agg(s) from s),'exceptions',(select jsonb_agg(e) from e))
$$;
grant execute on function public.center_directory() to anon,authenticated;
create function public.save_department(p_id uuid,p_values jsonb,p_doctors uuid[]) returns uuid language plpgsql security invoker set search_path='' as $$
declare cid uuid:=private.center_id(); k uuid:=coalesce(p_id,gen_random_uuid()); fee uuid:=(p_values->>'entry_fee_service_id')::uuid;
begin
 if private.role() is distinct from 'admin' then raise exception 'FORBIDDEN'; end if;
 if fee is not null and not exists(select from public.services where id=fee and is_active and (available_in_all or exists(select from public.service_clinics where service_id=fee and clinic_id=k))) then raise exception 'الخدمة غير متاحة لهذه العيادة'; end if;
 insert into public.clinics(id,center_id,name,description,doctor_required,visible,is_active,entry_fee_service_id)
 values(k,cid,p_values->>'name',p_values->>'description',(p_values->>'doctor_required')::boolean,(p_values->>'visible')::boolean,(p_values->>'is_active')::boolean,fee)
 on conflict(id) do update set name=excluded.name,description=excluded.description,doctor_required=excluded.doctor_required,visible=excluded.visible,is_active=excluded.is_active,entry_fee_service_id=excluded.entry_fee_service_id;
 delete from public.doctor_clinics where clinic_id=k and not(doctor_id=any(p_doctors));
 insert into public.doctor_clinics(center_id,clinic_id,doctor_id) select cid,k,unnest(p_doctors) on conflict do nothing;
 return k;
end $$;
create function public.service_scope(p_service uuid,p_all boolean,p_units uuid[]) returns void language plpgsql security invoker set search_path='' as $$
begin
 if private.role() is distinct from 'admin' then raise exception 'FORBIDDEN'; end if;
 if not p_all and (coalesce(cardinality(p_units),0)=0 or exists(select from public.clinics where entry_fee_service_id=p_service and not(id=any(p_units)))) then raise exception 'تحقق من اختيار العيادات التي تستخدم الخدمة كرسوم دخول'; end if;
 update public.services set available_in_all=p_all where id=p_service;
 delete from public.service_clinics where service_id=p_service;
 if not p_all then insert into public.service_clinics(center_id,service_id,clinic_id) select private.center_id(),p_service,unnest(p_units); end if;
end $$;
revoke all on function public.service_scope(uuid,boolean,uuid[]),public.save_department(uuid,jsonb,uuid[]) from public,anon;
grant execute on function public.service_scope(uuid,boolean,uuid[]),public.save_department(uuid,jsonb,uuid[]) to authenticated;
