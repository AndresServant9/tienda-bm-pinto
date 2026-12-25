create unique index stats_223_fixture on bm_pinto.stats_210(team,season,federation,fixture);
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

create or replace function public.bm_pinto_save_stats_210(p_team text,p_season int,p_federation int,p_fixture text,
 p_day date,p_title text,p_state jsonb,p_revision int)
returns int language plpgsql security definer set search_path='' as $$
declare actor uuid:=bm_pinto.require_coach_179(); players jsonb; rev int; roles jsonb:=p_state->'roles';
begin
 if not exists(select from bm_pinto.campaign_release_state c join bm_pinto.federation_teams_185 f
 on f.season_year=c.start_year where c.singleton and c.start_year=p_season and f.team_key=p_team
 and f.federation_id=p_federation and p_day between make_date(p_season,7,1) and make_date(p_season+1,6,30))
 then raise exception 'Temporada o equipo incorrecto';end if;
 if p_state is null or octet_length(p_state::text)>250000 or not(p_state ?& array['roles','minutes','period','events'])
 or jsonb_typeof(roles)<>'object' or roles='{}' or jsonb_typeof(p_state->'minutes')<>'object'
 or jsonb_typeof(p_state->'events')<>'array' or p_state->'period' not in ('1','2')
 or exists(select from jsonb_each(roles) where value not in ('1','2'))
 or exists(select from jsonb_each(p_state->'minutes') where not (roles ? key) or value::text !~ '^([0-9]|[1-9][0-9]|1[01][0-9]|120)$')
 or exists(select from jsonb_array_elements(p_state->'events') a where jsonb_array_length(a)<>3
 or jsonb_typeof(a->0)<>'string' or not (roles ? (a->>0)) or (a->1)::text !~ '^[0-9]$'
 or a->2 not in ('1','2') or (a->>1 in ('8','9') and roles->(a->>0)<>'2'))
 then raise exception 'Estadísticas incorrectas';end if;
 select jsonb_agg(jsonb_build_object('key',r.key,'name',r.name,'dorsal',r.dorsal) order by r.name)
 into players from bm_pinto.coach_roster_182 r where r.team_key=p_team and roles ? r.key;
 if coalesce(jsonb_array_length(players),0)<>(select count(*) from jsonb_object_keys(roles))
 then raise exception 'Revisa la plantilla';end if;
 if p_revision=0 then
 insert into bm_pinto.stats_210(owner_id,season,team,federation,fixture,day,title,roster,sheet)
 values(actor,p_season,p_team,p_federation,p_fixture,p_day,p_title,players,p_state)
 on conflict do nothing returning revision into rev;
 else
 update bm_pinto.stats_210 set day=p_day,title=p_title,roster=players,sheet=p_state,revision=revision+1,updated_at=now()
 where (owner_id=actor or exists(select from jsonb_array_elements(public.bm_pinto_coach_teams_182()->'teams') t where t->>'key'=p_team))
 and coalesce(sheet->>'finished','false')<>'true' and coalesce(sheet#>>'{live,finished}','false')<>'true'
 and season=p_season and team=p_team and federation=p_federation and fixture=p_fixture
 and revision=p_revision returning revision into rev;
 end if;
 if rev is not null then
  insert into bm_pinto.stats_readers_210(owner_id,reader_id,team,season,federation)
  select owner_id,actor,team,season,federation from bm_pinto.stats_210 where team=p_team and season=p_season and federation=p_federation and fixture=p_fixture and owner_id<>actor on conflict do nothing;
 end if;
 return coalesce(rev,0);
end $$;
revoke all on function public.bm_pinto_stats_210(text,int,int,text),public.bm_pinto_save_stats_210(text,int,int,text,date,text,jsonb,int) from public,anon,authenticated;
grant execute on function public.bm_pinto_stats_210(text,int,int,text),public.bm_pinto_save_stats_210(text,int,int,text,date,text,jsonb,int) to authenticated;
notify pgrst,'reload schema';
