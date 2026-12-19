-- Margen personal de convocatoria. El entrenador puede dirigir varios equipos.
create table bm_pinto.coach_meeting_leads_220 (
  coach_id uuid not null references auth.users(id) on delete cascade,
  season_year integer not null,
  team_id integer not null,
  minutes integer not null check (minutes between 0 and 1439),
  primary key (coach_id, season_year, team_id),
  foreign key (season_year, team_id)
    references bm_pinto.federation_teams_185(season_year, federation_id) on delete cascade
);
alter table bm_pinto.coach_meeting_leads_220 enable row level security;
revoke all on bm_pinto.coach_meeting_leads_220 from public, anon, authenticated;

-- Sin minutos solo consulta. Nunca modifica convocatorias ni horas de juego.
create function public.bm_pinto_coach_meeting_lead_220(p_team integer, p_minutes integer default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := bm_pinto.require_coach_179();
  season integer;
  lead_minutes integer;
begin
  select t.season_year into season
  from bm_pinto.federation_teams_185 t
  join bm_pinto.campaign_release_state c on c.singleton and c.start_year = t.season_year
  where t.federation_id = p_team;
  if season is null or p_minutes not between 0 and 1439 then
    raise exception 'Revisa el equipo y los minutos de antelación' using errcode = '22023';
  end if;
  if p_minutes is null then
    select minutes into lead_minutes from bm_pinto.coach_meeting_leads_220
    where coach_id = actor and season_year = season and team_id = p_team;
    return coalesce(lead_minutes, 60);
  end if;
  insert into bm_pinto.coach_meeting_leads_220 (coach_id, season_year, team_id, minutes)
  values (actor, season, p_team, p_minutes)
  on conflict (coach_id, season_year, team_id) do update set minutes = excluded.minutes;
  return p_minutes;
end;
$$;
revoke all on function public.bm_pinto_coach_meeting_lead_220(integer, integer) from public, anon, authenticated;
grant execute on function public.bm_pinto_coach_meeting_lead_220(integer, integer) to authenticated;
notify pgrst, 'reload schema';
