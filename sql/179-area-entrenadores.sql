-- Requiere SQL 178. Consulta deportiva limitada; no habilita fichas completas.
begin;
create table if not exists bm_pinto.coach_team_favorites (
 user_id uuid not null references auth.users(id) on delete cascade,
 team_key text not null check(length(team_key) between 1 and 80),
 primary key(user_id,team_key)
);
alter table bm_pinto.coach_team_favorites enable row level security;
revoke all on bm_pinto.coach_team_favorites from public,anon,authenticated;
create or replace function bm_pinto.require_coach_179() returns uuid
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if actor is null or not exists(select 1 from auth.users where id=actor and email_confirmed_at is not null)
 or (public.bm_pinto_is_admin() is distinct from true and not exists(select 1 from bm_pinto.coach_accounts where user_id=actor and active)) then
  raise exception 'Esta sección está reservada a entrenadores y administradores del club' using errcode='42501';
 end if;
 return actor;
end;$$;
create or replace function bm_pinto.coach_birth_179(value text) returns date
language plpgsql immutable set search_path='' as $$
begin
 if coalesce(value,'')!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then return null;end if;
 begin return value::date;exception when datetime_field_overflow or invalid_datetime_format then return null;end;
end;$$;
create or replace function bm_pinto.coach_group_179(category text,division text)
returns table(team_key text,team_name text,sort_order integer)
language sql immutable set search_path='' as $$
 with value as(select lower(bm_pinto.dorsal_name(coalesce(category,''))) c,lower(bm_pinto.dorsal_name(coalesce(division,''))) d),
 classified as(select case when c like '%primera nacional%' then 'nacional' when c like 'prebenjamin%' then 'prebenjamin'
 when c like 'benjamin%' then 'benjamin' when c like 'alevin%' then 'alevin' when c like 'infantil%' then 'infantil'
 when c like 'cadete%' then 'cadete' when c like 'juvenil%' then 'juvenil' when c like '%senior%' or c like '%territorial%' then 'senior' else 'revisar' end category,
 case when d in('male','masculino') or c like '%masculino%' then 'male' when d in('female','femenino') or c like '%femenino%' then 'female' else 'pending' end division from value),
 grouped as(select category,case when category in('prebenjamin','benjamin') then 'mixed' else division end division from classified)
 select category||':'||division,
 case category when 'prebenjamin' then 'Prebenjamines' when 'benjamin' then 'Benjamines' when 'alevin' then 'Alevín' when 'infantil' then 'Infantil'
 when 'cadete' then 'Cadete' when 'juvenil' then 'Juvenil' when 'senior' then 'Sénior' when 'nacional' then 'Primera Nacional' else 'Categoría por revisar' end||
 case division when 'male' then ' masculino' when 'female' then ' femenino' when 'pending' then ' · Rama por confirmar' else '' end,
 case category when 'prebenjamin' then 1 when 'benjamin' then 2 when 'alevin' then 3 when 'infantil' then 4 when 'cadete' then 5 when 'juvenil' then 6 when 'senior' then 7 when 'nacional' then 8 else 9 end
 from grouped;
$$;

create or replace view bm_pinto.coach_roster_179 as
 with campaign as(select start_year season_year,start_year::text||'/'||(start_year+1)::text season from bm_pinto.campaign_release_state where singleton),
 source as(
  select coalesce('p:'||link.player_id::text,'h:'||encode(sha256(convert_to(jsonb_build_array(h.source_spreadsheet,h.source_sheet,h.source_row)::text,'UTF8')),'hex')) key,
   h.profile->>'name' name,bm_pinto.coach_birth_179(h.profile->>'birth') birth,h.profile->>'category' category,h.profile->>'division' division,
   h.source_row, null::uuid registration_id,null::integer player_index,1 priority,null::timestamptz received_at
  from bm_pinto.registration_history h cross join campaign c left join bm_pinto.family_history_players link on link.source_row=h.source_row
  where h.is_current and h.season=c.season
  union all
  select 'p:'||p.id::text,p.full_name,p.birth,
   case when r.summary->'players'->f.player_index->>'team'='national' then 'Primera Nacional' else r.summary->'players'->f.player_index->>'category' end,
   r.summary->'players'->f.player_index->>'division',null,f.registration_id,f.player_index,0,r.received_at
  from bm_pinto.family_registration_players f join bm_pinto.family_players p on p.id=f.player_id
  join bm_pinto.registration_tests r on r.id=f.registration_id cross join campaign c
  where bm_pinto.coach_birth_179(r.summary->>'registration_day') between make_date(c.season_year,1,1) and make_date(c.season_year+1,6,30)
 ), picked as(select distinct on(key) * from source where coalesce(btrim(name),'')<>'' order by key,priority,received_at desc nulls last,registration_id),
 numbered as(select p.*,(
  select array_agg(distinct a.number) from bm_pinto.dorsal_assignments a cross join campaign c
  where a.season_year=c.season_year and a.state='active' and (
   exists(select 1 from bm_pinto.registration_dorsals d where d.assignment_id=a.id and d.registration_id=p.registration_id and d.player_index=p.player_index)
   or exists(select 1 from bm_pinto.dorsal_player_links l where l.assignment_id=a.id and l.source_row=p.source_row and l.birth=p.birth and bm_pinto.dorsal_name(l.canonical_name)=bm_pinto.dorsal_name(p.name))
  )) numbers from picked p)
 select n.key,n.name,g.team_key,g.team_name,g.sort_order,
 case when cardinality(n.numbers)=1 then n.numbers[1] else null end dorsal,
 case when cardinality(n.numbers)>1 then 'review' when cardinality(n.numbers)=1 then 'assigned' else 'pending' end dorsal_status
 from numbered n cross join lateral bm_pinto.coach_group_179(n.category,n.division) g;
revoke all on bm_pinto.coach_roster_179 from public,anon,authenticated;
revoke all on function bm_pinto.require_coach_179(),bm_pinto.coach_birth_179(text),bm_pinto.coach_group_179(text,text) from public,anon,authenticated;

create or replace function public.bm_pinto_coach_teams() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=bm_pinto.require_coach_179();result jsonb;
begin
 with teams as(select team_key,team_name,sort_order,count(*) players from bm_pinto.coach_roster_179 group by team_key,team_name,sort_order)
 select jsonb_build_object('season',(select start_year::text||'/'||(start_year+1)::text from bm_pinto.campaign_release_state where singleton),
 'teams',coalesce((select jsonb_agg(jsonb_build_object('key',t.team_key,'name',t.team_name,'players',t.players,'favorite',exists(select 1 from bm_pinto.coach_team_favorites f where f.user_id=actor and f.team_key=t.team_key)) order by t.sort_order,t.team_name) from teams t),'[]'::jsonb)) into result;
 return result;
end;$$;
create or replace function public.bm_pinto_coach_roster(p_team_key text,p_offset integer default 0,p_limit integer default 50) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 perform bm_pinto.require_coach_179();
 if p_team_key is null or length(p_team_key)>80 or p_offset is null or p_offset<0 or p_limit is null or p_limit<1 or p_limit>100 then raise exception 'Revisa el equipo o la página';end if;
 return jsonb_build_object('total',(select count(*) from bm_pinto.coach_roster_179 where team_key=p_team_key),
 'players',coalesce((select jsonb_agg(jsonb_build_object('name',p.name,'dorsal',p.dorsal,'dorsal_status',p.dorsal_status) order by p.name,p.key)
 from(select * from bm_pinto.coach_roster_179 where team_key=p_team_key order by name,key limit p_limit offset p_offset)p),'[]'::jsonb));
end;$$;
create or replace function public.bm_pinto_coach_set_favorite(p_team_key text,p_favorite boolean) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid:=bm_pinto.require_coach_179();
begin
 if p_team_key is null or length(p_team_key) not between 1 and 80 or p_favorite is null then raise exception 'Revisa el equipo';end if;
 if p_favorite then
  if not exists(select 1 from bm_pinto.coach_roster_179 where team_key=p_team_key) then raise exception 'El equipo ya no figura en esta campaña';end if;
  insert into bm_pinto.coach_team_favorites values(actor,p_team_key) on conflict do nothing;
 else delete from bm_pinto.coach_team_favorites where user_id=actor and team_key=p_team_key;end if;
end;$$;
revoke all on function public.bm_pinto_coach_teams(),public.bm_pinto_coach_roster(text,integer,integer),public.bm_pinto_coach_set_favorite(text,boolean) from public,anon,authenticated;
grant execute on function public.bm_pinto_coach_teams(),public.bm_pinto_coach_roster(text,integer,integer),public.bm_pinto_coach_set_favorite(text,boolean) to authenticated;
notify pgrst,'reload schema';
commit;

