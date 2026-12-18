begin;
create table bm_pinto.player_edit_audit_218(id bigint generated always as identity primary key,player_key text not null,actor uuid not null references auth.users(id),changed_at timestamptz not null default now(),before_data jsonb not null,after_data jsonb not null);
alter table bm_pinto.player_edit_audit_218 enable row level security;
revoke all on bm_pinto.player_edit_audit_218 from public,anon,authenticated;
revoke all on sequence bm_pinto.player_edit_audit_218_id_seq from public,anon,authenticated;
create function public.bm_pinto_edit_player_218(p_player_id uuid default null,p_history_row integer default null,p_values jsonb default null,p_expected text default null,p_review boolean default false) returns jsonb language plpgsql security definer set search_path='' as $$
declare t jsonb;p bm_pinto.family_players;h bm_pinto.registration_history;old jsonb;v jsonb;s jsonb;d jsonb;a jsonb;keys text[];ids uuid[];y integer;b date;ident text;r record;birth_changed boolean;review_needed boolean;actor uuid;begin
 perform bm_pinto.require_management_204();actor:=bm_pinto.verified_family_user();perform pg_advisory_xact_lock(140026);
 t:=bm_pinto.withdrawal_target_214(p_player_id,p_history_row);y:=(t->>'season_year')::integer;keys:=array(select jsonb_array_elements_text(t->'aliases'));
 if p_player_id is null then select player_id into p_player_id from bm_pinto.family_history_players where source_row=p_history_row;end if;
 if p_player_id is not null then select * into strict p from bm_pinto.family_players where id=p_player_id for update;s:=coalesce(p.profile->'sports','{}');d:=coalesce(p.profile->'details','{}');a:=coalesce(p.profile->'archive','{}');
 else select * into strict h from bm_pinto.registration_history where source_row=p_history_row and is_current and season=y::text||'/'||(y+1)::text for update;s:='{}';d:='{}';a:=h.profile;end if;
 old:=jsonb_build_object('name',coalesce(p.full_name,a->>'name'),'birth',coalesce(p.birth::text,a->>'birth'),'document',coalesce(d->>'playerId',a->>'playerDocument',''),'address',coalesce(d->>'address',a->>'address',''),'town',coalesce(d->>'town',a->>'town',''),'phone',coalesce(d->>'phone',a->>'phone',p.profile->'contact'->>'phone',''),'category',coalesce(s->>'category',a->>'category',''),'division',coalesce(s->>'division',a->>'division',''),'team',coalesce(s->>'team',case when coalesce(a->>'category','') ilike '%nacional%' then 'national' else 'standard' end),'shirt',coalesce(s->'equipment'->>'shirt',a->>'shirt',''),'trousers',coalesce(s->'equipment'->>'trousers',a->>'trousers',''),'printName',coalesce(s->'equipment'->>'printName',a->>'printName',''));
 if p_values is null then return jsonb_build_object('values',old,'revision',md5(old::text),'season',y,'archive_document',a->>'identifier');end if;
 if p_expected is distinct from md5(old::text) then raise exception 'La ficha ha cambiado. Vuelve a abrir la edición.' using errcode='PT409';end if;
 if jsonb_typeof(p_values)<>'object' or exists(select 1 from jsonb_each(p_values) x where not old?x.key or jsonb_typeof(x.value)<>'string' or length(x.value#>>'{}')>180) or not p_values?&array['name','birth','category','division','team'] then raise exception 'Datos no válidos' using errcode='PT422';end if;
 select jsonb_object_agg(key,btrim(value#>>'{}')) into v from jsonb_each(old||p_values);
 b:=bm_pinto.coach_birth_179(v->>'birth');if b is null or b<date '1900-01-01' or b>(now() at time zone 'Europe/Madrid')::date or length(v->>'name') not between 2 and 120 then raise exception 'Revisa nombre y fecha de nacimiento' using errcode='PT422';end if;
 if v->>'division' not in('male','female') or v->>'team' not in('standard','national') or v->>'category' not in('Prebenjamín','Benjamín','Alevín','Infantil','Cadete','Juvenil','Sénior') then raise exception 'Selecciona categoría, rama y equipo' using errcode='PT422';end if;
 if v->>'team'='national' and (v->>'category'<>'Sénior' or v->>'division'<>'male') then raise exception 'Primera Nacional corresponde a Sénior masculino' using errcode='PT422';end if;
 if nullif(v->>'document','') is not null and not bm_pinto.valid_account_identifier_196(v->>'document') then raise exception 'DNI/NIE incorrecto. Revisa número y letra.' using errcode='PT422';end if;
 v:=jsonb_set(v,'{document}',to_jsonb(upper(regexp_replace(v->>'document','[[:space:].-]','','g'))));
 review_needed:=(old->>'birth',old->>'category',old->>'division',old->>'team') is distinct from (v->>'birth',v->>'category',v->>'division',v->>'team');if review_needed and p_review is distinct from true then raise exception 'Confirma la revisión del cambio deportivo' using errcode='PT422';end if;
 select array_agg(distinct aa.id) into ids from bm_pinto.dorsal_assignments aa where aa.season_year>=y and aa.state<>'released' and (exists(select 1 from bm_pinto.registration_dorsals rd join bm_pinto.family_registration_players l on l.registration_id=rd.registration_id and l.player_index=rd.player_index where rd.assignment_id=aa.id and ('p:'||l.player_id::text)=any(keys)) or exists(select 1 from bm_pinto.dorsal_player_links dl join bm_pinto.registration_history hh on hh.player_key=dl.source_player_key where dl.assignment_id=aa.id and ('h:'||encode(sha256(convert_to(jsonb_build_array(hh.source_spreadsheet,hh.source_sheet,hh.source_row)::text,'UTF8')),'hex'))=any(keys)));
 if exists(select 1 from bm_pinto.registration_dorsals rd join bm_pinto.family_registration_players l on l.registration_id=rd.registration_id and l.player_index=rd.player_index where rd.assignment_id=any(ids) and not ('p:'||l.player_id::text)=any(keys)) then raise exception 'El dorsal tiene otra ficha vinculada. Revisa la relación antes de editar.' using errcode='PT409';end if;
 birth_changed:=extract(year from b) is distinct from extract(year from bm_pinto.coach_birth_179(old->>'birth')) or v->>'division' is distinct from lower(case old->>'division' when 'Masculino' then 'male' when 'Femenino' then 'female' else old->>'division' end);
 if birth_changed and exists(select 1 from bm_pinto.dorsal_assignments aa join bm_pinto.dorsal_assignments other on other.season_year=aa.season_year and other.number=aa.number and other.state<>'released' and not other.id=any(ids) where aa.id=any(ids) and bm_pinto.dorsal_collision(extract(year from b)::int,extract(year from b)::int,v->>'division',other.birth_min,other.birth_max,other.division,aa.season_year)) then raise exception 'El cambio entra en conflicto con otro dorsal. Revisa el número antes de guardar.' using errcode='PT409';end if;
 if birth_changed then update bm_pinto.dorsal_assignments set birth_min=extract(year from b)::int,birth_max=extract(year from b)::int,division=v->>'division' where id=any(ids);end if;
 update bm_pinto.dorsal_assignments set player_name=v->>'name' where id=any(ids);
 update bm_pinto.dorsal_player_links set canonical_name=v->>'name',birth=b where assignment_id=any(ids);
 s:=s||jsonb_build_object('name',v->>'name','category',v->>'category','division',v->>'division','team',v->>'team','equipment',coalesce(s->'equipment','{}')||jsonb_build_object('shirt',v->>'shirt','trousers',v->>'trousers','printName',v->>'printName'));
 d:=d||jsonb_build_object('birth',b,'playerId',v->>'document','address',v->>'address','town',v->>'town','phone',v->>'phone');
 a:=a||jsonb_build_object('name',v->>'name','birth',b,'playerDocument',v->>'document','address',v->>'address','town',v->>'town','phone',v->>'phone','category',case when v->>'team'='national' then 'Primera Nacional' else v->>'category' end,'division',v->>'division','shirt',v->>'shirt','trousers',v->>'trousers','printName',v->>'printName');
 if p_player_id is not null then
 ident:=encode(sha256(convert_to(bm_pinto.dorsal_name(v->>'name')||'|'||b::text,'UTF8')),'hex');
 if exists(select 1 from bm_pinto.family_players where family_id=p.family_id and identity_key=ident and id<>p.id) then raise exception 'Ya existe otra ficha con ese nombre y nacimiento' using errcode='PT409';end if;
 update bm_pinto.family_players set full_name=v->>'name',birth=b,identity_key=ident,profile=profile||jsonb_build_object('sports',s,'details',d,'archive',a) where id=p.id;
 for r in select l.registration_id,l.player_index from bm_pinto.family_registration_players l join bm_pinto.registration_tests rr on rr.id=l.registration_id where l.player_id=p.id and bm_pinto.registration_year_190(rr.id)>=y loop
 update bm_pinto.registration_tests set summary=jsonb_set(summary,array['players',r.player_index::text],(summary->'players'->r.player_index)||jsonb_build_object('name',v->>'name','category',v->>'category','division',v->>'division','team',v->>'team','equipment',s->'equipment')) where id=r.registration_id;
 update bm_pinto.registration_test_details set details=jsonb_set(details,array['players',r.player_index::text],(details->'players'->r.player_index)||d) where registration_id=r.registration_id;
 end loop;
 end if;
 -- source_values y documentos originales permanecen intactos; profile es la ficha normalizada editable.
 update bm_pinto.registration_history hh set profile=profile||a where is_current and left(season,4)::integer>=y and (source_row=p_history_row or exists(select 1 from bm_pinto.family_history_players l where l.player_id=p_player_id and l.source_row=hh.source_row));
 insert into bm_pinto.player_edit_audit_218(player_key,actor,before_data,after_data) values(t->>'key',actor,old,v);
 return jsonb_build_object('values',v,'revision',md5(v::text),'saved',true);
end $$;
revoke all on function public.bm_pinto_edit_player_218(uuid,integer,jsonb,text,boolean) from public,anon,authenticated;
grant execute on function public.bm_pinto_edit_player_218(uuid,integer,jsonb,text,boolean) to authenticated;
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
notify pgrst,'reload schema';commit;
