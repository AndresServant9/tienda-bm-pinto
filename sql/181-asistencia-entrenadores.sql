-- Requiere SQL 180. Una lista por equipo y día, sin separar A/B.
begin;
create table if not exists bm_pinto.coach_attendance_181 (
 season_year integer not null check(season_year between 2020 and 2100),
 team_key text not null check(length(team_key) between 1 and 80),
 day date not null, team_name text not null,
 players jsonb not null check(jsonb_typeof(players)='array' and jsonb_array_length(players) between 1 and 250),
 version integer not null check(version>0),
 saved_by uuid not null references auth.users(id), saved_at timestamptz not null default now(),
 primary key(season_year,team_key,day)
);
create table if not exists bm_pinto.coach_attendance_audit_181 (
 season_year integer not null,team_key text not null,day date not null,version integer not null,
 players jsonb not null,saved_by uuid not null references auth.users(id),saved_at timestamptz not null,
 primary key(season_year,team_key,day,version)
);
alter table bm_pinto.coach_attendance_181 enable row level security;
alter table bm_pinto.coach_attendance_audit_181 enable row level security;
revoke all on bm_pinto.coach_attendance_181,bm_pinto.coach_attendance_audit_181 from public,anon,authenticated;

-- Conserva el vínculo con las asistencias anteriores cuando una ficha de archivo
-- pasa a tener ficha familiar. Nunca une jugadores por parecido de nombre.
create or replace view bm_pinto.coach_attendance_roster_181 as
 select r.*,array(select distinct alias from (
  select r.key alias union all
  select 'h:'||encode(sha256(convert_to(jsonb_build_array(h.source_spreadsheet,h.source_sheet,h.source_row)::text,'UTF8')),'hex')
  from bm_pinto.family_history_players f join bm_pinto.registration_history h on h.source_row=f.source_row
  where r.key='p:'||f.player_id::text
 ) x) aliases from bm_pinto.coach_roster_179 r;
revoke all on bm_pinto.coach_attendance_roster_181 from public,anon,authenticated;

create or replace function public.bm_pinto_coach_attendance_day(p_team_key text,p_day date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare season integer; saved bm_pinto.coach_attendance_181; roster jsonb; label text;
begin
 perform bm_pinto.require_coach_179();
 select start_year into season from bm_pinto.campaign_release_state where singleton;
 if p_team_key is null or length(p_team_key) not between 1 and 80 or p_day is null
 or p_day<make_date(season,7,1) or p_day>make_date(season+1,6,30) then raise exception 'Revisa la fecha y el equipo';end if;
 select * into saved from bm_pinto.coach_attendance_181 where season_year=season and team_key=p_team_key and day=p_day;
 if found then
  return jsonb_build_object('date',p_day,'team_key',p_team_key,'team_name',saved.team_name,'version',saved.version,'saved_at',saved.saved_at,'players',saved.players);
 end if;
 select min(team_name),jsonb_agg(jsonb_build_object('key',key,'name',name,'dorsal',dorsal,'present',false,'note','') order by name,key)
 into label,roster from bm_pinto.coach_attendance_roster_181 where team_key=p_team_key;
 if roster is null then raise exception 'El equipo no tiene jugadores en esta temporada';end if;
 if jsonb_array_length(roster)>250 then raise exception 'La plantilla necesita revisión antes de pasar asistencia';end if;
 return jsonb_build_object('date',p_day,'team_key',p_team_key,'team_name',label,'version',0,'saved_at',null,'players',roster);
end;$$;

create or replace function public.bm_pinto_coach_save_attendance(p_team_key text,p_day date,p_expected integer,p_players jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=bm_pinto.require_coach_179();season integer;current_day jsonb;clean jsonb;revision integer;stamp timestamptz:=now();
begin
 select start_year into season from bm_pinto.campaign_release_state where singleton;
 if p_day is null or p_day>(now() at time zone 'Europe/Madrid')::date then raise exception 'No se puede guardar asistencia de un día futuro';end if;
 if p_team_key is null or length(p_team_key) not between 1 and 80 then raise exception 'Revisa el equipo';end if;
 perform pg_advisory_xact_lock(hashtextextended(jsonb_build_array(season,p_team_key,p_day)::text,181));
 current_day:=public.bm_pinto_coach_attendance_day(p_team_key,p_day);
 revision:=(current_day->>'version')::integer;
 if p_expected is null or p_expected<>revision then raise exception 'Otro entrenador ha guardado cambios. Vuelve a cargar el día antes de editar.' using errcode='PT409';end if;
 if p_players is null or jsonb_typeof(p_players)<>'array' then raise exception 'Lista de asistencia inválida';end if;
 if jsonb_array_length(p_players)<>jsonb_array_length(current_day->'players') or jsonb_array_length(p_players)>250 then
  raise exception 'La plantilla ha cambiado. Vuelve a cargar el día.' using errcode='PT409';end if;
 if exists(select 1 from jsonb_array_elements(p_players) p where jsonb_typeof(p)<>'object'
  or jsonb_typeof(p->'key') is distinct from 'string' or jsonb_typeof(p->'present') is distinct from 'boolean'
  or (p ? 'note' and jsonb_typeof(p->'note') is distinct from 'string') or length(coalesce(p->>'note',''))>500
  or not exists(select 1 from jsonb_array_elements(current_day->'players') r where r->>'key'=p->>'key'))
 or (select count(distinct p->>'key') from jsonb_array_elements(p_players) p)<>jsonb_array_length(p_players)
 then raise exception 'Revisa los jugadores y las notas (máximo 500 caracteres)';end if;
 select jsonb_agg(jsonb_build_object('key',r->>'key','name',r->>'name','dorsal',r->'dorsal','present',(p->>'present')::boolean,'note',btrim(coalesce(p->>'note',''))) order by r->>'name',r->>'key')
 into clean from jsonb_array_elements(current_day->'players') r join jsonb_array_elements(p_players) p on p->>'key'=r->>'key';
 insert into bm_pinto.coach_attendance_181(season_year,team_key,day,team_name,players,version,saved_by,saved_at)
 values(season,p_team_key,p_day,current_day->>'team_name',clean,revision+1,actor,stamp)
 on conflict(season_year,team_key,day) do update set players=excluded.players,version=excluded.version,saved_by=excluded.saved_by,saved_at=excluded.saved_at;
 insert into bm_pinto.coach_attendance_audit_181 values(season,p_team_key,p_day,revision+1,clean,actor,stamp);
 return public.bm_pinto_coach_attendance_day(p_team_key,p_day);
end;$$;

create or replace function public.bm_pinto_coach_attendance_history(p_team_key text,p_month date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare season integer;first_day date;last_day date;result jsonb;
begin
 perform bm_pinto.require_coach_179();
 select start_year into season from bm_pinto.campaign_release_state where singleton;
 if p_month is null or p_team_key is null or length(p_team_key) not between 1 and 80 then raise exception 'Revisa el mes y el equipo';end if;
 first_day:=date_trunc('month',p_month)::date;last_day:=(first_day+interval '1 month')::date;
 if first_day<make_date(season,7,1) or first_day>=make_date(season+1,7,1) then raise exception 'Elige un mes de esta temporada';end if;
 select coalesce(jsonb_agg(jsonb_build_object('date',s.day,'version',s.version,'saved_at',s.saved_at,'players',(
  select jsonb_agg(jsonb_build_object('key',coalesce(r.key,p->>'key'),'name',p->>'name','dorsal',p->'dorsal','present',p->'present','note',p->>'note') order by p->>'name')
  from jsonb_array_elements(s.players) p left join bm_pinto.coach_attendance_roster_181 r on p->>'key'=any(r.aliases)
 )) order by s.day),'[]'::jsonb) into result from bm_pinto.coach_attendance_181 s where s.season_year=season and s.team_key=p_team_key and s.day>=first_day and s.day<last_day;
 return jsonb_build_object('month',first_day,'sessions',result);
end;$$;
revoke all on function public.bm_pinto_coach_attendance_day(text,date),public.bm_pinto_coach_save_attendance(text,date,integer,jsonb),public.bm_pinto_coach_attendance_history(text,date) from public,anon,authenticated;
grant execute on function public.bm_pinto_coach_attendance_day(text,date),public.bm_pinto_coach_save_attendance(text,date,integer,jsonb),public.bm_pinto_coach_attendance_history(text,date) to authenticated;
notify pgrst,'reload schema';
commit;
