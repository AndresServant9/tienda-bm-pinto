-- Resumen privado de Mi club: una petición, sin fotos ni fichas completas.
-- No modifica inscripciones, pagos, pedidos ni solicitudes de socio.
begin;
create or replace function public.bm_pinto_my_club_summary_188() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
 v_actor uuid:=bm_pinto.verified_family_user();
 v_is_admin boolean:=coalesce(public.bm_pinto_is_admin(),false);
 v_email text;
begin
 select lower(btrim(email)) into strict v_email from auth.users where id=v_actor;
 return (
  with visible_players as materialized (
   select p.id,p.family_id,p.personal_account,p.full_name,
    p.birth>(now() at time zone 'Europe/Madrid')::date-interval '18 years' as minor,
    coalesce(p.profile->'sports'->>'category',p.profile->'archive'->>'category') as category,
    coalesce(p.profile->'archive','null'::jsonb)<>'null'::jsonb as has_archive
   from bm_pinto.family_players p
   where not v_is_admin and (p.personal_account=v_actor or (
    p.birth>(now() at time zone 'Europe/Madrid')::date-interval '18 years'
    and exists(select 1 from bm_pinto.family_accounts a where a.family_id=p.family_id and a.user_id=v_actor)))
  ), visible_families as (
   select distinct family_id from visible_players where minor
  ), family_emails as materialized (
   select a.family_id,lower(btrim(u.email)) as email
   from visible_families f join bm_pinto.family_accounts a on a.family_id=f.family_id
   join auth.users u on u.id=a.user_id where u.email_confirmed_at is not null
   union
   select c.family_id,lower(btrim(c.email))
   from visible_families f join bm_pinto.family_contacts c on c.family_id=f.family_id
   where c.confirmed and btrim(c.email)<>''
  ), player_emails as materialized (
   select p.id,e.email from visible_players p join family_emails e on p.minor and e.family_id=p.family_id
   union
   select p.id,lower(btrim(u.email)) from visible_players p join auth.users u on u.id=p.personal_account
   where not p.minor and u.email_confirmed_at is not null
   union
   select p.id,lower(btrim(c.email)) from visible_players p join bm_pinto.player_purchase_contacts c on c.player_id=p.id
   where not p.minor and c.confirmed and btrim(c.email)<>''
  ), member_states as materialized (
   select p.*,bm_pinto.player_membership_state_164(p.id,p.minor,
    (select array_agg(e.email) from player_emails e where e.id=p.id)) as membership
   from visible_players p
  ), registration_ids as (
   select registration_id from bm_pinto.registration_test_owners where user_id=v_actor
   union
   select l.registration_id from bm_pinto.family_registration_players l join visible_players p on p.id=l.player_id
  ), payment_plans as materialized (
   select r.id,r.received_at,case
    when exists(select 1 from bm_pinto.registration_test_owners o where o.registration_id=r.id and o.user_id=v_actor)
    then public.bm_pinto_registration_test_payments(r.id)
    else bm_pinto.family_payment_snapshot_160(r.id) end as plan
   from registration_ids i join bm_pinto.registration_tests r on r.id=i.registration_id
  ), purchase_sources as (
   -- Mantener la comprobación de correo del JWT de Mis pedidos.
   select v_email as email,null::uuid as profile,'Cuenta propia'::text as scope,0 as priority,''::text as player_name
   where v_email=lower(btrim(auth.jwt()->>'email'))
   union all
   select e.email,p.id,case when p.minor then 'Pedido familiar' else 'Pedido del jugador' end,1,p.full_name
   from player_emails e join visible_players p on p.id=e.id
  ), purchase_emails as (
   -- Un solo origen por correo, aunque lo compartan varios hermanos.
   select distinct on (email) email,profile,scope,priority from purchase_sources
   where email<>'' order by email,priority,player_name,profile
  ), recent_orders as (
   select o.id,o.reference,o.created_at,o.total_cents,o.payment_status,e.scope,e.profile
   from purchase_emails e join bm_pinto.orders o on lower(btrim(o.email))=e.email
   where e.priority=0 or not o.is_test
   order by o.created_at desc,o.id desc limit 3
  )
  select jsonb_build_object('version',188,'admin',v_is_admin,
   'players',(select coalesce(jsonb_agg(jsonb_build_object(
    'id',p.id,'name',p.full_name,'category',p.category,'has_archive',p.has_archive,
    'membership_state',jsonb_build_object('season',p.membership->'season',
     'player',jsonb_build_object('is_member',p.membership->'player'->'is_member'),
     'guardians',p.membership->'guardians')) order by p.full_name,p.id),'[]'::jsonb) from member_states p),
   'registrations',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,
    'payments',jsonb_build_object('total',r.plan->'total','confirmed',r.plan->'confirmed',
     'in_review',r.plan->'in_review','pending',r.plan->'pending','agreement_pending',r.plan->'agreement_pending',
     'installments',(select coalesce(jsonb_agg(jsonb_build_object(
      'schedule',i.value->'schedule','installment',i.value->'installment','due_on',i.value->'due_on',
      'amount',i.value->'amount','status',i.value->'status','confirmed_at',i.value->'confirmed_at',
      'receipt_received_at',i.value->'receipt_received_at') order by i.ordinality),'[]'::jsonb)
      from jsonb_array_elements(coalesce(r.plan->'installments','[]'::jsonb)) with ordinality i(value,ordinality))))
    order by r.received_at desc,r.id),'[]'::jsonb) from payment_plans r),
   'orders',(select coalesce(jsonb_agg(to_jsonb(o) order by o.created_at desc,o.id desc),'[]'::jsonb) from recent_orders o),
   'members',(select coalesce(jsonb_agg(jsonb_build_object('id',m.value->'id','full_name',m.value->'full_name',
    'kind',m.value->'kind','season',m.value->'season','approved_at',m.value->'approved_at',
    'rejected_at',m.value->'rejected_at','awaiting_receipt',m.value->'awaiting_receipt',
    'card_state',m.value->'card_state','is_campaign',m.value->'is_campaign') order by m.ordinality),'[]'::jsonb)
    from jsonb_array_elements(public.bm_pinto_my_membership_requests()) with ordinality m(value,ordinality)),
   'rejections',(select coalesce(jsonb_agg(jsonb_build_object('registration_id',r.registration_id,
    'schedule',r.schedule,'installment',r.installment,'reason',r.reason) order by r.registration_id,r.schedule,r.installment),'[]'::jsonb)
    from bm_pinto.registration_test_receipt_rejections r
    join bm_pinto.registration_test_owners o on o.registration_id=r.registration_id where o.user_id=v_actor))
 );
end;$$;
revoke all on function public.bm_pinto_my_club_summary_188() from public,anon,authenticated;
grant execute on function public.bm_pinto_my_club_summary_188() to authenticated;
notify pgrst,'reload schema';
commit;
