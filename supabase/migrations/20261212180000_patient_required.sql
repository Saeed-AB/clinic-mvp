alter table public.direct_services add constraint direct_service_requires_patient check (patient_id is not null or cancelled) not valid;
