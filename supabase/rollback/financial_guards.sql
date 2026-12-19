-- Restore the previous application access before rolling back the application.
grant execute on function public.add_payment(uuid,integer,uuid,text,text),
  public.add_settlement(uuid,integer,uuid,text,text),
  public.edit_settlement_payment(uuid,integer,uuid,text,text) to authenticated, service_role;
notify pgrst, 'reload schema';
-- Only if the associated rule must be reverted. Do not remove payment history, reasons or request keys.
CREATE OR REPLACE FUNCTION public.cancel_payment(p_payment_id uuid, p_reason text)
 RETURNS TABLE(patient_id uuid, visit_id uuid)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cid uuid; p public.payments; v_status public.visit_status;
begin
  cid := private.center_id();
  select * into p from public.payments where id = p_payment_id and center_id = cid for update;
  if not found then raise exception 'NOT_FOUND:الدفعة غير موجودة'; end if;
  if p.is_cancelled then raise exception 'CONFLICT:الدفعة ملغاة مسبقًا'; end if;

  if p.visit_id is not null then
    select status into v_status from public.visits where id = p.visit_id;
    if private.role() <> 'admin' and v_status = 'completed' then raise exception 'FORBIDDEN'; end if;
  end if;
  -- دفعة سداد عام (visit_id is null): لا قيد على الدور، مثل إنشائها تمامًا

  if p_reason is null or btrim(p_reason) = '' then raise exception 'VALIDATION:اذكر سبب الإلغاء'; end if;

  update public.payments set is_cancelled = true, cancel_reason = btrim(p_reason), cancelled_by = auth.uid(), cancelled_at = now()
  where id = p_payment_id;

  return query select p.patient_id, p.visit_id;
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
$function$
;
CREATE OR REPLACE FUNCTION public.update_visit_service_price(p_visit_id uuid, p_row_id uuid, p_price integer)
 RETURNS visits
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cid uuid; v public.visits; row_ public.visit_services;
begin
  cid := private.center_id();
  select * into v from public.visits where id = p_visit_id and center_id = cid for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  perform private.assert_visit_editable(v);
  select * into row_ from public.visit_services where id = p_row_id and visit_id = p_visit_id;
  if not found then raise exception 'NOT_FOUND:الخدمة غير موجودة في هذه الزيارة'; end if;
  if row_.is_cancelled then raise exception 'CONFLICT:الخدمة ملغاة'; end if;
  if p_price is null or p_price < 0 then raise exception 'VALIDATION:سعر الخدمة غير صحيح'; end if;
  update public.visit_services set price = p_price where id = p_row_id;
  return v;
end $function$
;
drop trigger if exists freeze_currency on public.centers;
drop trigger if exists enforce_currency on public.visits;
drop trigger if exists enforce_currency on public.payments;
drop trigger if exists enforce_currency on public.direct_services;
drop trigger if exists enforce_currency on public.opening_balances;
