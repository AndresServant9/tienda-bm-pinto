-- Copia numerada de supabase/migrations/20261206175740_rendimiento_plantillas_187.sql
-- 187: calcula una sola vez la plantilla filtrada para total y página.
-- Conserva la firma y los permisos de 183. No modifica datos.
begin;
create or replace function public.bm_pinto_coach_roster_182(p_team_key text,p_offset integer default 0,p_limit integer default 50) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 perform bm_pinto.require_coach_179();
 if p_team_key is null or p_offset is null or p_offset<0 or p_limit is null or p_limit not between 1 and 100 then raise exception 'Revisa el equipo o la página';end if;
 return (
  with filtered as materialized(select * from bm_pinto.coach_roster_182 where team_key=p_team_key)
  select jsonb_build_object('total',(select count(*) from filtered),'players',(
   select coalesce(jsonb_agg(jsonb_build_object('key',r.key,'name',r.name,'dorsal',r.dorsal,'dorsal_status',r.dorsal_status,'extra',r.extra,'member_version',r.member_version,'origin_team',r.origin_team,'start_date',r.start_date) order by r.name,r.key),'[]'::jsonb)
   from(select * from filtered order by name,key limit p_limit offset p_offset)r))
 );
end;$$;
revoke all on function public.bm_pinto_coach_roster_182(text,integer,integer) from public,anon,authenticated;
grant execute on function public.bm_pinto_coach_roster_182(text,integer,integer) to authenticated;
-- El listado de equipos no necesita dorsales ni la ficha completa.
-- Proyectar solo estos cuatro campos evita repetir sus subconsultas.
create or replace function public.bm_pinto_coach_teams_182() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=bm_pinto.require_coach_179();
begin
 return (
  with campaign as (
   select start_year y from bm_pinto.campaign_release_state where singleton
  ), base as materialized (
   select team_key,team_name,sort_order,aliases from bm_pinto.coach_attendance_roster_181
  ), roster as (
   select r.team_key,r.team_name,r.sort_order from base r
   union all
   select m.team_key,t.team_name,t.sort_order
   from bm_pinto.coach_team_members_182 m cross join campaign c
   join base r on m.player_key=any(r.aliases)
   join (select distinct team_key,team_name,sort_order from base) t on t.team_key=m.team_key
   where m.season_year=c.y and m.active and r.team_key<>m.team_key
  ), teams as (
   select team_key,team_name,sort_order,count(*) players
   from roster group by team_key,team_name,sort_order
  )
  select jsonb_build_object('season',(select y::text||'/'||(y+1)::text from campaign),
   'teams',(select coalesce(jsonb_agg(jsonb_build_object(
    'key',t.team_key,'name',t.team_name,'players',t.players,
    'favorite',exists(select 1 from bm_pinto.coach_team_favorites f where f.user_id=actor and f.team_key=t.team_key)
   ) order by t.sort_order,t.team_name),'[]'::jsonb) from teams t))
 );
end;$$;
revoke all on function public.bm_pinto_coach_teams_182() from public,anon,authenticated;
grant execute on function public.bm_pinto_coach_teams_182() to authenticated;

-- Los equipos habituales solo se incorporan a un equipo base existente:
-- su nombre puede consultarse directamente sin reconstruir todas las altas.
create or replace function public.bm_pinto_coach_matches_185(p_team_key text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare label text;
begin
 perform bm_pinto.require_coach_179();
 select min(team_name) into label from bm_pinto.coach_roster_179 where team_key=p_team_key;
 if label is null then raise exception 'Revisa el equipo' using errcode='22023';end if;
 return jsonb_build_object('season',(select start_year::text||'/'||(start_year+1)::text from bm_pinto.campaign_release_state where singleton),
  'groups',jsonb_build_array(bm_pinto.match_group_185(p_team_key,label,false,null)));
end;$$;
revoke all on function public.bm_pinto_coach_matches_185(text) from public,anon,authenticated;
grant execute on function public.bm_pinto_coach_matches_185(text) to authenticated;
notify pgrst,'reload schema';
commit;
