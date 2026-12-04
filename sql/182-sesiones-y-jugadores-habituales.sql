-- Requiere SQL 181. Conserva el almacén anterior; migra sin borrar registros.
begin;
create table if not exists bm_pinto.coach_sessions_182 (
 season_year integer not null check(season_year between 2020 and 2100),team_key text not null,
 day date not null,kind text not null check(kind in('training','match')),team_name text not null,
 players jsonb not null check(jsonb_typeof(players)='array' and jsonb_array_length(players) between 1 and 250),
 version integer not null check(version>0),saved_by uuid not null references auth.users(id),saved_at timestamptz not null,
 cancelled_at timestamptz,cancelled_by uuid references auth.users(id),cancel_reason text not null default '' check(length(cancel_reason)<=300),
 primary key(season_year,team_key,day,kind)
);
create table if not exists bm_pinto.coach_session_audit_182 (
 season_year integer not null,team_key text not null,day date not null,kind text not null,
 version integer not null,action text not null check(action in('saved','cancelled','restored')),
 players jsonb not null,actor uuid not null references auth.users(id),recorded_at timestamptz not null,reason text not null default '',
 primary key(season_year,team_key,day,kind,version)
);
insert into bm_pinto.coach_sessions_182(season_year,team_key,day,kind,team_name,players,version,saved_by,saved_at)
 select season_year,team_key,day,'training',team_name,players,version,saved_by,saved_at from bm_pinto.coach_attendance_181 on conflict do nothing;
insert into bm_pinto.coach_session_audit_182(season_year,team_key,day,kind,version,action,players,actor,recorded_at)
 select season_year,team_key,day,'training',version,'saved',players,saved_by,saved_at from bm_pinto.coach_attendance_audit_181 on conflict do nothing;
create table if not exists bm_pinto.coach_team_members_182 (
 season_year integer not null,team_key text not null,player_key text not null,active boolean not null,
 start_date date not null,version integer not null check(version>0),changed_by uuid not null references auth.users(id),changed_at timestamptz not null default now(),
 primary key(season_year,team_key,player_key)
);
create table if not exists bm_pinto.coach_team_member_audit_182 (
 id bigint generated always as identity primary key,season_year integer not null,team_key text not null,player_key text not null,
 active boolean not null,start_date date not null,version integer not null,actor uuid not null references auth.users(id),recorded_at timestamptz not null default now()
);
do $$declare t text;begin foreach t in array array['coach_sessions_182','coach_session_audit_182','coach_team_members_182','coach_team_member_audit_182'] loop
 execute format('alter table bm_pinto.%I enable row level security',t);execute format('revoke all on bm_pinto.%I from public,anon,authenticated',t);end loop;end;$$;

create or replace view bm_pinto.coach_roster_182 as
 with campaign as(select start_year y from bm_pinto.campaign_release_state where singleton),
 original as(select r.*,false extra,null::integer member_version,make_date(c.y,7,1) start_date,r.team_name origin_team from bm_pinto.coach_attendance_roster_181 r cross join campaign c),
 added as(select r.key,r.name,m.team_key,t.team_name,t.sort_order,r.dorsal,r.dorsal_status,r.aliases,true extra,m.version member_version,m.start_date,r.team_name origin_team
 from bm_pinto.coach_team_members_182 m cross join campaign c join bm_pinto.coach_attendance_roster_181 r on m.player_key=any(r.aliases)
 join (select distinct team_key,team_name,sort_order from bm_pinto.coach_roster_179) t on t.team_key=m.team_key
 where m.season_year=c.y and m.active and r.team_key<>m.team_key)
 select * from original union all select * from added;
revoke all on bm_pinto.coach_roster_182 from public,anon,authenticated;

create or replace function public.bm_pinto_coach_teams_182() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=bm_pinto.require_coach_179();begin
 return jsonb_build_object('season',(select start_year::text||'/'||(start_year+1)::text from bm_pinto.campaign_release_state where singleton),'teams',(
 select coalesce(jsonb_agg(jsonb_build_object('key',t.team_key,'name',t.team_name,'players',t.players,'favorite',exists(select 1 from bm_pinto.coach_team_favorites f where f.user_id=actor and f.team_key=t.team_key)) order by t.sort_order,t.team_name),'[]'::jsonb)
 from(select team_key,team_name,sort_order,count(*) players from bm_pinto.coach_roster_182 group by team_key,team_name,sort_order)t));
end;$$;
create or replace function public.bm_pinto_coach_roster_182(p_team_key text,p_offset integer default 0,p_limit integer default 50) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin perform bm_pinto.require_coach_179();if p_team_key is null or p_offset is null or p_offset<0 or p_limit is null or p_limit not between 1 and 100 then raise exception 'Revisa el equipo o la página';end if;
 return jsonb_build_object('total',(select count(*) from bm_pinto.coach_roster_182 where team_key=p_team_key),'players',(
 select coalesce(jsonb_agg(jsonb_build_object('key',r.key,'name',r.name,'dorsal',r.dorsal,'dorsal_status',r.dorsal_status,'extra',r.extra,'member_version',r.member_version,'origin_team',r.origin_team) order by r.name,r.key),'[]'::jsonb)
 from(select * from bm_pinto.coach_roster_182 where team_key=p_team_key order by name,key limit p_limit offset p_offset)r));end;$$;

create or replace function public.bm_pinto_coach_find_players_182(p_team_key text,p_query text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare season integer;query text:=bm_pinto.dorsal_name(btrim(p_query));begin
 perform bm_pinto.require_coach_179();select start_year into season from bm_pinto.campaign_release_state where singleton;
 if query is null or length(query) not between 2 and 100 or not exists(select 1 from bm_pinto.coach_roster_179 where team_key=p_team_key) then raise exception 'Escribe al menos dos letras y selecciona un equipo';end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('key',r.key,'name',r.name,'dorsal',r.dorsal,'origin_team',r.team_name,'member_version',coalesce(m.version,0),'already_added',coalesce(m.active,false)) order by r.name,r.key),'[]'::jsonb)
 from (select * from bm_pinto.coach_attendance_roster_181 where team_key<>p_team_key and strpos(bm_pinto.dorsal_name(name),query)>0 order by name,key limit 50)r
 left join bm_pinto.coach_team_members_182 m on m.season_year=season and m.team_key=p_team_key and m.player_key=any(r.aliases));
end;$$;
create or replace function public.bm_pinto_coach_set_member_182(p_team_key text,p_player_key text,p_enabled boolean,p_expected integer,p_start_date date) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=bm_pinto.require_coach_179();season integer;player bm_pinto.coach_attendance_roster_181;member bm_pinto.coach_team_members_182;stored_key text;next_version integer;
begin
 select start_year into season from bm_pinto.campaign_release_state where singleton;
 if p_enabled is null or p_expected is null or not exists(select 1 from bm_pinto.coach_roster_179 where team_key=p_team_key) then raise exception 'Revisa el equipo';end if;
 select * into player from bm_pinto.coach_attendance_roster_181 where p_player_key=any(aliases);
 if not found or player.team_key=p_team_key then raise exception 'Selecciona un jugador de otra plantilla';end if;
 if p_start_date is null or p_start_date<make_date(season,7,1) or p_start_date>make_date(season+1,6,30) then raise exception 'Revisa la fecha de incorporación';end if;
 perform pg_advisory_xact_lock(hashtextextended(jsonb_build_array(season,p_team_key)::text,182));
 select * into member from bm_pinto.coach_team_members_182 where season_year=season and team_key=p_team_key and player_key=any(player.aliases) for update;
 if coalesce(member.version,0)<>p_expected then raise exception 'La plantilla ha cambiado. Vuelve a consultarla.' using errcode='PT409';end if;
 if member.version is not null and member.active=p_enabled then return jsonb_build_object('version',member.version,'active',member.active);end if;
 if member.version is null and not p_enabled then return jsonb_build_object('version',0,'active',false);end if;
 stored_key:=coalesce(member.player_key,player.key);next_version:=coalesce(member.version,0)+1;
 insert into bm_pinto.coach_team_members_182 values(season,p_team_key,stored_key,p_enabled,case when member.active then member.start_date else p_start_date end,next_version,actor,now())
 on conflict(season_year,team_key,player_key) do update set active=excluded.active,start_date=excluded.start_date,version=excluded.version,changed_by=actor,changed_at=now();
 insert into bm_pinto.coach_team_member_audit_182(season_year,team_key,player_key,active,start_date,version,actor) values(season,p_team_key,stored_key,p_enabled,p_start_date,next_version,actor);
 return jsonb_build_object('version',next_version,'active',p_enabled);
end;$$;

create or replace function public.bm_pinto_coach_attendance_session_182(p_team_key text,p_day date,p_kind text default 'training') returns jsonb language plpgsql stable security definer set search_path='' as $$
declare season integer;saved bm_pinto.coach_sessions_182;roster jsonb;label text;
begin
 perform bm_pinto.require_coach_179();select start_year into season from bm_pinto.campaign_release_state where singleton;
 if p_kind is null or p_kind not in('training','match') or p_team_key is null or p_day is null or p_day<make_date(season,7,1) or p_day>make_date(season+1,6,30) then raise exception 'Revisa la fecha, el equipo y la sesión';end if;
 select * into saved from bm_pinto.coach_sessions_182 where season_year=season and team_key=p_team_key and day=p_day and kind=p_kind;
 if found then return jsonb_build_object('date',p_day,'kind',p_kind,'team_key',p_team_key,'team_name',saved.team_name,'version',saved.version,'saved_at',saved.saved_at,'cancelled',saved.cancelled_at is not null,'cancel_reason',saved.cancel_reason,'players',saved.players);end if;
 select min(team_name),jsonb_agg(jsonb_build_object('key',key,'name',name,'dorsal',dorsal,'present',false,'note','') order by name,key) into label,roster from bm_pinto.coach_roster_182 where team_key=p_team_key and start_date<=p_day;
 if roster is null then raise exception 'Este equipo no tiene jugadores en esa fecha';end if;
 if jsonb_array_length(roster)>250 then raise exception 'Revisa el tamaño de la plantilla';end if;
 return jsonb_build_object('date',p_day,'kind',p_kind,'team_key',p_team_key,'team_name',label,'version',0,'saved_at',null,'cancelled',false,'cancel_reason','','players',roster);
end;$$;
create or replace function public.bm_pinto_coach_save_session_182(p_team_key text,p_day date,p_kind text,p_expected integer,p_players jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=bm_pinto.require_coach_179();season integer;current_session jsonb;clean jsonb;revision integer;stamp timestamptz:=now();
begin
 select start_year into season from bm_pinto.campaign_release_state where singleton;
 if p_day is null or p_day>(now() at time zone 'Europe/Madrid')::date then raise exception 'No se puede guardar asistencia futura';end if;
 perform pg_advisory_xact_lock(hashtextextended(jsonb_build_array(season,p_team_key,p_day,p_kind)::text,182));
 current_session:=public.bm_pinto_coach_attendance_session_182(p_team_key,p_day,p_kind);revision:=(current_session->>'version')::integer;
 if p_expected is null or p_expected<>revision or (current_session->>'cancelled')::boolean then raise exception 'La sesión ha cambiado o está cancelada. Vuelve a consultarla.' using errcode='PT409';end if;
 if p_players is null or jsonb_typeof(p_players)<>'array' then raise exception 'Lista inválida';end if;
 if jsonb_array_length(p_players)<>jsonb_array_length(current_session->'players') then raise exception 'La plantilla ha cambiado. Vuelve a cargarla.' using errcode='PT409';end if;
 if exists(select 1 from jsonb_array_elements(p_players)p where jsonb_typeof(p)<>'object' or jsonb_typeof(p->'key') is distinct from 'string' or jsonb_typeof(p->'present') is distinct from 'boolean' or (p?'note' and jsonb_typeof(p->'note') is distinct from 'string') or length(coalesce(p->>'note',''))>500 or not exists(select 1 from jsonb_array_elements(current_session->'players')r where r->>'key'=p->>'key')) or (select count(distinct p->>'key') from jsonb_array_elements(p_players)p)<>jsonb_array_length(p_players) then raise exception 'Revisa los jugadores y las notas';end if;
 select jsonb_agg(jsonb_build_object('key',r->>'key','name',r->>'name','dorsal',r->'dorsal','present',(p->>'present')::boolean,'note',btrim(coalesce(p->>'note',''))) order by r->>'name',r->>'key') into clean from jsonb_array_elements(current_session->'players')r join jsonb_array_elements(p_players)p on p->>'key'=r->>'key';
 insert into bm_pinto.coach_sessions_182(season_year,team_key,day,kind,team_name,players,version,saved_by,saved_at) values(season,p_team_key,p_day,p_kind,current_session->>'team_name',clean,revision+1,actor,stamp)
 on conflict(season_year,team_key,day,kind) do update set players=excluded.players,version=excluded.version,saved_by=actor,saved_at=stamp;
 insert into bm_pinto.coach_session_audit_182 values(season,p_team_key,p_day,p_kind,revision+1,'saved',clean,actor,stamp,'');
 return public.bm_pinto_coach_attendance_session_182(p_team_key,p_day,p_kind);
end;$$;
create or replace function public.bm_pinto_coach_cancel_session_182(p_team_key text,p_day date,p_kind text,p_expected integer,p_cancelled boolean,p_reason text) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=bm_pinto.require_coach_179();season integer;saved bm_pinto.coach_sessions_182;stamp timestamptz:=now();
begin
 select start_year into season from bm_pinto.campaign_release_state where singleton;
 if p_cancelled is null or p_reason is null or length(btrim(p_reason)) not between 1 and 300 then raise exception 'Indica un motivo (máximo 300 caracteres)';end if;
 perform pg_advisory_xact_lock(hashtextextended(jsonb_build_array(season,p_team_key,p_day,p_kind)::text,182));
 select * into saved from bm_pinto.coach_sessions_182 where season_year=season and team_key=p_team_key and day=p_day and kind=p_kind for update;
 if not found then raise exception 'La sesión no está guardada';end if;
 if p_expected is null or saved.version<>p_expected then raise exception 'La sesión ha cambiado. Vuelve a consultarla.' using errcode='PT409';end if;
 if (saved.cancelled_at is not null)=p_cancelled then return public.bm_pinto_coach_attendance_session_182(p_team_key,p_day,p_kind);end if;
 update bm_pinto.coach_sessions_182 set version=version+1,cancelled_at=case when p_cancelled then stamp else null end,cancelled_by=case when p_cancelled then actor else null end,cancel_reason=case when p_cancelled then btrim(p_reason) else '' end where season_year=season and team_key=p_team_key and day=p_day and kind=p_kind;
 insert into bm_pinto.coach_session_audit_182 values(season,p_team_key,p_day,p_kind,saved.version+1,case when p_cancelled then 'cancelled' else 'restored' end,saved.players,actor,stamp,btrim(p_reason));
 return public.bm_pinto_coach_attendance_session_182(p_team_key,p_day,p_kind);
end;$$;
create or replace function public.bm_pinto_coach_session_history_182(p_team_key text,p_month date,p_kind text default 'all',p_include_cancelled boolean default false) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare season integer;first_day date;last_day date;result jsonb;
begin
 perform bm_pinto.require_coach_179();select start_year into season from bm_pinto.campaign_release_state where singleton;
 if p_month is null or p_team_key is null or p_kind is null or p_kind not in('all','training','match') or p_include_cancelled is null then raise exception 'Revisa el periodo y el tipo de sesión';end if;
 first_day:=date_trunc('month',p_month)::date;last_day:=(first_day+interval '1 month')::date;
 if first_day<make_date(season,7,1) or first_day>=make_date(season+1,7,1) then raise exception 'Elige un mes de esta temporada';end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',s.day::text||':'||s.kind,'date',s.day,'kind',s.kind,'version',s.version,'saved_at',s.saved_at,'cancelled',s.cancelled_at is not null,'cancel_reason',s.cancel_reason,'players',(
 select jsonb_agg(jsonb_build_object('key',coalesce(r.key,p->>'key'),'name',p->>'name','dorsal',p->'dorsal','present',p->'present','note',p->>'note') order by p->>'name') from jsonb_array_elements(s.players)p left join bm_pinto.coach_attendance_roster_181 r on p->>'key'=any(r.aliases))) order by s.day,s.kind),'[]'::jsonb) into result from bm_pinto.coach_sessions_182 s
 where s.season_year=season and s.team_key=p_team_key and s.day>=first_day and s.day<last_day and (p_kind='all' or s.kind=p_kind) and (p_include_cancelled or s.cancelled_at is null);
 return jsonb_build_object('month',first_day,'sessions',result);
end;$$;

-- Compatibilidad con una pantalla anterior que siga abierta: actúa solo sobre
-- entrenamientos. El cliente nuevo usa los RPC 182 con tipo explícito.
create or replace function public.bm_pinto_coach_attendance_day(p_team_key text,p_day date) returns jsonb language sql stable security definer set search_path='' as $$select public.bm_pinto_coach_attendance_session_182(p_team_key,p_day,'training');$$;
create or replace function public.bm_pinto_coach_save_attendance(p_team_key text,p_day date,p_expected integer,p_players jsonb) returns jsonb language sql security definer set search_path='' as $$select public.bm_pinto_coach_save_session_182(p_team_key,p_day,'training',p_expected,p_players);$$;
create or replace function public.bm_pinto_coach_attendance_history(p_team_key text,p_month date) returns jsonb language sql stable security definer set search_path='' as $$select public.bm_pinto_coach_session_history_182(p_team_key,p_month,'training',false);$$;

revoke all on function public.bm_pinto_coach_teams_182(),public.bm_pinto_coach_roster_182(text,integer,integer),public.bm_pinto_coach_find_players_182(text,text),public.bm_pinto_coach_set_member_182(text,text,boolean,integer,date),public.bm_pinto_coach_attendance_session_182(text,date,text),public.bm_pinto_coach_save_session_182(text,date,text,integer,jsonb),public.bm_pinto_coach_cancel_session_182(text,date,text,integer,boolean,text),public.bm_pinto_coach_session_history_182(text,date,text,boolean) from public,anon,authenticated;
grant execute on function public.bm_pinto_coach_teams_182(),public.bm_pinto_coach_roster_182(text,integer,integer),public.bm_pinto_coach_find_players_182(text,text),public.bm_pinto_coach_set_member_182(text,text,boolean,integer,date),public.bm_pinto_coach_attendance_session_182(text,date,text),public.bm_pinto_coach_save_session_182(text,date,text,integer,jsonb),public.bm_pinto_coach_cancel_session_182(text,date,text,integer,boolean,text),public.bm_pinto_coach_session_history_182(text,date,text,boolean) to authenticated;
notify pgrst,'reload schema';
commit;
