-- 236. Limitar tres permisos de ejecución de socios y cuotas.
-- Ningún cambio de datos, de esquema expuesto ni de definición de funciones.
do $permisos236$
declare
  descuento constant regprocedure := 'public.bm_pinto_my_registration_test_membership_discount()';
  anterior constant regprocedure := 'public.bm_pinto_check_membership_test_renewal(text)';
  vigente constant regprocedure := 'public.bm_pinto_check_membership_renewal_192(text)';
  limpieza constant regprocedure := 'bm_pinto.clear_test_receipt_rejection_on_quota_delete()';
begin
  perform set_config('lock_timeout','4s',true);
  if not exists (
    select 1 from pg_proc v join pg_proc a on a.proowner=v.proowner
    where v.oid=vigente and a.oid=anterior and v.prosecdef
      and position('bm_pinto_check_membership_test_renewal(' in v.prosrc)>0
  ) or not exists (
    select 1 from pg_trigger where tgfoid=limpieza
      and tgrelid='bm_pinto.registration_test_agreement_payments'::regclass
      and tgname='clear_test_receipt_rejection' and tgenabled in ('O','A')
  ) then
    raise exception 'Revisar la renovación de socios y la limpieza automática de cuotas';
  end if;

  revoke execute on function public.bm_pinto_my_registration_test_membership_discount() from public, anon;
  revoke execute on function public.bm_pinto_check_membership_test_renewal(text) from public, anon, authenticated;
  revoke execute on function bm_pinto.clear_test_receipt_rejection_on_quota_delete() from public, anon, authenticated;

  if has_function_privilege('anon',descuento,'execute')
     or not has_function_privilege('authenticated',descuento,'execute')
     or has_function_privilege('anon',anterior,'execute')
     or has_function_privilege('authenticated',anterior,'execute')
     or has_function_privilege('anon',limpieza,'execute')
     or has_function_privilege('authenticated',limpieza,'execute')
     or not has_function_privilege('anon',vigente,'execute')
     or not has_function_privilege('authenticated',vigente,'execute')
     or not has_function_privilege('service_role',descuento,'execute')
     or not has_function_privilege('service_role',anterior,'execute')
     or not has_function_privilege('service_role',vigente,'execute')
     or not has_function_privilege((select proowner from pg_proc where oid=vigente),anterior,'execute')
  then
    raise exception 'Permisos de socios y cuotas distintos de los esperados';
  end if;
  perform pg_notify('pgrst','reload schema');
end;
$permisos236$;
