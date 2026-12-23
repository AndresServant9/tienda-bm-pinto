-- Las cuentas eliminadas no deben convertir sus compras en pedidos de invitado.
alter table bm_pinto.orders add column buyer_account_id uuid;
create index orders_buyer_232 on bm_pinto.orders(buyer_account_id,created_at desc,id desc)
 where buyer_account_id is not null;

create function public.bm_pinto_create_account_order_232(link_code text,payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 actor uuid:=bm_pinto.verified_family_user();
 existing jsonb;
 saved jsonb;
begin
 if actor is null or not exists(select from auth.users u where u.id=actor
   and u.email_confirmed_at is not null and lower(btrim(u.email))=lower(btrim(auth.jwt()->>'email'))) then
   raise exception 'Vuelve a iniciar sesión' using errcode='42501';
 end if;
 select l.result into strict existing from bm_pinto.guest_test_links l
 where l.token_hash=sha256(convert_to(link_code,'UTF8')) and l.expires_at>now() for update;
 if existing is not null and not exists(select from bm_pinto.orders o
    where o.id=(existing->>'id')::uuid and o.buyer_account_id=actor) then
   raise exception 'Vuelve a preparar el pedido' using errcode='42501';
 end if;
 saved:=public.bm_pinto_create_guest_test_order(link_code,payload);
 if existing is null then
   update bm_pinto.orders set buyer_account_id=actor
   where id=(saved->>'id')::uuid and buyer_account_id is null;
   if not found then raise exception 'No se pudo vincular el pedido'; end if;
 end if;
 return saved;
end $fn$;
revoke all on function public.bm_pinto_create_account_order_232(text,jsonb) from public,anon,authenticated;
grant execute on function public.bm_pinto_create_account_order_232(text,jsonb) to authenticated;

-- Mantener las comprobaciones y la paginación existentes. Abortar ante una definición inesperada.
do $migration$
declare patch record; src text; updated text; f oid;
begin
 for patch in select * from (values
 ('bm_pinto_my_orders','lower(btrim(o.email)) = lower(btrim(u.email))',
 '(o.buyer_account_id=u.id or (o.buyer_account_id is null and lower(btrim(o.email)) = lower(btrim(u.email))))'),
 ('bm_pinto_my_checkout_contact','lower(btrim(o.email)) = lower(btrim(u.email))',
 '(o.buyer_account_id=u.id or (o.buyer_account_id is null and lower(btrim(o.email)) = lower(btrim(u.email))))'),
 ('bm_pinto_player_dossier','lower(btrim(o.email))=any(emails)',
 $new$((o.buyer_account_id is null and lower(btrim(o.email))=any(emails))
  or (not minor and o.buyer_account_id=p.personal_account)
  or (minor and exists(select from bm_pinto.family_accounts a where a.family_id=p.family_id and a.user_id=o.buyer_account_id)))$new$),
 ('bm_pinto_my_club_summary_188','from purchase_emails e join bm_pinto.orders o on lower(btrim(o.email))=e.email',
 $new$from bm_pinto.orders o join lateral (
    select pe.scope,pe.profile,pe.priority from purchase_emails pe
    where o.buyer_account_id is null and lower(btrim(o.email))=pe.email
    union all
    select 'Cuenta propia',null::uuid,0 where o.buyer_account_id=v_actor and v_email=lower(btrim(auth.jwt()->>'email'))
    union all
    select case when p.minor then 'Pedido familiar' else 'Pedido del jugador' end,p.id,1
    from visible_players p where o.buyer_account_id<>v_actor and (
      (not p.minor and p.personal_account=o.buyer_account_id)
      or (p.minor and exists(select from bm_pinto.family_accounts fa where fa.family_id=p.family_id and fa.user_id=o.buyer_account_id)))
    order by 3,2 limit 1
   ) e on true$new$),
 ('bm_pinto_confirm_player_purchases','where lower(btrim(email))=email_value and not is_test','where buyer_account_id is null and lower(btrim(email))=email_value and not is_test'),
 ('bm_pinto_confirm_family_contact','where lower(btrim(email))=email_value and not is_test','where buyer_account_id is null and lower(btrim(email))=email_value and not is_test')
 ) as p(name,old_sql,new_sql) loop
 select oid into strict f from pg_proc where pronamespace='public'::regnamespace and proname=patch.name;
 src:=pg_get_functiondef(f);
 if array_length(string_to_array(src,patch.old_sql),1) is distinct from 2 then raise exception 'Revisar %',patch.name;end if;
 updated:=replace(src,patch.old_sql,patch.new_sql);
 execute updated;
 end loop;
end $migration$;
notify pgrst,'reload schema';
