-- Salidas y transporte solo son obligatorios para menores de 18 años.
-- Conserva los permisos, comprobaciones y registros existentes. Requiere SQL 192.
begin;
create or replace function bm_pinto.valid_player_authorizations_207(p_birth text,p_authorizations jsonb)
returns boolean language plpgsql stable set search_path='' as $$
declare birth_value date;today_value date:=bm_pinto.campaign_today_191();minor boolean;k text;begin
 if coalesce(p_birth,'') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then return false;end if;
 begin birth_value:=p_birth::date;exception when datetime_field_overflow or invalid_datetime_format then return false;end;
 if birth_value<date '1900-01-01' or birth_value>today_value
  or jsonb_typeof(p_authorizations) is distinct from 'object'
  or p_authorizations-array['outings','transport','images']<>'{}'::jsonb
  or coalesce(p_authorizations->>'images','') not in('Sí','No') then return false;end if;
 minor:=birth_value>today_value-interval '18 years';
 foreach k in array array['outings','transport'] loop
  if (minor or p_authorizations?k) and coalesce(p_authorizations->>k,'') not in('Sí','No') then return false;end if;
 end loop;
 return true;
end;$$;
revoke all on function bm_pinto.valid_player_authorizations_207(text,jsonb) from public,anon,authenticated,service_role;
do $migration$
declare definition text:=replace(pg_get_functiondef('bm_pinto.submit_registration_details_127_impl(uuid,jsonb,text,jsonb)'::regprocedure),E'\r\n',E'\n');
 old_check text:=$old$      or jsonb_typeof(player->'authorizations') is distinct from 'object'
      or (player->'authorizations') - array['outings','transport','images'] <> '{}'::jsonb
      or coalesce(player->'authorizations'->>'outings','') not in ('Sí','No')
      or coalesce(player->'authorizations'->>'transport','') not in ('Sí','No')
      or coalesce(player->'authorizations'->>'images','') not in ('Sí','No')$old$;
begin
 if strpos(definition,'bm_pinto.valid_player_authorizations_207(')>0 then return;end if;
 if strpos(definition,old_check)=0 then raise exception 'La validación de la ficha ha cambiado: revisar antes de aplicar SQL 207';end if;
 execute replace(definition,old_check,$new$      or not bm_pinto.valid_player_authorizations_207(player->>'birth',player->'authorizations')$new$);
end;$migration$;
notify pgrst,'reload schema';
commit;
