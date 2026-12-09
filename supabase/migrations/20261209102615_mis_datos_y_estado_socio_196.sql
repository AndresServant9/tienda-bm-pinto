-- Datos de la propia cuenta y condición de socio, también para el padrón importado.
-- No cambia pedidos, fichas, inscripciones, cuotas ni solicitudes de socio.
begin;
create table if not exists bm_pinto.account_profile_audit_196 (
 id bigint generated always as identity primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 changed_at timestamptz not null default now(),
 changes jsonb not null,
 identifier_suffix text check(identifier_suffix is null or length(identifier_suffix)=4)
);
create index if not exists account_profile_audit_user_196 on bm_pinto.account_profile_audit_196(user_id,id desc);
alter table bm_pinto.account_profile_audit_196 enable row level security;
revoke all on bm_pinto.account_profile_audit_196 from public,anon,authenticated;
revoke all on sequence bm_pinto.account_profile_audit_196_id_seq from public,anon,authenticated;

create or replace function bm_pinto.valid_account_identifier_196(value text) returns boolean
language plpgsql immutable set search_path='' as $$
declare v text:=upper(regexp_replace(coalesce(value,''),'[[:space:].-]','','g'));digits text;
begin
 if length(coalesce(value,''))>40 or v!~'^([0-9]{8}|[XYZ][0-9]{7})[A-Z]$' then return false;end if;
 digits:=left(v,8);
 if left(v,1) in('X','Y','Z') then digits:=translate(left(v,1),'XYZ','012')||substr(v,2,7);end if;
 return right(v,1)=substr('TRWAGMYFPDXBNJZSQVHLCKE',((digits::bigint%23)+1)::integer,1);
end;$$;

create or replace function bm_pinto.account_member_state_196(actor uuid) returns jsonb
language plpgsql stable set search_path='' as $$
declare hash_value text;year_value integer:=extract(year from ((now() at time zone 'Europe/Madrid')::date-interval '8 months'))::integer;season_value text;seasons jsonb;
begin
 season_value:=year_value::text||'/'||(year_value+1)::text;
 select identifier_hash into hash_value from bm_pinto.customer_identifiers where user_id=actor;
 select coalesce(jsonb_agg(jsonb_build_object('season',s.season,'current',s.season=season_value) order by s.season),'[]'::jsonb) into seasons
 from (select distinct m.season from bm_pinto.memberships m where m.identifier_hash=hash_value and m.season in(season_value,(year_value+1)::text||'/'||(year_value+2)::text)) s;
 return jsonb_build_object('identifier_linked',hash_value is not null,'season',season_value,
  'is_member',case when hash_value is null then null else exists(select 1 from bm_pinto.memberships where season=season_value and identifier_hash=hash_value) end,
  'seasons',seasons);
end;$$;

create or replace function public.bm_pinto_account_profile_196() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=bm_pinto.verified_family_user();u record;revision bigint;suffix text;
begin
 select email,raw_user_meta_data into strict u from auth.users where id=actor;
 if lower(btrim(u.email)) is distinct from lower(btrim(auth.jwt()->>'email')) then raise exception 'Vuelve a iniciar sesión para consultar tus datos.' using errcode='42501';end if;
 select coalesce(max(id),0) into revision from bm_pinto.account_profile_audit_196 where user_id=actor;
 select identifier_suffix into suffix from bm_pinto.account_profile_audit_196 where user_id=actor and identifier_suffix is not null order by id desc limit 1;
 return jsonb_build_object('version',196,'revision',revision,'email',u.email,
  'name',coalesce(u.raw_user_meta_data->>'full_name',''),'phone',coalesce(u.raw_user_meta_data->>'phone',''),
  'identifier_suffix',suffix,'membership',bm_pinto.account_member_state_196(actor));
end;$$;

create or replace function public.bm_pinto_save_account_profile_196(p_name text,p_phone text,p_identifier text default null,p_expected bigint default 0) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=bm_pinto.verified_family_user();u record;name_value text:=btrim(coalesce(p_name,''));phone_value text:=btrim(coalesce(p_phone,''));normalized text;hash_value text;old_hash text;revision bigint;added boolean:=false;suffix text;
begin
 select email,raw_user_meta_data into strict u from auth.users where id=actor for update;
 if lower(btrim(u.email)) is distinct from lower(btrim(auth.jwt()->>'email')) then raise exception 'Vuelve a iniciar sesión para guardar tus datos.' using errcode='42501';end if;
 select coalesce(max(id),0) into revision from bm_pinto.account_profile_audit_196 where user_id=actor;
 if p_expected is distinct from revision then raise exception 'Tus datos han cambiado en otra ventana. Actualiza antes de guardar.' using errcode='PT409';end if;
 if length(name_value) not between 3 and 120 then raise exception 'Introduce tu nombre y apellidos.' using errcode='PT422';end if;
 if length(phone_value) not between 7 and 40 or phone_value!~'^[+0-9 ()-]+$' or length(regexp_replace(phone_value,'[^0-9]','','g')) not between 7 and 15 then raise exception 'Revisa el teléfono de contacto.' using errcode='PT422';end if;
 select identifier_hash into old_hash from bm_pinto.customer_identifiers where user_id=actor;
 if btrim(coalesce(p_identifier,''))<>'' then
  if not bm_pinto.valid_account_identifier_196(p_identifier) then raise exception 'DNI/NIE incorrecto. Revisa el número y la letra.' using errcode='PT422';end if;
  normalized:=upper(regexp_replace(p_identifier,'[[:space:].-]','','g'));hash_value:=encode(sha256(convert_to(normalized,'UTF8')),'hex');
  if old_hash is not null and old_hash<>hash_value then raise exception 'Para corregir un DNI/NIE ya vinculado, contacta con el club.' using errcode='PT409';end if;
  if old_hash is null then
   if exists(select 1 from bm_pinto.customer_identifiers where identifier_hash=hash_value and user_id<>actor) then raise exception 'El club debe revisar la vinculación de este documento.' using errcode='PT409';end if;
   -- Un documento presente en el padrón exige coincidencia con el correo verificado y el titular.
   -- Los metadatos de Auth solo son datos de contacto: nunca conceden roles ni acceso a fichas.
   if exists(select 1 from bm_pinto.membership_people_164 where identifier_hash=hash_value)
    and not exists(select 1 from bm_pinto.membership_people_164 where identifier_hash=hash_value and email=lower(btrim(u.email)) and bm_pinto.member_name_match_164(name_value,name)) then
    raise exception 'El club debe revisar la coincidencia del DNI/NIE y los datos del socio.' using errcode='PT409';
   end if;
   insert into bm_pinto.customer_identifiers(user_id,identifier_hash) values(actor,hash_value) on conflict(user_id) do nothing;
   if not exists(select 1 from bm_pinto.customer_identifiers where user_id=actor and identifier_hash=hash_value) then raise exception 'La vinculación ha cambiado. Actualiza tus datos.' using errcode='PT409';end if;
   added:=true;suffix:=right(normalized,4);
  end if;
 end if;
 update auth.users set raw_user_meta_data=coalesce(raw_user_meta_data,'{}'::jsonb)||jsonb_build_object('full_name',name_value,'phone',phone_value) where id=actor;
 insert into bm_pinto.account_profile_audit_196(user_id,changes,identifier_suffix) values(actor,
  jsonb_build_object('name_before',u.raw_user_meta_data->>'full_name','name_after',name_value,'phone_before',u.raw_user_meta_data->>'phone','phone_after',phone_value,'identifier_added',added),suffix);
 return public.bm_pinto_account_profile_196();
end;$$;

-- Mantiene el contrato 188 y añade el estado personal, sin mezclarlo con solicitudes.
create or replace function public.bm_pinto_account_membership_196() returns jsonb
language sql stable security invoker set search_path='' as $$
 select public.bm_pinto_account_profile_196()->'membership';
$$;
create or replace function public.bm_pinto_my_club_summary_196() returns jsonb
language sql stable security invoker set search_path='' as $$
 select public.bm_pinto_my_club_summary_188()||jsonb_build_object('account_membership',public.bm_pinto_account_membership_196());
$$;
revoke all on function bm_pinto.valid_account_identifier_196(text),bm_pinto.account_member_state_196(uuid) from public,anon,authenticated,service_role;
revoke all on function public.bm_pinto_account_profile_196(),public.bm_pinto_account_membership_196(),public.bm_pinto_save_account_profile_196(text,text,text,bigint),public.bm_pinto_my_club_summary_196() from public,anon,authenticated;
grant execute on function public.bm_pinto_account_profile_196(),public.bm_pinto_account_membership_196(),public.bm_pinto_save_account_profile_196(text,text,text,bigint),public.bm_pinto_my_club_summary_196() to authenticated;
notify pgrst,'reload schema';
commit;
