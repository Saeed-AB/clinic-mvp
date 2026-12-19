-- The existing payment audit trigger records the reason alongside old and new amounts.
alter table public.payments add column edit_reason text;
CREATE OR REPLACE FUNCTION public.correct_settlement(p_payment_id uuid, p_amount integer, p_method_id uuid, p_receipt_no text DEFAULT NULL::text, p_note text DEFAULT NULL::text, p_reason text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cid uuid; p public.payments;
begin
  cid := private.center_id();
  select * into p from public.payments where id = p_payment_id and center_id = cid for update;
  if not found then raise exception 'NOT_FOUND:الدفعة غير موجودة'; end if;
  if p.kind <> 'settlement' then raise exception 'VALIDATION:هذه العملية لدفعات السداد العام فقط'; end if;
  if p.is_cancelled then raise exception 'CONFLICT:لا يمكن تعديل دفعة ملغاة'; end if;
  if (p.created_at at time zone 'Asia/Aden')::date <> (now() at time zone 'Asia/Aden')::date then
    if private.role() is distinct from 'admin' then raise exception 'FORBIDDEN'; end if;
    if length(btrim(coalesce(p_reason,''))) not between 3 and 300 then
      raise exception 'VALIDATION:اذكر سبب تعديل التسديد السابق';
    end if;
  end if;
  if p_amount is null or p_amount <= 0 then raise exception 'VALIDATION:المبلغ يجب أن يكون أكبر من صفر'; end if;
  if not exists (select 1 from public.payment_methods where id = p_method_id and center_id = cid and is_active) then
    raise exception 'VALIDATION:طريقة الدفع غير متاحة';
  end if;

  update public.payments
     set amount = p_amount, edit_reason = nullif(btrim(p_reason),''),
         method_id = p_method_id,
         receipt_no = nullif(btrim(coalesce(p_receipt_no, '')), ''),
         note = nullif(btrim(coalesce(p_note, '')), '')
   where id = p_payment_id;

  return p.patient_id;
end $function$
;
revoke all on function public.correct_settlement(uuid,integer,uuid,text,text,text) from public, anon;
grant execute on function public.correct_settlement(uuid,integer,uuid,text,text,text) to authenticated, service_role;

-- Serialize retries by center and request, preserving the original values even after corrections.
create table private.payment_requests (
  center_id uuid not null, request_id uuid not null, signature jsonb not null,
  payment_id uuid references public.payments(id), primary key(center_id, request_id)
);
revoke all on private.payment_requests from public, anon, authenticated;

create function public.add_payment_once(p_visit_id uuid, p_amount integer, p_method_id uuid, p_request_id uuid,
  p_receipt_no text default null, p_note text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  cid uuid := private.center_id();
  fingerprint jsonb := jsonb_build_array(auth.uid(),'add_payment',p_visit_id,p_amount,p_method_id,
    nullif(btrim(p_receipt_no),''), nullif(btrim(p_note),''));
  prior private.payment_requests;
  pid uuid;
begin
  if p_request_id is null then raise exception 'VALIDATION:معرّف الدفعة مطلوب'; end if;
  insert into private.payment_requests(center_id,request_id,signature) values(cid,p_request_id,fingerprint)
    on conflict do nothing;
  select * into strict prior from private.payment_requests where center_id=cid and request_id=p_request_id for update;
  if prior.signature <> fingerprint then raise exception 'CONFLICT:استُخدم معرّف الدفعة لعملية مختلفة'; end if;
  if prior.payment_id is not null then return prior.payment_id; end if;
  pid := public.add_payment(p_visit_id,p_amount,p_method_id,p_receipt_no,p_note);
  update private.payment_requests set payment_id=pid where center_id=cid and request_id=p_request_id;
  return pid;
end $$;
revoke all on function public.add_payment_once(uuid,integer,uuid,uuid,text,text) from public, anon;
grant execute on function public.add_payment_once(uuid,integer,uuid,uuid,text,text) to authenticated, service_role;

create function public.add_settlement_once(p_patient_id uuid, p_amount integer, p_method_id uuid, p_request_id uuid,
  p_receipt_no text default null, p_note text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  cid uuid := private.center_id();
  fingerprint jsonb := jsonb_build_array(auth.uid(),'add_settlement',p_patient_id,p_amount,p_method_id,
    nullif(btrim(p_receipt_no),''), nullif(btrim(p_note),''));
  prior private.payment_requests;
  pid uuid;
begin
  if p_request_id is null then raise exception 'VALIDATION:معرّف الدفعة مطلوب'; end if;
  insert into private.payment_requests(center_id,request_id,signature) values(cid,p_request_id,fingerprint)
    on conflict do nothing;
  select * into strict prior from private.payment_requests where center_id=cid and request_id=p_request_id for update;
  if prior.signature <> fingerprint then raise exception 'CONFLICT:استُخدم معرّف الدفعة لعملية مختلفة'; end if;
  if prior.payment_id is not null then return prior.payment_id; end if;
  pid := public.add_settlement(p_patient_id,p_amount,p_method_id,p_receipt_no,p_note);
  update private.payment_requests set payment_id=pid where center_id=cid and request_id=p_request_id;
  return pid;
end $$;
revoke all on function public.add_settlement_once(uuid,integer,uuid,uuid,text,text) from public, anon;
grant execute on function public.add_settlement_once(uuid,integer,uuid,uuid,text,text) to authenticated, service_role;
notify pgrst, 'reload schema';
