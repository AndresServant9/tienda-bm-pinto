-- Reglas por campaña. Preparado en desarrollo: no habilita campañas futuras.
begin;
create or replace function bm_pinto.valid_campaign_privacy_192(p_version text,p_year integer) returns boolean language sql immutable set search_path='' as $$select coalesce(p_version in(p_year::text||'-'||(p_year+1)::text||'-v2',p_year::text||'-'||(p_year+1)::text||'-v3'),false)$$;
create or replace function bm_pinto.campaign_date_192(p_year integer,p_key text,p_index integer) returns date language plpgsql stable set search_path='' as $$declare v text;begin
 select case when p_index is null then rules->>p_key else rules->p_key->>p_index end into strict v from bm_pinto.campaign_rules_190 where start_year=p_year;
 if v is null then raise exception 'Calendario no configurado';end if;return (p_year::text||'-'||v)::date;
end;$$;
create or replace function bm_pinto.member_matches_for_192(p_identifier text,p_year integer) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from bm_pinto.memberships m where m.season=bm_pinto.campaign_label_191(p_year) and m.identifier_hash=encode(sha256(convert_to(bm_pinto.normalize_member_id(p_identifier),'UTF8')),'hex'))
 or exists(select 1 from bm_pinto.membership_test_requests r where r.season=bm_pinto.campaign_label_191(p_year) and r.approved_at is not null and r.rejected_at is null and not r.awaiting_receipt and r.identifier_hash=encode(sha256(convert_to(bm_pinto.normalize_member_id(p_identifier),'UTF8')),'hex'))
 or exists(select 1 from bm_pinto.lifetime_memberships l where l.identifier_hash=encode(sha256(convert_to(bm_pinto.normalize_member_id(p_identifier),'UTF8')),'hex'));
$$;
create or replace function bm_pinto.expected_payments_192(p_player jsonb,p_players integer,p_member boolean,p_day date) returns numeric[] language plpgsql stable set search_path='' as $$
declare y integer:=bm_pinto.campaign_year_191('registration',false);rules jsonb:=bm_pinto.campaign_rules_191('registration');category jsonb;payments numeric[];discount numeric;fixed numeric;annual numeric;share numeric;begin
 select c into strict category from jsonb_array_elements(rules->'categories')c where c->>'name'=p_player->>'category';
 select array_agg(value::numeric order by pos) into payments from jsonb_array_elements_text(category->'installments') with ordinality x(value,pos);
 if p_player->>'team'='national' then return array[0,0,0]::numeric[];end if;
 if (p_player->>'hasKit')::boolean then payments[1]:=0;end if;
 discount:=case when p_players>1 then (rules->>'siblingDiscount')::numeric else 0 end+case when p_member then (rules->>'memberDiscount')::numeric else 0 end;
 if p_day>=bm_pinto.campaign_date_192(y,'prorationStart',null) then
  annual:=payments[2]+payments[3];fixed:=case when not (category->>'federated')::boolean then 0 when category->>'name' in('Juvenil','Sénior') then (rules->>'federationSeniorCents')::numeric/100 else (rules->>'federationChildCents')::numeric/100 end;
  share:=(rules->'prorationShares'->>extract(month from p_day)::integer::text)::numeric;
  if share is null then raise exception 'Prorrateo no configurado';end if;
  payments:=array[greatest(0,round(fixed+(annual-fixed)*share/(rules->>'prorationDivisor')::numeric,2)+payments[1]-discount),0,0];
 elsif p_day>=bm_pinto.campaign_date_192(y,'paymentDates',1) then payments:=array[payments[1]+payments[2],0,payments[3]-discount];
 else payments[3]:=payments[3]-discount;end if;
 return payments;
end;$$;
create or replace function bm_pinto.assert_registration_campaign_192(p_summary jsonb,p_details jsonb) returns void language plpgsql stable set search_path='' as $$
declare y integer:=bm_pinto.campaign_year_191('registration',true);rules jsonb:=bm_pinto.campaign_rules_191('registration');i integer;birth_value date;category text;begin
 if not bm_pinto.valid_campaign_privacy_192(p_details->'privacy'->>'version',y) then raise exception 'La inscripción corresponde a otra campaña' using errcode='23514';end if;
 if jsonb_typeof(p_details->'players') is distinct from 'array' or jsonb_typeof(p_summary->'players') is distinct from 'array' then raise exception 'Ficha incorrecta';end if;
 for i in 0..jsonb_array_length(p_details->'players')-1 loop
  if not pg_input_is_valid(coalesce(p_details->'players'->i->>'birth',''),'date') then raise exception 'Fecha de nacimiento incorrecta';end if;
  birth_value:=(p_details->'players'->i->>'birth')::date;
  if birth_value<date '1900-01-01' or birth_value>bm_pinto.campaign_today_191() then raise exception 'Fecha de nacimiento incorrecta';end if;
  select c->>'name' into category from jsonb_array_elements(rules->'categories') with ordinality x(c,pos) where c->>'birthOffset' is null or extract(year from birth_value)>=y-(c->>'birthOffset')::integer order by pos limit 1;
  if category is distinct from p_summary->'players'->i->>'category' then raise exception 'La categoría no corresponde al año de nacimiento' using errcode='23514';end if;
 end loop;
end;$$;
create or replace function bm_pinto.renewal_profile_for_192(p_hash text,p_year integer) returns jsonb language sql stable set search_path='' as $$
 select profile from(
  select d.profile||jsonb_build_object('fullName',d.full_name,'email',d.email,'sourceSeason',d.season) as profile,left(d.season,4)::integer y,1 priority from bm_pinto.membership_renewal_directory d where d.identifier_hash=p_hash and d.season in(bm_pinto.campaign_label_191(p_year-1),bm_pinto.campaign_label_191(p_year-2))
  union all
  select r.profile||jsonb_build_object('sourceSeason',r.season),left(r.season,4)::integer,0 from bm_pinto.membership_test_requests r where r.identifier_hash=p_hash and r.season in(bm_pinto.campaign_label_191(p_year-1),bm_pinto.campaign_label_191(p_year-2)) and r.approved_at is not null and r.rejected_at is null and not r.awaiting_receipt and nullif(btrim(r.profile->>'fullName'),'') is not null and nullif(btrim(r.profile->>'email'),'') is not null
 )c order by y desc,priority limit 1;
$$;
create or replace function bm_pinto.request_profile_192(p_id uuid) returns jsonb language sql stable set search_path='' as $$
 select case when nullif(btrim(r.profile->>'fullName'),'') is not null and nullif(btrim(r.profile->>'email'),'') is not null then r.profile else bm_pinto.renewal_profile_for_192(r.identifier_hash,left(r.season,4)::integer) end from bm_pinto.membership_test_requests r where r.id=p_id;
$$;
create or replace function bm_pinto.renewal_member_profile(p_identifier_hash text) returns jsonb language sql stable security definer set search_path='' as $$select bm_pinto.renewal_profile_for_192(p_identifier_hash,bm_pinto.campaign_year_191('membership',false))$$;
alter table bm_pinto.membership_test_requests alter column season set default bm_pinto.membership_season_191();
create table if not exists bm_pinto.dorsal_campaign_preparations_192(start_year integer primary key references bm_pinto.campaign_rules_190(start_year),source_year integer not null,prepared_at timestamptz not null default now(),reserved integer not null);
alter table bm_pinto.dorsal_campaign_preparations_192 enable row level security;
revoke all on bm_pinto.dorsal_campaign_preparations_192 from public,anon,authenticated;
create or replace function bm_pinto.prepare_registration_dorsals_192(p_year integer) returns integer language plpgsql set search_path='' as $$
declare source_year integer;reserved_count integer;begin
 select start_year into strict source_year from bm_pinto.campaign_release_state where singleton;
 if p_year<>source_year+1 or not exists(select 1 from bm_pinto.campaign_windows_191 where start_year=p_year and not registration_enabled) or exists(select 1 from bm_pinto.registration_tests r where bm_pinto.registration_year_190(r.id)=p_year) then raise exception 'La reserva de dorsales debe prepararse antes de abrir o registrar la campaña siguiente';end if;
 perform pg_advisory_xact_lock(140026);
 insert into bm_pinto.dorsal_assignments(season_year,division,number,birth_min,birth_max,player_name,owner_id,state,source_key,preserve_existing)
 select p_year,division,number,birth_min,birth_max,player_name,owner_id,state,'carry:'||p_year||':'||id,true from bm_pinto.dorsal_assignments where season_year=source_year and state<>'released'
 on conflict(source_key) do update set division=excluded.division,number=excluded.number,birth_min=excluded.birth_min,birth_max=excluded.birth_max,player_name=excluded.player_name,owner_id=excluded.owner_id,state=excluded.state,preserve_existing=true;
 update bm_pinto.dorsal_assignments target set state='released' where target.season_year=p_year and target.source_key like 'carry:'||p_year||':%' and not exists(select 1 from bm_pinto.dorsal_assignments source where target.source_key='carry:'||p_year||':'||source.id and source.state<>'released');
 insert into bm_pinto.dorsal_player_links(assignment_id,source_player_key,canonical_name,birth,email_hashes,source_row)
 select target.id,l.source_player_key,l.canonical_name,l.birth,l.email_hashes,l.source_row from bm_pinto.dorsal_assignments source join bm_pinto.dorsal_player_links l on l.assignment_id=source.id join bm_pinto.dorsal_assignments target on target.source_key='carry:'||p_year||':'||source.id where source.season_year=source_year and source.state<>'released'
 on conflict(assignment_id) do update set source_player_key=excluded.source_player_key,canonical_name=excluded.canonical_name,birth=excluded.birth,email_hashes=excluded.email_hashes,source_row=excluded.source_row;
 select count(*) into reserved_count from bm_pinto.dorsal_assignments where season_year=p_year and source_key like 'carry:'||p_year||':%' and state<>'released';
 insert into bm_pinto.dorsal_campaign_preparations_192(start_year,source_year,reserved) values(p_year,source_year,reserved_count) on conflict(start_year) do update set prepared_at=now(),source_year=excluded.source_year,reserved=excluded.reserved;
 return reserved_count;
end;$$;
create or replace function bm_pinto.guard_campaign_open_192() returns trigger language plpgsql set search_path='' as $$declare active_year integer;begin
 if new.registration_enabled and not old.registration_enabled then
  select start_year into strict active_year from bm_pinto.campaign_release_state where singleton;
  if new.start_year>active_year and exists(select 1 from bm_pinto.dorsal_assignments where season_year=active_year and state<>'released') and not exists(select 1 from bm_pinto.dorsal_campaign_preparations_192 where start_year=new.start_year and source_year=active_year) then raise exception 'Prepara primero la reserva de dorsales de la temporada siguiente';end if;
 end if;return new;
end;$$;
drop trigger if exists guard_campaign_open_192 on bm_pinto.campaign_windows_191;
create trigger guard_campaign_open_192 before update on bm_pinto.campaign_windows_191 for each row execute function bm_pinto.guard_campaign_open_192();
revoke all on function bm_pinto.prepare_registration_dorsals_192(integer),bm_pinto.guard_campaign_open_192() from public,anon,authenticated;
revoke all on function bm_pinto.valid_campaign_privacy_192(text,integer),bm_pinto.campaign_date_192(integer,text,integer),bm_pinto.member_matches_for_192(text,integer),bm_pinto.expected_payments_192(jsonb,integer,boolean,date),bm_pinto.assert_registration_campaign_192(jsonb,jsonb),bm_pinto.renewal_profile_for_192(text,integer),bm_pinto.request_profile_192(uuid),bm_pinto.renewal_member_profile(text) from public,anon,authenticated;


create table if not exists bm_pinto.function_upgrades_192(signature text primary key,previous_definition text not null,previous_hash text not null,upgraded_hash text);
alter table bm_pinto.function_upgrades_192 enable row level security;
revoke all on bm_pinto.function_upgrades_192 from public,anon,authenticated;
create or replace function bm_pinto.install_function_192(p_signature text,p_expected text,p_definition text) returns void language plpgsql set search_path='' as $install$
declare current_definition text;applied_hash text;begin
 current_definition:=pg_get_functiondef(to_regprocedure(p_signature));
 if current_definition is null then raise exception 'Falta %',p_signature;end if;
 select upgraded_hash into applied_hash from bm_pinto.function_upgrades_192 where signature=p_signature;
 if applied_hash=md5(replace(current_definition,E'\r\n',E'\n')) then return;end if;
 if md5(replace(current_definition,E'\r\n',E'\n'))<>p_expected then raise exception 'La función % ha cambiado. Revisa antes de publicar',p_signature;end if;
 insert into bm_pinto.function_upgrades_192(signature,previous_definition,previous_hash) values(p_signature,current_definition,md5(replace(current_definition,E'\r\n',E'\n'))) on conflict do nothing;
 execute p_definition;
 update bm_pinto.function_upgrades_192 set upgraded_hash=md5(replace(pg_get_functiondef(to_regprocedure(p_signature)),E'\r\n',E'\n')) where signature=p_signature;
end;$install$;
revoke all on function bm_pinto.install_function_192(text,text,text) from public,anon,authenticated;

select bm_pinto.install_function_192('bm_pinto.member_matches(text)','f1ea1100f3097698fbba01fa38cd829a',$definition$
CREATE OR REPLACE FUNCTION bm_pinto.member_matches(identifier text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select exists(select 1 from bm_pinto.memberships m where m.season=bm_pinto.campaign_label_191((select start_year from bm_pinto.campaign_release_state where singleton))
  and m.identifier_hash=encode(sha256(convert_to(bm_pinto.normalize_member_id(identifier),'UTF8')),'hex'))
 or exists(select 1 from bm_pinto.membership_test_requests r where r.season=bm_pinto.campaign_label_191((select start_year from bm_pinto.campaign_release_state where singleton))
  and r.approved_at is not null and r.rejected_at is null and not r.awaiting_receipt
  and r.identifier_hash=encode(sha256(convert_to(bm_pinto.normalize_member_id(identifier),'UTF8')),'hex'));
$function$
$definition$);

select bm_pinto.install_function_192('bm_pinto.save_test_order(jsonb)','a2e64ce08ee019167f4bfacfe255566c',$definition$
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
  raise exception 'No se ha validado la condición de socio de la temporada del club';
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
 case when member then 'member' else 'regular' end,case when member then bm_pinto.campaign_label_191((select start_year from bm_pinto.campaign_release_state where singleton)) end,0,bm_pinto.checkout_is_test());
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
$definition$);

select bm_pinto.install_function_192('bm_pinto.owned_dorsal(date,text,text)','559ea8d3eefc11e6b0f0b51f106a7b5c',$definition$
CREATE OR REPLACE FUNCTION bm_pinto.owned_dorsal(p_birth date, p_division text, p_name text)
 RETURNS TABLE(id uuid, number integer, preserved boolean)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select a.id,a.number,a.preserve_existing from bm_pinto.dorsal_assignments a
 join auth.users u on u.id=auth.uid() and u.email_confirmed_at is not null
 where a.state='active' and a.division=p_division
 and a.season_year=bm_pinto.campaign_year_191('registration',false)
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
$definition$);

select bm_pinto.install_function_192('public.bm_pinto_dorsal_options(date,text,text)','b4b37f293beb100865a96f45d1fe2300',$definition$
CREATE OR REPLACE FUNCTION public.bm_pinto_dorsal_options(p_birth date, p_division text, p_name text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare year_value integer; birth_year integer; own_id uuid; matches integer; own_number integer; preserved boolean:=false;
begin
 year_value:=bm_pinto.campaign_year_191('registration',false);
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
$definition$);

select bm_pinto.install_function_192('bm_pinto.submit_registration_without_family_160(uuid,jsonb,text,jsonb)','9a60abea034c853a8f36402394c68f2b',$definition$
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
 year_value:=bm_pinto.campaign_year_191('registration',false);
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
$definition$);

select bm_pinto.install_function_192('bm_pinto.guard_player_season_167()','cde988c0596c75df7ce152d482c8f0bf',$definition$
CREATE OR REPLACE FUNCTION bm_pinto.guard_player_season_167()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare version_value text;active_year integer;begin
 select left(details->'privacy'->>'version',4) into version_value from bm_pinto.registration_test_details where registration_id=new.registration_id;
 if version_value~'^[0-9]{4}$' then
 active_year:=bm_pinto.campaign_year_191('registration',false);
 if version_value<>active_year::text then raise exception 'La temporada de esta inscripción no está abierta' using errcode='23514';end if;
 perform pg_advisory_xact_lock(hashtextextended(new.player_id::text||':'||version_value,167));
 if exists(select 1 from bm_pinto.family_registration_players l join bm_pinto.registration_test_details d on d.registration_id=l.registration_id where l.player_id=new.player_id and l.registration_id<>new.registration_id and left(d.details->'privacy'->>'version',4)=version_value) then raise exception 'Este jugador ya tiene una inscripción en esta temporada' using errcode='23505';end if;end if;return new;
end;$function$
$definition$);

select bm_pinto.install_function_192('public.bm_pinto_player_renewal_context(uuid)','94dbd32467d0955f475436c9b4ba603d',$definition$
CREATE OR REPLACE FUNCTION public.bm_pinto_player_renewal_context(p_player_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare dossier jsonb;year_value integer;source_year integer;target_year integer;exists_current boolean;begin
 dossier:=public.bm_pinto_player_dossier(p_player_id);
 if not exists(select 1 from bm_pinto.family_players p where p.id=p_player_id and (p.personal_account=auth.uid() or ((dossier->>'is_minor')::boolean and exists(select 1 from bm_pinto.family_accounts a where a.family_id=p.family_id and a.user_id=auth.uid())))) then raise exception 'La renovación debe tramitarla una cuenta autorizada de la familia o del propio jugador' using errcode='42501';end if;
 year_value:=bm_pinto.campaign_year_191('registration',false);
 select max(left(h.season,4)::integer) into source_year from bm_pinto.family_history_players l join bm_pinto.registration_history h on h.source_row=l.source_row where l.player_id=p_player_id;
 target_year:=greatest(coalesce(source_year+1,year_value),year_value);
 select exists(select 1 from bm_pinto.family_registration_players l join bm_pinto.registration_test_details d on d.registration_id=l.registration_id where l.player_id=p_player_id and left(d.details->'privacy'->>'version',4)=target_year::text) into exists_current;
 return jsonb_build_object('dossier',dossier,'year',target_year,'season',target_year::text||'/'||(target_year+1)::text,'open',target_year=year_value and bm_pinto.campaign_is_open_191('registration'),'already_registered',exists_current);
end;$function$
$definition$);

select bm_pinto.install_function_192('bm_pinto.submit_registration_details_127_impl(uuid,jsonb,text,jsonb)','682af02eff714b7186842ce11b9af1b4',$definition$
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
    or not bm_pinto.valid_campaign_privacy_192(p_details->'privacy'->>'version',bm_pinto.campaign_year_191('registration',false))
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
$definition$);

select bm_pinto.install_function_192('public.bm_pinto_submit_registration_test(uuid,jsonb)','ba34ab107e4095e3492eea911e7ef7f0',$definition$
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
  perform bm_pinto.campaign_year_191('registration',true);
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
  if true then
    registration_day := (submission->>'registration_day')::date;
    if registration_day is null or registration_day > make_date(bm_pinto.campaign_year_191('registration',false)+1,6,30)
      or (registration_day <> bm_pinto.campaign_today_191() and not exists (
        select 1 from bm_pinto.registration_tests where id = submission_id and summary = submission
      ))
      or (registration_day >= bm_pinto.campaign_date_192(bm_pinto.campaign_year_191('registration',false),'prorationStart',null) and submission->>'payment' <> 'single') then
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
      expected := bm_pinto.expected_payments_192(player,jsonb_array_length(submission->'players'),coalesce((player->>'member')::boolean,(submission->>'member')::boolean,false),registration_day);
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
$definition$);

select bm_pinto.install_function_192('public.bm_pinto_submit_owned_registration_with_receipt(uuid,jsonb,text)','3c1ce7d9e3c91918543964747bd32aa8',$definition$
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
    coalesce((submission->>'registration_day')::date >= bm_pinto.registration_due_190(submission_id,1), false) or exists (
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
$definition$);

select bm_pinto.install_function_192('bm_pinto.submit_registration_without_dorsals_140(uuid,jsonb,text,jsonb)','088770f8bebc554343fed4e09c8c69da',$definition$
CREATE OR REPLACE FUNCTION bm_pinto.submit_registration_without_dorsals_140(submission_id uuid, submission jsonb, first_receipt text, p_details jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare player jsonb; detail jsonb; position_value integer:=0; birth date; valid_member boolean; account_id uuid:=auth.uid();
 checks jsonb:='[]'::jsonb; matched_count integer:=0; reference text;
begin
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
      valid_member:=bm_pinto.member_matches_for_192(detail->>'guardianId',bm_pinto.campaign_year_191('registration',false));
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
 insert into bm_pinto.registration_member_checks(registration_id,user_id,season,checks,discount_amount)
 values(submission_id,account_id,bm_pinto.campaign_label_191(bm_pinto.campaign_year_191('registration',false)),checks,matched_count*(bm_pinto.campaign_rules_191('registration')->>'memberDiscount')::numeric) on conflict(registration_id) do nothing;
 return reference;
end;
$function$
$definition$);

select bm_pinto.install_function_192('public.bm_pinto_check_public_member(text)','73a14898f6cf1d3a54ff7954a857986b',$definition$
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
  return bm_pinto.member_matches_for_192(normalized,bm_pinto.campaign_year_191('registration',false));
end;
$function$
$definition$);

select bm_pinto.install_function_192('bm_pinto.prepare_membership_quote_2026_impl(uuid,text,text)','5ce13e302354e9d3f1837387a124218a',$definition$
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
        'membership_discount',coalesce(sum(amount) filter(where target='membership'),0),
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
    'membership_discount',coalesce(sum(amount) filter(where target='membership'),0),
    'pending_installment_discount',coalesce(sum(amount) filter(where target='installment'),0))
  into quote from bm_pinto.membership_test_child_discounts where request_id=p_id;
  return quote;
end;
$function$
$definition$);

select bm_pinto.install_function_192('public.bm_pinto_prepare_membership_quote(uuid,text,text)','ab1982bf23f9ed41f6dde1816dc2f3bd',$definition$
CREATE OR REPLACE FUNCTION public.bm_pinto_prepare_membership_quote(p_id uuid, p_identifier text, p_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 perform bm_pinto.campaign_year_191('membership',true);
 if bm_pinto.member_matches_for_192(p_identifier,bm_pinto.campaign_year_191('membership',false)) and not exists(select 1 from bm_pinto.membership_test_requests where id=p_id and season=bm_pinto.membership_season_191()) then
  raise exception 'Ya consta como socio en %. No necesitas presentar otra alta de esta temporada',bm_pinto.membership_season_191();
 end if;
 return bm_pinto.prepare_membership_quote_2026_impl(p_id,p_identifier,p_email);
end;
$function$
$definition$);

select bm_pinto.install_function_192('bm_pinto.apply_membership_test_child_discounts(uuid)','97c7c0afd3bdac0cfe6e20c73b0ac88e',$definition$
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
    where user_id = member_account and season = left(request.season,4)::integer
  ) then return; end if;

  for registration_id_value in select o.registration_id from bm_pinto.registration_test_owners o
    where o.user_id = member_account and bm_pinto.registration_year_190(o.registration_id)=left(request.season,4)::integer order by o.registration_id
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
      where o.user_id = member_account and bm_pinto.registration_year_190(r.id)=left(request.season,4)::integer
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
$definition$);

select bm_pinto.install_function_192('bm_pinto.registration_test_membership_estimate(uuid)','ff4838fae326903606d18ec0cf07dfba',$definition$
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
  select jsonb_build_object('eligible_players', count(*), 'discount', least(count(*), 2) * 10)
  from eligible;
$function$
$definition$);

select bm_pinto.install_function_192('public.bm_pinto_preview_membership_test_quote()','e23c079fe7e5284ed36986bd410db77c',$definition$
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
    join bm_pinto.registration_tests r on r.id = o.registration_id and bm_pinto.registration_year_190(r.id)=bm_pinto.campaign_year_191('membership',false)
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
      where used.season = bm_pinto.membership_season_191() and used.child_key =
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
  select jsonb_build_object('base_fee',bm_pinto.membership_fee_190(),
    'membership_discount', coalesce((public.bm_pinto_my_registration_test_membership_discount()->>'discount')::integer,0),
    'pending_installment_discount', coalesce((select sum(amount) from adjustments),0))
  from account;
$function$
$definition$);

select bm_pinto.install_function_192('public.bm_pinto_reserve_membership_test_quote(uuid,text,text)','6e62e3b3f35915e1aa075bb90c0dc5c7',$definition$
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
  perform bm_pinto.campaign_year_191('membership',true);
  if p_id is null or public.bm_pinto_preview_membership_test_quote(p_identifier, p_email) is null then
    raise exception 'El documento y el correo deben coincidir con la cuenta verificada';
  end if;
  perform pg_advisory_xact_lock(35272029);
  select id into reservation from bm_pinto.membership_test_requests
    where season = bm_pinto.membership_season_191() and identifier_hash = identity_hash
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
  select jsonb_build_object('id', reservation, 'base_fee', bm_pinto.membership_fee_190(),
    'membership_discount', coalesce(sum(amount) filter (where target = 'membership'), 0),
    'pending_installment_discount', coalesce(sum(amount) filter (where target = 'installment'), 0))
  into quote from bm_pinto.membership_test_child_discounts where request_id = reservation;
  return quote;
end;
$function$
$definition$);

select bm_pinto.install_function_192('public.bm_pinto_my_registration_test_membership_discount()','25548752e498be996d9b0f96f7e46ad1',$definition$
CREATE OR REPLACE FUNCTION public.bm_pinto_my_registration_test_membership_discount()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case when exists (
    select 1 from bm_pinto.registration_test_membership_redemptions
    where user_id = (select auth.uid()) and season = bm_pinto.campaign_year_191('membership',false)
  ) then jsonb_build_object('discount', 0, 'redeemed', true)
  else bm_pinto.registration_test_membership_estimate((select auth.uid())) end;
$function$
$definition$);

select bm_pinto.install_function_192('public.bm_pinto_registration_test_membership_redemption(text,integer)','4703704169f2a9cf27812f836e592e54',$definition$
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
    where user_id = account_id and season = bm_pinto.campaign_year_191('membership',false);
  if found then
    return jsonb_build_object('status', 'redeemed', 'amount', applied);
  end if;
  estimate := bm_pinto.registration_test_membership_estimate(account_id);
  applied := (estimate->>'discount')::integer;
  return estimate || jsonb_build_object('status', 'estimate');
end;
$function$
$definition$);

select bm_pinto.install_function_192('public.bm_pinto_find_membership_requests(text)','78886a321eb235ea32131ac6c8115943',$definition$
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
    where r.season = bm_pinto.membership_season_191() and r.identifier_hash = encode(sha256(convert_to(normalized, 'UTF8')), 'hex'));
end;
$function$
$definition$);

select bm_pinto.install_function_192('public.bm_pinto_manage_membership_requests(uuid,boolean)','4018c5130ca4f68e348d77f26be44996',$definition$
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
      where id=p_id and season=bm_pinto.membership_season_191() and rejected_at is not null and approved_at is null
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
    where r.season=bm_pinto.membership_season_191());
end;
$function$
$definition$);

select bm_pinto.install_function_192('public.bm_pinto_membership_card_routes()','74e1cafcf34acef9e04b57049755bfe0',$definition$
CREATE OR REPLACE FUNCTION public.bm_pinto_membership_card_routes()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if public.bm_pinto_is_admin() is not true then raise exception 'Acceso reservado al club' using errcode='42501'; end if;
 return coalesce((select jsonb_object_agg(r.id::text,jsonb_build_object('campaign',r.is_campaign,'state',d.state)) from bm_pinto.membership_test_requests r left join bm_pinto.membership_card_deliveries d on d.request_id=r.id where r.season=bm_pinto.membership_season_191()),'{}'::jsonb);
end;
$function$
$definition$);

select bm_pinto.install_function_192('public.bm_pinto_reject_membership_test(uuid)','5df679060ebbb89391793df48f5b22c1',$definition$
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
  where id = p_id and season = bm_pinto.membership_season_191() and approved_at is null and rejected_at is null;
  if not found then return false; end if;
  delete from bm_pinto.membership_test_child_discounts where request_id = p_id;
  return true;
end;
$function$
$definition$);

select bm_pinto.install_function_192('public.bm_pinto_submit_membership_request(uuid,text,text,jsonb,text,jsonb)','4657ca3b117bf9e91dc30ca8d282ce93',$definition$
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
   or not bm_pinto.valid_campaign_privacy_192(p_privacy->>'version',bm_pinto.campaign_year_191('membership',false))
   or p_privacy->'acknowledged' is distinct from 'true'::jsonb then
   raise exception 'Lee el aviso de privacidad antes de enviar la solicitud';
 end if;
 reference:=public.bm_pinto_submit_membership_test(p_id,p_identifier,p_kind,p_profile,p_receipt);
 perform bm_pinto.remember_membership_identifier_175(p_identifier,p_id);
 update bm_pinto.membership_test_requests set privacy_version=p_privacy->>'version',privacy_recorded_at=coalesce(privacy_recorded_at,now()) where id=p_id;
 return reference;
end;
$function$
$definition$);

select bm_pinto.install_function_192('public.bm_pinto_submit_membership_test(uuid,text,text,jsonb,text)','c60a15db0f51caeec480e14730c9d656',$definition$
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
$definition$);

select bm_pinto.install_function_192('public.bm_pinto_my_membership_requests()','cd8da82f70a8f65f14bf371252a95ee2',$definition$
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
    where account_email=lower(btrim(case when r.kind='renew' then directory.email else r.profile->>'email' end))
  ),'[]'::jsonb);
end;
$function$
$definition$);

select bm_pinto.install_function_192('public.bm_pinto_review_membership_test(uuid,boolean)','67b46b4ce909d1377518b7e7edc5a7be',$definition$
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
      and not exists (select 1 where bm_pinto.request_profile_192(r.id) is not null)) then
      raise exception 'El documento no consta en el padrón histórico de socios';
    end if;
    if exists (
      select 1 from bm_pinto.membership_test_requests r where r.id = p_id and r.kind = 'renew'
      and not exists (select 1 where bm_pinto.request_profile_192(r.id) is not null)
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
      'previous_member', exists(select 1 where bm_pinto.renewal_profile_for_192(r.identifier_hash,left(r.season,4)::integer) is not null)) order by r.received_at desc), '[]'::jsonb)
      into result from bm_pinto.membership_test_requests r
      left join lateral (
        select p->>'fullName' as full_name,p->>'email' as email
        from (select bm_pinto.request_profile_192(r.id) as p) resolved
      ) directory on true
      where r.season = bm_pinto.membership_season_191();
    return result;
  end if;
  select jsonb_build_object('file', encode(receipt, 'base64'), 'mime', mime, 'approved_at', approved_at,
    'membership_discount', coalesce((select sum(amount) from bm_pinto.membership_test_child_discounts where request_id = p_id and target = 'membership'),0),
    'installment_discount', coalesce((select sum(amount) from bm_pinto.membership_test_child_discounts where request_id = p_id and target = 'installment'),0))
    into result from bm_pinto.membership_test_requests where id = p_id and not awaiting_receipt;
  return result;
end;
$function$
$definition$);

select bm_pinto.install_function_192('bm_pinto.queue_approved_membership_card()','2a89da9c0abab951a20c24c937358a1f',$definition$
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
    from (select bm_pinto.request_profile_192(new.id) as p) resolved;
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
$definition$);

select bm_pinto.install_function_192('public.bm_pinto_deliver_membership_card(uuid,uuid,text)','97ce13222fe7f7cef880f98becb4efdb',$definition$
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
    where request_id = p_id and season = (select season from bm_pinto.membership_test_requests where id=p_id) and (state is null or state = 'failed')
    returning * into delivery;
    if found then
      return jsonb_build_object('state', 'claimed', 'full_name', delivery.full_name, 'recipient', delivery.recipient);
    end if;
  else
    update bm_pinto.membership_card_deliveries
    set state = p_state, sent_at = case when p_state = 'sent' then now() end
    where request_id = p_id and season = (select season from bm_pinto.membership_test_requests where id=p_id) and state = 'sending' and attempt_id = p_attempt
    returning * into delivery;
    if found then return jsonb_build_object('state', delivery.state); end if;
  end if;
  select * into delivery from bm_pinto.membership_card_deliveries
    where request_id = p_id and season = (select season from bm_pinto.membership_test_requests where id=p_id);
  return jsonb_build_object('state', coalesce(delivery.state, 'unavailable'));
end;
$function$
$definition$);

select bm_pinto.install_function_192('public.bm_pinto_membership_test_card(uuid,uuid,text)','3915ed8bb783e39b6086301434eed429',$definition$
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
      where id = p_id and season = (select season from bm_pinto.membership_test_requests where id=p_id) and approved_at is not null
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
    where id = p_id and season = (select season from bm_pinto.membership_test_requests where id=p_id);
  return coalesce(result, 'unavailable');
end;
$function$
$definition$);

select bm_pinto.install_function_192('public.bm_pinto_membership_test_card_recipient(uuid)','86b875b422932307aab3ec6a7c16f342',$definition$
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
        from (select bm_pinto.request_profile_192(r.id) as p) resolved
      ) directory on true
    cross join lateral (
      select btrim(case when r.kind = 'renew' then directory.email else r.profile->>'email' end) as email
    ) candidate
    where r.id = p_id and r.season = (select season from bm_pinto.membership_test_requests where id=p_id) and r.approved_at is not null
      and r.rejected_at is null and not r.awaiting_receipt
      and char_length(candidate.email) <= 254
      and candidate.email ~ '^[^[:space:],;@<>"]+@[^[:space:],;@<>"]+[.][^[:space:],;@<>"]+$'
  );
end;
$function$
$definition$);

select bm_pinto.install_function_192('public.bm_pinto_member_card_for_download(uuid)','779304096a2f3508782157c5c735d50b',$definition$
CREATE OR REPLACE FUNCTION public.bm_pinto_member_card_for_download(p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=bm_pinto.verified_family_user();r bm_pinto.membership_test_requests;begin
 select * into strict r from bm_pinto.membership_test_requests where id=p_id;
 if not public.bm_pinto_is_admin() and lower(btrim(bm_pinto.request_profile_192(r.id)->>'email')) is distinct from (select lower(btrim(email)) from auth.users where id=actor) then raise exception 'Acceso reservado' using errcode='42501';end if;
 if r.approved_at is null or r.rejected_at is not null or r.awaiting_receipt or r.is_campaign is distinct from true then raise exception 'Carné no disponible' using errcode='42501';end if;
 return jsonb_build_object('name',bm_pinto.request_profile_192(r.id)->>'fullName','season',r.season,'valid_until',make_date(right(r.season,4)::integer,8,31));
end;$function$
$definition$);

drop function bm_pinto.install_function_192(text,text,text);

-- Los carnés usan la campaña de la solicitud, incluidas las ya aprobadas.
create or replace function public.bm_pinto_check_membership_renewal_192(p_identifier text) returns jsonb language plpgsql security definer set search_path='' as $$declare profile jsonb;y integer:=bm_pinto.campaign_year_191('membership',true);begin
 if not public.bm_pinto_check_membership_test_renewal(p_identifier) then return jsonb_build_object('eligible',false,'needs_birth',false);end if;
 profile:=bm_pinto.renewal_profile_for_192(encode(sha256(convert_to(bm_pinto.normalize_member_id(p_identifier),'UTF8')),'hex'),y);
 if bm_pinto.member_matches_for_192(p_identifier,y) then raise exception 'Ya consta como socio en %',bm_pinto.campaign_label_191(y);end if;
 return jsonb_build_object('eligible',true,'needs_birth',not pg_input_is_valid(coalesce(profile->>'birth',''),'date'));
end;$$;
revoke all on function public.bm_pinto_check_membership_renewal_192(text) from public,anon,authenticated;
grant execute on function public.bm_pinto_check_membership_renewal_192(text) to anon,authenticated;
create or replace function public.bm_pinto_membership_test_card_name(p_id uuid) returns text language plpgsql stable security definer set search_path='' as $$begin
 if public.bm_pinto_is_admin() is distinct from true then raise exception 'Acceso reservado al club' using errcode='42501';end if;
 return (select bm_pinto.request_profile_192(r.id)->>'fullName' from bm_pinto.membership_test_requests r where id=p_id and approved_at is not null and rejected_at is null and not awaiting_receipt);
end;$$;
-- Perfil de renovación resuelto en la campaña de cada fila, también al consultar años anteriores.
create or replace view bm_pinto.admin_member_rows_189 as
 select r.id,r.received_at,r.kind,r.season,r.identifier_hash,
 case when r.kind='renew' then jsonb_build_object('fullName',previous.profile->>'fullName','email',previous.profile->>'email') else r.profile end as profile,
 r.approved_at,r.rejected_at,r.awaiting_receipt,r.is_campaign,
 case when r.is_campaign then delivery.state else r.card_state end as card_state,a.archived_at,
 coalesce(discounts.membership_discount,0) as membership_discount,coalesce(discounts.installment_discount,0) as installment_discount,
 bm_pinto.renewal_profile_for_192(r.identifier_hash,left(r.season,4)::integer) is not null as previous_member,
 case when a.archived_at is not null then 'archived' when r.rejected_at is not null then 'rejected' when r.approved_at is not null then 'approved' when r.awaiting_receipt then 'awaiting' else 'pending' end as state
 from bm_pinto.membership_test_requests r
 left join lateral(select bm_pinto.request_profile_192(r.id) profile offset 0)previous on true
 left join bm_pinto.membership_card_deliveries delivery on delivery.request_id=r.id
 left join bm_pinto.membership_request_archives a on a.request_id=r.id
 left join lateral(select sum(amount) filter(where target='membership') membership_discount,sum(amount) filter(where target='installment') installment_discount from bm_pinto.membership_test_child_discounts where request_id=r.id)discounts on true
 where r.season=bm_pinto.membership_season_191();
revoke all on bm_pinto.admin_member_rows_189 from public,anon,authenticated;
revoke all on function public.bm_pinto_membership_test_card_name(uuid) from public,anon,authenticated;
grant execute on function public.bm_pinto_membership_test_card_name(uuid) to authenticated;
-- Solo preparación del backend deportivo; las ventanas permanecen como estaban.
update bm_pinto.campaign_windows_191 set registration_ready=true where start_year in(2026,2027);
notify pgrst,'reload schema';
commit;
