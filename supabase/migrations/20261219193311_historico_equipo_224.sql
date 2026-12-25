create table bm_pinto.stats_team_readers_224(
 reader_id uuid not null references auth.users(id) on delete cascade, team text not null, season int not null, federation int not null, primary key(reader_id,team,season,federation));
alter table bm_pinto.stats_team_readers_224 enable row level security;
revoke all on bm_pinto.stats_team_readers_224 from public,anon,authenticated;
create or replace function public.bm_pinto_stats_210(p_team text,p_season int default null,p_federation int default null,p_fixture text default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=bm_pinto.require_coach_179(); yr int; allowed boolean:=false;
begin
 select start_year into strict yr from bm_pinto.campaign_release_state where singleton;
 if p_fixture is not null and p_federation is not null then
  allowed:=exists(select from jsonb_array_elements(public.bm_pinto_coach_teams_182()->'teams') t where t->>'key'=p_team);
 end if;
 return (with visible as (
 select s.* from bm_pinto.stats_210 s where s.team=p_team and
 (s.owner_id=actor or (allowed and s.season=yr and coalesce(s.sheet->>'finished','false')<>'true' and coalesce(s.sheet#>>'{live,finished}','false')<>'true') or (p_fixture is null and exists(
 select from bm_pinto.stats_team_readers_224 a where a.reader_id=actor and a.team=s.team and a.season=s.season and a.federation=s.federation))
 or (p_fixture is null and exists(
 select from bm_pinto.stats_readers_210 a where a.reader_id=actor and a.owner_id=s.owner_id
 and a.team=s.team and a.season=s.season and a.federation=s.federation))))
 select jsonb_build_object('current',yr,'blocked',exists(select from bm_pinto.stats_210 x where x.team=p_team and x.season=coalesce(p_season,yr) and x.federation=p_federation and x.fixture=p_fixture and x.owner_id<>actor and (not allowed or x.season<>yr or x.sheet->>'finished'='true' or x.sheet#>>'{live,finished}'='true')),'seasons',(select jsonb_agg(y order by y desc) from
 (select yr y union select season from visible) years),
 'matches',coalesce((select jsonb_agg(jsonb_build_object('fixture',v.fixture,'date',v.day,'title',v.title,'revision',v.revision,
 'players',v.roster,'state',v.sheet,'team',f.variant,'fid',v.federation,'mine',v.owner_id=actor)
 order by v.day desc,v.fixture) from visible v left join bm_pinto.federation_teams_185 f
 on f.season_year=v.season and f.federation_id=v.federation
 where v.season=coalesce(p_season,yr) and (p_federation is null or v.federation=p_federation)
 and (p_fixture is null or v.fixture=p_fixture)),'[]'::jsonb)));
end $$;
notify pgrst,'reload schema';
