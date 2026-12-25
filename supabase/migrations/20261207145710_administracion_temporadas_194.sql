-- Gestión privada de campañas desde el panel. Instalar no abre ninguna campaña.
begin;
create table if not exists bm_pinto.campaign_admin_changes_194(
 request_id uuid primary key, actor uuid not null, created_at timestamptz not null default now(),
 kind text not null, operation text not null, start_year integer not null,
 request_body jsonb not null, before_state jsonb not null, after_state jsonb not null
);
alter table bm_pinto.campaign_admin_changes_194 enable row level security;
revoke all on bm_pinto.campaign_admin_changes_194 from public,anon,authenticated;
alter table bm_pinto.dorsal_campaign_preparations_192 add column if not exists source_fingerprint text;
do $$begin
 if not exists(select 1 from pg_constraint where conrelid='bm_pinto.campaign_windows_191'::regclass and conname='membership_june_194') then
  alter table bm_pinto.campaign_windows_191 add constraint membership_june_194 check(membership_from>=make_date(start_year,6,1));
 end if;
end;$$;

create or replace function bm_pinto.dorsal_source_fingerprint_194() returns text
language sql stable set search_path='' as $$
 select md5(coalesce(jsonb_agg(jsonb_build_array(to_jsonb(a),to_jsonb(l)) order by a.id)::text,'[]'))
 from bm_pinto.dorsal_assignments a left join bm_pinto.dorsal_player_links l on l.assignment_id=a.id
 where a.season_year=(select start_year from bm_pinto.campaign_release_state where singleton) and a.state<>'released';
$$;
create or replace function bm_pinto.panel_year_194(f jsonb,kind text) returns integer
language plpgsql stable set search_path='' as $$declare y integer;begin
 y:=coalesce(nullif(f->>'season','')::integer,bm_pinto.campaign_year_191(kind,false));
 if not exists(select 1 from bm_pinto.campaign_rules_190 where start_year=y) then raise exception 'Temporada no configurada' using errcode='22023';end if;
 return y;
end;$$;

create or replace function bm_pinto.campaign_admin_state_194() returns jsonb
language plpgsql volatile set search_path='' as $$
declare c bm_pinto.campaign_ui_control_190;club integer;today date:=bm_pinto.campaign_today_191();fp text;begin
 select * into strict c from bm_pinto.campaign_ui_control_190 where singleton;
 select start_year into strict club from bm_pinto.campaign_release_state where singleton;
 fp:=bm_pinto.dorsal_source_fingerprint_194();
 return jsonb_build_object('version',194,'today',today,'clubYear',club,'registrationYear',c.registration_year,'membershipYear',c.membership_year,
 'seasons',(select jsonb_agg(jsonb_build_object(
  'year',w.start_year,'season',bm_pinto.campaign_label_191(w.start_year),'rules',r.rules,
  'registration',jsonb_build_object('ready',w.registration_ready,'enabled',w.registration_enabled,'from',w.registration_from,'until',make_date(w.start_year+1,6,30),
   'selected',c.registration_year=w.start_year,'open',c.registration_year=w.start_year and w.registration_ready and w.registration_enabled and (w.registration_from is null or w.registration_from<=today) and today<=make_date(w.start_year+1,6,30),
   'count',(select count(*) from bm_pinto.registration_tests t where bm_pinto.registration_year_190(t.id)=w.start_year)),
  'membership',jsonb_build_object('ready',w.membership_ready,'enabled',w.membership_enabled,'from',w.membership_from,'until',make_date(w.start_year+1,8,31),
   'selected',c.membership_year=w.start_year,'open',c.membership_year=w.start_year and w.membership_ready and w.membership_enabled and w.membership_from<=today and today<=make_date(w.start_year+1,8,31),
   'count',(select count(*) from bm_pinto.membership_test_requests t where t.season=bm_pinto.campaign_label_191(w.start_year)),
   'awaiting',(select count(*) from bm_pinto.membership_test_requests t where t.season=bm_pinto.campaign_label_191(w.start_year) and t.awaiting_receipt and t.rejected_at is null and t.approved_at is null)),
  'template',mt.object_name,'templateExists',exists(select 1 from storage.objects o where o.bucket_id='bm-pinto-plantillas-socios' and o.name=mt.object_name),
  'validUntil',make_date(w.start_year+1,8,31),'dorsals',jsonb_build_object('sourceCount',(select count(*) from bm_pinto.dorsal_assignments a where a.season_year=club and a.state<>'released'),
   'reserved',coalesce(prep.reserved,0),'preparedAt',prep.prepared_at,'fresh',prep.source_year=club and prep.source_fingerprint=fp)
 ) order by w.start_year desc) from bm_pinto.campaign_windows_191 w join bm_pinto.campaign_rules_190 r using(start_year)
 left join bm_pinto.membership_card_templates_193 mt using(start_year) left join bm_pinto.dorsal_campaign_preparations_192 prep using(start_year)),
 'history',(select coalesce(jsonb_agg(to_jsonb(h) order by h.created_at desc),'[]') from(
  select a.created_at,a.kind,a.operation,bm_pinto.campaign_label_191(a.start_year) season,coalesce(u.email,'Administrador') actor
  from bm_pinto.campaign_admin_changes_194 a left join auth.users u on u.id=a.actor order by a.created_at desc limit 10)h));
end;$$;

-- Token de revisión: cambios de configuración invalidan la confirmación; nuevas altas no.
create or replace function bm_pinto.campaign_admin_token_194(p_kind text,p_operation text,p_year integer,p_from date) returns text
language sql volatile set search_path='' as $$
 select md5(jsonb_build_array(p_kind,p_operation,p_year,p_from,bm_pinto.campaign_today_191(),
 (select to_jsonb(c) from bm_pinto.campaign_ui_control_190 c where singleton),
 (select jsonb_agg(to_jsonb(w) order by start_year) from bm_pinto.campaign_windows_191 w),
 (select jsonb_agg(to_jsonb(r) order by start_year) from bm_pinto.campaign_rules_190 r),
 (select jsonb_agg(to_jsonb(p) order by start_year) from bm_pinto.dorsal_campaign_preparations_192 p),
 (select jsonb_agg(jsonb_build_array(t.start_year,t.object_name,exists(select 1 from storage.objects o where o.bucket_id='bm-pinto-plantillas-socios' and o.name=t.object_name)) order by t.start_year) from bm_pinto.membership_card_templates_193 t),
 bm_pinto.dorsal_source_fingerprint_194())::text);
$$;

create or replace function bm_pinto.campaign_admin_preview_194(p_kind text,p_operation text,p_year integer,p_from date) returns jsonb
language plpgsql volatile set search_path='' as $$
declare s jsonb;target jsonb;part jsonb;selected integer;effective date;reason text;warnings jsonb:='[]';begin
 if p_kind is null or p_kind not in('registration','membership') or p_operation is null or p_operation not in('save','prepare','open','close') or p_year is null then raise exception 'Revisa la operación de campaña' using errcode='22023';end if;
 s:=bm_pinto.campaign_admin_state_194();select value into target from jsonb_array_elements(s->'seasons') where (value->>'year')::integer=p_year;
 if target is null then raise exception 'Temporada no configurada' using errcode='22023';end if;
 part:=target->p_kind;selected:=(s->>case when p_kind='registration' then 'registrationYear' else 'membershipYear' end)::integer;
 effective:=coalesce(p_from,nullif(part->>'from','')::date,make_date(p_year,case when p_kind='membership' then 6 else 1 end,1));
 if p_year<selected or p_year>(s->>'clubYear')::integer+1 then reason:='No se puede retroceder ni saltar temporadas desde este panel.';
 elsif effective<make_date(p_year,case when p_kind='membership' then 6 else 1 end,1) or effective>(part->>'until')::date then reason:=case when p_kind='membership' then 'La renovación de la siguiente temporada puede abrirse a partir del 1 de junio de ese año.' else 'La fecha debe estar dentro de la campaña.' end;
 elsif p_operation='close' and (p_year<>selected or not (part->>'enabled')::boolean) then reason:='Solo se puede cerrar la campaña actualmente habilitada.';
 elsif p_operation in('save','prepare') and (part->>'enabled')::boolean then reason:='Cierra la campaña antes de modificar su preparación.';
 elsif p_operation='prepare' and (p_kind<>'registration' or p_year<>(s->>'clubYear')::integer+1 or (part->>'count')::integer>0) then reason:='Los dorsales se preparan antes de recibir inscripciones de la siguiente temporada.';
 elsif p_operation='open' then
  if not (part->>'ready')::boolean then reason:='Falta instalar la preparación de esta campaña en el servidor.';
  elsif (s->>'today')::date<effective then reason:='Todavía no ha llegado la fecha de apertura.';
  elsif (s->>'today')::date>(part->>'until')::date then reason:='El plazo de esta campaña ha finalizado.';
  elsif (part->>'enabled')::boolean and p_year=selected then reason:='Esta campaña ya está habilitada.';
  elsif p_kind='membership' and not (target->>'templateExists')::boolean then reason:='Falta la plantilla oficial del carné en el almacenamiento privado.';
  elsif p_kind='registration' and p_year>(s->>'clubYear')::integer and (target#>>'{dorsals,sourceCount}')::integer>0 and coalesce((target#>>'{dorsals,fresh}')::boolean,false) is not true then reason:='Prepara o actualiza primero la reserva de dorsales.';
  end if;
 end if;
 if p_operation='open' and selected<>p_year then
  warnings:=warnings||jsonb_build_array('Las nuevas solicitudes pasarán a la temporada elegida. Las anteriores conservan sus datos, pagos y justificantes.');
  if p_kind='membership' then warnings:=warnings||jsonb_build_array('Al abrir socios se habilita el circuito anual de carnés, incluidos los vitalicios. El alta ordinaria sigue requiriendo validación.');end if;
 end if;
 return jsonb_build_object('version',194,'kind',p_kind,'operation',p_operation,'year',p_year,'from',effective,'previousYear',selected,
 'allowed',reason is null,'reason',reason,'target',target,'warnings',warnings,
 'token',bm_pinto.campaign_admin_token_194(p_kind,p_operation,p_year,effective));
end;$$;

-- Frontera privada: solo administradores verificados. No se conceden permisos sobre tablas.
create or replace function public.bm_pinto_admin_campaign_state_194() returns jsonb
language plpgsql volatile security definer set search_path='' as $$begin
 perform bm_pinto.require_panel_admin_189();return bm_pinto.campaign_admin_state_194();end;$$;
create or replace function public.bm_pinto_admin_campaign_preview_194(p_kind text,p_operation text,p_year integer,p_from date default null) returns jsonb
language plpgsql volatile security definer set search_path='' as $$begin
 perform bm_pinto.require_panel_admin_189();return bm_pinto.campaign_admin_preview_194(p_kind,p_operation,p_year,p_from);end;$$;

create or replace function public.bm_pinto_admin_campaign_apply_194(p_request_id uuid,p_kind text,p_operation text,p_year integer,p_from date,p_expected text) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare prior bm_pinto.campaign_admin_changes_194;b jsonb;v jsonb;before_value jsonb;after_value jsonb;effective date;old_year integer;begin
 perform bm_pinto.require_panel_admin_189();
 if p_request_id is null or p_expected is null then raise exception 'Vuelve a revisar el cambio antes de aplicarlo' using errcode='22023';end if;
 -- Mismo orden que las altas: campaña, después dorsales. Las altas usan un bloqueo compartido.
 perform pg_advisory_xact_lock(1942027);
 if p_kind='registration' and p_operation in('prepare','open') then perform pg_advisory_xact_lock(140026);end if;
 b:=jsonb_build_object('kind',p_kind,'operation',p_operation,'year',p_year,'from',p_from);
 select * into prior from bm_pinto.campaign_admin_changes_194 where request_id=p_request_id;
 if found then
  if prior.actor<>auth.uid() or prior.request_body<>b then raise exception 'Este identificador corresponde a otro cambio' using errcode='23505';end if;
  return jsonb_build_object('version',194,'replayed',true,'state',bm_pinto.campaign_admin_state_194());
 end if;
 v:=bm_pinto.campaign_admin_preview_194(p_kind,p_operation,p_year,p_from);
 if v->>'token'<>p_expected then raise exception 'La configuración ha cambiado. Revisa de nuevo el cambio.' using errcode='40001';end if;
 if not (v->>'allowed')::boolean then raise exception '%',v->>'reason' using errcode='23514';end if;
 before_value:=bm_pinto.campaign_admin_state_194();effective:=(v->>'from')::date;old_year:=(v->>'previousYear')::integer;
 if p_operation='prepare' then
  perform bm_pinto.prepare_registration_dorsals_192(p_year);
  update bm_pinto.dorsal_campaign_preparations_192 set source_fingerprint=bm_pinto.dorsal_source_fingerprint_194() where start_year=p_year;
 elsif p_kind='registration' then
  if p_operation='open' then
   update bm_pinto.campaign_windows_191 set registration_enabled=false where start_year=old_year;
   update bm_pinto.campaign_ui_control_190 set registration_year=p_year where singleton;
  end if;
  update bm_pinto.campaign_windows_191 set registration_from=effective,
   registration_enabled=case p_operation when 'open' then true when 'close' then false else registration_enabled end where start_year=p_year;
 else
  if p_operation='open' then
   update bm_pinto.campaign_windows_191 set membership_enabled=false where start_year=old_year;
   update bm_pinto.campaign_ui_control_190 set membership_year=p_year where singleton;
   insert into bm_pinto.membership_campaign_settings(season,accepting_real_requests) values(bm_pinto.campaign_label_191(p_year),true)
    on conflict(season) do update set accepting_real_requests=true;
  end if;
  if p_operation in('open','close') then update bm_pinto.membership_campaign_settings set accepting_real_requests=false where season=bm_pinto.campaign_label_191(case when p_operation='close' then p_year else old_year end) and (p_operation='close' or old_year<>p_year);end if;
  update bm_pinto.campaign_windows_191 set membership_from=effective,
   membership_enabled=case p_operation when 'open' then true when 'close' then false else membership_enabled end where start_year=p_year;
 end if;
 after_value:=bm_pinto.campaign_admin_state_194();
 -- Solo configuración: el historial de cambios no duplica datos personales de solicitudes.
 insert into bm_pinto.campaign_admin_changes_194(request_id,actor,kind,operation,start_year,request_body,before_state,after_state)
 values(p_request_id,auth.uid(),p_kind,p_operation,p_year,b,before_value-'history',after_value-'history');
 return jsonb_build_object('version',194,'replayed',false,'state',bm_pinto.campaign_admin_state_194());
end;$$;

revoke all on function bm_pinto.dorsal_source_fingerprint_194(),bm_pinto.panel_year_194(jsonb,text),bm_pinto.campaign_admin_state_194(),bm_pinto.campaign_admin_token_194(text,text,integer,date),bm_pinto.campaign_admin_preview_194(text,text,integer,date) from public,anon,authenticated;
revoke all on function public.bm_pinto_admin_campaign_state_194(),public.bm_pinto_admin_campaign_preview_194(text,text,integer,date),public.bm_pinto_admin_campaign_apply_194(uuid,text,text,integer,date,text) from public,anon,authenticated;
grant execute on function public.bm_pinto_admin_campaign_state_194(),public.bm_pinto_admin_campaign_preview_194(text,text,integer,date),public.bm_pinto_admin_campaign_apply_194(uuid,text,text,integer,date,text) to authenticated;

-- Definiciones de compatibilidad y filtros por temporada añadidas a continuación.
-- BEGIN GENERATED 194
create table if not exists bm_pinto.function_upgrades_194(signature text primary key,previous_definition text not null,previous_hash text not null,upgraded_hash text);
alter table bm_pinto.function_upgrades_194 enable row level security;
revoke all on bm_pinto.function_upgrades_194 from public,anon,authenticated;
create or replace function bm_pinto.install_function_194(sig text,expected text,definition text) returns void language plpgsql set search_path='' as $install$
declare current_hash text;applied_hash text;begin
 select md5(replace(prosrc,E'\r\n',E'\n')) into strict current_hash from pg_proc where oid=sig::regprocedure;
 select upgraded_hash into applied_hash from bm_pinto.function_upgrades_194 where signature=sig;
 if current_hash<>expected and current_hash is distinct from applied_hash then raise exception 'La función % ha cambiado. Revisa la migración 194 antes de instalarla.',sig;end if;
 insert into bm_pinto.function_upgrades_194(signature,previous_definition,previous_hash) values(sig,pg_get_functiondef(sig::regprocedure),current_hash) on conflict do nothing;
 begin execute definition;exception when others then raise exception 'Error al actualizar %: %',sig,sqlerrm;end;
 update bm_pinto.function_upgrades_194 set upgraded_hash=(select md5(replace(prosrc,E'\r\n',E'\n')) from pg_proc where oid=sig::regprocedure) where signature=sig;
end;$install$;
revoke all on function bm_pinto.install_function_194(text,text,text) from public,anon,authenticated;

select bm_pinto.install_function_194('bm_pinto.campaign_year_191(text,boolean)','48289fbbe16d7f24f074f41c5489db85',$definition$
create or replace function bm_pinto.campaign_year_191(p_kind text,p_require_open boolean default true) returns integer
language plpgsql volatile set search_path='' as $$
declare y integer;w bm_pinto.campaign_windows_191;ready boolean;enabled boolean;opens date;today date:=bm_pinto.campaign_today_191();begin
 if p_require_open then perform pg_advisory_xact_lock_shared(1942027);end if;
 if p_kind not in('registration','membership') or p_kind is null or p_require_open is null then raise exception 'Campaña incorrecta' using errcode='22023';end if;
 select case when p_kind='registration' then registration_year else membership_year end into strict y from bm_pinto.campaign_ui_control_190 where singleton;
 select * into strict w from bm_pinto.campaign_windows_191 where start_year=y;
 ready:=case when p_kind='registration' then w.registration_ready else w.membership_ready end;
 enabled:=case when p_kind='registration' then w.registration_enabled else w.membership_enabled end;
 opens:=case when p_kind='registration' then w.registration_from else w.membership_from end;
 if not ready then raise exception 'La campaña % todavía no está preparada en el servidor',bm_pinto.campaign_label_191(y) using errcode='23514';end if;
 if p_require_open and (not enabled or (opens is not null and today<opens) or today>make_date(y+1,case when p_kind='registration' then 6 else 8 end,case when p_kind='registration' then 30 else 31 end)) then
  raise exception 'La campaña % todavía no está abierta o su plazo ha finalizado',bm_pinto.campaign_label_191(y) using errcode='23514';end if;
 return y;
end;$$;
$definition$);

select bm_pinto.install_function_194('public.bm_pinto_submit_registration_test_details(uuid,jsonb,text,jsonb)','f32f293705d413110225b5a8b81c59fa',$definition$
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
 reference:=bm_pinto.submit_registration_without_family_160(submission_id,submission,first_receipt,p_details-'family');
 perform bm_pinto.attach_registration_family(submission_id,extra);
 insert into bm_pinto.family_submission_fingerprints values(submission_id,fingerprint_value);
 return reference;
end;$function$;
$definition$);

select bm_pinto.install_function_194('public.bm_pinto_submit_membership_request(uuid,text,text,jsonb,text,jsonb)','8da70f150f9903ecb1699f421dc11eb6',$definition$
CREATE OR REPLACE FUNCTION public.bm_pinto_submit_membership_request(p_id uuid, p_identifier text, p_kind text, p_profile jsonb, p_receipt text, p_privacy jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare reference text;
begin
 perform pg_advisory_xact_lock_shared(1942027);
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
$function$;
$definition$);

select bm_pinto.install_function_194('bm_pinto.sync_lifetime_memberships()','51ec146d781d891270482c4c02694a6c',$definition$
CREATE OR REPLACE FUNCTION bm_pinto.sync_lifetime_memberships()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare y integer; s text;
begin
 perform pg_advisory_xact_lock_shared(1942027);
 y:=bm_pinto.campaign_year_191('membership',false);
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
 if bm_pinto.campaign_is_open_191('membership') and exists(select 1 from bm_pinto.membership_campaign_settings where season=s and accepting_real_requests) then
  insert into bm_pinto.lifetime_card_deliveries(lifetime_id,season,full_name,recipient)
  select id,s,full_name,email from bm_pinto.lifetime_memberships on conflict do nothing;
 end if;
end;$function$;
$definition$);

select bm_pinto.install_function_194('public.bm_pinto_campaign_settings_190()','fd10eb941f9f0ca636cb5a9839a1378f',$definition$
create or replace function public.bm_pinto_campaign_settings_190() returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare y integer;m integer;begin
 perform pg_advisory_xact_lock_shared(1942027);y:=bm_pinto.campaign_year_191('registration',false);m:=bm_pinto.campaign_year_191('membership',false);
 return jsonb_build_object('version',190,'panelSeasonFilters',true,'registrationYear',y,'membershipYear',m,
 'registrationRules',bm_pinto.campaign_rules_191('registration'),'membershipRules',bm_pinto.campaign_rules_191('membership'),
 'registrationOpen',bm_pinto.campaign_is_open_191('registration'),'membershipOpen',bm_pinto.campaign_is_open_191('membership'),
 'registrationOpensOn',(select registration_from from bm_pinto.campaign_windows_191 where start_year=y),
 'membershipOpensOn',(select membership_from from bm_pinto.campaign_windows_191 where start_year=m),
 'configuredYears',(select jsonb_agg(start_year order by start_year desc) from bm_pinto.campaign_rules_190));
end;$$;
$definition$);

select bm_pinto.install_function_194('bm_pinto.panel_filters_189(jsonb,text)','8ea401a8baf1cd322d3b8a295f71d624',$definition$
create or replace function bm_pinto.panel_filters_189(p jsonb,kind text) returns jsonb
language plpgsql immutable set search_path='' as $$
declare k text;v jsonb;allowed text[];
begin
 allowed:=case when kind='registrations' then array['season','reference','team','category','kit','account','from','until','state','mode','due'] else array['season','query','state','kind'] end;
 if p is null or jsonb_typeof(p)<>'object' or p-allowed<>'{}'::jsonb then raise exception 'Revisa los filtros' using errcode='22023';end if;
 for k,v in select * from jsonb_each(p) loop
  if jsonb_typeof(v)<>'string' or length(v#>>'{}')>200 then raise exception 'Revisa el filtro %',k using errcode='22023';end if;
 end loop;
 if coalesce(p->>'season','')<>'' and (p->>'season' !~ '^[0-9]{4}$' or (p->>'season')::integer not between 2000 and 2100) then raise exception 'Revisa la temporada' using errcode='22023';end if;
 if kind='registrations' then
  if coalesce(p->>'state','') not in('','pending','in_review','confirmed','settled','agreement_pending')
   or coalesce(p->>'mode','') not in('','single','split','agreement','demand')
   or coalesce(p->>'due','') not in('','overdue','next7') or coalesce(p->>'account','') not in('','linked','unlinked')
   or coalesce(p->>'kit','') not in('','owned','needed') then raise exception 'Revisa los filtros' using errcode='22023';end if;
  if nullif(p->>'from','')::date>nullif(p->>'until','')::date then raise exception 'La fecha inicial debe ser anterior a la final' using errcode='22023';end if;
 else
  if coalesce(p->>'state','') not in('','pending','awaiting','approved','rejected','archived','card_issue')
   or coalesce(p->>'kind','') not in('','new','renew') then raise exception 'Revisa los filtros de socios' using errcode='22023';end if;
 end if;
 return p;
end;$$;
$definition$);

select bm_pinto.install_function_194('public.bm_pinto_admin_registration_page_189(jsonb,integer,integer)','cb8c47b583a522330369cdcfc78fd6a8',$definition$
create or replace function public.bm_pinto_admin_registration_page_189(p_filters jsonb default '{}',p_page integer default 1,p_limit integer default 20) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare f jsonb;today date:=(now() at time zone 'Europe/Madrid')::date;
begin
 perform bm_pinto.require_panel_admin_189();f:=bm_pinto.panel_filters_189(p_filters,'registrations');
 if p_page is null or p_page<1 or p_page>1000000 or p_limit is null or p_limit not between 1 and 100 then raise exception 'Revisa la página' using errcode='22023';end if;
 return (
 with all_rows as materialized(select * from bm_pinto.admin_registration_rows_189 r where bm_pinto.registration_year_190(r.id)=bm_pinto.panel_year_194(f,'registration')),
 filtered as materialized(select r.* from all_rows r where bm_pinto.panel_registration_matches_189(r,f,today)),
 pages as(select least(p_page,greatest(1,ceil(count(*)::numeric/p_limit)::integer)) page,count(*) total from filtered),
 kits as(select p from filtered r cross join lateral jsonb_array_elements(r.summary->'players') p
  where p->'hasKit'='false'::jsonb and bm_pinto.panel_player_matches_189(p,f))
 select jsonb_build_object('version',189,'season_year',bm_pinto.panel_year_194(f,'registration'),'page',pages.page,'limit',p_limit,'total',pages.total,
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
end;$$;
$definition$);

select bm_pinto.install_function_194('public.bm_pinto_admin_member_page_189(jsonb,integer,integer)','adf7e6b09cb9f7993c330125157209c6',$definition$
create or replace function public.bm_pinto_admin_member_page_189(p_filters jsonb default '{}',p_page integer default 1,p_limit integer default 20) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare f jsonb;query text;document text;begin
 perform bm_pinto.require_panel_admin_189();f:=bm_pinto.panel_filters_189(p_filters,'members');query:=btrim(coalesce(f->>'query',''));
 document:=bm_pinto.normalize_member_id(query);
 if p_page is null or p_page<1 or p_page>1000000 or p_limit is null or p_limit not between 1 and 100 then raise exception 'Revisa la página' using errcode='22023';end if;
 return (
 with all_rows as materialized(select * from bm_pinto.admin_member_rows_189 r where left(r.season,4)::integer=bm_pinto.panel_year_194(f,'membership')),filtered as materialized(
  select r.* from all_rows r where
  case coalesce(f->>'state','') when '' then r.state<>'archived' when 'card_issue' then r.state='approved' and coalesce(r.card_state,'')<>'sent' else r.state=f->>'state' end
  and (coalesce(f->>'kind','')='' or r.kind=f->>'kind')
  and (query='' or case when document~'^([0-9]{8}|[XYZ][0-9]{7})[A-Z]$' then r.identifier_hash=encode(sha256(convert_to(document,'UTF8')),'hex')
    else strpos(bm_pinto.dorsal_name(concat_ws(' ',r.profile->>'fullName',r.profile->>'email')),bm_pinto.dorsal_name(query))>0 end)),
 pages as(select least(p_page,greatest(1,ceil(count(*)::numeric/p_limit)::integer)) page,count(*) total from filtered)
 select jsonb_build_object('version',189,'season_year',bm_pinto.panel_year_194(f,'membership'),'page',pages.page,'limit',p_limit,'total',pages.total,
 'rows',(select coalesce(jsonb_agg((to_jsonb(r)-'identifier_hash')||jsonb_build_object('base_fee',bm_pinto.membership_fee_190(r.season)) order by r.received_at desc,r.id),'[]'::jsonb)
 from(select * from filtered order by received_at desc,id limit p_limit offset (pages.page-1)*p_limit)r),
 'counts',(select jsonb_build_object('total',count(*),'active',count(*) filter(where state<>'archived'),
 'pending',count(*) filter(where state='pending'),'awaiting',count(*) filter(where state='awaiting'),'approved',count(*) filter(where state='approved'),
 'rejected',count(*) filter(where state='rejected'),'archived',count(*) filter(where state='archived'),
 'card_issue',count(*) filter(where state='approved' and coalesce(card_state,'')<>'sent')) from all_rows)) from pages);
end;$$;
$definition$);

select bm_pinto.install_function_194('public.bm_pinto_admin_registration_export_189(jsonb)','a1d21f85ae954339e51b2dd97f1bc01b',$definition$
create or replace function public.bm_pinto_admin_registration_export_189(p_filters jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare f jsonb;begin
 perform bm_pinto.require_panel_admin_189();f:=bm_pinto.panel_filters_189(p_filters,'registrations');
 -- Una sola sentencia conserva una instantánea coherente, sin saltar filas entre lotes.
 return (select coalesce(jsonb_agg(bm_pinto.panel_registration_json_189(r) order by r.received_at desc,r.id),'[]'::jsonb)
  from bm_pinto.admin_registration_rows_189 r where bm_pinto.registration_year_190(r.id)=bm_pinto.panel_year_194(f,'registration') and bm_pinto.panel_registration_matches_189(r,f,(now() at time zone 'Europe/Madrid')::date));
end;$$;
$definition$);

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
 left join lateral(select sum(amount) filter(where target='membership') membership_discount,sum(amount) filter(where target='installment') installment_discount from bm_pinto.membership_test_child_discounts where request_id=r.id)discounts on true;
revoke all on bm_pinto.admin_member_rows_189 from public,anon,authenticated;

select bm_pinto.install_function_194('public.bm_pinto_manage_membership_requests(uuid,boolean)','4cf910b45b36ab9234caf0e65cc169db',$definition$
CREATE OR REPLACE FUNCTION public.bm_pinto_manage_membership_requests(p_id uuid DEFAULT NULL::uuid, p_archived boolean DEFAULT NULL::boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform bm_pinto.require_panel_admin_189();
  if p_archived is not null then
    if p_id is null then raise exception 'Falta la solicitud'; end if;
    perform pg_advisory_xact_lock(35272029);
    perform 1 from bm_pinto.membership_test_requests
      where id=p_id and rejected_at is not null and approved_at is null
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
    where r.season=bm_pinto.membership_season_191() or r.id=p_id);
end;
$function$;
$definition$);

select bm_pinto.install_function_194('public.bm_pinto_reject_membership_test(uuid)','b6d01501c19c0c0af603d8a95ea4b415',$definition$
CREATE OR REPLACE FUNCTION public.bm_pinto_reject_membership_test(p_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform bm_pinto.require_panel_admin_189();
  perform pg_advisory_xact_lock(35272029);
  update bm_pinto.membership_test_requests set rejected_at = now()
  where id = p_id and approved_at is null and rejected_at is null;
  if not found then return false; end if;
  delete from bm_pinto.membership_test_child_discounts where request_id = p_id;
  return true;
end;
$function$;
$definition$);

drop function bm_pinto.install_function_194(text,text,text);
notify pgrst,'reload schema';
commit;
