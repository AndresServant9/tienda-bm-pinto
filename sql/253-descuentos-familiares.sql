set local lock_timeout='3s';
set local statement_timeout='30s';
do $$begin
if md5(pg_get_functiondef('bm_pinto.apply_membership_test_child_discounts(uuid)'::regprocedure)) is distinct from 'cfc05f802044f070b4927b8ddfe05d48' then raise exception 'Revisar bm_pinto.apply_membership_test_child_discounts(uuid)';end if;
if md5(pg_get_functiondef('bm_pinto.prepare_membership_quote_2026_impl(uuid, text, text)'::regprocedure)) is distinct from '69717c0648278b32f8e3b88dcbd970de' then raise exception 'Revisar bm_pinto.prepare_membership_quote_2026_impl(uuid, text, text)';end if;
if md5(pg_get_functiondef('bm_pinto.registration_member_budget(uuid, uuid)'::regprocedure)) is distinct from '70d0059f816b3d5be49c34cfb271c7b8' then raise exception 'Revisar bm_pinto.registration_member_budget(uuid, uuid)';end if;
if md5(pg_get_functiondef('bm_pinto.registration_test_membership_estimate(uuid)'::regprocedure)) is distinct from '77075a48c48c89fe828175bc528691ff' then raise exception 'Revisar bm_pinto.registration_test_membership_estimate(uuid)';end if;
if md5(pg_get_functiondef('bm_pinto.submit_registration_without_dorsals_140(uuid, jsonb, text, jsonb)'::regprocedure)) is distinct from '5e7d962821bec449e8cd8f00bd4a6521' then raise exception 'Revisar bm_pinto.submit_registration_without_dorsals_140(uuid, jsonb, text, jsonb)';end if;
if md5(pg_get_functiondef('public.bm_pinto_admin_member_page_189(jsonb, integer, integer)'::regprocedure)) is distinct from '19e62e599970bc75a85787b0cbc35178' then raise exception 'Revisar public.bm_pinto_admin_member_page_189(jsonb, integer, integer)';end if;
if md5(pg_get_functiondef('public.bm_pinto_preview_membership_test_quote()'::regprocedure)) is distinct from 'b2f5978158ff395f9acddc433c3f8b8f' then raise exception 'Revisar public.bm_pinto_preview_membership_test_quote()';end if;
if md5(pg_get_functiondef('public.bm_pinto_preview_membership_test_quote(text, text)'::regprocedure)) is distinct from 'd1c6cbe8722bed0ccab91356aa4fdd94' then raise exception 'Revisar public.bm_pinto_preview_membership_test_quote(text, text)';end if;
if md5(pg_get_functiondef('public.bm_pinto_registration_member_budget()'::regprocedure)) is distinct from 'c406e42db3844bfdb293c99e36abcb68' then raise exception 'Revisar public.bm_pinto_registration_member_budget()';end if;
if md5(pg_get_functiondef('public.bm_pinto_reserve_membership_test_quote(uuid, text, text)'::regprocedure)) is distinct from 'bd63129ef80f8e18587471505f5accba' then raise exception 'Revisar public.bm_pinto_reserve_membership_test_quote(uuid, text, text)';end if;
if md5(pg_get_functiondef('public.bm_pinto_submit_membership_test(uuid, text, text, jsonb, text)'::regprocedure)) is distinct from '61fc6d8288d156fd914952ab4e4c750e' then raise exception 'Revisar public.bm_pinto_submit_membership_test(uuid, text, text, jsonb, text)';end if;
if md5(pg_get_functiondef('public.bm_pinto_submit_registration_test_details(uuid, jsonb, text, jsonb)'::regprocedure)) is distinct from 'ceac554769dd71a3cc1b224373462ff0' then raise exception 'Revisar public.bm_pinto_submit_registration_test_details(uuid, jsonb, text, jsonb)';end if;
end$$;
alter table bm_pinto.registration_member_checks
 add column guardian_key text, add column other_key text, add column other_mail_key text;
create index guardian_discount_253 on bm_pinto.registration_member_checks(season,guardian_key);
create index other_discount_253 on bm_pinto.registration_member_checks(season,other_key);
alter table bm_pinto.membership_test_child_discounts add column review_amount numeric not null default 0;
alter table bm_pinto.membership_test_child_discounts drop constraint membership_test_child_discounts_amount_check,
 add constraint discount_amount_253 check (amount>=0 and review_amount>=0 and amount+review_amount between 0.01 and 10
 and (review_amount=0 or (target='membership' and amount+review_amount=10)));

create function bm_pinto.key_253(v text) returns text language sql immutable strict set search_path='' as $$
 select encode(sha256(convert_to(nullif(bm_pinto.normalize_member_id(v),''),'UTF8')),'hex')
$$;
create function bm_pinto.active_253(k text,s text) returns boolean language sql stable set search_path='' as $$
 select exists(select from bm_pinto.memberships where season=s and identifier_hash=k)
 or exists(select from bm_pinto.membership_test_requests where season=s and identifier_hash=k and approved_at is not null and rejected_at is null and not awaiting_receipt)
 or exists(select from bm_pinto.lifetime_memberships where identifier_hash=k)
$$;
create function bm_pinto.used_253(k text,s text) returns boolean language sql stable set search_path='' as $$
 select exists(
 select from bm_pinto.registration_member_checks c
 join bm_pinto.registration_test_details d using(registration_id)
 join bm_pinto.registration_tests r on r.id=c.registration_id
 cross join lateral jsonb_array_elements(c.checks) x
 where c.season=s and c.discount_amount>0 and
 (d.details->'players'->((x->>'player_index')::int)->>'guardianId')<>'' and
 r.summary->'players'->((x->>'player_index')::int)->>'team'<>'national' and
 (c.guardian_key=k or c.other_key=k or (c.guardian_key is null and
 bm_pinto.key_253(d.details->'players'->((x->>'player_index')::int)->>'guardianId')=k)))
 or exists(select from bm_pinto.membership_test_child_discounts x
 join bm_pinto.membership_test_requests r on r.id=x.request_id
 where x.season=s and r.identifier_hash=k and r.rejected_at is null)
$$;
create function bm_pinto.allowance_253(a text,b text,y int) returns int language plpgsql stable set search_path='' as $$
declare s text:=bm_pinto.campaign_label_191(y);k text:=bm_pinto.key_253(a);l text:=bm_pinto.key_253(b);
begin
 if not bm_pinto.active_253(k,s) then k:=null;end if;
 if not bm_pinto.active_253(l,s) then l:=null;end if;
 if k is not null and l is not null and k<>l then return 12;end if;
 if coalesce(k,l) is null then return 0;end if;
 if bm_pinto.used_253(coalesce(k,l),s) then return -1;end if;
 return 1;
end$$;
create function public.bm_pinto_guardian_allowance_253(p_first text,p_second text) returns int language plpgsql security definer set search_path='' as $$
begin
 perform bm_pinto.verified_family_user();
 if length(p_first)>20 or length(p_second)>20 then raise exception 'Revisa los documentos'; end if;
 perform public.bm_pinto_check_public_member(p_first);
 if nullif(p_second,'') is not null then perform public.bm_pinto_check_public_member(p_second);end if;
 return bm_pinto.allowance_253(p_first,p_second,bm_pinto.campaign_year_191('registration',false));
end$$;
revoke all on function bm_pinto.key_253(text),bm_pinto.active_253(text,text),bm_pinto.used_253(text,text),bm_pinto.allowance_253(text,text,int),public.bm_pinto_guardian_allowance_253(text,text) from public,anon,authenticated,service_role;
grant execute on function public.bm_pinto_guardian_allowance_253(text,text) to authenticated;
CREATE OR REPLACE FUNCTION public.bm_pinto_submit_registration_test_details(submission_id uuid, submission jsonb, first_receipt text, p_details jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare reference text;fingerprint_value text;previous_value text;extra jsonb:=coalesce(p_details->'family','{}');begin
 perform pg_advisory_xact_lock_shared(1942027);
 perform bm_pinto.verified_family_user();
 if jsonb_typeof(extra)<>'object' or octet_length(extra::text)>3000 or extra-array['relationship','additional']<>'{}'::jsonb then raise exception 'Datos familiares incorrectos';end if;
 if extra?'relationship' and extra->>'relationship' not in('father','mother','guardian','self') then raise exception 'Relacion familiar incorrecta';end if;
 if extra?'additional' and (jsonb_typeof(extra->'additional')<>'object' or (extra->'additional')-array['name','relationship','email','phone','identifier']<>'{}'::jsonb) then raise exception 'Otro responsable incorrecto';end if;
 if extra?'additional' and (
  length(btrim(coalesce(extra->'additional'->>'name','')))=0 or length(extra->'additional'->>'name')>200
  or coalesce(extra->'additional'->>'relationship','guardian') not in('father','mother','guardian')
  or length(coalesce(extra->'additional'->>'email',''))>254
  or (coalesce(extra->'additional'->>'email','')<>'' and extra->'additional'->>'email' !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')
  or length(coalesce(extra->'additional'->>'phone',''))>40
  or length(coalesce(extra->'additional'->>'identifier',''))>20
 ) then raise exception 'Revisa los datos del otro responsable';end if;
 fingerprint_value:=encode(sha256(convert_to(jsonb_build_array(submission,p_details,first_receipt)::text,'UTF8')),'hex');
 perform pg_advisory_xact_lock(140026);
 select f.fingerprint into previous_value from bm_pinto.family_submission_fingerprints f join bm_pinto.registration_test_owners o on o.registration_id=f.registration_id where f.registration_id=submission_id and o.user_id=auth.uid();
 if found then if previous_value<>fingerprint_value then raise exception 'El reintento contiene otros datos' using errcode='PT409';end if;return 'INS-PRUEBA-'||submission_id::text;end if;
 reference:=bm_pinto.submit_registration_without_family_160(submission_id,submission,first_receipt,p_details);
 perform bm_pinto.attach_registration_family(submission_id,extra);
 insert into bm_pinto.family_submission_fingerprints values(submission_id,fingerprint_value);
 return reference;
end;$function$
;
CREATE OR REPLACE FUNCTION bm_pinto.submit_registration_without_dorsals_140(submission_id uuid, submission jsonb, first_receipt text, p_details jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare guardian text;second_id text:=p_details#>>'{family,additional,identifier}';second_mail text:=p_details#>>'{family,additional,email}';
 allowance integer; minors int:=0;player jsonb; detail jsonb; position_value integer:=0; birth date; valid_member boolean; account_id uuid:=auth.uid();
 checks jsonb:='[]'::jsonb; matched_count integer:=0; reference text;
begin
 guardian:=p_details#>>'{players,0,guardianId}';
 select x->>'guardianId' into guardian from jsonb_array_elements(p_details->'players') x where nullif(x->>'guardianId','') is not null limit 1;
 if nullif(trim(second_id),'') is not null and (nullif(trim(p_details#>>'{family,additional,name}'),'') is null or bm_pinto.key_253(guardian)=bm_pinto.key_253(second_id)) then
 raise exception 'Introduce dos responsables distintos.' using errcode='PT409';end if;
 p_details:=p_details-'family';
 perform bm_pinto.assert_registration_campaign_192(submission,p_details);
 if account_id is null or not exists(select 1 from auth.users where id=account_id and email_confirmed_at is not null) then
  raise exception 'Inicia sesión con una cuenta verificada' using errcode='42501';
 end if;
 perform pg_advisory_xact_lock(35272029);
 perform pg_advisory_xact_lock(27082027);
 -- Los reintentos de una operación ya completada conservan lo aceptado entonces.
 if exists(select 1 from bm_pinto.registration_tests r
  join bm_pinto.registration_test_owners o on o.registration_id=r.id
  join bm_pinto.registration_test_details d on d.registration_id=r.id
  where r.id=submission_id and o.user_id=account_id and r.summary=submission and d.details=p_details) then
  return 'INS-PRUEBA-'||submission_id::text;
 end if;
 if jsonb_typeof(submission->'players') is distinct from 'array' or jsonb_typeof(p_details->'players') is distinct from 'array' then
  raise exception 'Ficha de prueba incorrecta';
 end if;
 if jsonb_array_length(submission->'players') not between 1 and 12
  or jsonb_array_length(submission->'players')<>jsonb_array_length(p_details->'players') then raise exception 'Ficha de prueba incorrecta'; end if;
 for player in select value from jsonb_array_elements(submission->'players') loop
  detail:=p_details->'players'->position_value;
  if coalesce((player->>'member')::boolean,(submission->>'member')::boolean,false) then
   valid_member:=false;
   if pg_input_is_valid(coalesce(detail->>'birth',''),'date') then
    birth:=(detail->>'birth')::date;
    if birth <= (now() at time zone 'Europe/Madrid')::date then
     if birth > ((now() at time zone 'Europe/Madrid')::date-interval '18 years')::date then
      if bm_pinto.key_253(detail->>'guardianId') is distinct from bm_pinto.key_253(guardian) or bm_pinto.key_253(guardian) is null then raise exception 'Revisa el responsable de los menores';end if;
      allowance:=coalesce(allowance,bm_pinto.allowance_253(guardian,second_id,bm_pinto.campaign_year_191('registration',false)));
      if player->>'team'<>'national' then minors:=minors+1;end if;
      if allowance<>0 and minors>allowance then raise exception 'El descuento de un único responsable ya se ha aplicado. Vuelve a revisar la inscripción.' using errcode='PT409';end if;
      valid_member:=allowance>0;
     else
      valid_member:=bm_pinto.member_matches_for_192(detail->>'playerId',bm_pinto.campaign_year_191('registration',false));
     end if;
    end if;
   end if;
   if not coalesce(valid_member,false) then
    raise exception 'No se ha encontrado socio en la temporada actual.' using errcode='PT409';
   end if;
   if player->>'team'<>'national' then matched_count:=matched_count+1; end if;
   checks:=checks||jsonb_build_array(jsonb_build_object('player_index',position_value,'member',true));
  end if;
  position_value:=position_value+1;
 end loop;
 reference:=bm_pinto.submit_registration_details_127_impl(submission_id,submission,first_receipt,p_details);
 insert into bm_pinto.registration_member_checks(registration_id,user_id,season,checks,discount_amount,guardian_key,other_key,other_mail_key)
 values(submission_id,account_id,bm_pinto.campaign_label_191(bm_pinto.campaign_year_191('registration',false)),checks,matched_count*(bm_pinto.campaign_rules_191('registration')->>'memberDiscount')::numeric,bm_pinto.key_253(guardian),bm_pinto.key_253(second_id),
 encode(sha256(convert_to(nullif(lower(trim(second_mail)),''),'UTF8')),'hex')) on conflict(registration_id) do nothing;
 return reference;
end;
$function$
;
CREATE OR REPLACE FUNCTION bm_pinto.apply_membership_test_child_discounts(p_request_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  request bm_pinto.membership_test_requests%rowtype;
  member_account uuid;
  registration_id_value uuid;
  player record;
  fee_discount numeric := 0;
  used_one boolean;
  fee numeric; reduction numeric;
  installment_discount numeric;
begin
  perform pg_advisory_xact_lock(35272029);
  select * into strict request from bm_pinto.membership_test_requests where id = p_request_id;
  if request.kind <> 'new' or request.approved_at is not null then return; end if;
  if request.automatic_discount then
    member_account := request.reserved_by;
  else
  select u.id into member_account
  from auth.users u join bm_pinto.customer_identifiers i on i.user_id = u.id
  where u.email_confirmed_at is not null
    and lower(u.email) = lower(request.profile->>'email')
    and i.identifier_hash = request.identifier_hash;
  end if;
  if exists (
    select 1 from bm_pinto.registration_test_membership_redemptions
    where user_id = member_account and season = left(request.season,4)::integer
  ) then return; end if;

  used_one:=bm_pinto.used_253(request.identifier_hash,request.season);
  fee:=bm_pinto.membership_fee_190(request.season);
  for registration_id_value in select o.registration_id from bm_pinto.registration_test_owners o
    left join bm_pinto.registration_member_checks cc using(registration_id)
    where (o.user_id=member_account or (cc.other_key=request.identifier_hash and cc.other_mail_key=encode(sha256(convert_to(lower(trim(request.profile->>'email')),'UTF8')),'hex'))) and bm_pinto.registration_year_190(o.registration_id)=left(request.season,4)::integer order by o.registration_id
  loop
    perform 1 from bm_pinto.registration_tests where id = registration_id_value for update;
  end loop;
  for player in
    with candidates as (
      select r.id,p.position,r.received_at,
        (request.identifier_hash=bm_pinto.key_253(d.player_details->>'guardianId') and o.user_id=member_account
          or (cc.other_key=request.identifier_hash and cc.other_mail_key=encode(sha256(convert_to(lower(trim(request.profile->>'email')),'UTF8')),'hex'))) as related,
        (case when cc.other_key=request.identifier_hash then cc.guardian_key else cc.other_key end) as partner,
        p.player->>'name' as name, d.player_details->>'birth' as birth,
        coalesce((p.player->>'member')::boolean, (r.summary->>'member')::boolean, false) or p.player->>'team' = 'national' as excluded,
        p.player->>'category' as category,
        encode(sha256(convert_to(bm_pinto.normalize_member_id(d.player_details->>'playerId'), 'UTF8')), 'hex') = request.identifier_hash as own_identifier,
        (r.summary->>'payment' = 'split' and a.plan->>'mode' = 'split'
          and last_payment.installment->>'status' = 'pending') as pending_final,
        (last_payment.installment->>'amount')::numeric as final_amount,
        (a.plan->>'confirmed')::numeric > 0 and (a.plan->>'pending')::numeric = 0
          and (a.plan->>'in_review')::numeric = 0 and not (a.plan->>'agreement_pending')::boolean as settled
      from bm_pinto.registration_test_owners o
      join bm_pinto.registration_tests r on r.id = o.registration_id
      left join bm_pinto.registration_member_checks cc on cc.registration_id=r.id
      join bm_pinto.registration_test_details detail on detail.registration_id = r.id
      cross join lateral jsonb_array_elements(r.summary->'players') with ordinality as p(player, position)
      cross join lateral (select detail.details->'players'->((p.position - 1)::integer) as player_details) d
      cross join lateral (select bm_pinto.registration_membership_payment_plan(r.id) as plan offset 0) a
      left join lateral (
        select installment from jsonb_array_elements(a.plan->'installments') t(installment)
        where installment->>'schedule' = 'standard' and installment->>'installment' = '3'
      ) last_payment on true
      where (o.user_id = member_account or cc.other_key=request.identifier_hash) and bm_pinto.registration_year_190(r.id)=left(request.season,4)::integer
    ), identifiable as (
      select *, encode(sha256(convert_to(
        lower(regexp_replace(btrim(name), '[[:space:]]+', ' ', 'g')) || '|' || birth, 'UTF8')), 'hex') as child_key
      from candidates where name is not null and case when pg_input_is_valid(birth, 'date') then
        (related and category <> 'Sénior' and birth::date > ((now() at time zone 'Europe/Madrid')::date - interval '18 years')::date)
        or (category = 'Sénior' and own_identifier and birth::date <= ((now() at time zone 'Europe/Madrid')::date - interval '18 years')::date)
      else false end
    )
    select * from (select distinct on (x.child_key) x.*,
      (x.category='Sénior' or (x.partner is not null and x.partner<>request.identifier_hash and bm_pinto.active_253(x.partner,request.season))) as unrestricted
    from identifiable x
    where (x.pending_final or x.settled)
      and not exists (select 1 from identifiable y where y.child_key = x.child_key and y.excluded)
    order by x.child_key, x.settled desc nulls last, x.id) picked order by received_at,id,position
  loop
    if used_one and not player.unrestricted then continue;end if;
    if player.settled then
      reduction:=least(10,greatest(0,fee-fee_discount));
      insert into bm_pinto.membership_test_child_discounts values
        (request.season, player.child_key, request.id, player.id, 'membership', reduction,10-reduction)
      on conflict do nothing;
      if found then fee_discount := fee_discount + reduction; used_one:=true; end if;
    elsif player.pending_final then
      select least(10, player.final_amount - coalesce(sum(amount),0)) into installment_discount
      from bm_pinto.membership_test_child_discounts
      where request_id = request.id and registration_id = player.id and target = 'installment';
      if installment_discount <= 0 then continue; end if;
      insert into bm_pinto.membership_test_child_discounts values
        (request.season, player.child_key, request.id, player.id, 'installment', installment_discount,0)
      on conflict do nothing;
      if found then used_one:=true;end if;
    end if;
  end loop;
end;
$function$
;
CREATE OR REPLACE FUNCTION bm_pinto.prepare_membership_quote_2026_impl(p_id uuid, p_identifier text, p_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  identifier text := bm_pinto.normalize_member_id(p_identifier);
  identity_hash text := encode(sha256(convert_to(identifier, 'UTF8')), 'hex');
  email_value text := lower(btrim(p_email));
  account_id uuid;
  account_count integer;
  existing bm_pinto.membership_test_requests%rowtype;
  quote jsonb;
begin
  perform bm_pinto.campaign_year_191('membership',true);
  if p_id is null or coalesce(identifier,'') !~ '^([0-9]{8}|[XYZ][0-9]{7})[A-Z]$'
    or email_value is null or char_length(email_value) > 254
    or email_value !~ '^[^[:space:],;@<>"]+@[^[:space:],;@<>"]+[.][^[:space:],;@<>"]+$' then
    raise exception 'Revisa el DNI o NIE y el correo del alta';
  end if;
  perform pg_advisory_xact_lock(35272029);
  -- Retoma solo reservas incompletas con el mismo documento y correo.
  select * into existing from bm_pinto.membership_test_requests
    where season=bm_pinto.membership_season_191() and identifier_hash=identity_hash and rejected_at is null
    for update;
  if found and existing.id <> p_id then
    if existing.automatic_discount and existing.awaiting_receipt
      and lower(btrim(existing.profile->>'email')) = email_value then
      p_id := existing.id;
    else
      raise exception 'Ya hay una solicitud para este documento';
    end if;
  end if;
  select * into existing from bm_pinto.membership_test_requests where id=p_id for update;
  if found then
    if existing.season<>bm_pinto.membership_season_191() then raise exception 'La reserva pertenece a otra temporada';end if;
    if not existing.automatic_discount or not existing.awaiting_receipt or existing.rejected_at is not null then
      raise exception 'Ya hay una solicitud para este documento';
    end if;
    if existing.identifier_hash = identity_hash and lower(existing.profile->>'email') = email_value then
      -- Recalcula reservas todavía no validadas si los pagos o las reglas han cambiado.
      delete from bm_pinto.membership_test_child_discounts where request_id=p_id;
      perform bm_pinto.apply_membership_test_child_discounts(p_id);
      select jsonb_build_object('id',p_id,'base_fee',bm_pinto.membership_fee_190(),
        'review_amount',coalesce(sum(review_amount),0),'membership_discount',coalesce(sum(amount) filter(where target='membership'),0),
        'pending_installment_discount',coalesce(sum(amount) filter(where target='installment'),0))
      into quote from bm_pinto.membership_test_child_discounts where request_id=p_id;
      return quote;
    end if;
  end if;
  if exists(select 1 from bm_pinto.membership_test_requests
    where season=bm_pinto.membership_season_191() and identifier_hash=identity_hash and rejected_at is null and id<>p_id) then
    raise exception 'Ya hay una solicitud para este documento';
  end if;
  if existing.id is null and (select count(*) from bm_pinto.membership_test_requests
    where received_at>=now()-interval '1 hour') >= 40 then
    raise exception 'Límite temporal de solicitudes alcanzado';
  end if;
  select count(*), (array_agg(u.id))[1] into account_count,account_id
  from auth.users u
  left join bm_pinto.customer_identifiers i on i.user_id=u.id
  where u.email_confirmed_at is not null
    and (i.identifier_hash=identity_hash or lower(btrim(u.email))=email_value);
  if account_count>1 then
    raise exception 'El DNI y el correo corresponden a cuentas diferentes. Revisa los datos o contacta con el club';
  end if;
  if existing.id is not null then
    delete from bm_pinto.membership_test_child_discounts where request_id=p_id;
    update bm_pinto.membership_test_requests set identifier_hash=identity_hash,
      profile=jsonb_build_object('email',email_value),reserved_by=account_id
      where id=p_id;
  else
    insert into bm_pinto.membership_test_requests
      (id,identifier_hash,kind,profile,receipt,mime,awaiting_receipt,reserved_by,automatic_discount)
    values(p_id,identity_hash,'new',jsonb_build_object('email',email_value),
      decode('','hex'),'application/octet-stream',true,account_id,true);
  end if;
  perform bm_pinto.apply_membership_test_child_discounts(p_id);
  select jsonb_build_object('id',p_id,'base_fee',bm_pinto.membership_fee_190(),
    'review_amount',coalesce(sum(review_amount),0),'membership_discount',coalesce(sum(amount) filter(where target='membership'),0),
    'pending_installment_discount',coalesce(sum(amount) filter(where target='installment'),0))
  into quote from bm_pinto.membership_test_child_discounts where request_id=p_id;
  return quote;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_admin_member_page_189(p_filters jsonb DEFAULT '{}'::jsonb, p_page integer DEFAULT 1, p_limit integer DEFAULT 20)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare f jsonb;query text;document text;begin
 perform bm_pinto.require_panel_admin_189();f:=bm_pinto.panel_filters_189(p_filters,'members');query:=btrim(coalesce(f->>'query',''));
 document:=bm_pinto.normalize_member_id(query);
 if p_page is null or p_page<1 or p_page>1000000 or p_limit is null or p_limit not between 1 and 100 then raise exception 'Revisa la página' using errcode='22023';end if;
 return (
 with all_rows as materialized(
  -- Los recuentos no requieren los descuentos ni el historico de cada solicitud.
  select r.id,r.received_at,r.kind,r.identifier_hash,r.state,r.card_state,
   case when query<>'' and coalesce(document,'') !~ '^([0-9]{8}|[XYZ][0-9]{7})[A-Z]$' then r.profile end as profile
  from bm_pinto.admin_member_rows_189 r where left(r.season,4)::integer=bm_pinto.panel_year_194(f,'membership')),filtered as materialized(
  select r.* from all_rows r where
  case coalesce(f->>'state','') when '' then r.state<>'archived' when 'card_issue' then r.state='approved' and coalesce(r.card_state,'')<>'sent' else r.state=f->>'state' end
  and (coalesce(f->>'kind','')='' or r.kind=f->>'kind')
  and (query='' or case when document~'^([0-9]{8}|[XYZ][0-9]{7})[A-Z]$' then r.identifier_hash=encode(sha256(convert_to(document,'UTF8')),'hex')
    else strpos(bm_pinto.dorsal_name(concat_ws(' ',r.profile->>'fullName',r.profile->>'email')),bm_pinto.dorsal_name(query))>0 end)),
 pages as(select least(p_page,greatest(1,ceil(count(*)::numeric/p_limit)::integer)) page,count(*) total from filtered)
 select jsonb_build_object('version',189,'season_year',bm_pinto.panel_year_194(f,'membership'),'page',pages.page,'limit',p_limit,'total',pages.total,
 'rows',(select coalesce(jsonb_agg((to_jsonb(r)-'identifier_hash')||jsonb_build_object('base_fee',bm_pinto.membership_fee_190(r.season),'review_amount',coalesce((select sum(x.review_amount) from bm_pinto.membership_test_child_discounts x where x.request_id=r.id),0)) order by r.received_at desc,r.id),'[]'::jsonb)
 from(select id from filtered order by received_at desc,id limit p_limit offset (pages.page-1)*p_limit) ids
 join bm_pinto.admin_member_rows_189 r on r.id=ids.id),
 'counts',(select jsonb_build_object('total',count(*),'active',count(*) filter(where state<>'archived'),
 'pending',count(*) filter(where state='pending'),'awaiting',count(*) filter(where state='awaiting'),'approved',count(*) filter(where state='approved'),
 'rejected',count(*) filter(where state='rejected'),'archived',count(*) filter(where state='archived'),
 'card_issue',count(*) filter(where state='approved' and coalesce(card_state,'')<>'sent')) from all_rows)) from pages);
end;$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_submit_membership_test(p_id uuid, p_identifier text, p_kind text, p_profile jsonb, p_receipt text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  identifier text := bm_pinto.normalize_member_id(p_identifier);
  identity_hash text;
  file bytea;
  format text;
  year_value integer:=bm_pinto.campaign_year_191('membership',true);
  stored_profile jsonb;
  birth_value text:=nullif(p_profile->>'birth','');
begin
  if p_id is null or coalesce(identifier,'') !~ '^([0-9]{8}|[XYZ][0-9]{7})[A-Z]$'
    or p_kind is null or p_kind not in ('new','renew')
    or jsonb_typeof(p_profile) is distinct from 'object'
    or p_profile - array['fullName','town','email','phone','related','category','birth'] <> '{}'::jsonb
    or octet_length(p_profile::text) > 2200 then
    raise exception 'Datos de solicitud incorrectos';
  end if;
  if p_kind = 'new' and (
    char_length(btrim(coalesce(p_profile->>'fullName',''))) not between 1 and 120
    or char_length(btrim(coalesce(p_profile->>'town',''))) not between 1 and 100
    or char_length(btrim(coalesce(p_profile->>'phone',''))) not between 1 and 40
    or char_length(coalesce(p_profile->>'email','')) > 254
    or coalesce(p_profile->>'email','') !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
  ) then raise exception 'Completa los datos del alta'; end if;
  if p_kind = 'renew' and p_profile-'birth' <> '{}'::jsonb then raise exception 'Datos de renovación incorrectos'; end if;
  identity_hash := encode(sha256(convert_to(identifier, 'UTF8')), 'hex');
  if exists(select 1 from bm_pinto.membership_test_requests where id=p_id and season<>bm_pinto.campaign_label_191(year_value)) then raise exception 'La reserva pertenece a otra temporada';end if;
  if bm_pinto.member_matches_for_192(identifier,year_value) and not exists(select 1 from bm_pinto.membership_test_requests where id=p_id and identifier_hash=identity_hash and rejected_at is null) then raise exception 'Ya consta como socio en %',bm_pinto.campaign_label_191(year_value);end if;
  if p_kind='renew' then
   select profile into stored_profile from bm_pinto.membership_test_requests where id=p_id and identifier_hash=identity_hash and kind='renew' and not awaiting_receipt;
   p_profile:=coalesce(stored_profile,bm_pinto.renewal_profile_for_192(identity_hash,year_value));
   if p_profile is null then raise exception 'El documento no consta en el padrón histórico de socios';end if;
   if birth_value is not null then p_profile:=p_profile||jsonb_build_object('birth',birth_value);end if;
  end if;
  if not pg_input_is_valid(coalesce(p_profile->>'birth',''),'date') then raise exception 'Completa la fecha de nacimiento del socio';end if;
  if (p_profile->>'birth')::date<date '1900-01-01' or (p_profile->>'birth')::date>bm_pinto.campaign_today_191() then raise exception 'Revisa la fecha de nacimiento del socio';end if;
  perform pg_advisory_xact_lock(35272029);
  if p_receipt is null and p_kind='new' and exists(
   select from bm_pinto.membership_test_requests r
   where r.id=p_id and r.kind='new' and r.automatic_discount and r.identifier_hash=identity_hash and r.season=bm_pinto.membership_season_191()
   and r.rejected_at is null and lower(r.profile->>'email')=lower(p_profile->>'email')
   and (select sum(x.amount) from bm_pinto.membership_test_child_discounts x where x.request_id=r.id and x.target='membership')=bm_pinto.membership_fee_190(r.season)
  ) then
   file:=decode('','hex'); format:='application/octet-stream';
  else
  if p_receipt is null or length(p_receipt) > 6990508 then raise exception 'Adjunta un justificante de hasta 5 MB'; end if;
  file := decode(p_receipt,'base64');
  format := case when substring(file from 1 for 5) = decode('255044462d','hex') then 'application/pdf'
    when substring(file from 1 for 3) = decode('ffd8ff','hex') then 'image/jpeg'
    when substring(file from 1 for 8) = decode('89504e470d0a1a0a','hex') then 'image/png' end;
  if octet_length(file) > 5242880 or format is null then raise exception 'Formato de justificante no admitido'; end if;
  end if;

  perform pg_advisory_xact_lock(35272029);
  perform pg_advisory_xact_lock(35272028);
  if exists (select 1 from bm_pinto.membership_test_requests
    where id = p_id and reserved_by is not null and not automatic_discount
      and reserved_by is distinct from (select auth.uid())) then
    raise exception 'Inicia sesión para enviar el justificante de la reserva';
  end if;
  if exists (select 1 from bm_pinto.membership_test_requests
    where id = p_id and rejected_at is null and identifier_hash = identity_hash and kind = p_kind and profile = p_profile and (receipt = file or (receipt is null and file_hash = sha256(file)))) then
    return 'SOCIO-PRUEBA-' || p_id::text;
  end if;
  if (select count(*) from bm_pinto.membership_test_requests where received_at >= now() - interval '1 hour') >= 40 then
    raise exception 'Límite temporal de solicitudes de prueba alcanzado';
  end if;
  if p_kind = 'renew' and not exists (
    select 1 where bm_pinto.renewal_member_profile(identity_hash) is not null
  ) then
    raise exception 'El documento no consta en el padrón histórico de socios';
  end if;
  update bm_pinto.membership_test_requests
    set awaiting_receipt = false, profile = p_profile, receipt = file, mime = format, received_at = now()
    where id = p_id and awaiting_receipt and rejected_at is null
      and identifier_hash = identity_hash and kind = p_kind
      and (automatic_discount or reserved_by = (select auth.uid()))
      and lower(profile->>'email') = lower(p_profile->>'email');
  if found then return 'SOCIO-PRUEBA-' || p_id::text; end if;
  insert into bm_pinto.membership_test_requests (id,identifier_hash,kind,profile,receipt,mime,fixed_general_fee)
  values (p_id,identity_hash,p_kind,p_profile,file,format,p_kind = 'new')
  on conflict do nothing;
  if not found then raise exception 'No se pudo tramitar la solicitud'; end if;
  return 'SOCIO-PRUEBA-' || p_id::text;
end;
$function$
;
CREATE OR REPLACE FUNCTION bm_pinto.registration_test_membership_estimate(p_account uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with players as (
    select lower(regexp_replace(btrim(p.player->>'name'), '[[:space:]]+', ' ', 'g')) as player_name,
      d.details->'players'->((p.position - 1)::integer)->>'birth' as birth,
      (p.player->>'team' = 'national' or p.player->>'category' = 'Sénior') as exempt,
      coalesce((p.player->>'member')::boolean, (r.summary->>'member')::boolean, false) as already_member,
      r.summary->>'payment' = 'single' and (r.summary->>'total')::numeric > 0 and exists (
        select 1 from bm_pinto.registration_test_payment_reviews review
        where review.registration_id = r.id and review.schedule = 'standard'
          and review.installment = 1 and review.confirmed_at is not null
      ) or (
        r.summary->>'payment' = 'split'
        and (payments.account->>'confirmed')::numeric > 0
        and (payments.account->>'pending')::numeric = 0
        and (payments.account->>'in_review')::numeric = 0
        and not (payments.account->>'agreement_pending')::boolean
      ) as registration_paid
    from bm_pinto.registration_test_owners o
    join bm_pinto.registration_tests r on r.id = o.registration_id
    join bm_pinto.registration_test_details d on d.registration_id = r.id
    cross join lateral jsonb_array_elements(r.summary->'players') with ordinality as p(player, position)
    cross join lateral (
      select public.bm_pinto_registration_test_payments(r.id) as account offset 0
    ) payments
    where o.user_id = p_account and bm_pinto.registration_year_190(r.id)=bm_pinto.campaign_year_191('membership',false)
  ), eligible as (
    select player_name, birth
    from players
    where player_name is not null
      and case when pg_input_is_valid(birth, 'date') then
        birth::date > ((now() at time zone 'Europe/Madrid')::date - interval '18 years')::date
      else false end
    and not exists (
      select 1 from bm_pinto.membership_test_child_discounts used
      where used.season = bm_pinto.membership_season_191() and used.child_key =
        encode(sha256(convert_to(player_name || '|' || birth,'UTF8')),'hex')
    )
    group by player_name, birth
    having not bool_or(exempt or already_member) and bool_or(registration_paid)
  )
  select jsonb_build_object('eligible_players', count(*), 'discount', least(count(*), 1) * 10)
  from eligible;
$function$
;
notify pgrst,'reload schema';
drop function public.bm_pinto_registration_member_budget() restrict;
drop function bm_pinto.registration_member_budget(uuid, uuid) restrict;
drop function public.bm_pinto_reserve_membership_test_quote(uuid, text, text) restrict;
drop function public.bm_pinto_preview_membership_test_quote(text, text) restrict;
drop function public.bm_pinto_preview_membership_test_quote() restrict;
do $$begin
 if has_function_privilege('anon','public.bm_pinto_guardian_allowance_253(text,text)','EXECUTE') or not has_function_privilege('authenticated','public.bm_pinto_guardian_allowance_253(text,text)','EXECUTE') or has_function_privilege('authenticated','bm_pinto.used_253(text,text)','EXECUTE') then raise exception 'Revisar permisos';end if;
end$$;
