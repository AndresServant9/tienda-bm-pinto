-- Repartos iniciales. Solo inscripciones de la aplicación, nunca el archivo antiguo.
-- No crea actividades ni asignaciones al instalarse. Requiere SQL 200 y 190.
begin;
create table if not exists bm_pinto.activity_distribution_batches_201 (
 id uuid primary key default gen_random_uuid(),activity_id uuid not null references bm_pinto.activities_200(id),
 basis text not null check(basis in('player','family')),team_key text not null default '',quantity integer not null check(quantity between 1 and 1000),
 actor uuid not null references auth.users(id),created_at timestamptz not null default now()
);
create index if not exists distribution_batches_201_activity on bm_pinto.activity_distribution_batches_201(activity_id,created_at desc);
create table if not exists bm_pinto.activity_distribution_items_201 (
 id uuid primary key default gen_random_uuid(),batch_id uuid not null references bm_pinto.activity_distribution_batches_201(id),
 party_id uuid not null references bm_pinto.activity_parties_200(id),request_id uuid not null unique references bm_pinto.activity_requests_200(id),
 player_ids uuid[] not null,people jsonb not null,quantity integer not null check(quantity between 1 and 1000)
);
create index if not exists distribution_items_201_batch on bm_pinto.activity_distribution_items_201(batch_id);
create index if not exists distribution_items_201_party on bm_pinto.activity_distribution_items_201(party_id);
create table if not exists bm_pinto.activity_distribution_claims_201 (
 activity_id uuid not null references bm_pinto.activities_200(id),player_id uuid not null references bm_pinto.family_players(id),
 item_id uuid not null references bm_pinto.activity_distribution_items_201(id),primary key(activity_id,player_id)
);
create index if not exists distribution_claims_201_item on bm_pinto.activity_distribution_claims_201(item_id);
do $$declare t text;begin foreach t in array array['activity_distribution_batches_201','activity_distribution_items_201','activity_distribution_claims_201'] loop
 execute format('alter table bm_pinto.%I enable row level security',t);execute format('revoke all on bm_pinto.%I from public,anon,authenticated',t);
end loop;end;$$;

create or replace function bm_pinto.activity_distribution_candidates_201(p_id uuid,p_basis text,p_team text,p_quantity integer) returns jsonb
language sql stable set search_path='' as $$
 with activity as(select * from bm_pinto.activities_200 where id=p_id),
 registered as materialized(
  select distinct on(p.id) p.id,p.full_name,p.birth,p.family_id,p.personal_account,
   g.team_key,g.team_name,
   case when p.birth>(now() at time zone 'Europe/Madrid')::date-interval '18 years' then 'f:'||p.family_id::text
   when p.personal_account is not null then 'u:'||p.personal_account::text end scope_key
  from bm_pinto.family_registration_players link join bm_pinto.family_players p on p.id=link.player_id
  join bm_pinto.registration_tests r on r.id=link.registration_id cross join activity a
  cross join lateral bm_pinto.coach_group_179(case when r.summary->'players'->link.player_index->>'team'='national' then 'Primera Nacional'
    else r.summary->'players'->link.player_index->>'category' end,r.summary->'players'->link.player_index->>'division') g
  where bm_pinto.registration_year_190(r.id)=left(a.season,4)::int
  order by p.id,r.received_at desc,r.id
 ), modern as materialized(select m.* from registered m cross join activity a where cardinality(a.teams)=0 or m.team_key=any(a.teams)),groups as materialized(
  select coalesce(m.scope_key,'unlinked:'||m.id::text) scope_group,min(m.scope_key) scope_key,
   coalesce(max(f.name),min(m.full_name)) label,array_agg(m.id order by m.id) ids,
   jsonb_agg(jsonb_build_object('id',m.id,'name',m.full_name,'team',m.team_key,'team_name',m.team_name) order by m.full_name,m.id) people
  from modern m left join bm_pinto.families f on m.scope_key='f:'||f.id::text group by coalesce(m.scope_key,'unlinked:'||m.id::text)
 ), targets as(
  select 'p:'||m.id::text key,g.scope_key,g.label,array[m.id] ids,g.ids group_ids,
   jsonb_build_array(jsonb_build_object('id',m.id,'name',m.full_name,'team',m.team_key,'team_name',m.team_name)) people
  from modern m join groups g on g.scope_group=coalesce(m.scope_key,'unlinked:'||m.id::text)
  where p_basis='player' and (p_team='' or m.team_key=p_team)
  union all
  select g.scope_group,g.scope_key,g.label,g.ids,g.ids,g.people from groups g
  where p_basis='family' and (p_team='' or exists(select 1 from modern m where m.id=any(g.ids) and m.team_key=p_team))
 ), reviewed as(
  select t.*,case when t.scope_key is null then 'Falta vincular la cuenta propia del jugador adulto'
   when exists(select 1 from bm_pinto.activity_distribution_claims_201 c where c.activity_id=p_id and c.player_id=any(t.ids)) then 'Ya incluido en un reparto inicial'
   when exists(select 1 from bm_pinto.activity_distribution_claims_201 c join bm_pinto.activity_distribution_items_201 i on i.id=c.item_id
    join bm_pinto.activity_distribution_batches_201 b on b.id=i.batch_id where c.activity_id=p_id and c.player_id=any(t.group_ids) and b.basis='family') then 'La familia ya tiene un reparto inicial'
   when exists(select 1 from bm_pinto.activity_parties_200 p where p.activity_id=p_id and p.scope_key=t.scope_key and (
    exists(select 1 from bm_pinto.activity_requests_200 r where r.party_id=p.id and r.status='pending' and not exists(select 1 from bm_pinto.activity_distribution_items_201 i where i.request_id=r.id))
    or exists(select 1 from bm_pinto.activity_movements_200 m where m.party_id=p.id and m.kind='delivery' and not exists(select 1 from bm_pinto.activity_distribution_items_201 i where i.request_id=m.request_id)))) then 'Tiene peticiones o entregas anteriores: revisar individualmente'
   end reason from targets t
 ) select jsonb_build_object('teams',coalesce((select jsonb_agg(jsonb_build_object('key',team_key,'name',team_name) order by team_name) from(select distinct team_key,team_name from modern) t),'[]'),
 'targets',coalesce((select jsonb_agg(jsonb_build_object('key',key,'scope',scope_key,'label',label,'player_ids',ids,'people',people,'quantity',p_quantity,'eligible',reason is null,'reason',reason) order by label,key) from reviewed),'[]'))
$$;

create or replace function public.bm_pinto_activity_distribution_preview_201(p_activity_id uuid,p_basis text default 'family',p_team text default '',p_quantity integer default 10,p_batch_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=bm_pinto.activity_actor_200();a bm_pinto.activities_200;b bm_pinto.activity_distribution_batches_201;result jsonb;begin
 perform bm_pinto.require_coach_179();select * into strict a from bm_pinto.activities_200 where id=p_activity_id;
 if a.mode<>'material' or a.status<>'published' then raise exception 'El reparto requiere una actividad de material publicada' using errcode='PT422';end if;
 if p_basis is null or p_basis not in('family','player') or p_quantity is null or p_quantity not between 1 and 1000 or p_team is null or length(p_team)>80 then raise exception 'Revisa modalidad, equipo y unidades' using errcode='PT422';end if;
 if p_batch_id is null then result:=bm_pinto.activity_distribution_candidates_201(a.id,p_basis,p_team,p_quantity);
 else
  select * into strict b from bm_pinto.activity_distribution_batches_201 where id=p_batch_id and activity_id=a.id;
  result:=jsonb_build_object('teams','[]'::jsonb,'targets',coalesce((select jsonb_agg(jsonb_build_object('key',i.id,'scope',p.scope_key,'label',p.label,'player_ids',i.player_ids,'people',i.people,'quantity',i.quantity,'eligible',r.status='pending','reason',case when r.status<>'pending' then 'Petición ya gestionada: '||r.status end) order by p.label,i.id)
   from bm_pinto.activity_distribution_items_201 i join bm_pinto.activity_parties_200 p on p.id=i.party_id join bm_pinto.activity_requests_200 r on r.id=i.request_id where i.batch_id=b.id),'[]'));
 end if;
 if jsonb_array_length(result->'targets')>1000 then raise exception 'Selecciona un equipo para reducir el reparto' using errcode='PT422';end if;
 result:=result||jsonb_build_object('activity_id',a.id,'season',a.season,'revision',a.revision,'price_cents',a.price_cents,'basis',coalesce(b.basis,p_basis),'quantity',coalesce(b.quantity,p_quantity),'team',coalesce(b.team_key,p_team),'batch_id',p_batch_id,
 'batches',coalesce((select jsonb_agg(to_jsonb(v)) from(select hist.id,hist.basis,hist.team_key,hist.created_at,
  (select coalesce(sum(i.quantity),0) from bm_pinto.activity_distribution_items_201 i join bm_pinto.activity_requests_200 r on r.id=i.request_id where i.batch_id=hist.id and r.status='pending') pending_units,
  (select coalesce(sum(i.quantity),0) from bm_pinto.activity_distribution_items_201 i join bm_pinto.activity_requests_200 r on r.id=i.request_id where i.batch_id=hist.id and r.status='delivered') delivered_units
  from bm_pinto.activity_distribution_batches_201 hist where hist.activity_id=a.id order by hist.created_at desc limit 20)v),'[]'));
 return result||jsonb_build_object('digest',encode(sha256(convert_to(result::text,'UTF8')),'hex'));
end;$$;

create or replace function public.bm_pinto_activity_distribution_apply_201(p_activity_id uuid,p_basis text,p_team text,p_quantity integer,p_action text,p_targets jsonb,p_digest text,p_key uuid,p_batch_id uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
<<distribution_op>>
declare actor uuid:=bm_pinto.activity_actor_200();old bm_pinto.activity_commands_200;payload jsonb;preview jsonb;target jsonb;
 batch uuid:=p_batch_id;party uuid;request uuid;item_id uuid;ids uuid[];pid uuid;units integer:=0;recipients integer:=0;result jsonb;
begin
 perform bm_pinto.require_coach_179();perform pg_advisory_xact_lock(200,1);
 payload:=jsonb_build_object('activity',p_activity_id,'basis',p_basis,'team',p_team,'quantity',p_quantity,'action',p_action,'targets',p_targets,'digest',p_digest,'batch',p_batch_id);
 if octet_length(payload::text)>250000 then raise exception 'La selección es demasiado grande' using errcode='PT422';end if;
 if p_key is null or p_action is null or p_action not in('prepare','deliver') or jsonb_typeof(p_targets) is distinct from 'array' or jsonb_array_length(p_targets) not between 1 and 1000 then raise exception 'Selecciona los destinatarios y la operación' using errcode='PT422';end if;
 select c.* into old from bm_pinto.activity_commands_200 c where c.actor=distribution_op.actor and c.key=p_key;
 if found then if old.command<>'distribution201' or old.payload<>payload then raise exception 'El envío ya se usó para otros datos' using errcode='PT409';end if;return old.result;end if;
 preview:=public.bm_pinto_activity_distribution_preview_201(p_activity_id,p_basis,p_team,p_quantity,p_batch_id);
 if p_digest is distinct from preview->>'digest' then raise exception 'La lista ha cambiado. Calcula el reparto otra vez antes de confirmar' using errcode='PT409';end if;
 if (select count(distinct value) from jsonb_array_elements_text(p_targets))<>jsonb_array_length(p_targets) or exists(
  select 1 from jsonb_array_elements_text(p_targets) wanted where not exists(select 1 from jsonb_array_elements(preview->'targets') t where t->>'key'=wanted and (t->>'eligible')::boolean)) then raise exception 'Hay destinatarios repetidos o que ya no están disponibles' using errcode='PT409';end if;
 if batch is not null and p_action<>'deliver' then raise exception 'Este reparto ya está preparado; solo puedes confirmar su entrega' using errcode='PT422';end if;
 if batch is null then insert into bm_pinto.activity_distribution_batches_201(activity_id,basis,team_key,quantity,actor) values(p_activity_id,p_basis,p_team,p_quantity,actor) returning id into batch;end if;
 for target in select t from jsonb_array_elements(preview->'targets') t where p_targets ? (t->>'key') loop
  if p_batch_id is null then
   insert into bm_pinto.activity_parties_200(activity_id,scope_key,label,family_id,account_id)
   values(p_activity_id,target->>'scope',target->>'label',case when target->>'scope' like 'f:%' then substring(target->>'scope' from 3)::uuid end,case when target->>'scope' like 'u:%' then substring(target->>'scope' from 3)::uuid end) on conflict(activity_id,scope_key) do nothing;
   select id into strict party from bm_pinto.activity_parties_200 where activity_id=p_activity_id and scope_key=target->>'scope';
   insert into bm_pinto.activity_requests_200(party_id,quantity,note,actor) values(party,(target->>'quantity')::int,'Reparto inicial '||case p_basis when 'family' then 'por familia' else 'por jugador' end,actor) returning id into request;
   select array_agg(v::uuid) into ids from jsonb_array_elements_text(target->'player_ids') v;
   insert into bm_pinto.activity_distribution_items_201(batch_id,party_id,request_id,player_ids,people,quantity) values(batch,party,request,ids,target->'people',(target->>'quantity')::int) returning id into item_id;
   foreach pid in array ids loop insert into bm_pinto.activity_distribution_claims_201 values(p_activity_id,pid,item_id);end loop;
  else select i.party_id,i.request_id into strict party,request from bm_pinto.activity_distribution_items_201 i where i.id=(target->>'key')::uuid and i.batch_id=batch;end if;
  if p_action='deliver' then perform public.bm_pinto_activity_command_200('movement',jsonb_build_object('party_id',party,'quantity',(target->>'quantity')::int,'request_id',request,'kind','delivery','note','Entrega del reparto inicial'),gen_random_uuid());end if;
  units:=units+(target->>'quantity')::int;recipients:=recipients+1;
 end loop;
 result:=jsonb_build_object('id',batch,'recipients',recipients,'units',units,'action',p_action);
 insert into bm_pinto.activity_commands_200 values(actor,p_key,'distribution201',payload,result,now());return result;
end;$$;
revoke all on function bm_pinto.activity_distribution_candidates_201(uuid,text,text,integer),
 public.bm_pinto_activity_distribution_preview_201(uuid,text,text,integer,uuid),public.bm_pinto_activity_distribution_apply_201(uuid,text,text,integer,text,jsonb,text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.bm_pinto_activity_distribution_preview_201(uuid,text,text,integer,uuid),public.bm_pinto_activity_distribution_apply_201(uuid,text,text,integer,text,jsonb,text,uuid,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
