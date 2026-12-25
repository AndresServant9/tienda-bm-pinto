-- Oculta solicitudes archivadas en Mis inscripciones y Mi club. No borra datos.
begin;
do $guard$
declare current_hash text;begin
 select md5(replace(prosrc,E'\r\n',E'\n')) into current_hash from pg_proc where oid='public.bm_pinto_my_membership_requests()'::regprocedure;
 if current_hash is null or current_hash not in('3449a53b339ffd1666918f421d9f6192','11de09f53b6f57562cacbfd297ecede0') then raise exception 'La consulta de solicitudes personales ha cambiado: revisa SQL 195 antes de aplicarlo';end if;
end;$guard$;
CREATE OR REPLACE FUNCTION public.bm_pinto_my_membership_requests()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  account_email text;
begin
  select lower(btrim(u.email)) into account_email
  from auth.users u
  where u.id=(select auth.uid()) and u.email_confirmed_at is not null;
  if account_email is null then
    raise exception 'Inicia sesión con una cuenta verificada' using errcode='42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id',r.id,'season',r.season,'kind',r.kind,
      'full_name',case when r.kind='renew' then directory.full_name else r.profile->>'fullName' end,
      'received_at',r.received_at,'approved_at',r.approved_at,
      'rejected_at',r.rejected_at,'awaiting_receipt',r.awaiting_receipt,
      'is_campaign',r.is_campaign,
      'fee',bm_pinto.membership_fee_190(r.season)-coalesce(discounts.membership_discount,0),
      'installment_discount',coalesce(discounts.installment_discount,0),
      'card_state',case when r.is_campaign then delivery.state else r.card_state end
    ) order by r.received_at desc)
    from bm_pinto.membership_test_requests r
    left join lateral (
        select p->>'fullName' as full_name,p->>'email' as email
        from (select bm_pinto.request_profile_192(r.id) as p) resolved
      ) directory on true
    left join bm_pinto.membership_card_deliveries delivery on delivery.request_id=r.id
    left join lateral (
      select sum(amount) filter(where target='membership') as membership_discount,
        sum(amount) filter(where target='installment') as installment_discount
      from bm_pinto.membership_test_child_discounts where request_id=r.id
    ) discounts on true
    where not exists (select 1 from bm_pinto.membership_request_archives archived where archived.request_id=r.id)
      and account_email=lower(btrim(case when r.kind='renew' then directory.email else r.profile->>'email' end))
  ),'[]'::jsonb);
end;
$function$;

revoke all on function public.bm_pinto_my_membership_requests() from public,anon;
grant execute on function public.bm_pinto_my_membership_requests() to authenticated;
notify pgrst,'reload schema';
commit;
