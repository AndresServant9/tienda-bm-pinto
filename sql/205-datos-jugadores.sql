-- Consulta privada para Administrador y Gestión. No modifica fichas ni pedidos.
-- Requiere 190 y 204. Las identidades solo se reúnen mediante vínculos aprobados.
begin;
create table if not exists bm_pinto.player_data_exports_205(
 id bigint generated always as identity primary key,
 actor_id uuid references auth.users(id) on delete set null,
 requested_at timestamptz not null default now(),
 action text not null check(action in('csv','table','column')),
 filters jsonb not null,
 columns text[] not null,
 row_count integer not null check(row_count>=0)
);
alter table bm_pinto.player_data_exports_205 enable row level security;
revoke all on bm_pinto.player_data_exports_205 from public,anon,authenticated;
revoke all on sequence bm_pinto.player_data_exports_205_id_seq from public,anon,authenticated;

create or replace view bm_pinto.player_data_source_205 with (security_invoker=true) as
with history as (
 select h.*,count(*) over(partition by source_row) row_uses from bm_pinto.registration_history h where h.is_current
), source as (
 select coalesce('p:'||l.player_id::text,'r:'||r.id::text||':'||(s.ordinality-1)::text) key,
  bm_pinto.registration_year_190(r.id)::text||'/'||(bm_pinto.registration_year_190(r.id)+1)::text season,
  l.player_id,r.id registration_id,(s.ordinality-1)::integer player_index,null::integer history_row,
  coalesce(nullif(p.full_name,''),s.value->>'name') name,
  coalesce(bm_pinto.coach_birth_179(d.details->'players'->(s.ordinality-1)::integer->>'birth'),p.birth) birth,
  case when s.value->>'team'='national' then 'Primera Nacional' else s.value->>'category' end category,
  s.value->>'division' division,
  d.details->'players'->(s.ordinality-1)::integer->>'playerId' player_document,
  d.details->'players'->(s.ordinality-1)::integer->>'guardianId' guardian_document,
  d.details->'contact'->>'name' contact_name,d.details->'contact'->>'email' email,d.details->'contact'->>'phone' phone,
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
  h.profile->>'category',h.profile->>'division',null::text,null::text,h.profile->>'contactName',
  coalesce(nullif(btrim(h.profile->>'contactEmail'),''),h.profile->>'submittedEmail'),h.profile->>'phone',null::jsonb,
  h.profile->>'identifier','archive',coalesce(st.state,'active'),h.imported_at,1,h.player_key
 from history h
 left join bm_pinto.family_history_players l on l.source_row=h.source_row and h.row_uses=1
 left join bm_pinto.family_players p on p.id=l.player_id
 left join bm_pinto.coach_roster_states_180 st on st.season_year=case when h.season ~ '^[0-9]{4}/[0-9]{4}$' then left(h.season,4)::integer end and st.source_player_key=h.player_key
 where h.season ~ '^[0-9]{4}/[0-9]{4}$'
), picked as (
 select distinct on(season,key) * from source where nullif(btrim(name),'') is not null
 order by season,key,priority,changed_at desc nulls last,registration_id,player_index,history_row
), numbered as (
 select s.*,n.numbers from picked s left join lateral (
  select array_agg(distinct a.number order by a.number) numbers from bm_pinto.dorsal_assignments a
  where a.season_year=left(s.season,4)::integer and a.state='active' and (
   exists(select 1 from bm_pinto.registration_dorsals d where d.assignment_id=a.id and d.registration_id=s.registration_id and d.player_index=s.player_index)
   or exists(select 1 from bm_pinto.dorsal_player_links d join source x on x.key=s.key and x.season=s.season
    where d.assignment_id=a.id and x.source_player_key is not null and d.source_player_key=x.source_player_key)
  )
 ) n on true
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
 case when cardinality(s.numbers)=1 then s.numbers[1]::text when cardinality(s.numbers)>1 then 'Revisar' else '' end dorsal
from numbered s cross join lateral bm_pinto.coach_group_179(s.category,s.division) g;
revoke all on bm_pinto.player_data_source_205 from public,anon,authenticated;

create or replace function bm_pinto.player_data_filters_205(value jsonb) returns jsonb
language plpgsql stable set search_path='' as $$
declare f jsonb:=coalesce(value,'{}');k text;year_value integer;begin
 if jsonb_typeof(f)<>'object' then raise exception 'Revisa los filtros.' using errcode='PT422';end if;
 for k in select jsonb_object_keys(f) loop
  if k not in('season','team','division','birth_year','state','source','query') then raise exception 'Filtro no admitido.' using errcode='PT422';end if;
  if jsonb_typeof(f->k) not in('string','number','null') then raise exception 'Revisa los filtros.' using errcode='PT422';end if;
 end loop;
 if coalesce(f->>'season','')!~'^[0-9]{4}/[0-9]{4}$' then raise exception 'Selecciona la temporada.' using errcode='PT422';end if;
 year_value:=left(f->>'season',4)::integer;
 if year_value not between 2000 and 2100 or right(f->>'season',4)::integer<>year_value+1
  or length(coalesce(f->>'team',''))>80 or length(coalesce(f->>'query',''))>120
  or coalesce(f->>'division','') not in('','male','female','mixed','pending')
  or coalesce(f->>'state','active') not in('active','withdrawn','all')
  or coalesce(f->>'source','') not in('','application','archive')
  or (coalesce(f->>'birth_year','')<>'' and (f->>'birth_year')!~'^(19|20)[0-9]{2}$')
 then raise exception 'Revisa los filtros.' using errcode='PT422';end if;
 return jsonb_build_object('season',f->>'season','team',coalesce(f->>'team',''),'division',coalesce(f->>'division',''),
  'birth_year',coalesce(f->>'birth_year',''),'state',coalesce(f->>'state','active'),'source',coalesce(f->>'source',''),'query',btrim(coalesce(f->>'query','')));
end;$$;
create or replace function bm_pinto.player_data_filtered_205(f jsonb) returns setof bm_pinto.player_data_source_205
language sql stable set search_path='' as $$
 select s.* from bm_pinto.player_data_source_205 s where s.season=f->>'season'
 and (f->>'team'='' or s.team_key=f->>'team') and (f->>'division'='' or s.division=f->>'division')
 and (f->>'birth_year'='' or extract(year from s.birth)::text=f->>'birth_year')
 and (f->>'state'='all' or s.state=f->>'state') and (f->>'source'='' or s.source=f->>'source')
 and (f->>'query'='' or strpos(bm_pinto.dorsal_name(s.name),bm_pinto.dorsal_name(f->>'query'))>0)
$$;
revoke all on function bm_pinto.player_data_filters_205(jsonb),bm_pinto.player_data_filtered_205(jsonb) from public,anon,authenticated;

create or replace function public.bm_pinto_player_data_options_205(p_season text default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare season_value text;f jsonb;begin
 perform bm_pinto.require_management_204();
 select coalesce(p_season,start_year::text||'/'||(start_year+1)::text) into season_value from bm_pinto.campaign_release_state where singleton;
 f:=bm_pinto.player_data_filters_205(jsonb_build_object('season',season_value));
 return (with selected as materialized(select * from bm_pinto.player_data_source_205 where season=season_value)
 select jsonb_build_object('season',season_value,
  'seasons',(select jsonb_agg(season order by season desc) from(select distinct season from bm_pinto.player_data_source_205 union select season_value) s),
  'teams',coalesce((select jsonb_agg(jsonb_build_object('key',team_key,'name',team_name) order by team_name) from(select distinct team_key,team_name from selected)t),'[]'),
  'birth_years',coalesce((select jsonb_agg(birth_year order by birth_year desc) from(select distinct extract(year from birth)::integer as birth_year from selected where birth is not null)b),'[]')));
end;$$;

-- Una única lectura materializada sirve para contar, paginar y exportar el filtro.
-- Las extracciones se auditan; la búsqueda puede ser un nombre y NO se registra.
create or replace function public.bm_pinto_player_data_205(
 p_filters jsonb,p_columns text[] default array['name','birth','team_name','player_document','email','contact_role'],
 p_offset integer default 0,p_limit integer default 25,p_export text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare f jsonb;result jsonb;row_total integer;begin
 perform bm_pinto.require_management_204();
 f:=bm_pinto.player_data_filters_205(p_filters);
 if p_offset is null or p_offset<0 or p_limit is null or p_limit not between 1 and 100
  or p_columns is null or cardinality(p_columns) not between 1 and 23 or array_position(p_columns,null) is not null
  or not p_columns<@array['name','birth','team_name','category','division','dorsal','player_document','guardian_name','guardian_document','email','phone','contact_name','contact_role','extra_guardian_name','extra_guardian_document','extra_guardian_email','extra_guardian_phone','archive_document','document_note','season','source','state']::text[]
  or (select count(distinct c) from unnest(p_columns)c)<>cardinality(p_columns)
  or (p_export is not null and p_export not in('csv','table','column'))
  or (p_export='column' and cardinality(p_columns)<>1)
 then raise exception 'Revisa las columnas o la página.' using errcode='PT422';end if;
 with filtered as materialized(select * from bm_pinto.player_data_filtered_205(f)),
 page as(select * from filtered order by bm_pinto.dorsal_name(name),key limit case when p_export is null then p_limit else 10001 end offset case when p_export is null then p_offset else 0 end)
 select jsonb_build_object('total',(select count(*) from filtered),'offset',case when p_export is null then p_offset else 0 end,'columns',to_jsonb(p_columns),
  'rows',coalesce((select jsonb_agg(jsonb_build_object('key',s.key,'player_id',s.player_id,'registration_id',s.registration_id,'player_index',s.player_index,'history_row',s.history_row)
    ||(select jsonb_object_agg(c,to_jsonb(s)->c) from unnest(p_columns)c) order by bm_pinto.dorsal_name(s.name),s.key) from page s),'[]')) into result;
 row_total:=(result->>'total')::integer;
 if p_export is not null then
  if row_total>10000 then raise exception 'Acota el filtro a un máximo de 10.000 jugadores para exportar.' using errcode='PT422';end if;
  insert into bm_pinto.player_data_exports_205(actor_id,action,filters,columns,row_count)
  values(auth.uid(),p_export,(f-'query')||jsonb_build_object('has_search',f->>'query'<>''),p_columns,row_total);
 end if;
 return result;
end;$$;
revoke all on function public.bm_pinto_player_data_options_205(text),public.bm_pinto_player_data_205(jsonb,text[],integer,integer,text) from public,anon,authenticated;
grant execute on function public.bm_pinto_player_data_options_205(text),public.bm_pinto_player_data_205(jsonb,text[],integer,integer,text) to authenticated;
notify pgrst,'reload schema';
commit;
