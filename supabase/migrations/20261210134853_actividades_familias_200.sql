-- Actividades del club. Desarrollo: no publica actividades ni genera cargos existentes.
-- Requiere 160, 178, 179 y 190. Importes siempre en céntimos.
begin;
create table if not exists bm_pinto.activities_200 (
 id uuid primary key default gen_random_uuid(), season text not null check(season ~ '^20[0-9]{2}/20[0-9]{2}$'),
 title text not null check(length(title) between 3 and 120), description text not null default '' check(length(description)<=5000),
 conditions text not null default '' check(length(conditions)<=5000),
 mode text not null check(mode in('material','registration')), template text not null default 'other',
 status text not null default 'draft' check(status in('draft','published','closed')),
 price_cents integer not null check(price_cents between 0 and 1000000), default_quantity integer not null default 1 check(default_quantity between 1 and 1000),
 options jsonb not null default '[]' check(jsonb_typeof(options)='array' and jsonb_array_length(options)<=20),
 teams text[] not null default '{}', capacity integer check(capacity between 1 and 10000),
 opens date, closes date, event_date date, due_dates date[] not null default '{}',
 revision integer not null default 1, created_by uuid not null references auth.users(id), changed_at timestamptz not null default now(),
 check(opens is null or closes is null or opens<=closes)
);
create index if not exists activities_200_season on bm_pinto.activities_200(season,status,changed_at desc);
create table if not exists bm_pinto.activity_parties_200 (
 id uuid primary key default gen_random_uuid(), activity_id uuid not null references bm_pinto.activities_200(id),
 scope_key text not null, family_id uuid references bm_pinto.families(id), account_id uuid references auth.users(id),
 label text not null, created_at timestamptz not null default now(),
 unique(activity_id,scope_key), check((family_id is not null and account_id is null and scope_key='f:'||family_id::text) or
 (account_id is not null and family_id is null and scope_key='u:'||account_id::text))
);
create index if not exists activity_parties_200_family on bm_pinto.activity_parties_200(family_id);
create index if not exists activity_parties_200_account on bm_pinto.activity_parties_200(account_id);
create table if not exists bm_pinto.activity_requests_200 (
 id uuid primary key default gen_random_uuid(), party_id uuid not null references bm_pinto.activity_parties_200(id),
 quantity integer not null check(quantity between 1 and 1000), status text not null default 'pending' check(status in('pending','delivered','rejected','cancelled')),
 note text not null default '' check(length(note)<=1000), actor uuid not null references auth.users(id), created_at timestamptz not null default now()
);
create index if not exists activity_requests_200_party on bm_pinto.activity_requests_200(party_id,status);
create table if not exists bm_pinto.activity_movements_200 (
 id uuid primary key default gen_random_uuid(), party_id uuid not null references bm_pinto.activity_parties_200(id),
 delta integer not null check(delta<>0 and abs(delta)<=1000), kind text not null check(kind in('delivery','return','correction')),
 note text not null default '' check(length(note)<=1000), request_id uuid unique references bm_pinto.activity_requests_200(id),
 actor uuid not null references auth.users(id), created_at timestamptz not null default now(),
 check((kind='delivery' and delta>0) or (kind='return' and delta<0) or kind='correction')
);
create index if not exists activity_movements_200_party on bm_pinto.activity_movements_200(party_id,created_at);
create table if not exists bm_pinto.activity_entries_200 (
 id uuid primary key default gen_random_uuid(), party_id uuid not null references bm_pinto.activity_parties_200(id),
 participant_key text not null, player_id uuid references bm_pinto.family_players(id), name text not null, team_key text not null default '',
 option_id text not null default '', option_label text not null default '', price_cents integer not null check(price_cents between 0 and 1000000),
 active boolean not null default true, actor uuid not null references auth.users(id), created_at timestamptz not null default now()
);
create unique index if not exists activity_entries_200_unique on bm_pinto.activity_entries_200(party_id,participant_key) where active;
create index if not exists activity_entries_200_party on bm_pinto.activity_entries_200(party_id,active);
create table if not exists bm_pinto.activity_payments_200 (
 id uuid primary key default gen_random_uuid(), scope_key text not null, kind text not null default 'payment' check(kind in('payment','refund')),
 method text not null check(method in('cash','bank')), amount_cents integer not null check(amount_cents between 1 and 10000000),
 status text not null check(status in('awaiting_receipt','review','confirmed','rejected','void')),
 paid_on date not null, note text not null default '' check(length(note)<=1000),
 receipt_path text unique, receipt_mime text check(receipt_mime in('application/pdf','image/jpeg','image/png')),
 actor uuid not null references auth.users(id), reviewed_by uuid references auth.users(id), created_at timestamptz not null default now()
);
create index if not exists activity_payments_200_review on bm_pinto.activity_payments_200(status,created_at);
create table if not exists bm_pinto.activity_allocations_200 (
 payment_id uuid not null references bm_pinto.activity_payments_200(id), party_id uuid not null references bm_pinto.activity_parties_200(id),
 amount_cents integer not null check(amount_cents>0), primary key(payment_id,party_id)
);
create index if not exists activity_allocations_200_party on bm_pinto.activity_allocations_200(party_id);
create table if not exists bm_pinto.activity_commands_200 (
 actor uuid not null references auth.users(id), key uuid not null, command text not null, payload jsonb not null, result jsonb not null,
 created_at timestamptz not null default now(), primary key(actor,key)
);
do $$declare t text;begin foreach t in array array['activities_200','activity_parties_200','activity_requests_200','activity_movements_200','activity_entries_200','activity_payments_200','activity_allocations_200','activity_commands_200'] loop
 execute format('alter table bm_pinto.%I enable row level security',t);
 execute format('revoke all on bm_pinto.%I from public,anon,authenticated',t);
end loop;end;$$;

create or replace function bm_pinto.activity_actor_200() returns uuid language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=bm_pinto.verified_family_user(); claims jsonb:=nullif(current_setting('request.jwt.claims',true),'')::jsonb;
begin
 if not exists(select 1 from auth.users where id=actor and lower(email)=lower(claims->>'email')) then
 raise exception 'Vuelve a iniciar sesión con tu cuenta verificada' using errcode='42501';end if;
 return actor;
end;$$;
create or replace function bm_pinto.activity_staff_200() returns boolean language sql stable set search_path='' as $$
 select coalesce(public.bm_pinto_is_admin(),false) or exists(select 1 from bm_pinto.coach_accounts where user_id=auth.uid() and active)
$$;
create or replace function bm_pinto.activity_scope_visible_200(scope text) returns boolean language sql stable set search_path='' as $$
 select scope='u:'||auth.uid()::text or exists(select 1 from bm_pinto.family_accounts where user_id=auth.uid() and scope='f:'||family_id::text)
$$;
create or replace function bm_pinto.activity_balance_200(party uuid) returns jsonb language sql stable set search_path='' as $$
 with quantities as(select coalesce(sum(delta),0)::int units,coalesce(sum(delta) filter(where kind='delivery'),0)::int delivered,
 -coalesce(sum(delta) filter(where kind='return'),0)::int returned,coalesce(sum(delta) filter(where kind='correction'),0)::int corrected
 from bm_pinto.activity_movements_200 where party_id=party), charges as(
 select case when a.mode='material' then q.units::bigint*a.price_cents else coalesce((select sum(e.price_cents) from bm_pinto.activity_entries_200 e where e.party_id=p.id and e.active),0) end::bigint charge,
 q.*,a.due_dates from bm_pinto.activity_parties_200 p join bm_pinto.activities_200 a on a.id=p.activity_id cross join quantities q where p.id=party
 ), payments as(select coalesce(sum(x.amount_cents*(case when p.kind='refund' then -1 else 1 end)) filter(where p.status='confirmed'),0)::bigint confirmed,
 coalesce(sum(x.amount_cents) filter(where p.status='review' and p.kind='payment'),0)::bigint review
 from bm_pinto.activity_allocations_200 x join bm_pinto.activity_payments_200 p on p.id=x.payment_id where x.party_id=party)
 select jsonb_build_object('units',c.units,'delivered',c.delivered,'returned',c.returned,'corrected',c.corrected,'charge_cents',c.charge,
 'confirmed_cents',p.confirmed,'review_cents',p.review,'pending_cents',greatest(c.charge-p.confirmed-p.review,0),'credit_cents',greatest(p.confirmed-c.charge,0),
 'dues',coalesce((select jsonb_agg(jsonb_build_object('date',v.d,'amount_cents',c.charge/cardinality(c.due_dates)+case when v.i=cardinality(c.due_dates) then c.charge%cardinality(c.due_dates) else 0 end) order by v.i)
 from unnest(c.due_dates) with ordinality v(d,i)),'[]'::jsonb)) from charges c cross join payments p
$$;

-- Solo expone nombres y equipos necesarios, nunca DNI, salud ni fotos.
create or replace function bm_pinto.activity_people_200(scope text) returns jsonb language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(v.item order by v.name),'[]') from (
 select p.full_name name,jsonb_build_object('key','p:'||p.id::text,'name',p.full_name,'team',g.team_key,'team_name',g.team_name) item
 from bm_pinto.family_players p left join lateral bm_pinto.coach_group_179(coalesce(p.profile->'sports'->>'category',p.profile->'archive'->>'category',p.profile->>'category'),
 coalesce(p.profile->'sports'->>'division',p.profile->'archive'->>'division',p.profile->>'division')) g on true
 where (scope='f:'||p.family_id::text and p.birth>(now() at time zone 'Europe/Madrid')::date-interval '18 years')
 or (scope='u:'||p.personal_account::text and p.birth<=(now() at time zone 'Europe/Madrid')::date-interval '18 years')
 union all select coalesce(nullif(u.raw_user_meta_data->>'full_name',''),u.email),jsonb_build_object('key','u:'||u.id::text,'name',coalesce(nullif(u.raw_user_meta_data->>'full_name',''),u.email),'team','','team_name','')
 from auth.users u where scope='u:'||u.id::text and not exists(select 1 from bm_pinto.family_players p where p.personal_account=u.id and p.birth<=(now() at time zone 'Europe/Madrid')::date-interval '18 years')
 ) v
$$;

create or replace function public.bm_pinto_activities_home_200(p_season text default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=bm_pinto.activity_actor_200(); staff boolean:=bm_pinto.activity_staff_200(); season_value text;
begin
 select coalesce(p_season,start_year::text||'/'||(start_year+1)::text) into season_value from bm_pinto.campaign_release_state where singleton;
 return jsonb_build_object('admin',coalesce(public.bm_pinto_is_admin(),false),'staff',staff,'season',season_value,
 'scopes',coalesce((select jsonb_agg(x.item) from (
 select jsonb_build_object('key','f:'||f.id::text,'label',f.name,'people',bm_pinto.activity_people_200('f:'||f.id::text)) item
 from bm_pinto.family_accounts a join bm_pinto.families f on f.id=a.family_id where a.user_id=actor
 union all select jsonb_build_object('key','u:'||actor::text,'label','Mi cuenta','people',bm_pinto.activity_people_200('u:'||actor::text))) x),'[]'),
 'activities',coalesce((select jsonb_agg(to_jsonb(a)-'created_by'||jsonb_build_object(
 'pending_requests',(select count(*) from bm_pinto.activity_requests_200 r join bm_pinto.activity_parties_200 p on p.id=r.party_id where p.activity_id=a.id and r.status='pending' and (staff or bm_pinto.activity_scope_visible_200(p.scope_key))),
 'review_payments',(select count(distinct pay.id) from bm_pinto.activity_payments_200 pay join bm_pinto.activity_allocations_200 x on x.payment_id=pay.id join bm_pinto.activity_parties_200 p on p.id=x.party_id where p.activity_id=a.id and pay.status='review' and (staff or bm_pinto.activity_scope_visible_200(p.scope_key))),
 'participants',(select count(*) from bm_pinto.activity_entries_200 e join bm_pinto.activity_parties_200 p on p.id=e.party_id where p.activity_id=a.id and e.active),
 'parties',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'label',p.label,'balance',bm_pinto.activity_balance_200(p.id))) from bm_pinto.activity_parties_200 p where p.activity_id=a.id and bm_pinto.activity_scope_visible_200(p.scope_key)),'[]')) order by a.changed_at desc)
 from bm_pinto.activities_200 a where a.season=season_value and (a.status<>'draft' or staff)),'[]'));
end;$$;

create or replace function public.bm_pinto_activity_200(p_id uuid,p_search text default '',p_team text default '',p_offset integer default 0,p_state text default '') returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=bm_pinto.activity_actor_200(); staff boolean:=bm_pinto.activity_staff_200(); a bm_pinto.activities_200; ids uuid[];
begin
 select * into a from bm_pinto.activities_200 where id=p_id and (status<>'draft' or staff);
 if a.id is null then raise exception 'Actividad no disponible' using errcode='42501';end if;
 select array_agg(p.id) into ids from bm_pinto.activity_parties_200 p where p.activity_id=a.id and (staff or bm_pinto.activity_scope_visible_200(p.scope_key))
 and (coalesce(p_search,'')='' or p.label ilike '%'||left(p_search,100)||'%' or exists(select 1 from bm_pinto.activity_entries_200 e where e.party_id=p.id and e.name ilike '%'||left(p_search,100)||'%')
 or exists(select 1 from jsonb_array_elements(bm_pinto.activity_people_200(p.scope_key)) v where v->>'name' ilike '%'||left(p_search,100)||'%'))
 and (coalesce(p_team,'')='' or exists(select 1 from jsonb_array_elements(bm_pinto.activity_people_200(p.scope_key)) v where v->>'team'=p_team))
 and (coalesce(p_state,'')='' or
 (p_state='requests' and exists(select 1 from bm_pinto.activity_requests_200 r where r.party_id=p.id and r.status='pending')) or
 (p_state='review' and exists(select 1 from bm_pinto.activity_allocations_200 x join bm_pinto.activity_payments_200 pay on pay.id=x.payment_id where x.party_id=p.id and pay.status='review')) or
 (p_state='debt' and (bm_pinto.activity_balance_200(p.id)->>'pending_cents')::bigint>0) or
 (p_state='credit' and (bm_pinto.activity_balance_200(p.id)->>'credit_cents')::bigint>0));
 return jsonb_build_object('activity',to_jsonb(a)-'created_by','total',coalesce(cardinality(ids),0),'parties',coalesce((select jsonb_agg(to_jsonb(v)) from (
 select p.id,p.scope_key,p.label,bm_pinto.activity_scope_visible_200(p.scope_key) own,bm_pinto.activity_balance_200(p.id) balance,
 bm_pinto.activity_people_200(p.scope_key) people,
 (select coalesce(jsonb_agg(to_jsonb(r)-'actor' order by r.created_at desc),'[]') from bm_pinto.activity_requests_200 r where r.party_id=p.id) requests,
 (select coalesce(jsonb_agg((to_jsonb(m)-'actor')||jsonb_build_object('by',coalesce(nullif(u.raw_user_meta_data->>'full_name',''),case when u.id is not null then 'Equipo del club' end)) order by m.created_at desc),'[]') from bm_pinto.activity_movements_200 m left join auth.users u on u.id=m.actor where m.party_id=p.id) movements,
 (select coalesce(jsonb_agg(to_jsonb(e)-'actor' order by e.created_at),'[]') from bm_pinto.activity_entries_200 e where e.party_id=p.id) entries,
 (select coalesce(jsonb_agg(to_jsonb(pay)-'actor'-'reviewed_by'-'receipt_path'||jsonb_build_object('allocated_cents',x.amount_cents,'has_receipt',pay.receipt_path is not null and pay.status<>'awaiting_receipt') order by pay.created_at desc),'[]') from bm_pinto.activity_allocations_200 x join bm_pinto.activity_payments_200 pay on pay.id=x.payment_id where x.party_id=p.id) payments
 from bm_pinto.activity_parties_200 p where p.id=any(ids) order by p.label,p.id offset greatest(0,p_offset) limit 20) v),'[]'));
end;$$;

create or replace function public.bm_pinto_activity_bill_200(p_party_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=bm_pinto.activity_actor_200();scope text;begin
 select scope_key into strict scope from bm_pinto.activity_parties_200 where id=p_party_id;
 if not coalesce(public.bm_pinto_is_admin(),false) and not bm_pinto.activity_scope_visible_200(scope) then raise exception 'Acceso reservado' using errcode='42501';end if;
 return jsonb_build_object('scope',scope,'parties',(select jsonb_agg(jsonb_build_object('id',p.id,'title',a.title,'season',a.season,'balance',bm_pinto.activity_balance_200(p.id))) from bm_pinto.activity_parties_200 p join bm_pinto.activities_200 a on a.id=p.activity_id where p.scope_key=scope));
end;$$;
create or replace function public.bm_pinto_activity_notices_200() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=bm_pinto.activity_actor_200();staff boolean:=bm_pinto.activity_staff_200();begin
 return jsonb_build_object('requests',(select count(*) from bm_pinto.activity_requests_200 r join bm_pinto.activity_parties_200 p on p.id=r.party_id where r.status='pending' and (staff or bm_pinto.activity_scope_visible_200(p.scope_key))),
 'review',(select count(*) from bm_pinto.activity_payments_200 p where p.status='review' and (coalesce(public.bm_pinto_is_admin(),false) or bm_pinto.activity_scope_visible_200(p.scope_key))));
end;$$;

create or replace function public.bm_pinto_activity_directory_200(p_search text,p_offset integer default 0) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=bm_pinto.activity_actor_200();begin
 perform bm_pinto.require_coach_179();
 if length(btrim(p_search))<2 then return '[]';end if;
 return (select coalesce(jsonb_agg(v.item),'[]') from (
 select jsonb_build_object('key','f:'||f.id::text,'label',f.name,'people',bm_pinto.activity_people_200('f:'||f.id::text)) item from bm_pinto.families f
 where f.name ilike '%'||left(p_search,100)||'%' or exists(select 1 from bm_pinto.family_players p where p.family_id=f.id and p.birth>(now() at time zone 'Europe/Madrid')::date-interval '18 years' and p.full_name ilike '%'||left(p_search,100)||'%')
 union all select jsonb_build_object('key','u:'||p.personal_account::text,'label',min(p.full_name),'people',bm_pinto.activity_people_200('u:'||p.personal_account::text))
 from bm_pinto.family_players p where p.personal_account is not null and p.birth<=(now() at time zone 'Europe/Madrid')::date-interval '18 years' and p.full_name ilike '%'||left(p_search,100)||'%'
 group by p.personal_account offset greatest(0,p_offset) limit 20) v);
end;$$;

create or replace function public.bm_pinto_activity_command_200(p_command text,p_data jsonb,p_key uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
<<activity_op>>
declare
 actor uuid:=bm_pinto.activity_actor_200(); staff boolean:=bm_pinto.activity_staff_200(); admin boolean:=coalesce(public.bm_pinto_is_admin(),false);
 old bm_pinto.activity_commands_200; a bm_pinto.activities_200; party bm_pinto.activity_parties_200; req bm_pinto.activity_requests_200;
 pay bm_pinto.activity_payments_200; item jsonb; person jsonb; opt jsonb; scope text; label_value text; n integer; units integer; cents integer;
 result jsonb; new_id uuid; dates date[]; team_values text[]; option_values jsonb; today date:=(now() at time zone 'Europe/Madrid')::date;
begin
 if p_key is null or p_data is null or jsonb_typeof(p_data)<>'object' or octet_length(p_data::text)>24000 then raise exception 'Revisa la operación' using errcode='PT422';end if;
 -- Una cola transaccional breve, exclusiva de Actividades: impide dobles entregas,
 -- sobreaforo y cobros simultáneos. No bloquea pedidos ni inscripciones deportivas.
 perform pg_advisory_xact_lock(200,1);
 select c.* into old from bm_pinto.activity_commands_200 c where c.actor=activity_op.actor and c.key=p_key;
 if found then
 if old.command<>p_command or old.payload<>p_data then raise exception 'La operación ya se usó para otros datos' using errcode='PT409';end if;return old.result;end if;
 if length(coalesce(p_data->>'note',''))>1000 then raise exception 'La nota es demasiado larga' using errcode='PT422';end if;

 if p_command='configure' then
  if not admin then raise exception 'Solo administración configura actividades' using errcode='42501';end if;
  if p_data->>'id' is not null then select * into strict a from bm_pinto.activities_200 where id=(p_data->>'id')::uuid for update;
   if a.revision is distinct from (p_data->>'revision')::int then raise exception 'La actividad ha cambiado. Actualízala' using errcode='PT409';end if;
  end if;
  if p_data->>'mode' not in('material','registration') or p_data->>'status' not in('draft','published','closed')
  or length(btrim(coalesce(p_data->>'title','')))<3 or (p_data->>'price_cents')::int is null then raise exception 'Revisa título, modalidad e importe' using errcode='PT422';end if;
  if (p_data->>'season') !~ '^20[0-9]{2}/20[0-9]{2}$' or split_part(p_data->>'season','/',2)::int<>split_part(p_data->>'season','/',1)::int+1 then raise exception 'Revisa la temporada' using errcode='PT422';end if;
  option_values:=coalesce(p_data->'options','[]');
  if jsonb_typeof(option_values)<>'array' or jsonb_array_length(option_values)>20 then raise exception 'Revisa las opciones de precio' using errcode='PT422';end if;
  for opt in select * from jsonb_array_elements(option_values) loop
   if coalesce(opt->>'id','')!~'^[a-zA-Z0-9_-]{1,40}$' or length(btrim(coalesce(opt->>'label','')))=0
   or coalesce(opt->>'price_cents','')!~'^[0-9]{1,7}$' or (opt->>'price_cents')::int>1000000 then raise exception 'Revisa las opciones de precio' using errcode='PT422';end if;
  end loop;
  if (select count(distinct o->>'id') from jsonb_array_elements(option_values) o)<>jsonb_array_length(option_values) then raise exception 'Hay opciones repetidas' using errcode='PT422';end if;
  if p_data->>'mode'='material' and jsonb_array_length(option_values)>0 then raise exception 'El material utiliza un precio por unidad. Quita las opciones de inscripción' using errcode='PT422';end if;
  select coalesce(array_agg(distinct d::date order by d::date),'{}') into dates from jsonb_array_elements_text(coalesce(p_data->'due_dates','[]')) d;
  if cardinality(dates)>6 or array_position(dates,null) is not null then raise exception 'Indica como máximo seis vencimientos' using errcode='PT422';end if;
  select coalesce(array_agg(distinct t),'{}') into team_values from jsonb_array_elements_text(coalesce(p_data->'teams','[]')) t;
  if exists(select 1 from unnest(team_values) t where t!~'^(prebenjamin|benjamin|alevin|infantil|cadete|juvenil|senior|nacional):(mixed|male|female)$') then raise exception 'Revisa los equipos destinatarios' using errcode='PT422';end if;
  if a.id is not null and exists(select 1 from bm_pinto.activity_parties_200 where activity_id=a.id) and
   (a.mode<>p_data->>'mode' or a.season<>p_data->>'season' or a.price_cents<>(p_data->>'price_cents')::int or a.options<>option_values) then
   raise exception 'Ya hay gestiones: conserva temporada, modalidad y precios. Crea otra actividad para cambiarlos' using errcode='PT409';end if;
  if nullif(p_data->>'capacity','')::int<(select count(*) from bm_pinto.activity_entries_200 e join bm_pinto.activity_parties_200 p on p.id=e.party_id where p.activity_id=a.id and e.active) then raise exception 'El aforo no puede ser inferior a los inscritos' using errcode='PT409';end if;
  if a.id is null then
   insert into bm_pinto.activities_200(season,title,mode,price_cents,created_by) values(p_data->>'season',btrim(p_data->>'title'),p_data->>'mode',(p_data->>'price_cents')::int,actor) returning * into a;
  end if;
  update bm_pinto.activities_200 set title=btrim(p_data->>'title'),description=coalesce(p_data->>'description',''),conditions=coalesce(p_data->>'conditions',''),
   status=p_data->>'status',mode=p_data->>'mode',season=p_data->>'season',price_cents=(p_data->>'price_cents')::int,options=option_values,teams=team_values,
   default_quantity=coalesce((p_data->>'default_quantity')::int,1),capacity=nullif(p_data->>'capacity','')::int,
   opens=nullif(p_data->>'opens','')::date,closes=nullif(p_data->>'closes','')::date,event_date=nullif(p_data->>'event_date','')::date,due_dates=dates,
   template=coalesce(p_data->>'template','other'),revision=revision+1,changed_at=now() where id=a.id;
  result:=jsonb_build_object('id',a.id);

 elsif p_command in('request','enroll','open_party') then
  select * into strict a from bm_pinto.activities_200 where id=(p_data->>'activity_id')::uuid for update;
  if a.status<>'published' or (a.opens is not null and a.opens>today) or (a.closes is not null and a.closes<today) then raise exception 'El plazo de esta actividad está cerrado' using errcode='PT409';end if;
  scope:=p_data->>'scope';
  if not staff and not bm_pinto.activity_scope_visible_200(scope) then raise exception 'No tienes acceso a esta familia' using errcode='42501';end if;
  if scope like 'f:%' then select name into label_value from bm_pinto.families where 'f:'||id::text=scope;
  elsif scope like 'u:%' then select coalesce(nullif(raw_user_meta_data->>'full_name',''),email) into label_value from auth.users where 'u:'||id::text=scope and email_confirmed_at is not null;end if;
  if label_value is null then raise exception 'Selecciona una cuenta o una familia confirmada' using errcode='PT422';end if;
  if cardinality(a.teams)>0 and not exists(select 1 from jsonb_array_elements(bm_pinto.activity_people_200(scope)) v where v->>'team'=any(a.teams)) then raise exception 'Actividad dirigida a otros equipos' using errcode='PT422';end if;
  insert into bm_pinto.activity_parties_200(activity_id,scope_key,label,family_id,account_id) values(a.id,scope,label_value,
   case when scope like 'f:%' then substring(scope from 3)::uuid end,case when scope like 'u:%' then substring(scope from 3)::uuid end)
  on conflict(activity_id,scope_key) do nothing;
  select * into strict party from bm_pinto.activity_parties_200 where activity_id=a.id and scope_key=scope;
  if p_command='request' then
   if a.mode<>'material' then raise exception 'Esta actividad requiere inscripción' using errcode='PT422';end if;
   n:=(p_data->>'quantity')::int;
   if (select count(*) from bm_pinto.activity_requests_200 where party_id=party.id and status='pending')>=5 then raise exception 'Ya hay peticiones pendientes. Espera la entrega' using errcode='PT409';end if;
   insert into bm_pinto.activity_requests_200(party_id,quantity,note,actor) values(party.id,n,coalesce(p_data->>'note',''),actor) returning id into new_id;
  elsif p_command='enroll' then
   if a.mode<>'registration' then raise exception 'Esta actividad es de entrega de material' using errcode='PT422';end if;
   select v into person from jsonb_array_elements(bm_pinto.activity_people_200(scope)) v where v->>'key'=p_data->>'participant';
   if person is null then raise exception 'Participante no vinculado a esta cuenta' using errcode='42501';end if;
   if cardinality(a.teams)>0 and not person->>'team'=any(a.teams) then raise exception 'El participante no pertenece a los equipos destinatarios' using errcode='PT422';end if;
   if a.capacity is not null and a.capacity<=(select count(*) from bm_pinto.activity_entries_200 e join bm_pinto.activity_parties_200 p on p.id=e.party_id where p.activity_id=a.id and e.active) then raise exception 'No quedan plazas disponibles' using errcode='PT409';end if;
   cents:=a.price_cents;opt:=null;
   if jsonb_array_length(a.options)>0 then
    select v into opt from jsonb_array_elements(a.options) v where v->>'id'=p_data->>'option';
    if opt is null then raise exception 'Elige una opción' using errcode='PT422';end if;cents:=(opt->>'price_cents')::int;
   end if;
   if exists(select 1 from bm_pinto.activity_entries_200 where party_id=party.id and participant_key=person->>'key' and active) then raise exception 'Esta persona ya está inscrita' using errcode='PT409';end if;
   insert into bm_pinto.activity_entries_200(party_id,participant_key,player_id,name,team_key,option_id,option_label,price_cents,actor)
   values(party.id,person->>'key',case when person->>'key' like 'p:%' then substring(person->>'key' from 3)::uuid end,person->>'name',coalesce(person->>'team',''),coalesce(opt->>'id',''),coalesce(opt->>'label',''),cents,actor) returning id into new_id;
  else
   if not staff or a.mode<>'material' then raise exception 'Acceso reservado' using errcode='42501';end if;
  end if;
  result:=jsonb_build_object('id',new_id,'party_id',party.id);

 elsif p_command in('movement','request_state','cancel_entry') then
  select * into strict party from bm_pinto.activity_parties_200 where id=(p_data->>'party_id')::uuid;
  select * into strict a from bm_pinto.activities_200 where id=party.activity_id;
  if not staff and not bm_pinto.activity_scope_visible_200(party.scope_key) then raise exception 'Acceso reservado' using errcode='42501';end if;
  if p_command='movement' then
   if not staff or a.mode<>'material' then raise exception 'Solo el club registra entregas y devoluciones' using errcode='42501';end if;
   n:=(p_data->>'quantity')::int;
   if n is null or n<1 or n>1000 or p_data->>'kind' not in('delivery','return','correction') then raise exception 'Revisa las unidades' using errcode='PT422';end if;
   if a.status<>'published' and p_data->>'kind'='delivery' then raise exception 'La actividad está cerrada para entregas' using errcode='PT409';end if;
   if p_data->>'kind'='correction' and length(btrim(coalesce(p_data->>'note','')))<5 then raise exception 'Explica el motivo de la corrección' using errcode='PT422';end if;
   if p_data->>'request_id' is not null then
    select * into strict req from bm_pinto.activity_requests_200 where id=(p_data->>'request_id')::uuid and party_id=party.id;
    if req.status<>'pending' or req.quantity<>n or p_data->>'kind'<>'delivery' then raise exception 'La petición ya se gestionó o no coincide con la entrega' using errcode='PT409';end if;
   end if;
   if p_data->>'kind'='return' or (p_data->>'kind'='correction' and p_data->>'direction'='subtract') then n:=-n;end if;
   select coalesce(sum(delta),0) into units from bm_pinto.activity_movements_200 where party_id=party.id;
   if units+n<0 then raise exception 'No puedes devolver más unidades de las entregadas' using errcode='PT422';end if;
   insert into bm_pinto.activity_movements_200(party_id,delta,kind,note,request_id,actor) values(party.id,n,p_data->>'kind',coalesce(p_data->>'note',''),req.id,actor) returning id into new_id;
   if req.id is not null then update bm_pinto.activity_requests_200 set status='delivered' where id=req.id;end if;
  elsif p_command='request_state' then
   if not staff and p_data->>'status'<>'cancelled' then raise exception 'Acceso reservado' using errcode='42501';end if;
   if p_data->>'status' not in('rejected','cancelled') then raise exception 'Estado no válido' using errcode='PT422';end if;
   update bm_pinto.activity_requests_200 set status=p_data->>'status' where id=(p_data->>'id')::uuid and party_id=party.id and status='pending';
   if not found then raise exception 'La petición ya se gestionó' using errcode='PT409';end if;
  else
   if not admin then raise exception 'El club debe revisar la baja y su posible devolución' using errcode='42501';end if;
   if length(btrim(coalesce(p_data->>'note','')))<5 then raise exception 'Explica el motivo de la baja' using errcode='PT422';end if;
   update bm_pinto.activity_entries_200 set active=false where id=(p_data->>'id')::uuid and party_id=party.id and active;
   if not found then raise exception 'La inscripción ya se canceló' using errcode='PT409';end if;
  end if;
  result:=jsonb_build_object('id',new_id,'party_id',party.id,'balance',bm_pinto.activity_balance_200(party.id));

 elsif p_command='payment' then
  if p_data->>'method' not in('cash','bank') or p_data->>'kind' not in('payment','refund') then raise exception 'Revisa el cobro' using errcode='PT422';end if;
  if p_data->>'method'='bank' and p_data->>'kind'='payment' and coalesce(p_data->>'mime','') not in('application/pdf','image/jpeg','image/png') then raise exception 'Adjunta un PDF, JPG o PNG' using errcode='PT422';end if;
  if (p_data->>'method'='cash' or p_data->>'kind'='refund') and not admin then raise exception 'Solo administración registra efectivo o devoluciones' using errcode='42501';end if;
  if not admin and staff and not bm_pinto.activity_scope_visible_200(p_data->>'scope') then raise exception 'Solo administración gestiona cobros de otras familias' using errcode='42501';end if;
  if not admin and not bm_pinto.activity_scope_visible_200(p_data->>'scope') then raise exception 'Acceso reservado' using errcode='42501';end if;
  if jsonb_typeof(p_data->'allocations')<>'array' or jsonb_array_length(p_data->'allocations') not between 1 and 20 then raise exception 'Reparte el importe entre las actividades' using errcode='PT422';end if;
  cents:=0;new_id:=gen_random_uuid();
  for item in select * from jsonb_array_elements(p_data->'allocations') loop
   select * into strict party from bm_pinto.activity_parties_200 where id=(item->>'party_id')::uuid and scope_key=p_data->>'scope';
   if coalesce(item->>'amount_cents','')!~'^[0-9]{1,8}$' or (item->>'amount_cents')::int<=0 then raise exception 'Revisa el reparto' using errcode='PT422';end if;
   if p_data->>'kind'='payment' then
    units:=(bm_pinto.activity_balance_200(party.id)->>'pending_cents')::int-coalesce((select sum(x.amount_cents) from bm_pinto.activity_allocations_200 x join bm_pinto.activity_payments_200 p on p.id=x.payment_id where x.party_id=party.id and p.status='awaiting_receipt' and p.kind='payment'),0);
   else units:=(bm_pinto.activity_balance_200(party.id)->>'confirmed_cents')::int;end if;
   if (item->>'amount_cents')::int>units then raise exception 'El importe supera el saldo disponible. Actualiza los cobros' using errcode='PT409';end if;
   cents:=cents+(item->>'amount_cents')::int;
  end loop;
  if (select count(distinct v->>'party_id') from jsonb_array_elements(p_data->'allocations') v)<>jsonb_array_length(p_data->'allocations') or cents<>(p_data->>'amount_cents')::int then raise exception 'El reparto debe coincidir con el importe total' using errcode='PT422';end if;
  if (p_data->>'paid_on')::date>today or (p_data->>'paid_on')::date<date '2020-01-01' then raise exception 'Revisa la fecha del pago' using errcode='PT422';end if;
  if p_data->>'kind'='refund' and length(btrim(coalesce(p_data->>'note','')))<5 then raise exception 'Explica la devolución' using errcode='PT422';end if;
  insert into bm_pinto.activity_payments_200(id,scope_key,kind,method,amount_cents,status,paid_on,note,actor,reviewed_by,receipt_path,receipt_mime)
  values(new_id,p_data->>'scope',p_data->>'kind',p_data->>'method',cents,
   case when p_data->>'method'='cash' or p_data->>'kind'='refund' then 'confirmed' else 'awaiting_receipt' end,(p_data->>'paid_on')::date,coalesce(p_data->>'note',''),actor,
   case when p_data->>'method'='cash' or p_data->>'kind'='refund' then actor end,
   case when p_data->>'method'='bank' and p_data->>'kind'='payment' then actor::text||'/'||new_id::text||case p_data->>'mime' when 'application/pdf' then '.pdf' when 'image/jpeg' then '.jpg' when 'image/png' then '.png' else '.invalid' end end,
   case when p_data->>'method'='bank' and p_data->>'kind'='payment' then p_data->>'mime' end) returning * into pay;
  for item in select * from jsonb_array_elements(p_data->'allocations') loop
   insert into bm_pinto.activity_allocations_200 values(new_id,(item->>'party_id')::uuid,(item->>'amount_cents')::int);end loop;
  result:=jsonb_build_object('id',new_id,'upload_path',pay.receipt_path,'status',pay.status);

 elsif p_command in('submit_receipt','review_payment') then
  select * into strict pay from bm_pinto.activity_payments_200 where id=(p_data->>'id')::uuid;
  if p_command='submit_receipt' then
   if not bm_pinto.activity_scope_visible_200(pay.scope_key) and not admin then raise exception 'Acceso reservado' using errcode='42501';end if;
   if pay.status<>'awaiting_receipt' then raise exception 'El justificante ya se envió' using errcode='PT409';end if;
   if not exists(select 1 from storage.objects where bucket_id='bm-pinto-actividades' and name=pay.receipt_path and metadata->>'mimetype'=pay.receipt_mime and (metadata->>'size')::bigint between 1 and 5242880) then raise exception 'Adjunta un justificante válido, máximo 5 MB' using errcode='PT422';end if;
   update bm_pinto.activity_payments_200 set status='review' where id=pay.id;
  else
   if not admin and not (pay.status='awaiting_receipt' and p_data->>'status'='void' and pay.actor=actor) then raise exception 'Solo administración valida cobros' using errcode='42501';end if;
   if not ((pay.status='review' and p_data->>'status' in('confirmed','rejected')) or (pay.status in('awaiting_receipt','confirmed') and p_data->>'status'='void')) then raise exception 'El pago ya cambió de estado' using errcode='PT409';end if;
   if p_data->>'status' in('rejected','void') and length(btrim(coalesce(p_data->>'note','')))<5 then raise exception 'Explica el motivo' using errcode='PT422';end if;
   if pay.kind='payment' and pay.status='confirmed' and p_data->>'status'='void' and exists(
    select 1 from bm_pinto.activity_allocations_200 x where x.payment_id=pay.id and (bm_pinto.activity_balance_200(x.party_id)->>'confirmed_cents')::bigint<x.amount_cents) then raise exception 'Hay devoluciones asociadas. Revisa primero su movimiento' using errcode='PT409';end if;
   update bm_pinto.activity_payments_200 set status=p_data->>'status',reviewed_by=activity_op.actor,note=coalesce(nullif(p_data->>'note',''),note) where id=pay.id;
  end if;
  result:=jsonb_build_object('id',pay.id);
 else raise exception 'Operación no disponible' using errcode='PT422';end if;

 insert into bm_pinto.activity_commands_200 values(actor,p_key,p_command,p_data,result,now());return result;
end;$$;

-- Justificantes separados de Postgres, privados e inmutables una vez enviados.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('bm-pinto-actividades','bm-pinto-actividades',false,5242880,array['application/pdf','image/jpeg','image/png']) on conflict(id) do nothing;
do $$begin
 if exists(select 1 from storage.buckets where id='bm-pinto-actividades' and (public or file_size_limit is distinct from 5242880::bigint or allowed_mime_types is distinct from array['application/pdf','image/jpeg','image/png'])) then
 raise exception 'Revisa la privacidad y los límites del bucket bm-pinto-actividades antes de activar el módulo';end if;
end;$$;
create or replace function bm_pinto.activity_receipt_access_200(object_name text,writing boolean default false) returns boolean language plpgsql stable security definer set search_path='' as $$
declare v_actor uuid:=bm_pinto.activity_actor_200();begin
 return exists(select 1 from bm_pinto.activity_payments_200 p where p.receipt_path=object_name and
 case when writing then (coalesce(public.bm_pinto_is_admin(),false) or bm_pinto.activity_scope_visible_200(p.scope_key)) and p.status='awaiting_receipt'
 else (coalesce(public.bm_pinto_is_admin(),false) or bm_pinto.activity_scope_visible_200(p.scope_key)) and p.status<>'awaiting_receipt' end);
end;$$;
create or replace function public.bm_pinto_activity_receipt_access_200(object_name text,writing boolean default false) returns boolean language sql stable security definer set search_path='' as $$
 select bm_pinto.activity_receipt_access_200(object_name,writing)
$$;
drop policy if exists activity_receipts_200_insert on storage.objects;
create policy activity_receipts_200_insert on storage.objects for insert to authenticated
with check(bucket_id='bm-pinto-actividades' and public.bm_pinto_activity_receipt_access_200(name,true));
drop policy if exists activity_receipts_200_select on storage.objects;
create policy activity_receipts_200_select on storage.objects for select to authenticated
using(bucket_id='bm-pinto-actividades' and public.bm_pinto_activity_receipt_access_200(name,false));
create or replace function public.bm_pinto_activity_receipt_200(p_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=bm_pinto.activity_actor_200();p bm_pinto.activity_payments_200;begin
 select * into strict p from bm_pinto.activity_payments_200 where id=p_id;
 if p.status='awaiting_receipt' and (coalesce(public.bm_pinto_is_admin(),false) or bm_pinto.activity_scope_visible_200(p.scope_key)) then return jsonb_build_object('path',p.receipt_path,'mime',p.receipt_mime,'upload',true);end if;
 if not bm_pinto.activity_receipt_access_200(p.receipt_path,false) then raise exception 'Justificante no disponible para esta cuenta' using errcode='42501';end if;
 return jsonb_build_object('path',p.receipt_path,'mime',p.receipt_mime,'upload',false);
end;$$;
do $$declare f record;begin
 for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname in('public','bm_pinto') and p.proname like '%activit%200' loop
 execute format('revoke all on function %s from public,anon,authenticated',f.sig);
 end loop;
end;$$;
grant execute on function public.bm_pinto_activities_home_200(text),public.bm_pinto_activity_200(uuid,text,text,integer,text),
public.bm_pinto_activity_bill_200(uuid),public.bm_pinto_activity_notices_200(),
public.bm_pinto_activity_directory_200(text,integer),public.bm_pinto_activity_command_200(text,jsonb,uuid),public.bm_pinto_activity_receipt_200(uuid) to authenticated;
-- La política usa únicamente este comprobador, sin exponer tablas privadas.
grant execute on function public.bm_pinto_activity_receipt_access_200(text,boolean) to authenticated;
commit;
