-- Requiere SQL 182. No modifica ninguna sesión existente al instalarse.
begin;
create or replace function public.bm_pinto_coach_roster_182(p_team_key text,p_offset integer default 0,p_limit integer default 50) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin perform bm_pinto.require_coach_179();if p_team_key is null or p_offset is null or p_offset<0 or p_limit is null or p_limit not between 1 and 100 then raise exception 'Revisa el equipo o la página';end if;
 return jsonb_build_object('total',(select count(*) from bm_pinto.coach_roster_182 where team_key=p_team_key),'players',(
 select coalesce(jsonb_agg(jsonb_build_object('key',r.key,'name',r.name,'dorsal',r.dorsal,'dorsal_status',r.dorsal_status,'extra',r.extra,'member_version',r.member_version,'origin_team',r.origin_team,'start_date',r.start_date) order by r.name,r.key),'[]'::jsonb)
 from(select * from bm_pinto.coach_roster_182 where team_key=p_team_key order by name,key limit p_limit offset p_offset)r));end;$$;


create or replace function public.bm_pinto_coach_member_date_183(p_team_key text,p_player_key text,p_expected integer,p_start_date date) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=bm_pinto.require_coach_179();season integer;player bm_pinto.coach_attendance_roster_181;member bm_pinto.coach_team_members_182;
begin
 select start_year into season from bm_pinto.campaign_release_state where singleton;
 if p_start_date is null or p_start_date<make_date(season,7,1) or p_start_date>make_date(season+1,6,30) then raise exception 'Revisa la fecha de incorporación';end if;
 select * into player from bm_pinto.coach_attendance_roster_181 where p_player_key=any(aliases);
 if not found then raise exception 'Jugador no encontrado';end if;
 perform pg_advisory_xact_lock(hashtextextended(jsonb_build_array(season,p_team_key)::text,182));
 select * into member from bm_pinto.coach_team_members_182 where season_year=season and team_key=p_team_key and player_key=any(player.aliases) for update;
 if not found or not member.active then raise exception 'El jugador no está añadido a este equipo';end if;
 if p_expected is null or p_expected<>member.version then raise exception 'La plantilla ha cambiado. Vuelve a consultarla.' using errcode='PT409';end if;
 if member.start_date=p_start_date then return jsonb_build_object('version',member.version,'start_date',member.start_date);end if;
 update bm_pinto.coach_team_members_182 set start_date=p_start_date,version=version+1,changed_by=actor,changed_at=now() where season_year=season and team_key=p_team_key and player_key=member.player_key;
 insert into bm_pinto.coach_team_member_audit_182(season_year,team_key,player_key,active,start_date,version,actor) values(season,p_team_key,member.player_key,true,p_start_date,member.version+1,actor);
 return jsonb_build_object('version',member.version+1,'start_date',p_start_date);
end;$$;
create or replace function public.bm_pinto_coach_player_teams_183(p_player_key text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare season integer;player bm_pinto.coach_attendance_roster_181;
begin
 perform bm_pinto.require_coach_179();select start_year into season from bm_pinto.campaign_release_state where singleton;
 select * into player from bm_pinto.coach_attendance_roster_181 where p_player_key=any(aliases);
 if not found then return '[]'::jsonb;end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('key',t.team_key,'name',t.team_name,'player_key',player.key) order by t.team_name),'[]'::jsonb) from (
 select distinct team_key,team_name from bm_pinto.coach_roster_182 where key=player.key
 union select distinct team_key,team_name from bm_pinto.coach_sessions_182 s where s.season_year=season and exists(select 1 from jsonb_array_elements(s.players)p where p->>'key'=any(player.aliases))
 )t);
end;$$;
create or replace function public.bm_pinto_coach_save_session_183(p_team_key text,p_day date,p_kind text,p_expected integer,p_players jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=bm_pinto.require_coach_179();season integer;current_session jsonb;clean jsonb;revision integer;stamp timestamptz:=now();
begin
 select start_year into season from bm_pinto.campaign_release_state where singleton;
 if p_day is null or p_day>(now() at time zone 'Europe/Madrid')::date then raise exception 'No se puede guardar asistencia futura';end if;
 perform pg_advisory_xact_lock(hashtextextended(jsonb_build_array(season,p_team_key,p_day,p_kind)::text,182));
 current_session:=public.bm_pinto_coach_attendance_session_182(p_team_key,p_day,p_kind);revision:=(current_session->>'version')::integer;
 if p_expected is null or p_expected<>revision or (current_session->>'cancelled')::boolean then raise exception 'La sesión ha cambiado o está cancelada. Vuelve a consultarla.' using errcode='PT409';end if;
 if p_players is null or jsonb_typeof(p_players)<>'array' then raise exception 'Lista inválida';end if;
 -- Preserve every saved entry. Only explicitly submitted, currently eligible additions may join this one session.
 if jsonb_array_length(p_players)>250 then raise exception 'Revisa el tamaño de la lista';end if;
 current_session:=jsonb_set(current_session,'{players}',(current_session->'players')||coalesce((
 select jsonb_agg(jsonb_build_object('key',r.key,'name',r.name,'dorsal',r.dorsal,'present',false,'note','') order by r.name,r.key)
 from bm_pinto.coach_roster_182 r where r.team_key=p_team_key and r.start_date<=p_day
 and exists(select 1 from jsonb_array_elements(p_players)p where p->>'key'=r.key)
 and not exists(select 1 from jsonb_array_elements(current_session->'players')p where p->>'key'=any(r.aliases))
 ),'[]'::jsonb));
 if jsonb_array_length(p_players)<>jsonb_array_length(current_session->'players') then raise exception 'La plantilla ha cambiado. Vuelve a cargarla.' using errcode='PT409';end if;
 if exists(select 1 from jsonb_array_elements(p_players)p where jsonb_typeof(p)<>'object' or jsonb_typeof(p->'key') is distinct from 'string' or jsonb_typeof(p->'present') is distinct from 'boolean' or (p?'note' and jsonb_typeof(p->'note') is distinct from 'string') or length(coalesce(p->>'note',''))>500 or not exists(select 1 from jsonb_array_elements(current_session->'players')r where r->>'key'=p->>'key')) or (select count(distinct p->>'key') from jsonb_array_elements(p_players)p)<>jsonb_array_length(p_players) then raise exception 'Revisa los jugadores y las notas';end if;
 select jsonb_agg(jsonb_build_object('key',r->>'key','name',r->>'name','dorsal',r->'dorsal','present',(p->>'present')::boolean,'note',btrim(coalesce(p->>'note',''))) order by r->>'name',r->>'key') into clean from jsonb_array_elements(current_session->'players')r join jsonb_array_elements(p_players)p on p->>'key'=r->>'key';
 insert into bm_pinto.coach_sessions_182(season_year,team_key,day,kind,team_name,players,version,saved_by,saved_at) values(season,p_team_key,p_day,p_kind,current_session->>'team_name',clean,revision+1,actor,stamp)
 on conflict(season_year,team_key,day,kind) do update set players=excluded.players,version=excluded.version,saved_by=actor,saved_at=stamp;
 insert into bm_pinto.coach_session_audit_182 values(season,p_team_key,p_day,p_kind,revision+1,'saved',clean,actor,stamp,'');
 return public.bm_pinto_coach_attendance_session_182(p_team_key,p_day,p_kind);
end;$$;

revoke all on function public.bm_pinto_coach_member_date_183(text,text,integer,date),public.bm_pinto_coach_player_teams_183(text),public.bm_pinto_coach_save_session_183(text,date,text,integer,jsonb) from public,anon,authenticated;
grant execute on function public.bm_pinto_coach_member_date_183(text,text,integer,date),public.bm_pinto_coach_player_teams_183(text),public.bm_pinto_coach_save_session_183(text,date,text,integer,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
