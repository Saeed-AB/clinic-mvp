-- Additive rollout. No changes to existing rows or RPC permissions.
create table private.visit_requests (
  center_id uuid not null,
  request_id uuid not null,
  fingerprint bytea not null,
  visit_id uuid references public.visits(id),
  primary key (center_id, request_id)
);
revoke all on private.visit_requests from public, anon, authenticated;

-- Every nested RPC shares this statement's transaction. Any exception rolls back
-- the reservation, numbering, patient, visit, services, receipt and audit rows.
create function public.register_visit_once(p_request_id uuid, p_input jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  cid uuid := private.center_id();
  actor uuid := auth.uid();
  signature bytea;
  prior private.visit_requests;
  patient_id_ uuid := nullif(p_input->>'patientId','')::uuid;
  patient_ jsonb := nullif(p_input->'newPatient','null'::jsonb);
  payment_ jsonb := nullif(p_input->'payment','null'::jsonb);
  v public.visits;
  line jsonb;
begin
  if cid is null or actor is null then raise exception 'FORBIDDEN'; end if;
  if p_request_id is null or jsonb_typeof(p_input) is distinct from 'object'
    or (patient_id_ is null) = (patient_ is null)
    or (p_input->>'clinicId') is null or (p_input->>'date') is null
    or jsonb_typeof(p_input->'services') is distinct from 'array' then
    raise exception 'VALIDATION:بيانات الزيارة غير مكتملة';
  end if;

  -- Keep only a fingerprint, not a second copy of the patient's personal data.
  signature := sha256(convert_to(jsonb_build_array(actor,p_input)::text, 'UTF8'));
  insert into private.visit_requests(center_id, request_id, fingerprint)
    values (cid, p_request_id, signature) on conflict do nothing;
  select * into strict prior from private.visit_requests
    where center_id=cid and request_id=p_request_id for update;
  if prior.fingerprint <> signature then
    raise exception 'CONFLICT:استُخدم معرّف الزيارة لطلب مختلف';
  end if;
  if prior.visit_id is not null then return prior.visit_id; end if;

  if patient_ is not null then
    select id into strict patient_id_ from public.create_patient(
      patient_->>'name', (patient_->>'gender')::public.gender_type,
      (patient_->>'age')::integer, patient_->>'phone', patient_->>'area',
      patient_->>'notes', (patient_->>'fileNumber')::integer
    );
  end if;
  select * into strict v from public.create_visit(
    patient_id_, nullif(p_input->>'doctorId','')::uuid,
    (p_input->>'date')::date, (p_input->>'clinicId')::uuid
  );
  for line in select value from jsonb_array_elements(p_input->'services') loop
    perform public.add_visit_service(v.id, (line->>'serviceId')::uuid, (line->>'price')::integer);
  end loop;
  if payment_ is not null then
    perform public.add_payment_once(
      v.id, (payment_->>'amount')::integer, (payment_->>'methodId')::uuid,
      (payment_->>'requestId')::uuid, payment_->>'receiptNo', payment_->>'note'
    );
  end if;

  update private.visit_requests set visit_id=v.id where center_id=cid and request_id=p_request_id;
  return v.id;
end $$;
revoke all on function public.register_visit_once(uuid,jsonb) from public, anon;
grant execute on function public.register_visit_once(uuid,jsonb) to authenticated;
notify pgrst, 'reload schema';
