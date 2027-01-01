-- Ensayo local, ejecutar como postgres en el contenedor de pruebas.
begin;
do $$begin
 if not exists(select from auth.users where email='familia@example.test') then raise exception 'Se requiere la demo local'; end if;
end$$;
alter table bm_pinto.activities_200 add column if not exists allow_partial boolean not null default true;
create table if not exists bm_pinto.pagos_271(
 id bigint generated always as identity primary key, actor uuid not null, created timestamptz not null default now(),
 status text not null default 'draft' check(status in ('draft','review','confirmed','rejected')),
 original jsonb not null, lines jsonb not null, submitted timestamptz, reviewer uuid, reviewed timestamptz, reason text,
 method text not null default 'bank' check(method in('bank','cash')), mime text, file bytea, digest bytea
);
alter table bm_pinto.pagos_271 enable row level security;
revoke all on bm_pinto.pagos_271 from public,anon,authenticated;
create unique index if not exists pagos_file_271 on bm_pinto.pagos_271(actor,digest) where status in('review','confirmed');
create index if not exists pagos_user_271 on bm_pinto.pagos_271(actor,status);
create index if not exists pagos_items_271 on bm_pinto.pagos_271 using gin(lines jsonb_path_ops);

-- Docker: conserva el justificante en tránsito hasta comprobar la copia privada.
alter table bm_pinto.pagos_271 drop constraint if exists pagos_271_status_check;
alter table bm_pinto.pagos_271 add constraint pagos_271_status_check check(status in('draft','review','confirmed','rejected','reversed'));
alter table bm_pinto.pagos_271 add column if not exists file_key uuid;
alter table bm_pinto.pagos_271 add column if not exists revision int not null default 0;
create unique index if not exists pagos_file_key_275 on bm_pinto.pagos_271(file_key) where file_key is not null;
create table if not exists bm_pinto.payment_changes_275(
 id bigint generated always as identity primary key,
 payment bigint not null references bm_pinto.pagos_271(id), revision int not null,
 changed timestamptz not null default clock_timestamp(), staff uuid not null,
 operation text not null check(operation in ('correct','reverse','refund')),
 reason text not null check(length(btrim(reason))>0), before_lines jsonb not null, after_lines jsonb not null,
 previous_reason text, previous_reviewer uuid, previous_date timestamptz, unique(payment,revision)
);
alter table bm_pinto.payment_changes_275 enable row level security;
revoke all on bm_pinto.payment_changes_275 from public,anon,authenticated;
create or replace function bm_pinto.payment_year_275(items jsonb) returns integer
language sql stable set search_path='' as $$
 select case when count(y)=count(*) then max(y) end from (
 select case when l->>'key' like 'q:%' then bm_pinto.registration_year_190(split_part(l->>'key',':',2)::uuid)
 when l->>'key' like 'a:%' then (select left(a.season,4)::int from bm_pinto.activity_parties_200 z
 join bm_pinto.activities_200 a on a.id=z.activity_id where z.id=substr(l->>'key',3)::uuid and a.season~'^[0-9]{4}/[0-9]{4}$') end y
 from jsonb_array_elements(items) l) years
$$;
revoke all on function bm_pinto.payment_year_275(jsonb) from public,anon,authenticated;
create or replace function bm_pinto.payment_file_275() returns trigger language plpgsql set search_path='' as $$
begin
 if new.file is not null then
  new.file_key:=coalesce(new.file_key,gen_random_uuid());
  perform pg_notify('pagos_local_275','ready');
 end if;
 return new;
end$$;
revoke all on function bm_pinto.payment_file_275() from public,anon,authenticated;
create or replace trigger payment_file_275 before insert or update of file on bm_pinto.pagos_271
 for each row execute function bm_pinto.payment_file_275();
update bm_pinto.pagos_271 set file_key=gen_random_uuid() where file_key is null and file is not null;

-- Solo el servicio local de Storage mueve archivos. No acepta rutas ni SQL del navegador.
create or replace function public.pinto_local_move_275(k uuid default null,h text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare p bm_pinto.pagos_271;begin
 if k is null then
  select * into p from bm_pinto.pagos_271 where file is not null and file_key is not null order by id limit 1;
  if not found then return null;end if;
  return jsonb_build_object('key',p.file_key,'mime',p.mime,'body',encode(p.file,'base64'),'hash',encode(p.digest,'hex'));
 end if;
 update bm_pinto.pagos_271 p1 set file=null where file_key=k and file is not null and digest=decode(h,'hex')
 and digest=sha256(file) and exists(select from storage.objects o where bucket_id='bm-pinto-privados'
 and o.name='pago/'||k and (o.metadata->>'size')::bigint=octet_length(p1.file) and o.metadata->>'mimetype'=p1.mime);
 if not found then raise exception 'Justificante pendiente de comprobación';end if;
 return 'true';
end$$;
revoke all on function public.pinto_local_move_275(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.pinto_local_move_275(uuid,text) to supabase_storage_admin;

create or replace function bm_pinto.payment_read_275(path text) returns boolean language sql stable security definer set search_path='' as $$
 select case when path like 'pago/%' then exists(
 select from bm_pinto.pagos_271 p where 'pago/'||p.file_key=path and p.file is null and p.status<>'draft'
 and (p.actor=bm_pinto.activity_actor_200() or public.bm_pinto_can_manage_club_204())) else false end
$$;
revoke all on function bm_pinto.payment_read_275(text) from public,anon;
grant execute on function bm_pinto.payment_read_275(text) to authenticated;
drop policy if exists payment_read_275 on storage.objects;
create policy payment_read_275 on storage.objects for select to authenticated using
 (bucket_id='bm-pinto-privados' and bm_pinto.payment_read_275(name));

do $$begin
 if to_regclass('archivo.fuentes_antes_275') is null then
  execute 'create view archivo.fuentes_antes_275 as '||pg_get_viewdef('archivo.fuentes'::regclass);
  revoke all on archivo.fuentes_antes_275 from public,anon,authenticated;
 end if;
end$$;
create or replace view archivo.fuentes as
 select * from archivo.fuentes_antes_275
 union all select 'Pagos agrupados',p.id::text,bm_pinto.payment_year_275(p.original),
 'bm-pinto-privados','pago/'||p.file_key,p.status='confirmed' and p.file is null
 from bm_pinto.pagos_271 p where p.file_key is not null;

-- Copias privadas para preservar el cálculo de descuentos, acuerdos y efectivo.
do $$declare f text; src text; begin
 foreach f in array array['registration_membership_payment_plan','activity_balance_200'] loop
 if to_regprocedure('bm_pinto.'||f||'_base271(uuid)') is null then
 src:=pg_get_functiondef(('bm_pinto.'||f||'(uuid)')::regprocedure);
 execute replace(src,'FUNCTION bm_pinto.'||f||'(','FUNCTION bm_pinto.'||f||'_base271(');
 execute format('revoke all on function bm_pinto.%I(uuid) from public,anon,authenticated',f||'_base271');
 end if;
 end loop;
 src:=pg_get_functiondef('public.bm_pinto_activity_command_200(text,jsonb,uuid)'::regprocedure);
 if position('allow_partial' in src)=0 then
 if position('set title=btrim(p_data' in src)=0 then raise exception 'Revisar versión de actividades';end if;
 execute replace(src,'set title=btrim(p_data','set allow_partial=coalesce((p_data->>''allow_partial'')::boolean,allow_partial),title=btrim(p_data');
 end if;
 src:=pg_get_functiondef('public.bm_pinto_activity_command_200(text,jsonb,uuid)'::regprocedure);
 if position('complete271' in src)=0 then
 execute replace(src,'if (item->>''amount_cents'')::int>units then',
 'if p_data->>''kind''=''payment'' and (item->>''amount_cents'')::int<units and exists(select from bm_pinto.activities_200 complete271 where complete271.id=party.activity_id and not complete271.allow_partial) then raise exception ''Pago completo obligatorio'';end if;
 if (item->>''amount_cents'')::int>units then');
 end if;
end$$;

create or replace function bm_pinto.totals_271(k text) returns table(paid bigint,held bigint,last_at timestamptz)
language sql stable set search_path='' as $$
 select coalesce(sum((l->>'cents')::bigint) filter(where status='confirmed'),0)::bigint,
 coalesce(sum((l->>'cents')::bigint) filter(where status='review'),0)::bigint,max(reviewed) filter(where status='confirmed')
 from bm_pinto.pagos_271 p cross join lateral jsonb_array_elements(p.lines) l
 where status in ('review','confirmed') and lines @> jsonb_build_array(jsonb_build_object('key',k)) and l->>'key'=k
$$;
create or replace function bm_pinto.activity_balance_200(party uuid) returns jsonb language sql stable set search_path='' as $$
 with b as (select bm_pinto.activity_balance_200_base271(party) v), t as (
 select v,(v->>'confirmed_cents')::bigint+paid c,(v->>'review_cents')::bigint+held r,(v->>'charge_cents')::bigint a
 from b,bm_pinto.totals_271('a:'||party))
 select v||jsonb_build_object('confirmed_cents',c,'review_cents',r,'pending_cents',greatest(0,a-c-r),'credit_cents',greatest(0,c-a)) from t
$$;
create or replace function bm_pinto.registration_membership_payment_plan(p_registration_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare b jsonb:=bm_pinto.registration_membership_payment_plan_base271(p_registration_id);
 x jsonb; outlist jsonb:='[]'; t record; k text; rest numeric; gross numeric; paid numeric:=0;held numeric:=0;credit numeric:=0;
begin
 for x in select value from jsonb_array_elements(b->'installments') loop
 k:='q:'||p_registration_id||':'||(x->>'schedule')||':'||(x->>'installment');
 select * into t from bm_pinto.totals_271(k);
 if t.paid+t.held>0 and x->>'status' in ('pending','not_applicable') then
 gross:=(x->>'amount')::numeric;
 credit:=credit+greatest(0,t.paid/100.0-gross);
 rest:=greatest(0,gross-(t.paid+t.held)/100.0);
 paid:=paid+t.paid/100.0;held:=held+t.held/100.0;
 x:=x||jsonb_build_object('original_amount',gross,'paid_part',t.paid/100.0,'held_part',t.held/100.0,
 'amount',case when rest>0 then rest when t.held>0 then t.held/100.0 else gross end,
 'status',case when rest>0 then 'pending' when t.held>0 then 'in_review' else 'confirmed' end,
 'confirmed_at',case when rest=0 and t.held=0 then t.last_at end);
 end if;
 outlist:=outlist||jsonb_build_array(x);
 end loop;
 if b->>'mode'='demand' then
  select * into t from bm_pinto.totals_271('q:'||p_registration_id||':demand:0');
  paid:=paid+t.paid/100.0;held:=held+t.held/100.0;
 end if;
 return b||jsonb_build_object('credit',credit,'installments',outlist,'confirmed',(b->>'confirmed')::numeric+paid,
 'pending',greatest(0,(b->>'pending')::numeric-paid-held+credit),'in_review',(b->>'in_review')::numeric+held);
end$$;

-- No se admite un segundo cobro completo por la ruta anterior.
create or replace function bm_pinto.protect_271() returns trigger language plpgsql set search_path='' as $$
declare r uuid;begin
 if tg_table_name='registration_tests' then r:=old.id;
 else r:=case when tg_op='DELETE' then old.registration_id else new.registration_id end;end if;
 perform 1 from bm_pinto.registration_tests where id=r for update;
 if exists(select from bm_pinto.pagos_271 p,jsonb_array_elements(p.lines) l where p.status in('confirmed','review')
 and l->>'key' like 'q:'||r||':%' and (tg_table_name<>'registration_test_payment_reviews' or
 l->>'key'='q:'||r||':'||(to_jsonb(new)->>'schedule')||':'||(to_jsonb(new)->>'installment'))) then
 raise exception 'Hay pagos agrupados. Gestiona el saldo en Inscripciones y pagos.';end if;
 if tg_op='DELETE' then return old;end if;return new;
end$$;
create or replace trigger protect271 before delete on bm_pinto.registration_tests for each row execute function bm_pinto.protect_271();
create or replace trigger protect271 before insert or update on bm_pinto.registration_test_payment_reviews for each row execute function bm_pinto.protect_271();
create or replace trigger protect271 before update or delete on bm_pinto.registration_test_agreement_payments for each row execute function bm_pinto.protect_271();
create or replace trigger protect271 before insert or update or delete on bm_pinto.registration_test_agreements for each row execute function bm_pinto.protect_271();

-- La cuenta autorizada puede abonar la inscripción completa solo si todos
-- los menores de la cuota pertenecen a su familia. No basta compartir correo.
create or replace function bm_pinto.payable_registration_275(who uuid, reg uuid, players jsonb)
returns boolean language sql stable set search_path='' as $$
 select exists(select from bm_pinto.registration_test_owners o where o.registration_id=reg and o.user_id=who)
 or exists(
  select from bm_pinto.family_accounts a where a.user_id=who
  and jsonb_array_length(players)>0
  and not exists(
   select from generate_series(0,jsonb_array_length(players)-1) i
   where not exists(
    select from bm_pinto.family_registration_players l
    join bm_pinto.family_players p on p.id=l.player_id
    where l.registration_id=reg and l.player_index=i and p.family_id=a.family_id
    and p.birth>(now() at time zone 'Europe/Madrid')::date - interval '18 years'
   )
  )
 )
$$;
revoke all on function bm_pinto.payable_registration_275(uuid,uuid,jsonb) from public,anon,authenticated;

create or replace function bm_pinto.debts_271(who uuid) returns table(k text,label text,due date,cents bigint,partial boolean)
language sql stable set search_path='' as $$
 with plans as (select r.id,r.summary,bm_pinto.registration_membership_payment_plan(r.id) plan
 from bm_pinto.registration_tests r where bm_pinto.payable_registration_275(who,r.id,r.summary->'players')),
 q as (select id,summary,plan,x,row_number() over(partition by id order by pos) n
 from plans,jsonb_array_elements(plan->'installments') with ordinality it(x,pos) where x->>'status'<>'not_applicable'),
 acts as (select p.id,a.title,a.allow_partial,bm_pinto.activity_transfer_name_202(p.id) person,bm_pinto.activity_balance_200(p.id) b,coalesce((select sum(x.amount_cents) from bm_pinto.activity_allocations_200 x join bm_pinto.activity_payments_200 pay on pay.id=x.payment_id where x.party_id=p.id and pay.status='awaiting_receipt' and pay.kind='payment'),0) reserved
 from bm_pinto.activity_parties_200 p join bm_pinto.activities_200 a on a.id=p.activity_id where a.status<>'draft'
 and (p.account_id=who or exists(select from bm_pinto.family_accounts f where f.family_id=p.family_id and f.user_id=who))),
 dues as (select acts.*,d, sum((d->>'amount_cents')::bigint) over(partition by id order by ord) cumulative
 from acts,jsonb_array_elements(b->'dues') with ordinality v(d,ord))
 select 'q:'||id||':'||(x->>'schedule')||':'||(x->>'installment'),
 'Cuota '||n||' · '||(select string_agg(z->>'name',' + ') from jsonb_array_elements(summary->'players') z),
 (x->>'due_on')::date,round((x->>'amount')::numeric*100)::bigint,true from q
 where x->>'status'='pending' and plan->>'mode'<>'demand' and (n>1 or x->>'schedule'='agreement') and (x->>'amount')::numeric>0
 union all
 select 'q:'||id||':demand:0','Pago a demanda · '||(select string_agg(z->>'name',' + ') from jsonb_array_elements(summary->'players') z),
 null::date,round((plan->>'pending')::numeric*100)::bigint,true from plans
 where plan->>'mode'='demand' and (plan->>'pending')::numeric>0
 union all
 select 'a:'||id,title||' · '||person,
 (select min((d->>'date')::date) from dues where dues.id=acts.id and cumulative>(acts.b->>'confirmed_cents')::bigint+(acts.b->>'review_cents')::bigint),
 (b->>'pending_cents')::bigint-reserved,allow_partial from acts where (b->>'pending_cents')::bigint>reserved
$$;

create or replace function bm_pinto.check_lines_271(who uuid,items jsonb) returns jsonb language plpgsql set search_path='' as $$
declare result jsonb;
begin
 if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items) not between 1 and 100 then raise exception 'Selección no válida';end if;
 perform 1 from bm_pinto.family_accounts where user_id=who for share;
 perform 1 from bm_pinto.registration_tests r
 where exists(select from jsonb_array_elements(items) i where i->>'key' like 'q:'||r.id||':%')
 and bm_pinto.payable_registration_275(who,r.id,r.summary->'players') order by r.id for update of r;
 select jsonb_agg(jsonb_build_object('key',k,'label',label,'cents',(x->>'cents')::bigint,'partial',partial,'due',due) order by k)
 into result from bm_pinto.debts_271(who) d join jsonb_array_elements(items) x on x->>'key'=k
 where (x->>'cents')~'^[1-9][0-9]{0,9}$' and (x->>'cents')::bigint<=d.cents and (partial or (x->>'cents')::bigint=d.cents)
 having count(*)=count(distinct k) and count(*)=jsonb_array_length(items);
 if result is null then raise exception 'Actualiza los saldos y comprueba el reparto';end if;
 return result;
end$$;
revoke all on function bm_pinto.debts_271(uuid),bm_pinto.check_lines_271(uuid,jsonb),bm_pinto.totals_271(text),bm_pinto.protect_271() from public,anon,authenticated;


create or replace function public.bm_pinto_pagos_271(op text, data jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid:=bm_pinto.activity_actor_200(); staff boolean:=coalesce(public.bm_pinto_can_manage_club_204(),false);
 p bm_pinto.pagos_271; duplicate_payment record; who uuid:=me; items jsonb; raw bytea; typ text; why text:=left(trim(data->>'reason'),500);
begin
 if op is null or data is null or jsonb_typeof(data)<>'object' then raise exception 'Petición incorrecta';end if;
 if op in ('admin','approve','reject','cash','reverse','correct','refund','lookup') and not staff then raise exception 'Sin permiso' using errcode='42501';end if;
 if op in ('home','admin') then
 return jsonb_build_object(
 'debts',coalesce((select jsonb_agg(to_jsonb(d) order by due,k) from bm_pinto.debts_271(me) d),'[]'),
 'credits',coalesce((select jsonb_agg(jsonb_build_object('label',label,'cents',amount)) from (
 select (select string_agg(x->>'name',' + ') from jsonb_array_elements(r.summary->'players') x) label,
 round((bm_pinto.registration_membership_payment_plan(r.id)->>'credit')::numeric*100)::bigint amount
 from bm_pinto.registration_tests r
 where (op='admin' or bm_pinto.payable_registration_275(me,r.id,r.summary->'players')) and exists(select from bm_pinto.pagos_271 p3,jsonb_array_elements(p3.lines) l where p3.status='confirmed' and l->>'key' like 'q:'||r.id||':%')
 union all
 select a.title||' · '||p4.label,(bm_pinto.activity_balance_200(p4.id)->>'credit_cents')::bigint from bm_pinto.activity_parties_200 p4
 join bm_pinto.activities_200 a on a.id=p4.activity_id where (op='admin' or bm_pinto.activity_scope_visible_200(p4.scope_key))
 and exists(select from bm_pinto.pagos_271 p3 where p3.status='confirmed' and p3.lines @> jsonb_build_array(jsonb_build_object('key','a:'||p4.id)))
 ) as credits where amount>0),'[]'),
 'payments',coalesce((select jsonb_agg(jsonb_build_object('id',p1.id,'status',p1.status,'method',p1.method,'submitted',p1.submitted,'reviewed',p1.reviewed,
 'revision',p1.revision,
 'archived',exists(select from archivo.estado e where e.tipo='Pagos agrupados' and e.referencia=p1.id::text and e.etiqueta in('Archivado en el club','En proceso de archivo')),
 'changes',coalesce((select jsonb_agg(jsonb_build_object('operation',c.operation,'date',c.changed,'reason',c.reason,
 'before',c.before_lines,'after',c.after_lines,'staff',case when op='admin' then s.email end,
 'previousStaff',case when op='admin' then pr.email end,'previousDate',c.previous_date,'previousReason',c.previous_reason) order by c.revision desc)
 from bm_pinto.payment_changes_275 c left join auth.users s on s.id=c.staff left join auth.users pr on pr.id=c.previous_reviewer where c.payment=p1.id),'[]'),
 'original',p1.original,'lines',p1.lines,'reason',p1.reason,'email',case when op='admin' then u.email end,'reviewer',case when op='admin' then v.email end)
 order by (p1.status='review') desc,p1.submitted desc)
 from bm_pinto.pagos_271 p1 left join auth.users u on u.id=p1.actor left join auth.users v on v.id=p1.reviewer
 where p1.status<>'draft' and (op='admin' or p1.actor=me)),'[]'),
 'cash',coalesce((select jsonb_agg(jsonb_build_object('status',pay.status,'method',pay.method,'label',a.title||' · '||p2.label,'date',pay.paid_on,'cents',x.amount_cents*(case when pay.kind='refund' then -1 else 1 end)))
 from bm_pinto.activity_payments_200 pay join bm_pinto.activity_allocations_200 x on x.payment_id=pay.id join bm_pinto.activity_parties_200 p2 on p2.id=x.party_id
 join bm_pinto.activities_200 a on a.id=p2.activity_id where pay.status in('confirmed','review','rejected','awaiting_receipt') and bm_pinto.activity_scope_visible_200(p2.scope_key)),'[]'));
 end if;
 if op='download' then
 select * into p from bm_pinto.pagos_271 where id=(data->>'id')::bigint and (actor=me or staff) and file_key is not null and status<>'draft';
 if not found then raise exception 'Justificante no disponible' using errcode='42501';end if;
 if p.file is null then return jsonb_build_object('object_path','pago/'||p.file_key,'mime',p.mime);end if;
 return jsonb_build_object('file',encode(p.file,'base64'),'mime',p.mime);
 end if;
 if op='lookup' and staff then
 select id into strict who from auth.users where lower(email)=lower(trim(data->>'email')) and email_confirmed_at is not null;
 return jsonb_build_object('who',who,'debts',coalesce((select jsonb_agg(to_jsonb(d) order by due,k) from bm_pinto.debts_271(who) d),'[]'));
 end if;
 perform pg_advisory_xact_lock(200,1);
 if op in ('draft','cash') then
 if op='cash' then who:=(data->>'who')::uuid;end if;
 items:=bm_pinto.check_lines_271(who,data->'lines');
 if op='draft' then
 delete from bm_pinto.pagos_271 where actor=me and status='draft' and created<now()-interval '2 days';
 if (select count(*) from bm_pinto.pagos_271 where actor=me and status='draft')>=50 then raise exception 'Demasiados borradores';end if;
 insert into bm_pinto.pagos_271(actor,lines,original) values(me,items,items) returning * into p;
 else
 insert into bm_pinto.pagos_271(actor,lines,original,status,method,submitted,reviewer,reviewed)
 values(who,items,items,'confirmed','cash',now(),me,now()) returning * into p;
 end if;
 return jsonb_build_object('id',p.id);
 end if;
 select * into strict p from bm_pinto.pagos_271 where id=(data->>'id')::bigint and (actor=me or staff) for update;
 if op in ('correct','reverse','refund') and p.status='confirmed' then
 if not staff or (data->>'revision')::int is distinct from p.revision then raise exception 'Actualiza el pago antes de continuar';end if;
 if nullif(why,'') is null then raise exception 'Escribe el motivo del cambio';end if;
 if exists(select from archivo.documentos where tipo='Pagos agrupados' and referencia=p.id::text) then
  raise exception 'Este pago forma parte de un archivo. Revisa el cierre antes de modificarlo';end if;
 if op='reverse' or (op='refund' and data->'lines'='[]'::jsonb) then
  items:='[]';
 else
  -- Descontar la asignación anterior solo dentro de esta transacción.
  update bm_pinto.pagos_271 set status='draft' where id=p.id;
  items:=bm_pinto.check_lines_271(p.actor,data->'lines');
  if exists(select from jsonb_array_elements(items) i where not exists(select from jsonb_array_elements(p.original) j where j->>'key'=i->>'key')) then raise exception 'Concepto ajeno';end if;
  if op='refund' and exists(select from jsonb_array_elements(items) i where not exists(select from jsonb_array_elements(p.lines) j where j->>'key'=i->>'key' and (i->>'cents')::bigint<=(j->>'cents')::bigint)) then raise exception 'Una devolución no puede incrementar importes';end if;
 end if;
 if coalesce((select sum((x->>'cents')::bigint) from jsonb_array_elements(items)x),0) is distinct from (data->>'received')::bigint then raise exception 'No cuadra el importe';end if;
 if op='refund' and (data->>'received')::bigint >= (select sum((x->>'cents')::bigint) from jsonb_array_elements(p.lines)x) then raise exception 'Indica el importe devuelto';end if;
 if items=p.lines then raise exception 'No hay cambios';end if;
 insert into bm_pinto.payment_changes_275(payment,revision,staff,operation,reason,before_lines,after_lines,previous_reason,previous_reviewer,previous_date)
 values(p.id,p.revision+1,me,op,why,p.lines,items,p.reason,p.reviewer,p.reviewed);
 update bm_pinto.pagos_271 set revision=p.revision+1,reviewer=me,reviewed=now(),reason=why,
 status=case when items='[]' then 'reversed' else 'confirmed' end,
 lines=case when items='[]' then p.lines else items end where id=p.id;
 return jsonb_build_object('id',p.id);
 end if;
 if op='submit' and p.actor=me and p.status='draft' then
 if bm_pinto.check_lines_271(me,p.lines)<>p.lines then raise exception 'Datos modificados';end if;
 raw:=decode(data->>'file','base64');
 typ:=case when substring(raw,1,5)=decode('255044462d','hex') then 'application/pdf'
 when substring(raw,1,3)=decode('ffd8ff','hex') then 'image/jpeg'
 when substring(raw,1,8)=decode('89504e470d0a1a0a','hex') then 'image/png' end;
 if typ is null or octet_length(raw)>5242880 then raise exception 'Justificante incorrecto';end if;
 select prev.id,prev.status,(select sum((i->>'cents')::bigint) from jsonb_array_elements(prev.lines) i) as amount
 into duplicate_payment from bm_pinto.pagos_271 prev
 where prev.actor=me and prev.digest=sha256(raw) and prev.status in ('review','confirmed');
 if found then
  raise exception 'Este justificante ya figura en el pago P-% de % € (%). Si es otra transferencia, adjunta su justificante.',
   lpad(duplicate_payment.id::text,greatest(5,length(duplicate_payment.id::text)),'0'),
   replace(round(duplicate_payment.amount/100,2)::text,'.',','),
   case duplicate_payment.status when 'review' then 'en revisión' else 'confirmado' end;
 end if;
 update bm_pinto.pagos_271 set status='review',submitted=now(),file=raw,mime=typ,digest=sha256(raw) where id=p.id;
 elsif op in ('approve','reject') and p.status='review' then
 if op='reject' then
 if coalesce(why,'')='' then raise exception 'Indica el motivo';end if;
 update bm_pinto.pagos_271 set status='rejected',reviewer=me,reviewed=now(),reason=why where id=p.id;
 else
 -- Libera la reserva dentro de esta transacción y vuelve a comprobar los límites.
 update bm_pinto.pagos_271 set status='draft' where id=p.id;
 items:=bm_pinto.check_lines_271(p.actor,data->'lines');
 if exists(select from jsonb_array_elements(items) i where not exists(select from jsonb_array_elements(p.original) j where j->>'key'=i->>'key')) then raise exception 'Concepto ajeno';end if;
 if (select sum((x->>'cents')::bigint) from jsonb_array_elements(items)x)<>(data->>'received')::bigint or data->>'received' is null then raise exception 'No cuadra el importe';end if;
 -- Cada clave es única tras check_lines_271. Los nombres, las fechas y el orden no cambian el reparto.
 if (select jsonb_object_agg(i->>'key',i->'cents') from jsonb_array_elements(items) i)
    = (select jsonb_object_agg(j->>'key',j->'cents') from jsonb_array_elements(p.original) j) then
  items:=p.original; -- Conserva el desglose que acompañaba al justificante.
 elsif coalesce(why,'')='' then
  raise exception 'Indica el motivo del ajuste';
 end if;
 update bm_pinto.pagos_271 set status='confirmed',reviewer=me,reviewed=now(),reason=why,lines=items where id=p.id;
 end if;
 else raise exception 'Operación no disponible';end if;
 return jsonb_build_object('id',p.id);
end$$;
revoke all on function public.bm_pinto_pagos_271(text,jsonb) from public,anon;
grant execute on function public.bm_pinto_pagos_271(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
