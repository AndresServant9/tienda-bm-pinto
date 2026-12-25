-- 234. La ficha y el histórico comparten dorsales por identidad y temporada.
-- Conserva el documento del archivo y el teléfono del jugador de la 218.
begin;
set local lock_timeout='4s';
do $pre$
begin
 if to_regclass('bm_pinto.player_data_source_205') is null
    or to_regprocedure('public.bm_pinto_edit_player_218(uuid,integer,jsonb,text,boolean)') is null
    or not exists (
      select 1 from pg_proc
      where oid=to_regprocedure('public.bm_pinto_player_data_options_205(text)')
        and md5(replace(prosrc,E'\r\n',E'\n')) in
          ('a52d5b0f4c9d9c77e10e3b729d609551','7e0facec6e1ba6d44fe5cb13c1181d65')
    ) then
   raise exception 'Revisa la vista de jugadores y las versiones 206 y 218 antes de aplicar la 234.';
 end if;
end;$pre$;

create or replace view bm_pinto.player_data_source_205 with (security_invoker=true) as
with history as (
 select h.*,count(*) over(partition by source_row) row_uses from bm_pinto.registration_history h where h.is_current
), source as materialized (
 select coalesce('p:'||l.player_id::text,'r:'||r.id::text||':'||(s.ordinality-1)::text) key,
  bm_pinto.registration_year_190(r.id)::text||'/'||(bm_pinto.registration_year_190(r.id)+1)::text season,
  l.player_id,r.id registration_id,(s.ordinality-1)::integer player_index,null::integer history_row,
  coalesce(nullif(p.full_name,''),s.value->>'name') name,
  coalesce(bm_pinto.coach_birth_179(d.details->'players'->(s.ordinality-1)::integer->>'birth'),p.birth) birth,
  case when s.value->>'team'='national' then 'Primera Nacional' else s.value->>'category' end category,
  s.value->>'division' division,
  d.details->'players'->(s.ordinality-1)::integer->>'playerId' player_document,
  d.details->'players'->(s.ordinality-1)::integer->>'guardianId' guardian_document,
  d.details->'contact'->>'name' contact_name,d.details->'contact'->>'email' email,coalesce(d.details->'players'->(s.ordinality-1)::integer->>'phone',d.details->'contact'->>'phone') phone,
  d.details->'family'->'additional' extra_contact,
  null::text archive_document,'application'::text source,'active'::text state,
  r.received_at changed_at,0 priority,null::text source_player_key
 from bm_pinto.registration_tests r
 cross join lateral jsonb_array_elements(case when jsonb_typeof(r.summary->'players')='array' then r.summary->'players' else '[]'::jsonb end) with ordinality s(value,ordinality)
 left join bm_pinto.registration_test_details d on d.registration_id=r.id
 left join bm_pinto.family_registration_players l on l.registration_id=r.id and l.player_index=s.ordinality-1
 left join bm_pinto.family_players p on p.id=l.player_id
 union all
 select coalesce('p:'||p.id::text,'h:'||encode(sha256(convert_to(jsonb_build_array(h.source_spreadsheet,h.source_sheet,h.source_row)::text,'UTF8')),'hex')),
  h.season,p.id,null::uuid,null::integer,
  case when h.row_uses=1 then h.source_row end,
  coalesce(nullif(p.full_name,''),h.profile->>'name'),coalesce(p.birth,bm_pinto.coach_birth_179(h.profile->>'birth')),
  h.profile->>'category',h.profile->>'division',h.profile->>'playerDocument',null::text,h.profile->>'contactName',
  coalesce(nullif(btrim(h.profile->>'contactEmail'),''),h.profile->>'submittedEmail'),h.profile->>'phone',null::jsonb,
  h.profile->>'identifier','archive',coalesce(st.state,'active'),h.imported_at,1,h.player_key
 from history h
 left join bm_pinto.family_history_players l on l.source_row=h.source_row and h.row_uses=1
 left join bm_pinto.family_players p on p.id=l.player_id
 left join bm_pinto.coach_roster_states_180 st on st.season_year=case when h.season ~ '^[0-9]{4}/[0-9]{4}$' then left(h.season,4)::integer end and st.source_player_key=h.player_key
 where h.season ~ '^[0-9]{4}/[0-9]{4}$'
), picked as materialized (
 select distinct on(season,key) * from source where nullif(btrim(name),'') is not null
 order by season,key,priority,changed_at desc nulls last,registration_id,player_index,history_row
), links as (
 -- La inscripción aporta el número de la ficha elegida. Conservamos también
 -- los enlaces históricos de la misma identidad y temporada.
 select p.season,p.key,d.assignment_id
 from picked p join bm_pinto.registration_dorsals d
   on d.registration_id=p.registration_id and d.player_index=p.player_index
 union all
 select x.season,x.key,d.assignment_id
 from source x join bm_pinto.dorsal_player_links d on d.source_player_key=x.source_player_key
), numbers as (
 select l.season,l.key,array_agg(distinct a.number order by a.number) numbers
 from links l join bm_pinto.dorsal_assignments a on a.id=l.assignment_id
  and a.season_year=left(l.season,4)::integer and a.state='active'
 group by l.season,l.key
), categories as materialized (
 select distinct category,division from picked
), teams as materialized (
 select c.category,c.division,g.team_key,g.team_name
 from categories c cross join lateral bm_pinto.coach_group_179(c.category,c.division) g
)
select s.key,s.season,s.player_id,s.registration_id,s.player_index,s.history_row,s.name,s.birth,
 coalesce(s.category,'') category,
 case lower(bm_pinto.dorsal_name(coalesce(s.division,''))) when 'masculino' then 'male' when 'male' then 'male' when 'femenino' then 'female' when 'female' then 'female' when 'mixed' then 'mixed' when 'mixto' then 'mixed' else 'pending' end division,
 g.team_key,g.team_name,s.state,s.source,
 coalesce(s.player_document,'') player_document,
 case when nullif(btrim(s.guardian_document),'') is not null then coalesce(s.contact_name,'') else '' end guardian_name,
 coalesce(s.guardian_document,'') guardian_document,
 coalesce(s.email,'') email,coalesce(s.phone,'') phone,coalesce(s.contact_name,'') contact_name,
 case when s.source='archive' then 'Contacto del archivo'
  when nullif(btrim(s.guardian_document),'') is not null then 'Padre/Madre/Tutor'
  when s.birth<=(now() at time zone 'Europe/Madrid')::date-interval '18 years' then 'Jugador'
  else 'Contacto de inscripción' end contact_role,
 case when s.source='application' and nullif(btrim(s.guardian_document),'') is not null then coalesce(s.extra_contact->>'name','') else '' end extra_guardian_name,
 case when s.source='application' and nullif(btrim(s.guardian_document),'') is not null then coalesce(s.extra_contact->>'identifier','') else '' end extra_guardian_document,
 case when s.source='application' and nullif(btrim(s.guardian_document),'') is not null then coalesce(s.extra_contact->>'email','') else '' end extra_guardian_email,
 case when s.source='application' and nullif(btrim(s.guardian_document),'') is not null then coalesce(s.extra_contact->>'phone','') else '' end extra_guardian_phone,
 coalesce(s.archive_document,'') archive_document,
 case when nullif(btrim(s.archive_document),'') is not null then 'Titular sin verificar: jugador o responsable' else '' end document_note,
 case when cardinality(n.numbers)=1 then n.numbers[1]::text when cardinality(n.numbers)>1 then 'Revisar' else '' end dorsal
from picked s
left join numbers n on n.season=s.season and n.key=s.key
join teams g on g.category is not distinct from s.category and g.division is not distinct from s.division;

create or replace function public.bm_pinto_player_data_options_205(p_season text default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare season_value text;f jsonb;begin
 perform bm_pinto.require_management_204();
 select coalesce(p_season,start_year::text||'/'||(start_year+1)::text) into season_value from bm_pinto.campaign_release_state where singleton;
 f:=bm_pinto.player_data_filters_205(jsonb_build_object('season',season_value));
 return (with available as materialized (
  select season,team_key,team_name,birth from bm_pinto.player_data_source_205
 ), selected as materialized (
  select team_key,team_name,birth from available where season=season_value
 )
 select jsonb_build_object('season',season_value,
  'seasons',(select jsonb_agg(season order by season desc) from(select distinct season from available union select season_value) s),
  'teams',coalesce((select jsonb_agg(jsonb_build_object('key',team_key,'name',team_name) order by team_name) from(select distinct team_key,team_name from selected)t),'[]'),
  'birth_years',coalesce((select jsonb_agg(birth_year order by birth_year desc) from(select distinct extract(year from birth)::integer as birth_year from selected where birth between date '1900-01-01' and (now() at time zone 'Europe/Madrid')::date)b),'[]')));
end;$$;

-- El proceso de avisos solo necesita localizar las ejecuciones caducadas.
create index if not exists registration_reminder_invoked_at_idx
 on bm_pinto.registration_reminder_dispatch_runs(invoked_at);

commit;
