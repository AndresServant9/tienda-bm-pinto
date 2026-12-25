-- 233. No cambia datos ni permisos. Requiere las plantillas 180/182,
-- las bajas 214 y los permisos por equipo de 227.
begin;
set local lock_timeout = '4s';

-- Una instalación incompleta no debe crear funciones públicas nuevas con
-- permisos por defecto ni dejar la consulta de bajas sin usar.
do $$
begin
  if to_regclass('bm_pinto.coach_roster_base_214') is null
    or to_regprocedure('bm_pinto.team_access_227(text,integer,integer)') is null
    or to_regprocedure('public.bm_pinto_coach_attendance_session_182(text,date,text)') is null
    or to_regprocedure('public.bm_pinto_coach_save_session_183(text,date,text,integer,jsonb)') is null then
    raise exception 'Faltan las plantillas, las bajas o los permisos por equipo. Revisa las versiones anteriores.';
  end if;
end;$$;

-- Se conservan las prioridades de las fichas y los dos criterios de enlace
-- del histórico. Antes se recorría cada dorsal por jugador y por columna.
create or replace view bm_pinto.coach_roster_179 as
with campaign as (
  select start_year season_year, start_year::text||'/'||(start_year+1)::text season
  from bm_pinto.campaign_release_state where singleton
), source as materialized (
  select coalesce('p:'||link.player_id::text,
    'h:'||encode(sha256(convert_to(jsonb_build_array(h.source_spreadsheet,h.source_sheet,h.source_row)::text,'UTF8')),'hex')) key,
    h.profile->>'name' name, bm_pinto.coach_birth_179(h.profile->>'birth') birth,
    h.profile->>'category' category, h.profile->>'division' division, h.source_row,
    null::uuid registration_id, null::integer player_index, 1 priority,
    null::timestamptz received_at, h.player_key source_player_key
  from bm_pinto.registration_history h cross join campaign c
  left join bm_pinto.family_history_players link on link.source_row=h.source_row
  where h.is_current and h.season=c.season and not exists (
    select 1 from bm_pinto.coach_roster_states_180 st
    where st.season_year=c.season_year and st.source_player_key=h.player_key and st.state='withdrawn'
  )
  union all
  select 'p:'||p.id::text, p.full_name, p.birth,
    case when r.summary->'players'->f.player_index->>'team'='national' then 'Primera Nacional'
      else r.summary->'players'->f.player_index->>'category' end,
    r.summary->'players'->f.player_index->>'division', null, f.registration_id, f.player_index, 0,
    r.received_at, null::text
  from bm_pinto.family_registration_players f
  join bm_pinto.family_players p on p.id=f.player_id
  join bm_pinto.registration_tests r on r.id=f.registration_id cross join campaign c
  where bm_pinto.coach_birth_179(r.summary->>'registration_day')
    between make_date(c.season_year,1,1) and make_date(c.season_year+1,6,30)
), picked as materialized (
  select distinct on (key) * from source where coalesce(btrim(name),'')<>''
  order by key, priority, received_at desc nulls last, registration_id
), links as (
  select p.key, d.assignment_id
  from picked p join bm_pinto.registration_dorsals d
    on d.registration_id=p.registration_id and d.player_index=p.player_index
  union all
  select s.key, l.assignment_id
  from source s join bm_pinto.dorsal_player_links l on l.source_player_key=s.source_player_key
  union all
  select s.key, l.assignment_id
  from source s join bm_pinto.dorsal_player_links l on l.source_row=s.source_row
    and l.birth=s.birth and bm_pinto.dorsal_name(l.canonical_name)=bm_pinto.dorsal_name(s.name)
  where s.source_player_key is null
), numbered as (
  select l.key, array_agg(distinct a.number) numbers
  from links l join bm_pinto.dorsal_assignments a on a.id=l.assignment_id
  join campaign c on c.season_year=a.season_year
  where a.state='active' group by l.key
), categories as materialized (
  select distinct category,division from picked
), teams as materialized (
  select c.category,c.division,g.team_key,g.team_name,g.sort_order
  from categories c cross join lateral bm_pinto.coach_group_179(c.category,c.division) g
)
select p.key, p.name, g.team_key, g.team_name, g.sort_order,
  case when cardinality(n.numbers)=1 then n.numbers[1] end dorsal,
  case when cardinality(n.numbers)>1 then 'review'
       when cardinality(n.numbers)=1 then 'assigned' else 'pending' end dorsal_status
from picked p left join numbered n on n.key=p.key
join teams g on g.category is not distinct from p.category
            and g.division is not distinct from p.division;

-- Una lectura de los vínculos históricos por consulta. Las claves de archivo
-- empiezan por h: y las de ficha por p:, por lo que nunca se solapan.
create or replace view bm_pinto.coach_attendance_roster_181 as
with historical as (
  select 'p:'||f.player_id::text key,
    array_agg(distinct 'h:'||encode(sha256(convert_to(
      jsonb_build_array(h.source_spreadsheet,h.source_sheet,h.source_row)::text,'UTF8')),'hex')) aliases
  from bm_pinto.family_history_players f
  join bm_pinto.registration_history h on h.source_row=f.source_row
  group by f.player_id
)
select r.*, array_prepend(r.key,h.aliases) aliases
from bm_pinto.coach_roster_179 r left join historical h on h.key=r.key;

-- Base compartida solo dentro de esta consulta. Las bajas siguen filtrándose
-- por el día de la sesión o por la fecha actual según el consumidor.
create or replace view bm_pinto.coach_roster_base_214 as
with campaign as (
  select start_year y from bm_pinto.campaign_release_state where singleton
), base as materialized (
  select * from bm_pinto.coach_attendance_roster_181
)
select r.*, false extra, null::integer member_version, make_date(c.y,7,1) start_date,
       r.team_name origin_team
from base r cross join campaign c
union all
select r.key,r.name,m.team_key,t.team_name,t.sort_order,r.dorsal,r.dorsal_status,
       r.aliases,true,m.version,m.start_date,r.team_name
from bm_pinto.coach_team_members_182 m cross join campaign c
join base r on m.player_key=any(r.aliases)
join (select distinct team_key,team_name,sort_order from base) t on t.team_key=m.team_key
where m.season_year=c.y and m.active and r.team_key<>m.team_key;

-- Las sesiones guardadas conservan su lista histórica. Solo se calculan los
-- candidatos si hay altas activas por incorporar y nunca se marcan solas.
create or replace function public.bm_pinto_coach_attendance_session_182(
  p_team_key text, p_day date, p_kind text default 'training'
) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  season integer;
  saved bm_pinto.coach_sessions_182;
  roster jsonb;
  label text;
  pending jsonb := '[]'::jsonb;
  stored_keys text[];
begin
  if not bm_pinto.team_access_227(p_team_key) then
    raise exception 'Equipo no asignado' using errcode='42501';
  end if;
  perform bm_pinto.require_coach_179();
  select start_year into season from bm_pinto.campaign_release_state where singleton;
  if p_kind is null or p_kind not in ('training','match') or p_team_key is null
    or p_day is null or p_day<make_date(season,7,1) or p_day>make_date(season+1,6,30) then
    raise exception 'Revisa la fecha, el equipo y la sesión';
  end if;
  select * into saved from bm_pinto.coach_sessions_182
    where season_year=season and team_key=p_team_key and day=p_day and kind=p_kind;
  if found then
    if saved.cancelled_at is null then
      stored_keys := array(select p->>'key' from jsonb_array_elements(saved.players) p);
      if exists (
        select 1 from bm_pinto.coach_team_members_182 m
        where m.season_year=season and m.team_key=p_team_key and m.active and m.start_date<=p_day
          and not (m.player_key=any(stored_keys))
      ) then
        select coalesce(jsonb_agg(jsonb_build_object('key',r.key,'name',r.name,'dorsal',r.dorsal)
                 order by r.name,r.key),'[]'::jsonb)
        into pending
        from bm_pinto.coach_roster_182 r
        where r.team_key=p_team_key and r.extra and r.start_date<=p_day
          and not (r.aliases && stored_keys);
      end if;
    end if;
    return jsonb_build_object('date',p_day,'kind',p_kind,'team_key',p_team_key,
      'team_name',saved.team_name,'version',saved.version,'saved_at',saved.saved_at,
      'cancelled',saved.cancelled_at is not null,'cancel_reason',saved.cancel_reason,
      'players',saved.players,'pending_members',pending);
  end if;
  select min(team_name), jsonb_agg(jsonb_build_object('key',key,'name',name,'dorsal',dorsal,
    'present',false,'note','') order by name,key) into label,roster
  from bm_pinto.coach_roster_base_214 where team_key=p_team_key and start_date<=p_day
    and bm_pinto.eligible_player_214(aliases,p_day);
  if roster is null then raise exception 'Este equipo no tiene jugadores en esa fecha'; end if;
  if jsonb_array_length(roster)>250 then raise exception 'Revisa el tamaño de la plantilla'; end if;
  return jsonb_build_object('date',p_day,'kind',p_kind,'team_key',p_team_key,
    'team_name',label,'version',0,'saved_at',null,'cancelled',false,'cancel_reason','',
    'players',roster,'pending_members',pending);
end;$$;

-- Guardar solo marcas y notas no requiere otra lectura de la plantilla.
-- Las incorporaciones explícitas se vuelven a validar en el servidor.
create or replace function public.bm_pinto_coach_save_session_183(
  p_team_key text,p_day date,p_kind text,p_expected integer,p_players jsonb
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid := bm_pinto.require_coach_179();
  season integer;
  current_session jsonb;
  roster jsonb;
  clean jsonb;
  revision integer;
  stamp timestamptz := now();
  saved bm_pinto.coach_sessions_182;
  pending jsonb;
begin
  if not bm_pinto.team_access_227(p_team_key) then
    raise exception 'Equipo no asignado' using errcode='42501';
  end if;
  select start_year into season from bm_pinto.campaign_release_state where singleton;
  if p_day is null or p_day>(now() at time zone 'Europe/Madrid')::date then
    raise exception 'No se puede guardar asistencia futura';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(jsonb_build_array(season,p_team_key,p_day,p_kind)::text,182));
  current_session := public.bm_pinto_coach_attendance_session_182(p_team_key,p_day,p_kind);
  revision := (current_session->>'version')::integer;
  if p_expected is null or p_expected<>revision or (current_session->>'cancelled')::boolean then
    raise exception 'La sesión ha cambiado o está cancelada. Vuelve a consultarla.' using errcode='PT409';
  end if;
  if p_players is null or jsonb_typeof(p_players)<>'array' then raise exception 'Lista inválida'; end if;
  if jsonb_array_length(p_players)>250 then raise exception 'Revisa el tamaño de la lista'; end if;

  roster := current_session->'players';
  pending := current_session->'pending_members';
  if exists (
    select p->>'key' from jsonb_array_elements(p_players) p
    except select s->>'key' from jsonb_array_elements(roster) s
  ) then
    roster := roster || coalesce((
      select jsonb_agg(jsonb_build_object('key',r.key,'name',r.name,'dorsal',r.dorsal,
        'present',false,'note','') order by r.name,r.key)
      from bm_pinto.coach_roster_182 r where r.team_key=p_team_key and r.start_date<=p_day
        and exists(select 1 from jsonb_array_elements(p_players) p where p->>'key'=r.key)
        and not exists(select 1 from jsonb_array_elements(roster) s where s->>'key'=any(r.aliases))
    ),'[]'::jsonb);
    select coalesce(jsonb_agg(m order by ord),'[]'::jsonb) into pending
    from jsonb_array_elements(pending) with ordinality as x(m,ord)
    where not exists(select 1 from jsonb_array_elements(p_players) p where p->>'key'=m->>'key');
  end if;
  if jsonb_array_length(p_players)<>jsonb_array_length(roster) then
    raise exception 'La plantilla ha cambiado. Vuelve a cargarla.' using errcode='PT409';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_players) p
    where jsonb_typeof(p)<>'object' or jsonb_typeof(p->'key') is distinct from 'string'
      or jsonb_typeof(p->'present') is distinct from 'boolean'
      or (p?'note' and jsonb_typeof(p->'note') is distinct from 'string')
      or length(coalesce(p->>'note',''))>500
      or not exists(select 1 from jsonb_array_elements(roster) r where r->>'key'=p->>'key')
  ) or (select count(distinct p->>'key') from jsonb_array_elements(p_players) p)<>jsonb_array_length(p_players) then
    raise exception 'Revisa los jugadores y las notas';
  end if;
  select jsonb_agg(jsonb_build_object('key',r->>'key','name',r->>'name','dorsal',r->'dorsal',
    'present',(p->>'present')::boolean,'note',btrim(coalesce(p->>'note','')))
    order by r->>'name',r->>'key') into clean
  from jsonb_array_elements(roster) r join jsonb_array_elements(p_players) p on p->>'key'=r->>'key';

  insert into bm_pinto.coach_sessions_182(season_year,team_key,day,kind,team_name,players,version,saved_by,saved_at)
    values(season,p_team_key,p_day,p_kind,current_session->>'team_name',clean,revision+1,actor,stamp)
  on conflict(season_year,team_key,day,kind) do update
    set players=excluded.players,version=excluded.version,saved_by=actor,saved_at=stamp
  returning * into saved;
  insert into bm_pinto.coach_session_audit_182 values(season,p_team_key,p_day,p_kind,revision+1,'saved',clean,actor,stamp,'');
  return current_session || jsonb_build_object('players',saved.players,'version',saved.version,
    'saved_at',saved.saved_at,'team_name',saved.team_name,'cancel_reason',saved.cancel_reason,
    'cancelled',saved.cancelled_at is not null,'pending_members',pending);
end;$$;

-- CREATE OR REPLACE conserva los permisos de las funciones instaladas.
commit;
