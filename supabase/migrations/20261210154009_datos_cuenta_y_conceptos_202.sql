-- 202: recuperar los datos del registro de cuenta y conceptos de actividades con nombres.
-- Sin modificar pedidos, cuotas, reparto de material ni registros históricos.
begin;
create or replace function public.bm_pinto_account_profile_196() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=bm_pinto.verified_family_user();u record;revision bigint;suffix text;
begin
 select email,raw_user_meta_data into strict u from auth.users where id=actor;
 if lower(btrim(u.email)) is distinct from lower(btrim(auth.jwt()->>'email')) then raise exception 'Vuelve a iniciar sesión para consultar tus datos.' using errcode='42501';end if;
 select coalesce(max(id),0) into revision from bm_pinto.account_profile_audit_196 where user_id=actor;
 select identifier_suffix into suffix from bm_pinto.account_profile_audit_196 where user_id=actor and identifier_suffix is not null order by id desc limit 1;
 return jsonb_build_object('version',196,'revision',revision,'email',u.email,
  'name',coalesce(nullif(btrim(u.raw_user_meta_data->>'full_name'),''),u.raw_user_meta_data->>'store_name',''),'phone',coalesce(nullif(btrim(u.raw_user_meta_data->>'phone'),''),u.raw_user_meta_data->>'store_phone',''),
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
 update auth.users set raw_user_meta_data=coalesce(raw_user_meta_data,'{}'::jsonb)||jsonb_build_object('full_name',name_value,'phone',phone_value,'store_name',name_value,'store_phone',phone_value) where id=actor;
 insert into bm_pinto.account_profile_audit_196(user_id,changes,identifier_suffix) values(actor,
  jsonb_build_object('name_before',coalesce(nullif(btrim(u.raw_user_meta_data->>'full_name'),''),u.raw_user_meta_data->>'store_name'),'name_after',name_value,'phone_before',coalesce(nullif(btrim(u.raw_user_meta_data->>'phone'),''),u.raw_user_meta_data->>'store_phone'),'phone_after',phone_value,'identifier_added',added),suffix);
 return public.bm_pinto_account_profile_196();
end;$$;


-- Solo datos ya accesibles en esta actividad. No se usa un correo como nombre.
create or replace function bm_pinto.activity_transfer_name_202(p_party_id uuid) returns text
language plpgsql stable set search_path='' as $$
declare party bm_pinto.activity_parties_200;names text;responsible text;
begin
 select * into strict party from bm_pinto.activity_parties_200 where id=p_party_id;
 select string_agg(n,', ' order by n) into names from
  (select distinct btrim(name) n from bm_pinto.activity_entries_200 where party_id=party.id and active and nullif(btrim(name),'') is not null and name not like '%@%') s;
 if names is null then
  select string_agg(n,', ' order by n) into names from
   (select distinct btrim(v->>'name') n from jsonb_array_elements(bm_pinto.activity_people_200(party.scope_key)) v
    where v->>'key' like 'p:%' and nullif(btrim(v->>'name'),'') is not null and v->>'name' not like '%@%') s;
 end if;
 if names is not null then return names;end if;
 if party.account_id is not null then
  select coalesce(nullif(btrim(raw_user_meta_data->>'full_name'),''),nullif(btrim(raw_user_meta_data->>'store_name'),'')) into responsible from auth.users where id=party.account_id;
 elsif party.family_id is not null then
  select full_name into responsible from bm_pinto.family_contacts where family_id=party.family_id and confirmed and nullif(btrim(full_name),'') is not null and full_name not like '%@%' order by full_name,id limit 1;
 end if;
 if responsible is not null and responsible not like '%@%' then return responsible;end if;
 return case when nullif(btrim(party.label),'') is not null and party.label not like '%@%' then party.label else 'Familia' end;
end;$$;
revoke all on function bm_pinto.activity_transfer_name_202(uuid) from public,anon,authenticated,service_role;

create or replace function public.bm_pinto_activity_bill_200(p_party_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=bm_pinto.activity_actor_200();scope text;begin
 select scope_key into strict scope from bm_pinto.activity_parties_200 where id=p_party_id;
 if not coalesce(public.bm_pinto_is_admin(),false) and not bm_pinto.activity_scope_visible_200(scope) then raise exception 'Acceso reservado' using errcode='42501';end if;
 return jsonb_build_object('scope',scope,'parties',(select jsonb_agg(jsonb_build_object('id',p.id,'title',a.title,'season',a.season,'transfer_name',bm_pinto.activity_transfer_name_202(p.id),'balance',bm_pinto.activity_balance_200(p.id))) from bm_pinto.activity_parties_200 p join bm_pinto.activities_200 a on a.id=p.activity_id where p.scope_key=scope));
end;$$;

revoke all on function public.bm_pinto_account_profile_196(),public.bm_pinto_save_account_profile_196(text,text,text,bigint),public.bm_pinto_activity_bill_200(uuid) from public,anon,authenticated;
grant execute on function public.bm_pinto_account_profile_196(),public.bm_pinto_save_account_profile_196(text,text,text,bigint),public.bm_pinto_activity_bill_200(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
