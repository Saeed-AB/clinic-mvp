-- Run once clients send request IDs. Only the definer wrappers may call the original routines.
revoke execute on function public.add_payment(uuid,integer,uuid,text,text) from public, anon, authenticated, service_role;
revoke execute on function public.add_settlement(uuid,integer,uuid,text,text) from public, anon, authenticated, service_role;
revoke execute on function public.edit_settlement_payment(uuid,integer,uuid,text,text) from public, anon, authenticated, service_role;
notify pgrst, 'reload schema';
