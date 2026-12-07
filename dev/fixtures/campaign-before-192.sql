-- Definiciones inspeccionadas, sin filas ni credenciales. Solo base ficticia local.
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
  if member_account is null or exists (
    select 1 from bm_pinto.registration_test_membership_redemptions
    where user_id = member_account and season = 2026
  ) then return; end if;

  for registration_id_value in select o.registration_id from bm_pinto.registration_test_owners o
    where o.user_id = member_account order by o.registration_id
  loop
    perform 1 from bm_pinto.registration_tests where id = registration_id_value for update;
  end loop;
  for player in
    with candidates as (
      select r.id, p.player->>'name' as name, d.player_details->>'birth' as birth,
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
      join bm_pinto.registration_test_details detail on detail.registration_id = r.id
      cross join lateral jsonb_array_elements(r.summary->'players') with ordinality as p(player, position)
      cross join lateral (select detail.details->'players'->((p.position - 1)::integer) as player_details) d
      cross join lateral (select bm_pinto.registration_membership_payment_plan(r.id) as plan offset 0) a
      left join lateral (
        select installment from jsonb_array_elements(a.plan->'installments') t(installment)
        where installment->>'schedule' = 'standard' and installment->>'installment' = '3'
      ) last_payment on true
      where o.user_id = member_account
    ), identifiable as (
      select *, encode(sha256(convert_to(
        lower(regexp_replace(btrim(name), '[[:space:]]+', ' ', 'g')) || '|' || birth, 'UTF8')), 'hex') as child_key
      from candidates where name is not null and case when pg_input_is_valid(birth, 'date') then
        (category <> 'Sénior' and birth::date > ((now() at time zone 'Europe/Madrid')::date - interval '18 years')::date)
        or (category = 'Sénior' and own_identifier)
      else false end
    )
    select distinct on (x.child_key) x.child_key, x.id, x.pending_final, x.final_amount, x.settled
    from identifiable x
    where (x.pending_final or x.settled)
      and not exists (select 1 from identifiable y where y.child_key = x.child_key and y.excluded)
    order by x.child_key, x.settled desc nulls last, x.id
  loop
    if player.settled then
      if fee_discount >= 20 then continue; end if;
      insert into bm_pinto.membership_test_child_discounts values
        (request.season, player.child_key, request.id, player.id, 'membership', 10)
      on conflict do nothing;
      if found then fee_discount := fee_discount + 10; end if;
    elsif player.pending_final then
      select least(10, player.final_amount - coalesce(sum(amount),0)) into installment_discount
      from bm_pinto.membership_test_child_discounts
      where request_id = request.id and registration_id = player.id and target = 'installment';
      if installment_discount <= 0 then continue; end if;
      insert into bm_pinto.membership_test_child_discounts values
        (request.season, player.child_key, request.id, player.id, 'installment', installment_discount)
      on conflict do nothing;
    end if;
  end loop;
end;
$function$
;
CREATE OR REPLACE FUNCTION bm_pinto.assign_membership_campaign()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 select coalesce(bool_or(accepting_real_requests),false) into new.is_campaign from bm_pinto.membership_campaign_settings where season=new.season;
 return new;
end;
$function$
;
CREATE OR REPLACE FUNCTION bm_pinto.attach_registration_family(reg uuid, extra jsonb DEFAULT '{}'::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare account uuid;f uuid;r jsonb;d jsonb;p jsonb;detail jsonb;pid uuid;i integer;birth_value date;own_account uuid;email_value text;contact_email text;contact_hash text;g jsonb;
begin
 select user_id into account from bm_pinto.registration_test_owners where registration_id=reg;
 select summary into strict r from bm_pinto.registration_tests where id=reg;
 select details into strict d from bm_pinto.registration_test_details where registration_id=reg;
 select lower(btrim(email)) into email_value from auth.users where id=account and email_confirmed_at is not null;
 if email_value is null then raise exception 'La inscripcion necesita cuenta verificada';end if;
 f:=bm_pinto.ensure_family(account,'Familia de '||coalesce(d->'contact'->>'name','la cuenta'));
 contact_email:=lower(btrim(coalesce(d->'contact'->>'email','')));
 select encode(sha256(convert_to(upper(regexp_replace(x->>'guardianId','[[:space:].-]','','g')),'UTF8')),'hex') into contact_hash from jsonb_array_elements(d->'players') x where btrim(coalesce(x->>'guardianId',''))<>'' limit 1;
 insert into bm_pinto.family_contacts(family_id,full_name,relationship,email,phone,identifier_hash,account_id,confirmed)
 values(f,left(coalesce(d->'contact'->>'name','Responsable'),120),coalesce(extra->>'relationship','guardian'),contact_email,left(coalesce(d->'contact'->>'phone',''),40),contact_hash,case when contact_email=email_value then account end,contact_email=email_value)
 on conflict(family_id,email,full_name) do update set phone=excluded.phone;
 if contact_email<>email_value then insert into bm_pinto.family_contacts(family_id,full_name,relationship,email,account_id,confirmed) values(f,'Titular de la cuenta','account',email_value,account,true) on conflict do nothing;end if;
 if jsonb_typeof(extra->'additional')='object' and btrim(coalesce(extra->'additional'->>'name',''))<>'' then
 g:=extra->'additional';
 insert into bm_pinto.family_contacts(family_id,full_name,relationship,email,phone,identifier_hash)
 values(f,left(g->>'name',120),coalesce(g->>'relationship','guardian'),lower(btrim(coalesce(g->>'email',''))),left(coalesce(g->>'phone',''),40),case when btrim(coalesce(g->>'identifier',''))<>'' then encode(sha256(convert_to(upper(regexp_replace(g->>'identifier','[[:space:].-]','','g')),'UTF8')),'hex') end) on conflict do nothing;
 end if;
 for i in 0..jsonb_array_length(r->'players')-1 loop
 p:=r->'players'->i;detail:=d->'players'->i;birth_value:=(detail->>'birth')::date;own_account:=null;
 p:=p||jsonb_build_object('dorsal',(select number from bm_pinto.registration_dorsals where registration_id=reg and player_index=i));
 -- Nunca se usa el documento del tutor como identidad del menor.
 if birth_value<=(now() at time zone 'Europe/Madrid')::date-interval '18 years' and to_regclass('bm_pinto.customer_identifiers') is not null then
  if exists(select 1 from bm_pinto.customer_identifiers where user_id=account and identifier_hash=encode(sha256(convert_to(upper(regexp_replace(coalesce(detail->>'playerId',''),'[[:space:].-]','','g')),'UTF8')),'hex')) then own_account:=account;end if;
 end if;
 pid:=bm_pinto.family_player(f,p->>'name',birth_value,jsonb_build_object('sports',p,'details',detail,'contact',d->'contact'),own_account);
 insert into bm_pinto.family_registration_players values(reg,i,pid) on conflict(registration_id,player_index) do nothing;
 end loop;return f;
end;$function$
;
CREATE OR REPLACE FUNCTION bm_pinto.dispatch_registration_reminders()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare secret text; request bigint;
begin
 -- Cada cinco minutos, de 09:00 a 18:55 de Madrid; respeta el cambio de hora.
 -- El registro por familia impide repetir un correo ya aceptado por SMTP.
 if extract(hour from now() at time zone 'Europe/Madrid') not between 9 and 18 then return; end if;
 if not pg_try_advisory_xact_lock(27082093) then return; end if;
 select decrypted_secret into strict secret from vault.decrypted_secrets where name='registration_reminder_cron_secret';
 request:=net.http_post(
   url:='https://dfwnzfznhnkcqrdcydnx.supabase.co/functions/v1/recordatorio-cuotas',
   headers:=jsonb_build_object('Content-Type','application/json','x-reminder-cron-secret',secret),
   body:='{}'::jsonb,timeout_milliseconds:=60000);
 insert into bm_pinto.registration_reminder_dispatch_runs(reference_date,request_id)
 values((now() at time zone 'Europe/Madrid')::date,request);
 delete from bm_pinto.registration_reminder_dispatch_runs where invoked_at<now()-interval '90 days';
end;
$function$
;
CREATE OR REPLACE FUNCTION bm_pinto.guard_player_season_167()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare version_value text;active_year integer;begin
 select left(details->'privacy'->>'version',4) into version_value from bm_pinto.registration_test_details where registration_id=new.registration_id;
 if version_value~'^[0-9]{4}$' then
 select start_year into strict active_year from bm_pinto.campaign_release_state where singleton;
 if version_value<>active_year::text then raise exception 'La temporada de esta inscripción no está abierta' using errcode='23514';end if;
 perform pg_advisory_xact_lock(hashtextextended(new.player_id::text||':'||version_value,167));
 if exists(select 1 from bm_pinto.family_registration_players l join bm_pinto.registration_test_details d on d.registration_id=l.registration_id where l.player_id=new.player_id and l.registration_id<>new.registration_id and left(d.details->'privacy'->>'version',4)=version_value) then raise exception 'Este jugador ya tiene una inscripción en esta temporada' using errcode='23505';end if;end if;return new;
end;$function$
;
CREATE OR REPLACE FUNCTION bm_pinto.member_matches(identifier text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select exists(select 1 from bm_pinto.memberships m where m.season='2026/2027'
  and m.identifier_hash=encode(sha256(convert_to(bm_pinto.normalize_member_id(identifier),'UTF8')),'hex'))
 or exists(select 1 from bm_pinto.membership_test_requests r where r.season='2026/2027'
  and r.approved_at is not null and r.rejected_at is null and not r.awaiting_receipt
  and r.identifier_hash=encode(sha256(convert_to(bm_pinto.normalize_member_id(identifier),'UTF8')),'hex'));
$function$
;
CREATE OR REPLACE FUNCTION bm_pinto.membership_fee_190(p_season text DEFAULT NULL::text)
 RETURNS numeric
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$declare y integer;b integer;fee numeric;begin
 if p_season is null then
  select membership_year,membership_backend_year into strict y,b from bm_pinto.campaign_ui_control_190 where singleton;
  if y<>b then raise exception 'La campaña de socios todavía no está activada en el servidor';end if;
 else y:=left(p_season,4)::integer;end if;
 select (rules->>'membershipFee')::numeric into fee from bm_pinto.campaign_rules_190 where start_year=y;
 return coalesce(fee,35::numeric);
end;$function$
;
CREATE OR REPLACE FUNCTION bm_pinto.membership_identity_164(p_name text, p_hashes text[], p_emails text[], p_season text, p_require_name boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare hashes text[];candidate_hash text;candidate_name text;candidate_source text;n integer;name_candidates integer;begin
 select array_agg(distinct x) into hashes from unnest(coalesce(p_hashes,array[]::text[])) x where x~'^[a-f0-9]{64}$';
 -- Un documento propio es suficiente salvo en el archivo de menores: puede ser el del tutor.
 if not p_require_name then
  select count(distinct identifier_hash),min(identifier_hash) into n,candidate_hash from (
   select identifier_hash from bm_pinto.memberships where season=p_season and identifier_hash=any(hashes)
   union select identifier_hash from bm_pinto.membership_people_164 where season=p_season and identifier_hash=any(hashes)) matched;
  if n>1 then return jsonb_build_object('status','review','is_member',false);end if;
  if n=1 then return jsonb_build_object('status','active','is_member',true,'name',p_name,'identity_key',candidate_hash,'source','document');end if;
 end if;
 select count(distinct v.identifier_hash),min(v.identifier_hash),min(v.name),min(v.source),count(distinct bm_pinto.dorsal_name(v.name))
 into n,candidate_hash,candidate_name,candidate_source,name_candidates
 from bm_pinto.membership_people_164 v where v.season=p_season and bm_pinto.member_name_match_164(p_name,v.name)
 and (v.identifier_hash=any(hashes) or v.email=any(p_emails));
 if n>1 or name_candidates>1 then return jsonb_build_object('status','review','is_member',false);end if;
 if n=1 then
  if coalesce(array_length(hashes,1),0)>0 and not candidate_hash=any(hashes) then return jsonb_build_object('status','review','is_member',false);end if;
  return jsonb_build_object('status','active','is_member',true,'name',candidate_name,'identity_key',candidate_hash,'source',candidate_source);
 end if;
 if p_require_name and exists(select 1 from bm_pinto.memberships where season=p_season and identifier_hash=any(hashes)) then return jsonb_build_object('status','review','is_member',false);end if;
 if exists(select 1 from bm_pinto.membership_test_requests r where r.season=p_season and r.approved_at is null and r.rejected_at is null
 and ((r.identifier_hash=any(hashes) and (not p_require_name or bm_pinto.member_name_match_164(p_name,r.profile->>'fullName')))
 or (lower(btrim(r.profile->>'email'))=any(p_emails) and bm_pinto.member_name_match_164(p_name,r.profile->>'fullName')))) then
 return jsonb_build_object('status','pending','is_member',false);end if;
 if coalesce(array_length(hashes,1),0)=0 and coalesce(array_length(p_emails,1),0)=0 then return jsonb_build_object('status','unknown','is_member',false);end if;
 return jsonb_build_object('status','not_found','is_member',false);
end;$function$
;
CREATE OR REPLACE FUNCTION bm_pinto.normalize_member_id(identifier text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 select upper(regexp_replace(coalesce(identifier,''),'[[:space:].-]','','g'));
$function$
;
CREATE OR REPLACE FUNCTION bm_pinto.owned_dorsal(p_birth date, p_division text, p_name text)
 RETURNS TABLE(id uuid, number integer, preserved boolean)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select a.id,a.number,a.preserve_existing from bm_pinto.dorsal_assignments a
 join auth.users u on u.id=auth.uid() and u.email_confirmed_at is not null
 where a.state='active' and a.division=p_division
 and a.season_year=(select start_year from bm_pinto.campaign_release_state where singleton)
 and extract(year from p_birth)::integer between a.birth_min and a.birth_max
 and (
  (a.owner_id=u.id and (
    (not exists(select 1 from bm_pinto.dorsal_player_links l where l.assignment_id=a.id)
     and bm_pinto.dorsal_name(a.player_name)=bm_pinto.dorsal_name(p_name))
    or exists(select 1 from bm_pinto.dorsal_player_links l where l.assignment_id=a.id and l.birth=p_birth
      and bm_pinto.dorsal_name(p_name) in(bm_pinto.dorsal_name(a.player_name),bm_pinto.dorsal_name(l.canonical_name)))
  ))
  or (a.owner_id is null and exists(select 1 from bm_pinto.dorsal_player_links l
   where l.assignment_id=a.id and l.birth=p_birth
   and bm_pinto.dorsal_name(p_name) in(bm_pinto.dorsal_name(a.player_name),bm_pinto.dorsal_name(l.canonical_name))
   and l.email_hashes @> array[encode(sha256(convert_to(lower(btrim(u.email)),'UTF8')),'hex')]))
 );
$function$
;
CREATE OR REPLACE FUNCTION bm_pinto.player_membership_state_164(p_player_id uuid, p_minor boolean, p_emails text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare p bm_pinto.family_players;c record;season_value text;year_value integer;document_value text;hashes text[];guardian_hash text;own_state jsonb;status_value jsonb;contacts_value jsonb:='{}';guardians_value jsonb:='[]';seen text[]:=array[]::text[];begin
 select * into strict p from bm_pinto.family_players where id=p_player_id;
 select start_year into strict year_value from bm_pinto.campaign_release_state where singleton;
 season_value:=year_value::text||'/'||(year_value+1)::text;
 document_value:=coalesce(nullif(p.profile->'details'->>'playerId',''),p.profile->'archive'->>'identifier');
 hashes:=array[]::text[];
 if btrim(coalesce(document_value,''))<>'' then hashes:=array[encode(sha256(convert_to(upper(regexp_replace(document_value,'[[:space:].-]','','g')),'UTF8')),'hex')];end if;
 own_state:=bm_pinto.membership_identity_164(p.full_name,hashes,p_emails,season_value,p_minor);
 if p_minor then for c in select * from bm_pinto.family_contacts where family_id=p.family_id order by case when relationship in('mother','father') then 0 else 1 end,full_name,id loop
  if not c.confirmed then status_value:=jsonb_build_object('status','pending_link','is_member',false);
  else
   select array_agg(distinct h) into hashes from (
    select c.identifier_hash h where c.identifier_hash is not null
    union select i.identifier_hash from bm_pinto.customer_identifiers i join auth.users u on u.id=i.user_id where u.email_confirmed_at is not null and (u.id=c.account_id or lower(btrim(u.email))=lower(btrim(c.email)))
   ) q;
   if bm_pinto.member_name_match_164(c.full_name,coalesce(p.profile->'contact'->>'name',p.profile->'archive'->>'contactName')) and btrim(coalesce(p.profile->'details'->>'guardianId',''))<>'' then
    guardian_hash:=encode(sha256(convert_to(upper(regexp_replace(p.profile->'details'->>'guardianId','[[:space:].-]','','g')),'UTF8')),'hex');hashes:=array_append(hashes,guardian_hash);
   end if;
   status_value:=bm_pinto.membership_identity_164(c.full_name,hashes,case when c.email~'^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then array[lower(btrim(c.email))] else array[]::text[] end,season_value,false);
  end if;
  contacts_value:=contacts_value||jsonb_build_object(c.id::text,status_value-'identity_key');
  if c.relationship in('mother','father','guardian') and (status_value->>'is_member')::boolean and not coalesce(status_value->>'identity_key','')=any(seen) then
   seen:=array_append(seen,status_value->>'identity_key');
   guardians_value:=guardians_value||jsonb_build_array(jsonb_build_object('name',coalesce(status_value->>'name',c.full_name),'relationship',c.relationship));
  end if;
 end loop;end if;
 return jsonb_build_object('season',season_value,'player',own_state-'identity_key','guardians',guardians_value,'contacts',contacts_value);
end;$function$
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
  if p_id is null or coalesce(identifier,'') !~ '^([0-9]{8}|[XYZ][0-9]{7})[A-Z]$'
    or email_value is null or char_length(email_value) > 254
    or email_value !~ '^[^[:space:],;@<>"]+@[^[:space:],;@<>"]+[.][^[:space:],;@<>"]+$' then
    raise exception 'Revisa el DNI o NIE y el correo del alta';
  end if;
  perform pg_advisory_xact_lock(35272029);
  -- Retoma solo reservas incompletas con el mismo documento y correo.
  select * into existing from bm_pinto.membership_test_requests
    where season='2026/2027' and identifier_hash=identity_hash and rejected_at is null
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
    if not existing.automatic_discount or not existing.awaiting_receipt or existing.rejected_at is not null then
      raise exception 'Ya hay una solicitud para este documento';
    end if;
    if existing.identifier_hash = identity_hash and lower(existing.profile->>'email') = email_value then
      -- Recalcula reservas todavía no validadas si los pagos o las reglas han cambiado.
      delete from bm_pinto.membership_test_child_discounts where request_id=p_id;
      perform bm_pinto.apply_membership_test_child_discounts(p_id);
      select jsonb_build_object('id',p_id,'base_fee',bm_pinto.membership_fee_190(),
        'membership_discount',coalesce(sum(amount) filter(where target='membership'),0),
        'pending_installment_discount',coalesce(sum(amount) filter(where target='installment'),0))
      into quote from bm_pinto.membership_test_child_discounts where request_id=p_id;
      return quote;
    end if;
  end if;
  if exists(select 1 from bm_pinto.membership_test_requests
    where season='2026/2027' and identifier_hash=identity_hash and rejected_at is null and id<>p_id) then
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
    'membership_discount',coalesce(sum(amount) filter(where target='membership'),0),
    'pending_installment_discount',coalesce(sum(amount) filter(where target='installment'),0))
  into quote from bm_pinto.membership_test_child_discounts where request_id=p_id;
  return quote;
end;
$function$
;
CREATE OR REPLACE FUNCTION bm_pinto.queue_approved_membership_card()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  recipient text;
  holder text;
begin
  if not new.is_campaign or new.approved_at is null or new.rejected_at is not null
    or new.awaiting_receipt then return new; end if;
  if new.kind = 'renew' then
    select p->>'email',p->>'fullName' into recipient,holder
    from (select bm_pinto.renewal_member_profile(new.identifier_hash) as p) resolved;
  else
    recipient := new.profile->>'email';
    holder := new.profile->>'fullName';
  end if;
  recipient := btrim(recipient);
  if recipient is null or nullif(btrim(holder),'') is null then
    raise exception 'Faltan el nombre o el correo del socio para emitir el carné';
  end if;
  insert into bm_pinto.membership_card_deliveries(request_id,season,full_name,recipient,approved_at)
  values(new.id,new.season,holder,recipient,new.approved_at)
  on conflict(request_id) do nothing;
  return new;
end;
$function$
;
CREATE OR REPLACE FUNCTION bm_pinto.registration_due_190(p_id uuid, p_installment integer)
 RETURNS date
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$declare year_value integer;value text;begin
 year_value:=bm_pinto.registration_year_190(p_id);
 select rules->'paymentDates'->>(p_installment-1) into strict value from bm_pinto.campaign_rules_190 where start_year=year_value;
 if p_installment not between 1 and 3 or value is null then raise exception 'Calendario no configurado';end if;
 return (year_value::text||'-'||value)::date;
end;$function$
;
CREATE OR REPLACE FUNCTION bm_pinto.registration_member_budget(p_account uuid, p_exclude uuid DEFAULT NULL::uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$select 120;$function$
;
CREATE OR REPLACE FUNCTION bm_pinto.registration_membership_payment_plan(p_registration_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  registration jsonb;
  registered_on date;
  has_agreement boolean;
  result jsonb;
  demand boolean;
  balance numeric;
begin
  select summary, (received_at at time zone 'Europe/Madrid')::date
    into strict registration, registered_on from bm_pinto.registration_tests where id = p_registration_id;
  select exists (
    select 1 from bm_pinto.registration_test_agreements where registration_id = p_registration_id
  ) into has_agreement;

  select on_demand, demand_balance into demand, balance
  from bm_pinto.registration_test_agreements where registration_id = p_registration_id;

  with installments as (
    select 'agreement' as schedule, installment, amount, due_on
    from bm_pinto.registration_test_agreement_payments
    where registration_id = p_registration_id and has_agreement
    union all
    select 'standard', 1, (registration->>'total')::numeric, greatest(bm_pinto.registration_due_190(p_registration_id,1), registered_on)
    where registration->>'payment' = 'single'
    union all
    select 'standard', dates.installment, greatest(0, sum((player->'payments'->>(dates.installment - 1))::numeric)
      - case when dates.installment = 3 then coalesce((
          select sum(amount) from bm_pinto.membership_test_child_discounts
          where registration_id = p_registration_id and target = 'installment'
            and exists (select 1 from bm_pinto.membership_test_requests m
              where m.id = request_id and m.approved_at is not null)
        ),0) else 0 end),
      case when dates.installment = 1 and registration ? 'registration_day' then greatest(dates.due_on, registered_on) else dates.due_on end
    from (values (1, bm_pinto.registration_due_190(p_registration_id,1)), (2, bm_pinto.registration_due_190(p_registration_id,2)), (3, bm_pinto.registration_due_190(p_registration_id,3))) dates(installment, due_on)
    cross join jsonb_array_elements(registration->'players') player
    where registration->>'payment' = 'split'
    group by dates.installment, dates.due_on
  ), statuses as (
    select i.schedule, i.installment, i.amount, i.due_on, r.confirmed_at, r.receipt_received_at,
      case when i.amount = 0 then 'not_applicable'
        when r.confirmed_at is not null then 'confirmed'
        when r.receipt_received_at is not null then 'in_review'
        else 'pending' end as status
    from installments i
    left join bm_pinto.registration_test_payment_reviews r
      on r.registration_id = p_registration_id and r.schedule = i.schedule and r.installment = i.installment
    where i.schedule = 'agreement' or not has_agreement or r.installment is not null
  )
  select jsonb_build_object(
    'mode', case when demand then 'demand' when has_agreement then 'agreement' else registration->>'payment' end,
    'agreement_pending', has_agreement and not demand and count(*) filter (where schedule = 'agreement') = 0,
    'total', case when demand then balance + coalesce(sum(amount) filter (where schedule = 'standard' or due_on is not null), 0) else sum(amount) end,
    'confirmed', coalesce(sum(amount) filter (where status = 'confirmed'), 0),
    'in_review', coalesce(sum(amount) filter (where status = 'in_review'), 0),
    'pending', case when demand then balance - coalesce(sum(amount) filter (where due_on is null), 0) else coalesce(sum(amount) filter (where status = 'pending'), 0) end,
    'installments', coalesce(jsonb_agg(to_jsonb(statuses) order by schedule desc, installment), '[]'::jsonb)
  ) into result from statuses;
  return result;
end;
$function$
;
CREATE OR REPLACE FUNCTION bm_pinto.registration_reminder_candidates(p_today date)
 RETURNS TABLE(registration_id uuid, user_id uuid, recipient text, schedule text, installment integer, payment_label text, due_on date, amount numeric, player_names jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 with plans as (
   select o.registration_id,o.user_id,lower(btrim(u.email)) as recipient,
     r.summary,bm_pinto.registration_membership_payment_plan(r.id) as plan
   from bm_pinto.registration_test_owners o
   join auth.users u on u.id=o.user_id
   join bm_pinto.registration_tests r on r.id=o.registration_id
   where u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())
     and u.email ~ '^[^[:space:],;@<>"]+@[^[:space:],;@<>"]+[.][^[:space:],;@<>"]+$'
 ), numbered as (
   select plans.registration_id,plans.user_id,plans.recipient,plans.summary,p.value,
     row_number() over(partition by plans.registration_id
       order by p.value->>'schedule' desc,(p.value->>'installment')::integer) as payment_number
   from plans cross join lateral jsonb_array_elements(plans.plan->'installments') p(value)
   where plans.plan->>'mode'<>'demand' and not coalesce((plans.plan->>'agreement_pending')::boolean,false)
     and (p.value->>'amount')::numeric>0
 )
 select n.registration_id,n.user_id,n.recipient,n.value->>'schedule',
   (n.value->>'installment')::integer,'Pago '||n.payment_number,
   (n.value->>'due_on')::date,(n.value->>'amount')::numeric,
   coalesce((select jsonb_agg(p->>'name') from jsonb_array_elements(n.summary->'players') p
     where nullif(btrim(p->>'name'),'') is not null and p->>'name' not like '%@%'),
     jsonb_build_array('Inscripción del club'))
 from numbered n where n.value->>'status'='pending'
   and (n.value->>'due_on')::date=p_today+7;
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
    where o.user_id = p_account
  ), eligible as (
    select player_name, birth
    from players
    where player_name is not null
      and case when pg_input_is_valid(birth, 'date') then
        birth::date > ((now() at time zone 'Europe/Madrid')::date - interval '18 years')::date
      else false end
    and not exists (
      select 1 from bm_pinto.membership_test_child_discounts used
      where used.season = '2026/2027' and used.child_key =
        encode(sha256(convert_to(player_name || '|' || birth,'UTF8')),'hex')
    )
    group by player_name, birth
    having not bool_or(exempt or already_member) and bool_or(registration_paid)
  )
  select jsonb_build_object('eligible_players', count(*), 'discount', least(count(*), 2) * 10)
  from eligible;
$function$
;
CREATE OR REPLACE FUNCTION bm_pinto.registration_year_190(p_id uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select case when d.details->'privacy'->>'version'~'^[0-9]{4}-' then left(d.details->'privacy'->>'version',4)::integer
 else 2026 end
 from bm_pinto.registration_tests r left join bm_pinto.registration_test_details d on d.registration_id=r.id where r.id=p_id;
$function$
;
CREATE OR REPLACE FUNCTION bm_pinto.remember_membership_identifier_175(value text, request uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare normalized text:=bm_pinto.normalize_member_id(value); h text;
begin
 h:=encode(sha256(convert_to(normalized,'UTF8')),'hex');
 -- Solo se conserva después de que la función original haya guardado la solicitud.
 if not exists(select 1 from bm_pinto.membership_test_requests where id=request and identifier_hash=h) then
  raise exception 'El documento no corresponde a la solicitud';
 end if;
 insert into bm_pinto.membership_identifiers(identifier_hash,identifier,source)
 values(h,normalized,jsonb_build_object('type','membership_request','request_id',request))
 on conflict(identifier_hash) do nothing;
end;$function$
;
CREATE OR REPLACE FUNCTION bm_pinto.renewal_member_profile(p_identifier_hash text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select d.profile || jsonb_build_object('fullName',d.full_name,'email',d.email,'sourceSeason',d.season)
 from bm_pinto.membership_renewal_directory d
 where d.identifier_hash=p_identifier_hash and d.season in('2025/2026','2024/2025')
 order by d.season desc limit 1;
$function$
;
CREATE OR REPLACE FUNCTION bm_pinto.save_test_order(payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare o bm_pinto.orders; item jsonb; d jsonb; c bm_pinto.test_catalog;
 oid uuid; pack uuid; idx integer; qty integer; total integer:=0;
 recipient text:=trim(payload->>'recipient'); k uuid:=(payload->>'key')::uuid;
 member boolean:=false; member_dni text:=bm_pinto.normalize_member_id(payload->>'member_dni');
 line jsonb; pieces jsonb; sz text; num text; model text;
begin
 if coalesce((payload->>'checkout_live')::boolean, false) <> (not bm_pinto.checkout_is_test()) then
  raise exception 'El modo de compra ha cambiado. Actualiza la tienda antes de tramitar el pedido';
 end if;
 if length(member_dni)>40 then raise exception 'Identificador demasiado largo'; end if;
 member:=bm_pinto.member_matches(member_dni);
 if coalesce((payload->>'member')::boolean,false) and not member then
  raise exception 'No se ha validado la condición de socio 2026/2027';
 end if;
 if k is null then raise exception 'Falta identificador de envío'; end if;
 perform pg_advisory_xact_lock(hashtext(k::text));
 select * into o from bm_pinto.orders where idempotency_key=k;
 if found then return jsonb_build_object('id',o.id,'reference',o.reference,'total_cents',o.total_cents,'tariff',o.tariff); end if;
 if recipient is null or length(recipient) not between 1 and 100
  or length(coalesce(payload->>'email','')) not between 3 and 254
  or position('@' in payload->>'email')<2
  or length(coalesce(payload->>'phone','')) not between 1 and 40 then raise exception 'Datos de contacto incompletos'; end if;
 if jsonb_typeof(payload->'items') is distinct from 'array' then raise exception 'Carrito inválido'; end if;
 if jsonb_array_length(payload->'items') not between 1 and 100 then raise exception 'Carrito vacío o demasiado grande'; end if;
 oid:=gen_random_uuid();
 insert into bm_pinto.orders(id,reference,idempotency_key,recipient,email,phone,tariff,membership_season,total_cents,is_test)
 values(oid,'PRUEBA-'||oid::text,k,recipient,payload->>'email',payload->>'phone',
 case when member then 'member' else 'regular' end,case when member then '2026/2027' end,0,bm_pinto.checkout_is_test());
 for item in select value from jsonb_array_elements(payload->'items') loop
  idx:=(item->>'id')::integer; d:=item->'data'; qty:=(d->>'qty')::integer;
  if qty is null or qty not between 1 and 30 then raise exception 'Cantidad inválida'; end if;
  select * into c from bm_pinto.test_catalog where id=idx;
  if not found or (not bm_pinto.checkout_is_test() and idx in (7,8,10,11,14,15)) then
   raise exception 'Producto no disponible';
  end if;
  total:=total+qty*(case when member then c.member_price_cents else c.price_cents end);
  model:=case when idx in (2,3,4,5) then upper(coalesce(d->>'fit','')) else '' end;
  if idx in (2,3,4,5) and model not in ('CHICO','CHICA') then raise exception 'Modelo inválido'; end if;
  pack:=case when idx<2 then gen_random_uuid() end;
  if idx<2 then
   pieces:=jsonb_build_array(jsonb_build_object('garment','CHAQUETA CHANDAL','size',d->>'sizeTop','number',d->>'numberTop'),
    jsonb_build_object('garment',case when idx=0 then 'PANTALON RECTO CHANDAL' else 'PANTALON SLIM CHANDAL' end,'size',d->>'sizeBottom','number',d->>'numberBottom'));
  else pieces:=jsonb_build_array(jsonb_build_object('garment',case
   when idx=13 and d->>'cut'='Recto' then 'PANTALON RECTO CHANDAL'
   when idx=13 and d->>'cut'='Slim' then 'PANTALON SLIM CHANDAL'
   else c.label end,'size',case when idx>=14 then '' else d->>'size' end,
   'number',case when idx=10 or idx>=14 then '' else coalesce(d->>'number','') end)); end if;
  for line in select value from jsonb_array_elements(pieces) loop
   sz:=coalesce(line->>'size',''); num:=coalesce(line->>'number','');
   if idx<14 and not(sz=any(array['6XS','5XS','4XS','3XS','2XS','XS','S','M','L','XL','2XL','3XL','4XL'])) then raise exception 'Talla inválida'; end if;
   if idx=2 and coalesce(d->>'color','') not in ('Rojo','Azul') then raise exception 'Color inválido'; end if;
   if idx=13 and coalesce(d->>'cut','') not in ('','Recto','Slim') then raise exception 'Corte de pantalón inválido'; end if;
   if idx=4 and coalesce(d->>'color','') not in ('','Morado','Amarillo') then raise exception 'Color de portero inválido'; end if;
   if num <> '' and num !~ '^[1-9][0-9]?$' then raise exception 'El dorsal debe estar entre 1 y 99'; end if;
   insert into bm_pinto.order_lines(order_id,product_id,pack_group,garment,color,model,printed_name,printed_number,size,quantity,notes)
   values(oid,c.product_id,pack,line->>'garment',case when idx in (2,4) then coalesce(d->>'color','') else '' end,model,
    case when idx in (2,4) then coalesce(d->>'printName','') else '' end,num,sz,qty,coalesce(d->>'notes',''));
  end loop;
 end loop;
 if not bm_pinto.checkout_is_test() and (payload->>'expected_total_cents')::integer is distinct from total then
  raise exception 'El importe del pedido ha cambiado. Revisa el total con el club antes de continuar.';
 end if;
 update bm_pinto.orders set total_cents=total where id=oid returning * into o;
 insert into bm_pinto.audit_events(actor_id,order_id,action) values(auth.uid(),oid,'test_order_created');
 return jsonb_build_object('id',o.id,'reference',o.reference,'total_cents',total,'tariff',o.tariff);
end;$function$
;
CREATE OR REPLACE FUNCTION bm_pinto.submit_registration_details_127_impl(submission_id uuid, submission jsonb, first_receipt text, p_details jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  reference text;
  player jsonb;
begin
  if jsonb_typeof(p_details) is distinct from 'object'
    or octet_length(p_details::text) > 24000
    or p_details - array['contact','players','privacy'] <> '{}'::jsonb
    or jsonb_typeof(p_details->'contact') is distinct from 'object'
    or (p_details->'contact') - array['name','email','phone'] <> '{}'::jsonb
    or char_length(coalesce(p_details->'contact'->>'name','')) not between 1 and 120
    or char_length(coalesce(p_details->'contact'->>'email','')) not between 3 and 254
    or char_length(coalesce(p_details->'contact'->>'phone','')) not between 1 and 40
    or jsonb_typeof(p_details->'players') is distinct from 'array'
    or jsonb_typeof(p_details->'privacy') is distinct from 'object'
    or (p_details->'privacy') - array['version','acknowledged'] <> '{}'::jsonb
    or coalesce(p_details->'privacy'->>'version','') not in ('2026-2027-v2','2026-2027-v3')
    or p_details->'privacy'->'acknowledged' is distinct from 'true'::jsonb then
    raise exception 'Ficha de prueba incorrecta';
  end if;

  reference := public.bm_pinto_submit_owned_registration_with_receipt(submission_id, submission, first_receipt);
  if jsonb_array_length(p_details->'players') <> jsonb_array_length(submission->'players') then
    raise exception 'Ficha de prueba incorrecta';
  end if;
  for player in select value from jsonb_array_elements(p_details->'players') loop
    if jsonb_typeof(player) is distinct from 'object'
      or player - array['birth','playerId','guardianId','address','town','registeredInPinto','health','healthConsent','authorizations'] <> '{}'::jsonb
      or coalesce(player->>'birth','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      or char_length(coalesce(player->>'playerId','')) > 12
      or char_length(coalesce(player->>'guardianId','')) > 12
      or char_length(coalesce(player->>'address','')) not between 1 and 200
      or char_length(coalesce(player->>'town','')) not between 1 and 100
      or char_length(coalesce(player->>'health','')) > 500
      or jsonb_typeof(player->'healthConsent') is distinct from 'boolean'
      or (nullif(btrim(player->>'health'),'') is not null and player->'healthConsent' is distinct from 'true'::jsonb)
      or coalesce(player->>'registeredInPinto','') not in ('Sí','No')
      or jsonb_typeof(player->'authorizations') is distinct from 'object'
      or (player->'authorizations') - array['outings','transport','images'] <> '{}'::jsonb
      or coalesce(player->'authorizations'->>'outings','') not in ('Sí','No')
      or coalesce(player->'authorizations'->>'transport','') not in ('Sí','No')
      or coalesce(player->'authorizations'->>'images','') not in ('Sí','No') then
      raise exception 'Ficha de prueba incorrecta';
    end if;
  end loop;
  insert into bm_pinto.registration_test_details (registration_id, details, authorization_version)
  values (submission_id, p_details, p_details->'privacy'->>'version') on conflict (registration_id) do nothing;
  if not exists (select 1 from bm_pinto.registration_test_details
    where registration_id = submission_id and details = p_details) then
    raise exception 'La ficha ya se guardó con otros datos';
  end if;
  return reference;
end;
$function$
;
CREATE OR REPLACE FUNCTION bm_pinto.submit_registration_without_dorsals_140(submission_id uuid, submission jsonb, first_receipt text, p_details jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare player jsonb; detail jsonb; position_value integer:=0; birth date; valid_member boolean; account_id uuid:=auth.uid();
 checks jsonb:='[]'::jsonb; matched_count integer:=0; reference text;
begin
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
      valid_member:=bm_pinto.member_matches(detail->>'guardianId');
     else
      valid_member:=bm_pinto.member_matches(detail->>'playerId');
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
 insert into bm_pinto.registration_member_checks(registration_id,user_id,season,checks,discount_amount)
 values(submission_id,account_id,'2026/2027',checks,matched_count*10) on conflict(registration_id) do nothing;
 return reference;
end;
$function$
;
CREATE OR REPLACE FUNCTION bm_pinto.submit_registration_without_family_160(submission_id uuid, submission jsonb, first_receipt text, p_details jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare year_value integer; count_players integer; fingerprint_value text; previous_hash text;
 player jsonb; detail jsonb; idx integer; number_value integer; birth_year integer; birth_value date;
 own_id uuid; number_id uuid; options jsonb; reference text;
begin
 if auth.uid() is null or not exists(select 1 from auth.users where id=auth.uid() and email_confirmed_at is not null) then
  raise exception 'Inicia sesion con una cuenta verificada' using errcode='42501';
 end if;
 perform pg_advisory_xact_lock(140026);
 fingerprint_value:=encode(sha256(convert_to(jsonb_build_array(submission,p_details,first_receipt)::text,'UTF8')),'hex');
 select f.fingerprint into previous_hash from bm_pinto.dorsal_submission_fingerprints f
 join bm_pinto.registration_test_owners o on o.registration_id=f.registration_id
 where f.registration_id=submission_id and o.user_id=auth.uid();
 if found then
  if previous_hash<>fingerprint_value then raise exception 'El reintento contiene otros datos' using errcode='PT409'; end if;
  return 'INS-PRUEBA-'||submission_id::text;
 end if;
 if exists(select 1 from bm_pinto.registration_tests where id=submission_id) then
  raise exception 'Esta inscripcion ya existe; contacta con el club' using errcode='PT409';
 end if;
 if jsonb_typeof(submission->'players') is distinct from 'array' or jsonb_typeof(p_details->'players') is distinct from 'array'
 or jsonb_typeof(p_details->'dorsals') is distinct from 'array' then raise exception 'Elige un dorsal para cada jugador' using errcode='22023'; end if;
 count_players:=jsonb_array_length(submission->'players');
 if count_players not between 1 and 12 or count_players<>jsonb_array_length(p_details->'players') or count_players<>jsonb_array_length(p_details->'dorsals') then
  raise exception 'Elige un dorsal para cada jugador' using errcode='22023';
 end if;
 select start_year into year_value from bm_pinto.campaign_release_state where singleton;
 -- La funcion anterior comprueba importes, socio, identidad, ficha y justificante.
 reference:=bm_pinto.submit_registration_without_dorsals_140(submission_id,submission,first_receipt,p_details-'dorsals');
 for idx in 0..count_players-1 loop
  player:=submission->'players'->idx; detail:=p_details->'players'->idx;
  if jsonb_typeof(p_details->'dorsals'->idx) is distinct from 'number' or (p_details->'dorsals'->>idx)!~'^[0-9]{1,2}$'
  then raise exception 'Dorsal incorrecto' using errcode='22023'; end if;
  number_value:=(p_details->'dorsals'->>idx)::integer;
  birth_value:=(detail->>'birth')::date; birth_year:=extract(year from birth_value)::integer;
  options:=public.bm_pinto_dorsal_options(birth_value,player->>'division',player->>'name');
  if not (options->'available' @> to_jsonb(array[number_value])) then
   raise exception 'Ese dorsal ya no esta disponible. Elige otro numero.' using errcode='PT410';
  end if;
  select m.id into own_id from bm_pinto.owned_dorsal(birth_value,player->>'division',player->>'name') m;
  -- Un jugador no puede ocupar dos posiciones de la misma inscripcion.
  if own_id is not null and exists(select 1 from bm_pinto.registration_dorsals d where d.assignment_id=own_id) then
   raise exception 'El jugador ya tiene una inscripcion con este dorsal' using errcode='PT409';
  end if;
  if own_id is null then
   insert into bm_pinto.dorsal_assignments(season_year,division,number,birth_min,birth_max,player_name,owner_id,registration_id)
   values(year_value,player->>'division',number_value,birth_year,birth_year,player->>'name',auth.uid(),submission_id) returning id into number_id;
  else
   number_id:=own_id;
   update bm_pinto.dorsal_assignments set owner_id=auth.uid() where id=own_id and owner_id is null;
  end if;
  insert into bm_pinto.registration_dorsals values(submission_id,idx,number_id,number_value);
 end loop;
 insert into bm_pinto.dorsal_submission_fingerprints values(submission_id,fingerprint_value);
 return reference;
end;$function$
;
CREATE OR REPLACE FUNCTION bm_pinto.sync_lifetime_memberships()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare y integer; s text;
begin
 select start_year into strict y from bm_pinto.campaign_release_state where singleton;
 s:=y::text||'/'||(y+1)::text;
 insert into bm_pinto.memberships(season,identifier_hash)
 select s,identifier_hash from bm_pinto.lifetime_memberships on conflict do nothing;
 insert into bm_pinto.membership_renewal_directory(season,identifier_hash,full_name,email,profile)
 select s,identifier_hash,full_name,email,jsonb_build_object('fullName',full_name,'email',email,'lifetime',true)
 from bm_pinto.lifetime_memberships
 on conflict(season,identifier_hash) do update set
  full_name=excluded.full_name,email=excluded.email,
  profile=bm_pinto.membership_renewal_directory.profile||excluded.profile;
 -- Una campaña futura habilitada para pruebas no provoca un envío anticipado.
 if exists(select 1 from bm_pinto.membership_campaign_settings where season=s and accepting_real_requests) then
  insert into bm_pinto.lifetime_card_deliveries(lifetime_id,season,full_name,recipient)
  select id,s,full_name,email from bm_pinto.lifetime_memberships on conflict do nothing;
 end if;
end;$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_activate_registration_test_agreement(p_registration_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.bm_pinto_is_admin() then
    raise exception 'Acceso reservado al club' using errcode = '42501';
  end if;

  perform 1 from bm_pinto.registration_tests where id = p_registration_id for update;
  if not found then
    raise exception 'Inscripción de prueba inexistente';
  end if;

  if exists (
    select 1 from bm_pinto.registration_test_payment_reviews
    where registration_id = p_registration_id and schedule = 'standard'
  ) then
    raise exception 'La inscripción ya tiene pagos confirmados o en revisión' using errcode = '23514';
  end if;

  insert into bm_pinto.registration_test_agreements (registration_id)
  values (p_registration_id) on conflict do nothing;
  return public.bm_pinto_registration_test_payments(p_registration_id);
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_admin_archive_member_189(p_id uuid, p_archived boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$begin
 perform bm_pinto.require_panel_admin_189();
 if p_id is null or p_archived is null then raise exception 'Revisa la solicitud' using errcode='22023';end if;
 -- La operación existente conserva las restricciones y la auditoría; solo se recorta su respuesta.
 return (select value from jsonb_array_elements(public.bm_pinto_manage_membership_requests(p_id,p_archived)) value where value->>'id'=p_id::text);
end;$function$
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
 with all_rows as materialized(select * from bm_pinto.admin_member_rows_189),filtered as materialized(
  select r.* from all_rows r where
  case coalesce(f->>'state','') when '' then r.state<>'archived' when 'card_issue' then r.state='approved' and coalesce(r.card_state,'')<>'sent' else r.state=f->>'state' end
  and (coalesce(f->>'kind','')='' or r.kind=f->>'kind')
  and (query='' or case when document~'^([0-9]{8}|[XYZ][0-9]{7})[A-Z]$' then r.identifier_hash=encode(sha256(convert_to(document,'UTF8')),'hex')
    else strpos(bm_pinto.dorsal_name(concat_ws(' ',r.profile->>'fullName',r.profile->>'email')),bm_pinto.dorsal_name(query))>0 end)),
 pages as(select least(p_page,greatest(1,ceil(count(*)::numeric/p_limit)::integer)) page,count(*) total from filtered)
 select jsonb_build_object('version',189,'page',pages.page,'limit',p_limit,'total',pages.total,
 'rows',(select coalesce(jsonb_agg(to_jsonb(r)-'identifier_hash' order by r.received_at desc,r.id),'[]'::jsonb)
 from(select * from filtered order by received_at desc,id limit p_limit offset (pages.page-1)*p_limit)r),
 'counts',(select jsonb_build_object('total',count(*),'active',count(*) filter(where state<>'archived'),
 'pending',count(*) filter(where state='pending'),'awaiting',count(*) filter(where state='awaiting'),'approved',count(*) filter(where state='approved'),
 'rejected',count(*) filter(where state='rejected'),'archived',count(*) filter(where state='archived'),
 'card_issue',count(*) filter(where state='approved' and coalesce(card_state,'')<>'sent')) from all_rows)) from pages);
end;$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_admin_registration_export_189(p_filters jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare f jsonb;begin
 perform bm_pinto.require_panel_admin_189();f:=bm_pinto.panel_filters_189(p_filters,'registrations');
 -- Una sola sentencia conserva una instantánea coherente, sin saltar filas entre lotes.
 return (select coalesce(jsonb_agg(bm_pinto.panel_registration_json_189(r) order by r.received_at desc,r.id),'[]'::jsonb)
  from bm_pinto.admin_registration_rows_189 r where bm_pinto.panel_registration_matches_189(r,f,(now() at time zone 'Europe/Madrid')::date));
end;$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_admin_registration_page_189(p_filters jsonb DEFAULT '{}'::jsonb, p_page integer DEFAULT 1, p_limit integer DEFAULT 20)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare f jsonb;today date:=(now() at time zone 'Europe/Madrid')::date;
begin
 perform bm_pinto.require_panel_admin_189();f:=bm_pinto.panel_filters_189(p_filters,'registrations');
 if p_page is null or p_page<1 or p_page>1000000 or p_limit is null or p_limit not between 1 and 100 then raise exception 'Revisa la página' using errcode='22023';end if;
 return (
 with all_rows as materialized(select * from bm_pinto.admin_registration_rows_189),
 filtered as materialized(select r.* from all_rows r where bm_pinto.panel_registration_matches_189(r,f,today)),
 pages as(select least(p_page,greatest(1,ceil(count(*)::numeric/p_limit)::integer)) page,count(*) total from filtered),
 kits as(select p from filtered r cross join lateral jsonb_array_elements(r.summary->'players') p
  where p->'hasKit'='false'::jsonb and bm_pinto.panel_player_matches_189(p,f))
 select jsonb_build_object('version',189,'page',pages.page,'limit',p_limit,'total',pages.total,
 'rows',(select coalesce(jsonb_agg(bm_pinto.panel_registration_json_189(r) order by r.received_at desc,r.id),'[]'::jsonb)
  from(select * from filtered order by received_at desc,id limit p_limit offset (pages.page-1)*p_limit)r),
 'totals',(select jsonb_build_object('confirmed',coalesce(sum((payment_flags->>'confirmed')::numeric),0),
  'in_review',coalesce(sum((payment_flags->>'in_review')::numeric),0),'pending',coalesce(sum((payment_flags->>'pending')::numeric),0)) from filtered),
 'tasks',(select jsonb_build_object('review',count(*) filter(where (payment_flags->>'in_review')::numeric>0),
  'overdue',count(*) filter(where exists(select 1 from jsonb_array_elements(payment_flags->'installments') p where bm_pinto.panel_due_189(p,'overdue',today))),
  'unlinked',count(*) filter(where not account_linked)) from all_rows),
 'options',jsonb_build_object('teams',(select coalesce(jsonb_agg(t order by t),'[]'::jsonb) from(select distinct bm_pinto.panel_team_189(p) t from all_rows r cross join lateral jsonb_array_elements(r.summary->'players')p)x),
  'categories',(select coalesce(jsonb_agg(c order by c),'[]'::jsonb) from(select distinct p->>'category' c from all_rows r cross join lateral jsonb_array_elements(r.summary->'players')p)x)),
 'kits',(select jsonb_build_object('total',count(*),'exportable',count(*) filter(where p->'equipment' is not null and p->'equipment'<>'null'::jsonb),
  'fitted',count(*) filter(where p->'equipment'->'fitted'='true'::jsonb)) from kits),
 'has_installments',exists(select 1 from filtered r cross join lateral jsonb_array_elements(r.payment_flags->'installments')p where bm_pinto.panel_due_189(p,f->>'due',today))) from pages);
end;$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_admin_validate_member_189(p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$begin
 perform bm_pinto.require_panel_admin_189();
 return public.bm_pinto_review_membership_test(p_id,true)-'file'-'mime';
end;$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_campaign_settings_190()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$declare y integer;m integer;r jsonb;mr jsonb;begin
 select start_year into strict y from bm_pinto.campaign_release_state where singleton;
 select membership_year into strict m from bm_pinto.campaign_ui_control_190 where singleton;
 if y<>(select registration_backend_year from bm_pinto.campaign_ui_control_190 where singleton) then raise exception 'La campaña deportiva todavía no está activada en el servidor';end if;
 if m<>(select membership_backend_year from bm_pinto.campaign_ui_control_190 where singleton) then raise exception 'La campaña de socios todavía no está activada en el servidor';end if;
 select rules into strict r from bm_pinto.campaign_rules_190 where start_year=y;
 select rules into strict mr from bm_pinto.campaign_rules_190 where start_year=m;
 return jsonb_build_object('version',190,'registrationYear',y,'membershipYear',m,'registrationRules',r,'membershipRules',mr);
end;$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_check_membership_test_renewal(p_identifier text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare normalized text;
begin
 if p_identifier is null or length(p_identifier)>40 then return false; end if;
 normalized:=bm_pinto.normalize_member_id(p_identifier);
 if coalesce(normalized,'') !~ '^([0-9]{8}|[XYZ][0-9]{7})[A-Z]$' then return false; end if;
 perform public.bm_pinto_check_public_member(normalized);
 return bm_pinto.renewal_member_profile(encode(sha256(convert_to(normalized,'UTF8')),'hex')) is not null;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_check_public_member(identifier text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  normalized text;
  window_start timestamptz := date_trunc('minute', statement_timestamp());
  allowed integer;
begin
  if identifier is null or length(identifier) > 40 then
    return false;
  end if;
  normalized := bm_pinto.normalize_member_id(identifier);
  if normalized !~ '^([0-9]{8}|[XYZ][0-9]{7})[A-Z]$' then
    return false;
  end if;

  insert into bm_pinto.public_member_lookup_limit as quota (id, minute_start, attempts)
  values (1, window_start, 1)
  on conflict (id) do update
  set minute_start = greatest(quota.minute_start, excluded.minute_start),
      attempts = case when quota.minute_start < excluded.minute_start then 1
                      else quota.attempts + 1 end
  where quota.minute_start < excluded.minute_start or quota.attempts < 60
  returning attempts into allowed;

  if allowed is null then
    raise sqlstate 'PT429' using message = 'Limite de consultas alcanzado';
  end if;
  return bm_pinto.member_matches(normalized);
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_check_test_member(identifier text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 perform bm_pinto.require_admin();
 if length(coalesce(identifier,''))>40 then return false; end if;
 return bm_pinto.member_matches(identifier);
end;$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_claim_lifetime_card()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare delivery bm_pinto.lifetime_card_deliveries%rowtype;
begin
 perform bm_pinto.sync_lifetime_memberships();
 -- Tras un bloqueo no se presupone que SMTP no llegó a enviar el correo.
 update bm_pinto.lifetime_card_deliveries set state='uncertain',last_error='Revisar envío interrumpido'
 where state='sending' and attempted_at<now()-interval '10 minutes';
 select d.* into delivery from bm_pinto.lifetime_card_deliveries d
 join bm_pinto.campaign_release_state c on d.season=c.start_year::text||'/'||(c.start_year+1)::text
 where c.singleton and (d.state='pending' or (d.state='failed' and d.attempts<3 and d.attempted_at<now()-interval '1 day'))
 order by d.created_at,d.id for update of d skip locked limit 1;
 if not found then return null;end if;
 update bm_pinto.lifetime_card_deliveries set state='sending',attempt_id=gen_random_uuid(),
 attempted_at=now(),attempts=attempts+1,last_error=null where id=delivery.id returning * into delivery;
 return jsonb_build_object('id',delivery.id,'attempt',delivery.attempt_id,'season',delivery.season,
 'full_name',delivery.full_name,'recipient',delivery.recipient);
end;$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_claim_registration_reminder()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 today date := (now() at time zone 'Europe/Madrid')::date;
 batch bm_pinto.registration_reminder_batches%rowtype;
 current_items jsonb;
 current_recipient text;
begin
 if coalesce(auth.role(),'')<>'service_role' then
   raise exception 'Acceso reservado al servicio de correo' using errcode='42501';
 end if;
 -- Un envío interrumpido no se repite: SMTP pudo haberlo aceptado.
 update bm_pinto.registration_reminder_batches set status='uncertain',last_error='Ejecución interrumpida; comprobar antes de reenviar'
   where status='sending' and claimed_at<now()-interval '10 minutes';
 insert into bm_pinto.registration_reminder_batches(reference_date,user_id,recipient)
   select today,c.user_id,min(c.recipient) from bm_pinto.registration_reminder_candidates(today) c group by c.user_id
   on conflict(user_id,reference_date) do nothing;
 for batch in select b.* from bm_pinto.registration_reminder_batches b
   where b.reference_date=today and (b.status='queued' or
     (b.status='failed' and b.attempts<3 and b.claimed_at<now()-interval '15 minutes'))
   order by b.created_at,b.id for update skip locked
 loop
   select min(c.recipient),jsonb_agg(to_jsonb(c)-'user_id'-'recipient' order by c.registration_id,c.installment)
     into current_recipient,current_items from bm_pinto.registration_reminder_candidates(today) c where c.user_id=batch.user_id;
   if current_items is null then
     update bm_pinto.registration_reminder_batches set status='cancelled',items='[]'::jsonb where id=batch.id;
     continue;
   end if;
   update bm_pinto.registration_reminder_batches set status='sending',attempt_id=gen_random_uuid(),
     attempts=attempts+1,claimed_at=now(),recipient=current_recipient,items=current_items,last_error=null
     where id=batch.id returning * into batch;
   return jsonb_build_object('id',batch.id,'attempt_id',batch.attempt_id,'recipient',batch.recipient,'items',batch.items);
 end loop;
 return null;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_configure_registration_test_agreement(p_registration_id uuid, p_payments jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.bm_pinto_is_admin() then
    raise exception 'Acceso reservado al club' using errcode = '42501';
  end if;
  perform 1 from bm_pinto.registration_tests where id = p_registration_id for update;
  if not exists (select 1 from bm_pinto.registration_test_agreements where registration_id = p_registration_id) then
    raise exception 'El acuerdo no está activo';
  end if;
  if exists (select 1 from bm_pinto.registration_test_agreement_payments where registration_id = p_registration_id) then
    raise exception 'El calendario ya está configurado' using errcode = '23505';
  end if;
  if jsonb_typeof(p_payments) is distinct from 'array' then
    raise exception 'Lista de cuotas inválida';
  end if;
  if jsonb_array_length(p_payments) = 0 or exists (
    select 1 from jsonb_array_elements(p_payments) as p(payment)
    where coalesce(payment->>'amount', '') !~ '^[0-9]{1,6}(\.[0-9]{1,2})?$'
       or coalesce(payment->>'due_on', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
  ) then
    raise exception 'Introduce un importe y un vencimiento válidos para cada cuota';
  end if;

  insert into bm_pinto.registration_test_agreement_payments (registration_id, installment, amount, due_on)
  select p_registration_id, row_number() over (order by (payment->>'due_on')::date, position),
    (payment->>'amount')::numeric, (payment->>'due_on')::date
  from jsonb_array_elements(p_payments) with ordinality as p(payment, position);

  return public.bm_pinto_registration_test_payments(p_registration_id);
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_confirm_registration_test_payment(p_registration_id uuid, p_schedule text, p_installment integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  account jsonb;
begin
  if not public.bm_pinto_is_admin() then
    raise exception 'Acceso reservado al club' using errcode = '42501';
  end if;
  perform 1 from bm_pinto.registration_tests where id = p_registration_id for update;
  account := public.bm_pinto_registration_test_payments(p_registration_id);
  if not exists (
      select 1 from jsonb_array_elements(account->'installments') as payment
      where payment->>'schedule' = p_schedule and (payment->>'installment')::integer = p_installment and (payment->>'amount')::numeric > 0
    ) then
    raise exception 'La cuota no está disponible';
  end if;
  insert into bm_pinto.registration_test_payment_reviews (registration_id, schedule, installment, confirmed_at)
  values (p_registration_id, p_schedule, p_installment, now())
  on conflict (registration_id, schedule, installment) do update
    set confirmed_at = coalesce(registration_test_payment_reviews.confirmed_at, excluded.confirmed_at);
  return public.bm_pinto_registration_test_payments(p_registration_id);
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_delete_registration_test(p_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.bm_pinto_is_admin() then
    raise exception 'Acceso reservado al club' using errcode = '42501';
  end if;
  perform 1 from bm_pinto.registration_tests where id = p_id for update;
  if not found then return false; end if;
  if exists (
    select 1 from bm_pinto.registration_test_payment_reviews
    where registration_id = p_id and confirmed_at is not null
  ) then
    raise exception 'La inscripción tiene pagos confirmados' using errcode = '23514';
  end if;
  delete from bm_pinto.registration_tests where id = p_id;
  return true;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_deliver_membership_card(p_id uuid, p_attempt uuid, p_state text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  delivery bm_pinto.membership_card_deliveries%rowtype;
begin
  if public.bm_pinto_is_admin() is not true then
    raise exception 'Acceso reservado al club' using errcode = '42501';
  end if;
  if p_id is null or p_attempt is null or p_state is null
    or p_state not in ('sending', 'sent', 'failed', 'uncertain') then
    raise exception 'Estado de envío inválido';
  end if;
  if p_state = 'sending' then
    update bm_pinto.membership_card_deliveries
    set state = 'sending', attempt_id = p_attempt
    where request_id = p_id and season = '2026/2027' and (state is null or state = 'failed')
    returning * into delivery;
    if found then
      return jsonb_build_object('state', 'claimed', 'full_name', delivery.full_name, 'recipient', delivery.recipient);
    end if;
  else
    update bm_pinto.membership_card_deliveries
    set state = p_state, sent_at = case when p_state = 'sent' then now() end
    where request_id = p_id and season = '2026/2027' and state = 'sending' and attempt_id = p_attempt
    returning * into delivery;
    if found then return jsonb_build_object('state', delivery.state); end if;
  end if;
  select * into delivery from bm_pinto.membership_card_deliveries
    where request_id = p_id and season = '2026/2027';
  return jsonb_build_object('state', coalesce(delivery.state, 'unavailable'));
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_dorsal_options(p_birth date, p_division text, p_name text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare year_value integer; birth_year integer; own_id uuid; matches integer; own_number integer; preserved boolean:=false;
begin
 select start_year into year_value from bm_pinto.campaign_release_state where singleton;
 if year_value is null then raise exception 'Temporada sin configurar'; end if;
 if p_birth is null or p_birth<date '1900-01-01' or p_birth>(now() at time zone 'Europe/Madrid')::date
 or extract(year from p_birth)>year_value or p_division is null or p_division not in('male','female') or char_length(coalesce(p_name,''))>120 then
  raise exception 'Revisa nacimiento y rama' using errcode='22023';
 end if;
 birth_year:=extract(year from p_birth)::integer;
 select count(*),min(m.id::text)::uuid,min(m.number),coalesce(bool_or(m.preserved),false) into matches,own_id,own_number,preserved
 from bm_pinto.owned_dorsal(p_birth,p_division,p_name) m;
 if matches>1 then raise exception 'El club debe revisar el dorsal asignado' using errcode='PT409'; end if;
 -- Una coincidencia historica no obliga a cambiar el dorsal de su titular.
 -- Esta excepcion nunca se ofrece a un nuevo jugador ni a una cuenta ajena.
 if matches=1 and preserved then
  return jsonb_build_object('season_year',year_value,'own_number',own_number,'preserved',true,'available',jsonb_build_array(own_number));
 end if;
 return jsonb_build_object('season_year',year_value,'own_number',case when matches=1 then own_number else null end,
 'preserved',false,
 'available',coalesce((select jsonb_agg(n order by n) from generate_series(1,99) n
 where (matches=0 or n=own_number) and not exists(select 1 from bm_pinto.dorsal_assignments a
 where a.season_year=year_value and a.number=n and a.state<>'released'
 and a.id is distinct from own_id and bm_pinto.dorsal_collision(birth_year,birth_year,p_division,a.birth_min,a.birth_max,a.division,year_value))),'[]'::jsonb));
end;$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_download_registration_test_receipt(p_id uuid, p_schedule text, p_installment integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.bm_pinto_is_admin() and not exists (
    select 1 from bm_pinto.registration_test_owners
    where registration_id = p_id and user_id = (select auth.uid())
  ) then
    raise exception 'Acceso denegado' using errcode = '42501';
  end if;

  return (
    select jsonb_build_object('mime', r.mime, 'file', encode(r.contents, 'base64'))
    from bm_pinto.registration_test_receipts r
    where r.registration_id = p_id and r.schedule = p_schedule and r.installment = p_installment
  );
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_edit_registration_test_payments(p_registration_id uuid, p_action text, p_data jsonb, p_expected jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  account jsonb;
  amount_paid numeric;
  next_installment integer;
begin
  if not public.bm_pinto_is_admin() then
    raise exception 'Acceso reservado al club' using errcode = '42501';
  end if;
  perform 1 from bm_pinto.registration_tests where id = p_registration_id for update;
  account := public.bm_pinto_registration_test_payments(p_registration_id);
  if account is distinct from p_expected then
    raise exception 'Los pagos han cambiado. Actualiza el panel.' using errcode = '40001';
  end if;

  if p_action = 'record' then
    if account->>'mode' <> 'demand' or coalesce(p_data->>'amount', '') !~ '^[0-9]{1,6}([.][0-9]{1,2})?$' then
      raise exception 'Importe inválido';
    end if;
    amount_paid := (p_data->>'amount')::numeric;
    if amount_paid <= 0 or amount_paid > (account->>'pending')::numeric then
      raise exception 'El importe debe estar entre cero y el saldo pendiente';
    end if;
    select coalesce(max(installment), 0) + 1 into next_installment
    from bm_pinto.registration_test_agreement_payments where registration_id = p_registration_id;
    insert into bm_pinto.registration_test_agreement_payments (registration_id, installment, amount)
    values (p_registration_id, next_installment, amount_paid);
    insert into bm_pinto.registration_test_payment_reviews (registration_id, schedule, installment, confirmed_at)
    values (p_registration_id, 'agreement', next_installment, now());
  elsif p_action in ('demand', 'schedule') then
    if p_action = 'demand' and account->>'mode' = 'demand' then
      return account;
    end if;
    if p_action = 'schedule' then
      if jsonb_typeof(p_data) is distinct from 'array' then
        raise exception 'Lista de cuotas inválida';
      end if;
      if jsonb_array_length(p_data) = 0 or exists (
        select 1 from jsonb_array_elements(p_data) as p(payment)
        where coalesce(payment->>'amount', '') !~ '^[0-9]{1,6}([.][0-9]{1,2})?$'
           or coalesce(payment->>'due_on', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      ) then
        raise exception 'Cuotas inválidas';
      end if;
    end if;
    insert into bm_pinto.registration_test_agreements (registration_id)
    values (p_registration_id) on conflict do nothing;
    delete from bm_pinto.registration_test_agreement_payments p
    where p.registration_id = p_registration_id and not exists (
      select 1 from bm_pinto.registration_test_payment_reviews r
      where r.registration_id = p_registration_id and r.schedule = 'agreement' and r.installment = p.installment
    );
    update bm_pinto.registration_test_agreements
    set on_demand = p_action = 'demand',
        demand_balance = case when p_action = 'demand' then
          coalesce(case when (account->>'agreement_pending')::boolean then
            (select (summary->>'total')::numeric from bm_pinto.registration_tests where id = p_registration_id)
          else (account->>'pending')::numeric end, 0)
          + coalesce((select sum(amount) from bm_pinto.registration_test_agreement_payments
            where registration_id = p_registration_id and due_on is null), 0)
        end
    where registration_id = p_registration_id;
    if p_action = 'schedule' then
      select coalesce(max(installment), 0) into next_installment
      from bm_pinto.registration_test_agreement_payments where registration_id = p_registration_id;
      insert into bm_pinto.registration_test_agreement_payments (registration_id, installment, amount, due_on)
      select p_registration_id, next_installment + row_number() over (order by (payment->>'due_on')::date, position),
        (payment->>'amount')::numeric, (payment->>'due_on')::date
      from jsonb_array_elements(p_data) with ordinality as p(payment, position);
    end if;
  else
    raise exception 'Operación inválida';
  end if;
  return public.bm_pinto_registration_test_payments(p_registration_id);
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_find_membership_requests(p_identifier text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare normalized text;
begin
  perform bm_pinto.require_admin();
  if p_identifier is null or length(p_identifier) > 40 then raise exception 'Introduce un DNI/NIE completo'; end if;
  normalized := bm_pinto.normalize_member_id(p_identifier);
  if normalized !~ '^([0-9]{8}|[XYZ][0-9]{7})[A-Z]$' then raise exception 'Introduce un DNI/NIE completo'; end if;
  return (select coalesce(jsonb_agg(r.id), '[]'::jsonb) from bm_pinto.membership_test_requests r
    where r.season = '2026/2027' and r.identifier_hash = encode(sha256(convert_to(normalized, 'UTF8')), 'hex'));
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_finish_registration_reminder(p_id uuid, p_attempt uuid, p_state text, p_error text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception 'Acceso reservado al servicio de correo' using errcode='42501'; end if;
 if p_state not in('sent','failed','uncertain','cancelled') then raise exception 'Estado no admitido'; end if;
 update bm_pinto.registration_reminder_batches set status=p_state,
   sent_at=case when p_state='sent' then now() else sent_at end,last_error=left(p_error,300)
   where id=p_id and attempt_id=p_attempt and status in('sending','uncertain');
 return found;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_guest_test_member(link_code text, identifier text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare link bm_pinto.guest_test_links; normalized text; valid boolean;
begin
  if coalesce(link_code,'') !~ '^[a-f0-9]{64}$' then raise exception 'Enlace de prueba inválido'; end if;
  update bm_pinto.guest_test_links set lookups=lookups+1
  where token_hash=sha256(convert_to(link_code,'UTF8')) and expires_at>now()
    and result is null and lookups<8
  returning * into link;
  if not found then raise exception 'Enlace caducado, usado o sin comprobaciones disponibles'; end if;
  normalized := bm_pinto.normalize_member_id(left(coalesce(identifier,''),40));
  valid := length(coalesce(identifier,''))<=40 and bm_pinto.member_matches(normalized);
  update bm_pinto.guest_test_links
  set verified_hash=case when valid then sha256(convert_to(normalized,'UTF8')) end
  where id=link.id;
  return valid;
end;$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_latest_registration_reminders()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare last_date date; result jsonb; last_run timestamptz;
begin
 if public.bm_pinto_is_admin() is not true then raise exception 'Acceso reservado al club' using errcode='42501'; end if;
 select max(d.reference_date),max(d.invoked_at) into last_date,last_run from bm_pinto.registration_reminder_dispatch_runs d;
 select greatest(last_date,max(b.reference_date)) into last_date from bm_pinto.registration_reminder_batches b;
 if last_date is null then return null; end if;
 select jsonb_build_object('date',last_date,'last_execution',last_run,
   'sent',count(*) filter(where status='sent'),'queued',count(*) filter(where status='queued'),
   'sending',count(*) filter(where status='sending'),'failed',count(*) filter(where status='failed'),
   'uncertain',count(*) filter(where status='uncertain'),'cancelled',count(*) filter(where status='cancelled'))
   into result from bm_pinto.registration_reminder_batches where reference_date=last_date;
 return result;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_latest_registration_test_reminder()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.bm_pinto_is_admin() then
    raise exception 'Acceso reservado al club' using errcode = '42501';
  end if;
  return (
    select jsonb_build_object(
      'date', run.reference_date,
      'status', case
        when response.status_code between 200 and 299 then 'accepted'
        when response.status_code is not null or response.timed_out or response.error_msg is not null then 'failed'
        else 'unavailable'
      end
    )
    from bm_pinto.registration_test_reminder_runs run
    left join net._http_response response on response.id = run.request_id
    order by run.reference_date desc limit 1
  );
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_list_registration_tests()
 RETURNS SETOF bm_pinto.registration_tests
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.bm_pinto_is_admin() then
    raise exception 'Acceso reservado al club' using errcode = '42501';
  end if;
  return query select * from bm_pinto.registration_tests order by received_at desc;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_manage_membership_requests(p_id uuid DEFAULT NULL::uuid, p_archived boolean DEFAULT NULL::boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform bm_pinto.require_admin();
  if p_archived is not null then
    if p_id is null then raise exception 'Falta la solicitud'; end if;
    perform pg_advisory_xact_lock(35272029);
    perform 1 from bm_pinto.membership_test_requests
      where id=p_id and season='2026/2027' and rejected_at is not null and approved_at is null
      for update;
    if not found then raise exception 'Solo se pueden archivar solicitudes rechazadas o canceladas'; end if;
    if p_archived then
      insert into bm_pinto.membership_request_archives(request_id,archived_by)
      values(p_id,auth.uid()) on conflict(request_id) do nothing;
    else
      delete from bm_pinto.membership_request_archives where request_id=p_id;
    end if;
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'id',r.id,'received_at',r.received_at,'archived_at',a.archived_at)
      order by r.received_at desc),'[]'::jsonb)
    from bm_pinto.membership_test_requests r
    left join bm_pinto.membership_request_archives a on a.request_id=r.id
    where r.season='2026/2027');
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_member_card_for_download(p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=bm_pinto.verified_family_user();r bm_pinto.membership_test_requests;begin
 select * into strict r from bm_pinto.membership_test_requests where id=p_id;
 if not public.bm_pinto_is_admin() and lower(btrim(r.profile->>'email')) is distinct from (select lower(btrim(email)) from auth.users where id=actor) then raise exception 'Acceso reservado' using errcode='42501';end if;
 if r.approved_at is null or r.rejected_at is not null or r.awaiting_receipt or r.is_campaign is distinct from true then raise exception 'Carné no disponible' using errcode='42501';end if;
 return jsonb_build_object('name',r.profile->>'fullName','season',r.season,'valid_until',make_date(right(r.season,4)::integer,8,31));
end;$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_membership_card_routes()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if public.bm_pinto_is_admin() is not true then raise exception 'Acceso reservado al club' using errcode='42501'; end if;
 return coalesce((select jsonb_object_agg(r.id::text,jsonb_build_object('campaign',r.is_campaign,'state',d.state)) from bm_pinto.membership_test_requests r left join bm_pinto.membership_card_deliveries d on d.request_id=r.id where r.season='2026/2027'),'{}'::jsonb);
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_membership_test_card(p_id uuid, p_attempt uuid, p_state text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  result text;
begin
  if not public.bm_pinto_is_admin() then
    raise exception 'Acceso reservado al club' using errcode = '42501';
  end if;
  if p_attempt is null or p_state is null or p_state not in ('sending','sent','failed','uncertain') then
    raise exception 'Estado inválido';
  end if;
  if p_state = 'sending' then
    update bm_pinto.membership_test_requests
      set card_attempt = p_attempt, card_state = 'sending'
      where id = p_id and season = '2026/2027' and approved_at is not null
        and (card_state is null or card_state = 'failed')
      returning card_state into result;
    if found then return 'claimed'; end if;
  else
    update bm_pinto.membership_test_requests
      set card_state = p_state, card_sent_at = case when p_state = 'sent' then now() end
      where id = p_id and card_attempt = p_attempt and card_state = 'sending'
      returning card_state into result;
    if found then return result; end if;
  end if;
  select card_state into result from bm_pinto.membership_test_requests
    where id = p_id and season = '2026/2027';
  return coalesce(result, 'unavailable');
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_membership_test_card_name(p_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.bm_pinto_is_admin() then
    raise exception 'Acceso reservado al club' using errcode = '42501';
  end if;
  return (
    select case when r.kind = 'renew' then d.full_name else r.profile->>'fullName' end
    from bm_pinto.membership_test_requests r
    left join bm_pinto.membership_renewal_directory d
      on d.season = '2025/2026' and d.identifier_hash = r.identifier_hash
    where r.id = p_id and r.season = '2026/2027' and r.approved_at is not null and r.rejected_at is null
  );
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_membership_test_card_recipient(p_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.bm_pinto_is_admin() then
    raise exception 'Acceso reservado al club' using errcode = '42501';
  end if;
  return (
    select candidate.email
    from bm_pinto.membership_test_requests r
    left join lateral (
        select p->>'fullName' as full_name,p->>'email' as email
        from (select bm_pinto.renewal_member_profile(r.identifier_hash) as p) resolved
      ) directory on true
    cross join lateral (
      select btrim(case when r.kind = 'renew' then directory.email else r.profile->>'email' end) as email
    ) candidate
    where r.id = p_id and r.season = '2026/2027' and r.approved_at is not null
      and r.rejected_at is null and not r.awaiting_receipt
      and char_length(candidate.email) <= 254
      and candidate.email ~ '^[^[:space:],;@<>"]+@[^[:space:],;@<>"]+[.][^[:space:],;@<>"]+$'
  );
end;
$function$
;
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
        from (select bm_pinto.renewal_member_profile(r.identifier_hash) as p) resolved
      ) directory on true
    left join bm_pinto.membership_card_deliveries delivery on delivery.request_id=r.id
    left join lateral (
      select sum(amount) filter(where target='membership') as membership_discount,
        sum(amount) filter(where target='installment') as installment_discount
      from bm_pinto.membership_test_child_discounts where request_id=r.id
    ) discounts on true
    where r.season='2026/2027'
      and account_email=lower(btrim(case when r.kind='renew' then directory.email else r.profile->>'email' end))
  ),'[]'::jsonb);
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_my_registration_dorsals()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if auth.uid() is null then raise exception 'Inicia sesion' using errcode='42501'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('registration_id',d.registration_id,'player_index',d.player_index,'number',d.number))
 from bm_pinto.registration_dorsals d where public.bm_pinto_is_admin() or exists(select 1 from bm_pinto.registration_test_owners o
 where o.registration_id=d.registration_id and o.user_id=auth.uid())),'[]'::jsonb);
end;$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_my_registration_test_membership_discount()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case when exists (
    select 1 from bm_pinto.registration_test_membership_redemptions
    where user_id = (select auth.uid()) and season = 2026
  ) then jsonb_build_object('discount', 0, 'redeemed', true)
  else bm_pinto.registration_test_membership_estimate((select auth.uid())) end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_my_registration_test_receipt_rejections()
 RETURNS TABLE(registration_id uuid, schedule text, installment integer, reason text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select r.registration_id, r.schedule, r.installment, r.reason
  from bm_pinto.registration_test_receipt_rejections r
  join bm_pinto.registration_test_owners o on o.registration_id = r.registration_id
  where o.user_id = (select auth.uid());
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_my_registration_tests()
 RETURNS TABLE(id uuid, received_at timestamp with time zone, categories jsonb, payments jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select r.id, r.received_at,
    jsonb_path_query_array(r.summary, '$.players[*].category'),
    public.bm_pinto_registration_test_payments(r.id) || jsonb_build_object(
      'player_names', jsonb_path_query_array(r.summary, '$.players[*].name')
    )
  from bm_pinto.registration_test_owners o
  join bm_pinto.registration_tests r on r.id = o.registration_id
  where o.user_id = (select auth.uid())
  order by r.received_at desc;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_player_renewal_context(p_player_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare dossier jsonb;year_value integer;source_year integer;target_year integer;exists_current boolean;begin
 dossier:=public.bm_pinto_player_dossier(p_player_id);
 if not exists(select 1 from bm_pinto.family_players p where p.id=p_player_id and (p.personal_account=auth.uid() or ((dossier->>'is_minor')::boolean and exists(select 1 from bm_pinto.family_accounts a where a.family_id=p.family_id and a.user_id=auth.uid())))) then raise exception 'La renovación debe tramitarla una cuenta autorizada de la familia o del propio jugador' using errcode='42501';end if;
 select start_year into strict year_value from bm_pinto.campaign_release_state where singleton;
 select max(left(h.season,4)::integer) into source_year from bm_pinto.family_history_players l join bm_pinto.registration_history h on h.source_row=l.source_row where l.player_id=p_player_id;
 target_year:=greatest(coalesce(source_year+1,year_value),year_value);
 select exists(select 1 from bm_pinto.family_registration_players l join bm_pinto.registration_test_details d on d.registration_id=l.registration_id where l.player_id=p_player_id and left(d.details->'privacy'->>'version',4)=target_year::text) into exists_current;
 return jsonb_build_object('dossier',dossier,'year',target_year,'season',target_year::text||'/'||(target_year+1)::text,'open',target_year=year_value,'already_registered',exists_current);
end;$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_prepare_membership_quote(p_id uuid, p_identifier text, p_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if bm_pinto.member_matches(p_identifier) and not exists(select 1 from bm_pinto.membership_test_requests where id=p_id and season='2026/2027') then
  raise exception 'Ya consta como socio en 2026/2027. No necesitas presentar otra alta de esta temporada';
 end if;
 return bm_pinto.prepare_membership_quote_2026_impl(p_id,p_identifier,p_email);
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_preview_membership_test_quote(p_identifier text, p_email text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select public.bm_pinto_preview_membership_test_quote()
  from auth.users u
  join bm_pinto.customer_identifiers i on i.user_id = u.id
  where u.id = (select auth.uid())
    and u.email_confirmed_at is not null
    and lower(u.email) = lower(btrim(p_email))
    and i.identifier_hash = encode(sha256(convert_to(bm_pinto.normalize_member_id(p_identifier), 'UTF8')), 'hex');
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_preview_membership_test_quote()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with account as (
    select id from auth.users where id = (select auth.uid()) and email_confirmed_at is not null
  ), candidates as (
    select lower(regexp_replace(btrim(p.player->>'name'), '[[:space:]]+', ' ', 'g')) as name,
      d.details->'players'->((p.position - 1)::integer)->>'birth' as birth,
      p.player->>'team' = 'national' or p.player->>'category' = 'Sénior' or coalesce((p.player->>'member')::boolean, (r.summary->>'member')::boolean, false) as excluded,
      (r.summary->>'payment' = 'single' and (r.summary->>'total')::numeric > 0 and exists (
        select 1 from bm_pinto.registration_test_payment_reviews review
        where review.registration_id = r.id and review.schedule = 'standard'
          and review.installment = 1 and review.confirmed_at is not null
      )) or (r.summary->>'payment' = 'split'
        and (payments.plan->>'confirmed')::numeric > 0
        and (payments.plan->>'pending')::numeric = 0
        and (payments.plan->>'in_review')::numeric = 0
        and not (payments.plan->>'agreement_pending')::boolean) as already_paid,
      case when r.summary->>'payment' = 'split' and latest.installment->>'status' = 'pending'
        then r.id end as pending_registration,
      (latest.installment->>'amount')::numeric as installment_amount
    from account a
    join bm_pinto.registration_test_owners o on o.user_id = a.id
    join bm_pinto.registration_tests r on r.id = o.registration_id
    join bm_pinto.registration_test_details d on d.registration_id = r.id
    cross join lateral jsonb_array_elements(r.summary->'players') with ordinality as p(player, position)
    cross join lateral (select public.bm_pinto_registration_test_payments(r.id) as plan offset 0) payments
    left join lateral (
      select installment from jsonb_array_elements(payments.plan->'installments') p2(installment)
      where (installment->>'amount')::numeric > 0 and installment->>'due_on' is not null
      order by installment->>'due_on' desc, (installment->>'installment')::integer desc
      limit 1
    ) latest on true
  ), eligible as (
    select name, birth, bool_or(already_paid) as paid
    from candidates
    where name is not null and case when pg_input_is_valid(birth, 'date') then
      birth::date > ((now() at time zone 'Europe/Madrid')::date - interval '18 years')::date else false end
    and not exists (
      select 1 from bm_pinto.membership_test_child_discounts used
      where used.season = '2026/2027' and used.child_key =
        encode(sha256(convert_to(name || '|' || birth,'UTF8')),'hex')
    )
    group by name, birth having not bool_or(excluded)
  ), destinations as (
    select distinct on (c.name, c.birth) pending_registration, installment_amount
    from candidates c join eligible e using (name, birth)
    where pending_registration is not null and not e.paid
    order by c.name, c.birth, pending_registration
  ), adjustments as (
    select least(count(*) * 10, max(installment_amount)) as amount
    from destinations group by pending_registration
  )
  select jsonb_build_object('base_fee',35,
    'membership_discount', coalesce((public.bm_pinto_my_registration_test_membership_discount()->>'discount')::integer,0),
    'pending_installment_discount', coalesce((select sum(amount) from adjustments),0))
  from account;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_preview_registration_reminders(p_today date DEFAULT ((now() AT TIME ZONE 'Europe/Madrid'::text))::date)
 RETURNS TABLE(reference text, recipient text, installment integer, payment_label text, due_on date, amount numeric, player_names jsonb)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if coalesce(auth.role(),'')<>'service_role' and public.bm_pinto_is_admin() is not true then
   raise exception 'Acceso reservado al club' using errcode='42501';
 end if;
 return query select 'INS-'||c.registration_id,c.recipient,c.installment,c.payment_label,c.due_on,c.amount,c.player_names
   from bm_pinto.registration_reminder_candidates(p_today) c order by c.recipient,c.registration_id,c.installment;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_preview_registration_test_reminders(p_today date DEFAULT ((now() AT TIME ZONE 'Europe/Madrid'::text))::date)
 RETURNS TABLE(reference text, recipient text, installment integer, due_on date, amount numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if session_user <> 'postgres' and not public.bm_pinto_is_admin() then
    raise exception 'Acceso reservado al club' using errcode = '42501';
  end if;

  return query
    select 'INS-PRUEBA-' || o.registration_id::text, u.email::text,
      (payment->>'installment')::integer, (payment->>'due_on')::date,
      (payment->>'amount')::numeric
    from bm_pinto.registration_test_owners o
    join auth.users u on u.id = o.user_id
    cross join lateral jsonb_array_elements(
      public.bm_pinto_registration_test_payments(o.registration_id)->'installments'
    ) as p(payment)
    where u.email is not null and u.email_confirmed_at is not null
      and payment->>'status' = 'pending'
      and (payment->>'due_on')::date = p_today + 7
      and (payment->>'schedule' = 'agreement' or (payment->>'installment')::integer > 1)
    order by u.email, o.registration_id, (payment->>'installment')::integer;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_read_registration_test_details(p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.bm_pinto_is_admin() then
    raise exception 'Acceso reservado al club' using errcode = '42501';
  end if;
  return (
    select jsonb_build_object('recorded_at', d.recorded_at, 'authorization_version', d.authorization_version,
      'contact', d.details->'contact', 'players', (
        select jsonb_agg(player - 'health' order by position)
        from jsonb_array_elements(d.details->'players') with ordinality as p(player, position)
      ))
    from bm_pinto.registration_test_details d where d.registration_id = p_id
  );
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_registration_dorsals(p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if not public.bm_pinto_is_admin() and not exists(select 1 from bm_pinto.registration_test_owners o where o.registration_id=p_id and o.user_id=auth.uid()) then
  raise exception 'Acceso reservado' using errcode='42501'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('player_index',player_index,'number',number) order by player_index) from bm_pinto.registration_dorsals where registration_id=p_id),'[]'::jsonb);
end;$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_registration_member_budget()
 RETURNS integer
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if auth.uid() is null or not exists(select 1 from auth.users where id=auth.uid() and email_confirmed_at is not null) then
  raise exception 'Inicia sesión con una cuenta verificada' using errcode='42501';
 end if;
 return bm_pinto.registration_member_budget(auth.uid());
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_registration_reminder_payload(p_id uuid, p_attempt uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare batch bm_pinto.registration_reminder_batches%rowtype; payments jsonb; email text;
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception 'Acceso reservado al servicio de correo' using errcode='42501'; end if;
 select * into batch from bm_pinto.registration_reminder_batches where id=p_id and attempt_id=p_attempt and status='sending' for update;
 if not found then return null; end if;
 if batch.reference_date<>(now() at time zone 'Europe/Madrid')::date then
   update bm_pinto.registration_reminder_batches set status='cancelled' where id=p_id;
   return null;
 end if;
 -- Revisión inmediatamente anterior al envío: no insistir si ya está pagado/en revisión.
 select min(c.recipient),jsonb_agg(to_jsonb(c)-'user_id'-'recipient' order by c.registration_id,c.installment)
   into email,payments from bm_pinto.registration_reminder_candidates(batch.reference_date) c where c.user_id=batch.user_id;
 if payments is null then
   update bm_pinto.registration_reminder_batches set status='cancelled',items='[]'::jsonb where id=p_id;
   return null;
 end if;
 update bm_pinto.registration_reminder_batches set recipient=email,items=payments where id=p_id;
 return jsonb_build_object('recipient',email,'items',payments);
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_registration_test_membership_redemption(p_email text, p_expected_amount integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  account_id uuid;
  estimate jsonb;
  applied integer;
begin
  if not public.bm_pinto_is_admin() then
    raise exception 'Acceso reservado al club' using errcode = '42501';
  end if;
  if p_expected_amount is not null then
    raise exception 'El descuento se aplicará en el alta de socio';
  end if;
  begin
    select id into strict account_id from auth.users
    where lower(email) = lower(btrim(p_email)) and email_confirmed_at is not null;
  exception when no_data_found or too_many_rows then
    return jsonb_build_object('status', 'no_account');
  end;
  select amount into applied from bm_pinto.registration_test_membership_redemptions
    where user_id = account_id and season = 2026;
  if found then
    return jsonb_build_object('status', 'redeemed', 'amount', applied);
  end if;
  estimate := bm_pinto.registration_test_membership_estimate(account_id);
  applied := (estimate->>'discount')::integer;
  return estimate || jsonb_build_object('status', 'estimate');
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_registration_test_payment_states()
 RETURNS TABLE(id uuid, payment_flags jsonb)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.bm_pinto_is_admin() then
    raise exception 'Acceso reservado al club' using errcode = '42501';
  end if;
  return query
    select r.id, jsonb_build_object(
      'account_linked', o.user_id is not null, 'account_email', u.email,
      'mode', account->'mode', 'installments', account->'installments', 'pending', account->'pending', 'in_review', account->'in_review',
      'confirmed', account->'confirmed', 'agreement_pending', account->'agreement_pending'
    )
    from bm_pinto.registration_tests r
    left join bm_pinto.registration_test_owners o on o.registration_id = r.id
    left join auth.users u on u.id = o.user_id
    cross join lateral (select public.bm_pinto_registration_test_payments(r.id) as account offset 0) p;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_registration_test_payments(p_registration_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if session_user<>'postgres' and not public.bm_pinto_is_admin() and not exists(select 1 from bm_pinto.registration_test_owners where registration_id=p_registration_id and user_id=(select auth.uid())) then raise exception 'Acceso reservado al club' using errcode='42501'; end if;
 return bm_pinto.registration_membership_payment_plan(p_registration_id);
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_reject_membership_test(p_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.bm_pinto_is_admin() then
    raise exception 'Acceso reservado al club' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(35272029);
  update bm_pinto.membership_test_requests set rejected_at = now()
  where id = p_id and season = '2026/2027' and approved_at is null and rejected_at is null;
  if not found then return false; end if;
  delete from bm_pinto.membership_test_child_discounts where request_id = p_id;
  return true;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_reject_registration_test_receipt(p_id uuid, p_schedule text, p_installment integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.bm_pinto_is_admin() then
    raise exception 'Acceso reservado al club' using errcode = '42501';
  end if;

  perform 1 from bm_pinto.registration_tests where id = p_id for update;
  delete from bm_pinto.registration_test_payment_reviews
    where registration_id = p_id and schedule = p_schedule and installment = p_installment
      and receipt_received_at is not null and confirmed_at is null;
  if not found then
    raise exception 'El justificante ya no está en revisión';
  end if;
  delete from bm_pinto.registration_test_receipts
    where registration_id = p_id and schedule = p_schedule and installment = p_installment;
  return true;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_reject_registration_test_receipt(p_id uuid, p_schedule text, p_installment integer, p_reason text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.bm_pinto_is_admin() then
    raise exception 'Acceso reservado al club' using errcode = '42501';
  end if;
  if coalesce(char_length(btrim(p_reason)), 0) not between 1 and 300 then
    raise exception 'Escribe un motivo de hasta 300 caracteres';
  end if;
  perform public.bm_pinto_reject_registration_test_receipt(p_id, p_schedule, p_installment);
  insert into bm_pinto.registration_test_receipt_rejections (registration_id, schedule, installment, reason)
  values (p_id, p_schedule, p_installment, btrim(p_reason))
  on conflict (registration_id, schedule, installment) do update
    set reason = excluded.reason, rejected_at = now();
  return true;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_reserve_membership_test_quote(p_id uuid, p_identifier text, p_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  customer uuid := (select auth.uid());
  identity_hash text := encode(sha256(convert_to(bm_pinto.normalize_member_id(p_identifier), 'UTF8')), 'hex');
  reservation uuid;
  quote jsonb;
begin
  if p_id is null or public.bm_pinto_preview_membership_test_quote(p_identifier, p_email) is null then
    raise exception 'El documento y el correo deben coincidir con la cuenta verificada';
  end if;
  perform pg_advisory_xact_lock(35272029);
  select id into reservation from bm_pinto.membership_test_requests
    where season = '2026/2027' and identifier_hash = identity_hash
      and rejected_at is null and awaiting_receipt and reserved_by = customer;
  if reservation is null then
    insert into bm_pinto.membership_test_requests
      (id, identifier_hash, kind, profile, receipt, mime, awaiting_receipt, reserved_by)
    values (p_id, identity_hash, 'new', jsonb_build_object('email', lower(btrim(p_email))),
      decode('', 'hex'), 'application/octet-stream', true, customer)
    on conflict do nothing
    returning id into reservation;
    if reservation is null then raise exception 'Ya hay una solicitud para este documento'; end if;
    perform bm_pinto.apply_membership_test_child_discounts(reservation);
  end if;
  select jsonb_build_object('id', reservation, 'base_fee', 35,
    'membership_discount', coalesce(sum(amount) filter (where target = 'membership'), 0),
    'pending_installment_discount', coalesce(sum(amount) filter (where target = 'installment'), 0))
  into quote from bm_pinto.membership_test_child_discounts where request_id = reservation;
  return quote;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_review_membership_test(p_id uuid, p_approve boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  result jsonb;
begin
  if not public.bm_pinto_is_admin() then
    raise exception 'Acceso reservado al club' using errcode = '42501';
  end if;
  if p_approve then
    perform pg_advisory_xact_lock(35272029);
    perform 1 from bm_pinto.membership_test_requests where id = p_id and rejected_at is null and not awaiting_receipt for update;
    if not found then raise exception 'La solicitud no se puede validar'; end if;
    if exists (
      select 1 from bm_pinto.membership_test_child_discounts discount
      join bm_pinto.membership_test_requests request on request.id = discount.request_id
      where request.id = p_id and request.reserved_by is not null and request.approved_at is null
        and discount.target = 'installment'
      group by discount.registration_id
      having not exists (
        select 1 from bm_pinto.registration_tests registration
        cross join lateral jsonb_array_elements(
          public.bm_pinto_registration_test_payments(registration.id)->'installments'
        ) payment
        where registration.id = discount.registration_id
          and payment->>'schedule' = 'standard' and payment->>'installment' = '3'
          and payment->>'status' = 'pending' and (payment->>'amount')::numeric >= sum(discount.amount)
      )
    ) then
      raise exception 'La última cuota ha cambiado desde la reserva del descuento';
    end if;
    if exists (select 1 from bm_pinto.membership_test_requests r where r.id = p_id and r.kind = 'renew'
      and not exists (select 1 where bm_pinto.renewal_member_profile(r.identifier_hash) is not null)) then
      raise exception 'El documento no consta en el padrón histórico de socios';
    end if;
    if exists (
      select 1 from bm_pinto.membership_test_requests r where r.id = p_id and r.kind = 'renew'
      and not exists (select 1 where bm_pinto.renewal_member_profile(r.identifier_hash) is not null)
    ) then
      raise exception 'Falta el nombre y el correo del socio en el padrón privado';
    end if;
    if not exists (select 1 from bm_pinto.membership_test_requests where id = p_id and (reserved_by is not null or automatic_discount)) then
      perform bm_pinto.apply_membership_test_child_discounts(p_id);
      delete from bm_pinto.membership_test_child_discounts discount
      using bm_pinto.membership_test_requests request
      where request.id = p_id and request.fixed_general_fee and request.approved_at is null
        and discount.request_id = request.id and discount.target = 'membership';
    end if;
    update bm_pinto.membership_test_requests set approved_at = coalesce(approved_at, now()) where id = p_id;
  end if;
  if p_id is null then
    select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'season', r.season, 'kind', r.kind,
       'profile', case when r.kind = 'renew' then jsonb_build_object('fullName', directory.full_name, 'email', directory.email) else r.profile end, 'approved_at', r.approved_at, 'rejected_at', r.rejected_at, 'card_state', r.card_state, 'awaiting_receipt', r.awaiting_receipt,
      'membership_discount', coalesce((select sum(amount) from bm_pinto.membership_test_child_discounts where request_id = r.id and target = 'membership'),0),
      'installment_discount', coalesce((select sum(amount) from bm_pinto.membership_test_child_discounts where request_id = r.id and target = 'installment'),0),
      'previous_member', exists(select 1 where bm_pinto.renewal_member_profile(r.identifier_hash) is not null)) order by r.received_at desc), '[]'::jsonb)
      into result from bm_pinto.membership_test_requests r
      left join lateral (
        select p->>'fullName' as full_name,p->>'email' as email
        from (select bm_pinto.renewal_member_profile(r.identifier_hash) as p) resolved
      ) directory on true
      where r.season = '2026/2027';
    return result;
  end if;
  select jsonb_build_object('file', encode(receipt, 'base64'), 'mime', mime, 'approved_at', approved_at,
    'membership_discount', coalesce((select sum(amount) from bm_pinto.membership_test_child_discounts where request_id = p_id and target = 'membership'),0),
    'installment_discount', coalesce((select sum(amount) from bm_pinto.membership_test_child_discounts where request_id = p_id and target = 'installment'),0))
    into result from bm_pinto.membership_test_requests where id = p_id and not awaiting_receipt;
  return result;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_submit_membership_request(p_id uuid, p_identifier text, p_kind text, p_profile jsonb, p_receipt text, p_privacy jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare reference text;
begin
 if jsonb_typeof(p_privacy) is distinct from 'object'
   or p_privacy - array['version','acknowledged'] <> '{}'::jsonb
   or coalesce(p_privacy->>'version','') not in ('2026-2027-v2','2026-2027-v3')
   or p_privacy->'acknowledged' is distinct from 'true'::jsonb then
   raise exception 'Lee el aviso de privacidad antes de enviar la solicitud';
 end if;
 reference:=public.bm_pinto_submit_membership_test(p_id,p_identifier,p_kind,p_profile,p_receipt);
 perform bm_pinto.remember_membership_identifier_175(p_identifier,p_id);
 update bm_pinto.membership_test_requests set privacy_version=p_privacy->>'version',privacy_recorded_at=coalesce(privacy_recorded_at,now()) where id=p_id;
 return reference;
end;
$function$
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
begin
  if p_id is null or coalesce(identifier,'') !~ '^([0-9]{8}|[XYZ][0-9]{7})[A-Z]$'
    or p_kind is null or p_kind not in ('new','renew')
    or jsonb_typeof(p_profile) is distinct from 'object'
    or p_profile - array['fullName','town','email','phone','related','category'] <> '{}'::jsonb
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
  if p_kind = 'renew' and p_profile <> '{}'::jsonb then raise exception 'Datos de renovación incorrectos'; end if;
  identity_hash := encode(sha256(convert_to(identifier, 'UTF8')), 'hex');
  if p_receipt is null or length(p_receipt) > 6990508 then raise exception 'Adjunta un justificante de hasta 5 MB'; end if;
  file := decode(p_receipt,'base64');
  format := case when substring(file from 1 for 5) = decode('255044462d','hex') then 'application/pdf'
    when substring(file from 1 for 3) = decode('ffd8ff','hex') then 'image/jpeg'
    when substring(file from 1 for 8) = decode('89504e470d0a1a0a','hex') then 'image/png' end;
  if octet_length(file) > 5242880 or format is null then raise exception 'Formato de justificante no admitido'; end if;

  perform pg_advisory_xact_lock(35272029);
  perform pg_advisory_xact_lock(35272028);
  if exists (select 1 from bm_pinto.membership_test_requests
    where id = p_id and reserved_by is not null and not automatic_discount
      and reserved_by is distinct from (select auth.uid())) then
    raise exception 'Inicia sesión para enviar el justificante de la reserva';
  end if;
  if exists (select 1 from bm_pinto.membership_test_requests
    where id = p_id and rejected_at is null and identifier_hash = identity_hash and kind = p_kind and profile = p_profile and receipt = file) then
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
CREATE OR REPLACE FUNCTION public.bm_pinto_submit_owned_registration_test(submission_id uuid, submission jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  account_id uuid := auth.uid();
  reference text;
begin
  if account_id is null or not exists (select 1 from auth.users where id = account_id and email_confirmed_at is not null) then
    raise exception 'Inicia sesión con una cuenta de correo confirmado' using errcode = '42501';
  end if;
  -- El mismo bloqueo que usa el envío público serializa el alta y los reintentos.
  perform pg_advisory_xact_lock(27082027);
  if exists (select 1 from bm_pinto.registration_tests where id = submission_id)
    and not exists (
      select 1 from bm_pinto.registration_test_owners
      where registration_id = submission_id and user_id = account_id
    ) then
    raise exception 'La referencia ya corresponde a otro envío' using errcode = '23505';
  end if;
  reference := public.bm_pinto_submit_registration_test(submission_id, submission);
  insert into bm_pinto.registration_test_owners (registration_id, user_id)
  values (submission_id, account_id) on conflict (registration_id) do nothing;
  return reference;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_submit_owned_registration_with_receipt(submission_id uuid, submission jsonb, first_receipt text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  reference text;
  first_payment jsonb;
  requires_receipt boolean;
begin
  reference := public.bm_pinto_submit_owned_registration_test(submission_id, submission);
  select value into first_payment
  from jsonb_array_elements(public.bm_pinto_registration_test_payments(submission_id)->'installments')
  where value->>'schedule' = 'standard' and value->>'installment' = '1';

  requires_receipt := coalesce((first_payment->>'amount')::numeric, 0) > 0 and (
    coalesce(submission->>'registration_day' >= '2026-07-01', false) or exists (
    select 1 from jsonb_array_elements(submission->'players') as p(player)
    where player->>'hasKit' = 'false' and player->>'team' <> 'national'
  ));
  if requires_receipt and first_payment->>'status' = 'pending' then
    if nullif(first_receipt, '') is null then
      raise exception 'Adjunta el justificante del primer pago';
    end if;
    perform public.bm_pinto_upload_registration_test_receipt(submission_id, 'standard', 1, first_receipt);
  end if;
  return reference;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_submit_registration_test(submission_id uuid, submission jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  player jsonb;
  registration_day date;
  discount numeric;
  annual numeric;
  fixed numeric;
  pack numeric;
  expected numeric[];
  amount_total numeric := 0;
  tenths integer;
begin
  if submission_id is null or jsonb_typeof(submission) is distinct from 'object'
    or octet_length(submission::text) > 6000
    or submission - array['payment','member','total','players','registration_day'] <> '{}'::jsonb
    or jsonb_typeof(submission->'players') is distinct from 'array' then
    raise exception 'Resumen de prueba incorrecto';
  end if;
  if jsonb_array_length(submission->'players') not between 1 and 12
    or coalesce(submission->>'payment','') not in ('single','split')
    or jsonb_typeof(submission->'member') is distinct from 'boolean'
    or coalesce(submission->>'total','') !~ '^[0-9]{1,4}([.][0-9]{1,2})?$' then
    raise exception 'Resumen de prueba incorrecto';
  end if;
  if submission ? 'registration_day' then
    registration_day := (submission->>'registration_day')::date;
    if registration_day is null or registration_day > date '2027-06-30'
      or (registration_day <> (now() at time zone 'Europe/Madrid')::date and not exists (
        select 1 from bm_pinto.registration_tests where id = submission_id and summary = submission
      ))
      or (registration_day >= date '2026-12-01' and submission->>'payment' <> 'single') then
      raise exception 'Revisa la fecha y la modalidad del pago';
    end if;
  end if;
  for player in select value from jsonb_array_elements(submission->'players') loop
    if jsonb_typeof(player) is distinct from 'object'
      or player - array['equipment','name','category','team','division','hasKit','payments','member'] <> '{}'::jsonb
      or (player ? 'equipment' and (
        player->>'hasKit' <> 'false'
        or jsonb_typeof(player->'equipment') is distinct from 'object'
        or (player->'equipment') - array['role','printName','fitted','shirt','trousers'] <> '{}'::jsonb
        or coalesce(player->'equipment'->>'role', '') not in ('court', 'goalkeeper')
        or jsonb_typeof(player->'equipment'->'fitted') is distinct from 'boolean'
        or jsonb_typeof(player->'equipment'->'printName') is distinct from 'string'
        or char_length(btrim(player->'equipment'->>'printName')) not between 1 and 30
        or case when player->'equipment'->>'fitted' = 'true' then
          player->'equipment'->>'shirt' is distinct from '' or player->'equipment'->>'trousers' is distinct from ''
        else
          coalesce(player->'equipment'->>'shirt', '') not in ('7/8 XS','5/6 XS','3/4 XS','2XS','XS','S','M','L','XL','2XL','3XL','4XL')
          or coalesce(player->'equipment'->>'trousers', '') not in ('6/5 XS','4/3 XS','2XS','XS','S','M','L','XL','2XL','3XL')
        end
      ))
      or (player ? 'name' and (jsonb_typeof(player->'name') is distinct from 'string' or char_length(btrim(player->>'name')) not between 1 and 120))
      or coalesce(player->>'category','') not in ('Prebenjamín','Benjamín','Alevín','Infantil','Cadete','Juvenil','Sénior')
      or coalesce(player->>'team','') not in ('standard','national','territorial')
      or (player ? 'division' and coalesce(player->>'division','') not in ('female','male'))
      or (player ? 'member' and jsonb_typeof(player->'member') is distinct from 'boolean')
      or jsonb_typeof(player->'hasKit') is distinct from 'boolean'
      or coalesce((player->'payments')::text,'') !~ '^\[[0-9]{1,3}([.][0-9]{1,2})?, [0-9]{1,3}([.][0-9]{1,2})?, [0-9]{1,3}([.][0-9]{1,2})?\]$' then
      raise exception 'Jugador de prueba incorrecto';
    end if;
    if registration_day is not null then
      annual := case when player->>'category' in ('Prebenjamín','Benjamín') then 300 else 360 end;
      fixed := case when annual = 300 then 0 when player->>'category' in ('Juvenil','Sénior') then 187.60 else 65.16 end;
      discount := case when jsonb_array_length(submission->'players') > 1 then 10 else 0 end +
        case when coalesce((player->>'member')::boolean, (submission->>'member')::boolean, false) then 10 else 0 end;
      pack := case when (player->>'hasKit')::boolean then 0 else 80 end;
      if player->>'team' = 'national' then
        expected := array[0,0,0]::numeric[];
      elsif registration_day >= date '2026-12-01' then
        tenths := case when extract(month from registration_day) = 12 then 8 else 8 - extract(month from registration_day)::integer end;
        expected := array[greatest(0, round(fixed + (annual - fixed) * tenths / 10, 2) + pack - discount),0,0];
      elsif registration_day >= date '2026-09-15' then
        expected := array[pack + case when annual = 300 then 150 else 200 end, 0,
          case when annual = 300 then 150 else 160 end - discount];
      else
        expected := array[pack, case when annual = 300 then 150 else 200 end,
          case when annual = 300 then 150 else 160 end - discount];
      end if;
      if player->'payments' <> to_jsonb(expected) then
        raise exception 'Revisa los importes de la inscripción';
      end if;
      amount_total := amount_total + expected[1] + expected[2] + expected[3];
    end if;
  end loop;
  if registration_day is not null and amount_total <> (submission->>'total')::numeric then
    raise exception 'Revisa los importes de la inscripción';
  end if;

  perform pg_advisory_xact_lock(27082027);
  if exists (select 1 from bm_pinto.registration_tests where id = submission_id and summary = submission) then
    return 'INS-PRUEBA-' || submission_id::text;
  end if;
  if (select count(*) from bm_pinto.registration_tests where received_at >= now() - interval '1 hour') >= 40 then
    raise exception 'Limite temporal de inscripciones de prueba alcanzado';
  end if;
  insert into bm_pinto.registration_tests (id, summary) values (submission_id, submission);
  return 'INS-PRUEBA-' || submission_id::text;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_submit_registration_test_details(submission_id uuid, submission jsonb, first_receipt text, p_details jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare reference text;fingerprint_value text;previous_value text;extra jsonb:=coalesce(p_details->'family','{}');begin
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
 reference:=bm_pinto.submit_registration_without_family_160(submission_id,submission,first_receipt,p_details-'family');
 perform bm_pinto.attach_registration_family(submission_id,extra);
 insert into bm_pinto.family_submission_fingerprints values(submission_id,fingerprint_value);
 return reference;
end;$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_upload_registration_test_receipt(p_id uuid, p_schedule text, p_installment integer, p_file text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  account jsonb;
  contents bytea;
  mime text;
begin
  perform 1 from bm_pinto.registration_tests where id = p_id for update;
  if not exists (select 1 from bm_pinto.registration_test_owners
    where registration_id = p_id and user_id = (select auth.uid())) then
    raise exception 'Acceso denegado' using errcode = '42501';
  end if;
  account := public.bm_pinto_registration_test_payments(p_id);
  if not exists (select 1 from jsonb_array_elements(account->'installments') i
    where i->>'schedule' = p_schedule and (i->>'installment')::integer = p_installment
      and i->>'status' = 'pending') then
    raise exception 'La cuota ya no está pendiente';
  end if;
  if p_file is null or length(p_file) > 6990508 then
    raise exception 'Archivo demasiado grande';
  end if;
  contents := decode(p_file, 'base64');
  if octet_length(contents) > 5242880 then raise exception 'Archivo demasiado grande'; end if;
  mime := case
    when substring(contents from 1 for 5) = decode('255044462d','hex') then 'application/pdf'
    when substring(contents from 1 for 3) = decode('ffd8ff','hex') then 'image/jpeg'
    when substring(contents from 1 for 8) = decode('89504e470d0a1a0a','hex') then 'image/png'
  end;
  if mime is null then raise exception 'Formato no admitido'; end if;
  insert into bm_pinto.registration_test_receipts values (p_id, p_schedule, p_installment, mime, contents);
  insert into bm_pinto.registration_test_payment_reviews (registration_id, schedule, installment, receipt_received_at)
    values (p_id, p_schedule, p_installment, now());
  return true;
end;
$function$
;