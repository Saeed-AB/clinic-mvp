create or replace view public.patients_overview with (security_invoker=true) as
 SELECT p.id,
    p.center_id,
    p.file_number,
    p.full_name,
    p.gender,
    p.birth_year,
    p.phone,
    p.area,
    p.notes,
    p.created_by,
    p.created_at,
    COALESCE(b.balance, (0)::numeric) AS balance,
        CASE
            WHEN (COALESCE(b.balance, (0)::numeric) > (0)::numeric) THEN 'debt'::text
            WHEN (COALESCE(b.balance, (0)::numeric) < (0)::numeric) THEN 'credit'::text
            ELSE 'settled'::text
        END AS indicator,
    la.last_visit,
    la.last_payment,
    (select k.name from public.visits v join public.clinics k on k.id=v.clinic_id
     where v.patient_id=p.id and v.status<>'cancelled' order by v.visit_date desc,v.visit_no desc limit 1) last_clinic
   FROM ((patients p
     LEFT JOIN patient_net_balance b ON ((b.patient_id = p.id)))
     LEFT JOIN patient_last_activity la ON ((la.patient_id = p.id)));
create function private.ar_search(t text) returns text language sql immutable parallel safe set search_path='' as $$
 select lower(translate(coalesce(t,''),'أإآةىـًٌٍَُِّْ','اااهي'))
$$;
create index center_search on public.centers using gin(private.ar_search(name) extensions.gin_trgm_ops) where published;
create index clinic_search on public.clinics using gin(private.ar_search(name||' '||coalesce(description,'')) extensions.gin_trgm_ops) where visible and is_active;
create index doctor_search on public.doctors using gin(private.ar_search(name||' '||coalesce(specialty,'')) extensions.gin_trgm_ops) where visible and is_active;
create function public.directory_matches(q text) returns setof uuid language sql stable security definer set search_path='' as $$
 select id from public.centers where published and private.ar_search(name) like '%'||private.ar_search(q)||'%'
 union
 select k.center_id from public.clinics k join public.centers c on c.id=k.center_id where c.published and k.visible and k.is_active and private.ar_search(k.name||' '||coalesce(k.description,'')) like '%'||private.ar_search(q)||'%'
 union
 select d.center_id from public.doctors d join public.centers c on c.id=d.center_id join public.doctor_clinics l on d.id=l.doctor_id join public.clinics k on k.id=l.clinic_id
 where c.published and d.visible and d.is_active and k.visible and k.is_active and private.ar_search(d.name||' '||coalesce(d.specialty,'')) like '%'||private.ar_search(q)||'%'
$$;
grant execute on function public.directory_matches(text) to anon,authenticated;

create function public.filtered_directory(q text, p_slug text) returns jsonb language sql stable security definer set search_path='' as $$
with c as (select id,name,address,phone,city,area,map_url,slug from public.centers where published and (p_slug is null or slug=p_slug) and (q='' or id in(select public.directory_matches(q)))),
k as (select id,center_id,name,description from public.clinics where center_id in (select id from c) and is_active and visible),
d as (select id,center_id,name,specialty,bio,photo from public.doctors where center_id in (select id from c) and is_active and visible),
l as (select clinic_id,doctor_id from public.doctor_clinics where clinic_id in(select id from k) and doctor_id in(select id from d)),
s as (select clinic_id,doctor_id,weekday,starts,ends from public.schedules where clinic_id in(select id from k) and (doctor_id is null or (clinic_id,doctor_id) in(select * from l))),
e as (select center_id,clinic_id,doctor_id,day,kind,starts,ends from public.schedule_exceptions where center_id in(select id from c) and day between (now() at time zone 'Asia/Aden')::date-1 and (now() at time zone 'Asia/Aden')::date+30 and (clinic_id is null or clinic_id in(select id from k)) and (doctor_id is null or (clinic_id,doctor_id) in(select * from l)))
select jsonb_build_object('centers',(select jsonb_agg(c) from c),'clinics',(select jsonb_agg(k) from k),'doctors',(select jsonb_agg(d) from d where id in(select doctor_id from l)),'links',(select jsonb_agg(l) from l),'slots',(select jsonb_agg(s) from s),'exceptions',(select jsonb_agg(e) from e))
$$;

grant execute on function public.filtered_directory(text,text) to anon,authenticated;

