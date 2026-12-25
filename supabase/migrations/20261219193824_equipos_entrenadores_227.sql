-- El identificador 0 representa una categoría sin equipo federado.
create function bm_pinto.team_access_227(k text, fid int default null, yr int default null)
returns boolean language sql stable security definer set search_path='' as $$
 select public.bm_pinto_is_admin() is true or exists(
 select from bm_pinto.stats_team_readers_224 a join bm_pinto.coach_accounts c on c.user_id=a.reader_id and c.active
 where a.reader_id=auth.uid() and (k is null or a.team=k) and (fid is null or a.federation=fid)
 and a.season=coalesce(yr,(select start_year from bm_pinto.campaign_release_state where singleton)))
$$;
revoke all on function bm_pinto.team_access_227(text,int,int) from public,anon,authenticated;

create function public.bm_pinto_assignments_227(p_season int default null,p_team text default null,p_fid int default null,p_coach uuid default null,p_add boolean default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare yr int; catalog jsonb;
begin
 if public.bm_pinto_is_admin() is distinct from true then raise exception 'Solo administración' using errcode='42501';end if;
 select coalesce(p_season,start_year) into strict yr from bm_pinto.campaign_release_state where singleton;
 with names as (select team_key,min(team_name) label from bm_pinto.coach_roster_179 group by team_key),
 teams as (
 select f.team_key k,f.federation_id fid,coalesce(n.label,f.federation_name)||' · '||f.variant label
 from bm_pinto.federation_teams_185 f left join names n using(team_key) where f.season_year=yr
 union all select team_key,0,label from names n where yr=(select start_year from bm_pinto.campaign_release_state where singleton)
 and not exists(select from bm_pinto.federation_teams_185 f where f.team_key=n.team_key and f.season_year=yr))
 select coalesce(jsonb_agg(to_jsonb(t) order by label),'[]') into catalog from teams t;
 if p_add is not null then
  if p_add then
   if not exists(select from jsonb_array_elements(catalog) t where t->>'k'=p_team and (t->>'fid')::int=p_fid)
    or not exists(select from bm_pinto.coach_accounts where user_id=p_coach and active)
    then raise exception 'Revisa el equipo y el rol de entrenador';end if;
   insert into bm_pinto.stats_team_readers_224 values(p_coach,p_team,yr,p_fid) on conflict do nothing;
  else
   delete from bm_pinto.stats_team_readers_224 where reader_id=p_coach and season=yr and team=p_team and federation=p_fid;
  end if;
 end if;
 return jsonb_build_object('year',yr,'teams',catalog,
 'years',(select jsonb_agg(y order by y desc) from (select season_year y from bm_pinto.federation_teams_185 union select start_year from bm_pinto.campaign_release_state where singleton union select season from bm_pinto.stats_team_readers_224) x),
 'coaches',(select coalesce(jsonb_agg(jsonb_build_object('id',u.id,'email',u.email,'name',coalesce(u.raw_user_meta_data->>'full_name',u.email),'active',coalesce(c.active,false),
 'assigned',(select coalesce(jsonb_agg(jsonb_build_object('k',a.team,'fid',a.federation)),'[]') from bm_pinto.stats_team_readers_224 a where a.reader_id=u.id and a.season=yr)) order by u.email),'[]')
 from auth.users u left join bm_pinto.coach_accounts c on c.user_id=u.id where c.active or exists(select from bm_pinto.stats_team_readers_224 a where a.reader_id=u.id and a.season=yr)));
end $$;
revoke all on function public.bm_pinto_assignments_227(int,text,int,uuid,boolean) from public,anon;
grant execute on function public.bm_pinto_assignments_227(int,text,int,uuid,boolean) to authenticated;

-- Proteger también las llamadas directas de clientes anteriores.
do $$
declare f record; src text; updated text; guard text;
begin
 for f in select p.oid,p.proname,p.proargnames from pg_proc p where p.pronamespace='public'::regnamespace and p.prolang=(select oid from pg_language where lanname='plpgsql')
 and (p.proname like 'bm_pinto_coach_%' or p.proname='bm_pinto_save_stats_210') loop
  src:=pg_get_functiondef(f.oid);updated:=src;guard:=null;
  if f.proname in ('bm_pinto_coach_teams','bm_pinto_coach_teams_182') then
   updated:=replace(src,'from teams t)','from teams t where bm_pinto.team_access_227(t.team_key))');
  elsif f.proname='bm_pinto_coach_player_teams_183' then
   updated:=replace(src,')t);',')t where bm_pinto.team_access_227(t.team_key));');
  elsif f.proname='bm_pinto_save_stats_210' then guard:='p_team,p_federation,p_season';
  elsif 'p_team_key'=any(f.proargnames) then guard:='p_team_key';
  elsif 'p_team'=any(f.proargnames) then guard:='null,p_team';
  else continue;end if;
  if guard is not null then
   updated:=regexp_replace(src,'\mbegin\M','begin if not bm_pinto.team_access_227('||guard||') then raise exception ''Equipo no asignado'' using errcode=''42501'';end if;','i');
  end if;
  if updated=src then raise exception 'Revisar %',f.proname;end if;
  execute updated;
 end loop;
end $$;

create or replace function public.bm_pinto_coach_matches_185(p_team_key text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare label text; grp jsonb;
begin
 perform bm_pinto.require_coach_179();
 if p_team_key is null or not bm_pinto.team_access_227(p_team_key) then raise exception 'Equipo no asignado' using errcode='42501';end if;
 select min(team_name) into label from bm_pinto.coach_roster_179 where team_key=p_team_key;
 grp:=bm_pinto.match_group_185(p_team_key,label,false,null);
 grp:=jsonb_set(grp,'{teams}',(select coalesce(jsonb_agg(t),'[]') from jsonb_array_elements(grp->'teams') t where bm_pinto.team_access_227(p_team_key,(t->>'id')::int)));
 return jsonb_build_object('season',(select start_year::text||'/'||(start_year+1)::text from bm_pinto.campaign_release_state where singleton),'groups',jsonb_build_array(grp));
end $$;
create or replace function public.bm_pinto_stats_210(p_team text,p_season int default null,p_federation int default null,p_fixture text default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=bm_pinto.require_coach_179(); yr int; allowed boolean:=false;
begin
 select start_year into strict yr from bm_pinto.campaign_release_state where singleton;
 allowed:=bm_pinto.team_access_227(p_team,p_federation,coalesce(p_season,yr));
 if p_fixture is not null and not allowed then raise exception 'Equipo no asignado' using errcode='42501';end if;
 return (with visible as (
 select s.* from bm_pinto.stats_210 s where s.team=p_team and
 bm_pinto.team_access_227(s.team,s.federation,s.season)
 and (p_fixture is null or s.owner_id=actor or (coalesce(s.sheet->>'finished','false')<>'true' and coalesce(s.sheet#>>'{live,finished}','false')<>'true')))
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
