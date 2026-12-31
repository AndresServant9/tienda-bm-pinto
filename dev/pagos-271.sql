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
 x jsonb; outlist jsonb:='[]'; t record; k text; rest numeric; gross numeric; paid numeric:=0;held numeric:=0;
begin
 for x in select value from jsonb_array_elements(b->'installments') loop
 k:='q:'||p_registration_id||':'||(x->>'schedule')||':'||(x->>'installment');
 select * into t from bm_pinto.totals_271(k);
 if t.paid+t.held>0 and x->>'status'='pending' then
 gross:=(x->>'amount')::numeric;
 rest:=greatest(0,gross-(t.paid+t.held)/100.0);
 paid:=paid+t.paid/100.0;held:=held+t.held/100.0;
 x:=x||jsonb_build_object('original_amount',gross,'paid_part',t.paid/100.0,'held_part',t.held/100.0,
 'amount',case when rest>0 then rest when t.held>0 then t.held/100.0 else gross end,
 'status',case when rest>0 then 'pending' when t.held>0 then 'in_review' else 'confirmed' end,
 'confirmed_at',case when rest=0 and t.held=0 then t.last_at end);
 end if;
 outlist:=outlist||jsonb_build_array(x);
 end loop;
 return b||jsonb_build_object('installments',outlist,'confirmed',(b->>'confirmed')::numeric+paid,
 'pending',greatest(0,(b->>'pending')::numeric-paid-held),'in_review',(b->>'in_review')::numeric+held);
end$$;

-- No se admite un segundo cobro completo por la ruta anterior.
create or replace function bm_pinto.protect_271() returns trigger language plpgsql set search_path='' as $$
declare r uuid;begin
 r:=case when tg_op='DELETE' then old.registration_id else new.registration_id end;
 perform 1 from bm_pinto.registration_tests where id=r for update;
 if exists(select from bm_pinto.pagos_271 p,jsonb_array_elements(p.lines) l where p.status in('confirmed','review')
 and l->>'key' like 'q:'||r||':%' and (tg_table_name<>'registration_test_payment_reviews' or
 l->>'key'='q:'||r||':'||(to_jsonb(new)->>'schedule')||':'||(to_jsonb(new)->>'installment'))) then
 raise exception 'Hay pagos agrupados. Gestiona el saldo en Inscripciones y pagos.';end if;
 if tg_op='DELETE' then return old;end if;return new;
end$$;
create or replace trigger protect271 before insert or update on bm_pinto.registration_test_payment_reviews for each row execute function bm_pinto.protect_271();
create or replace trigger protect271 before update or delete on bm_pinto.registration_test_agreement_payments for each row execute function bm_pinto.protect_271();
create or replace trigger protect271 before insert or update or delete on bm_pinto.registration_test_agreements for each row execute function bm_pinto.protect_271();

create or replace function bm_pinto.debts_271(who uuid) returns table(k text,label text,due date,cents bigint,partial boolean)
language sql stable set search_path='' as $$
 with plans as (select r.id,r.summary,bm_pinto.registration_membership_payment_plan(r.id) plan
 from bm_pinto.registration_tests r join bm_pinto.registration_test_owners o on o.registration_id=r.id where o.user_id=who),
 q as (select id,summary,x,row_number() over(partition by id order by pos) n
 from plans,jsonb_array_elements(plan->'installments') with ordinality it(x,pos) where x->>'status'<>'not_applicable'),
 acts as (select p.id,a.title,a.allow_partial,bm_pinto.activity_transfer_name_202(p.id) person,bm_pinto.activity_balance_200(p.id) b,coalesce((select sum(x.amount_cents) from bm_pinto.activity_allocations_200 x join bm_pinto.activity_payments_200 pay on pay.id=x.payment_id where x.party_id=p.id and pay.status='awaiting_receipt' and pay.kind='payment'),0) reserved
 from bm_pinto.activity_parties_200 p join bm_pinto.activities_200 a on a.id=p.activity_id where a.status<>'draft'
 and (p.account_id=who or exists(select from bm_pinto.family_accounts f where f.family_id=p.family_id and f.user_id=who))),
 dues as (select acts.*,d, sum((d->>'amount_cents')::bigint) over(partition by id order by ord) cumulative
 from acts,jsonb_array_elements(b->'dues') with ordinality v(d,ord))
 select 'q:'||id||':'||(x->>'schedule')||':'||(x->>'installment'),
 'Cuota '||n||' · '||(select string_agg(z->>'name',' + ') from jsonb_array_elements(summary->'players') z),
 (x->>'due_on')::date,round((x->>'amount')::numeric*100)::bigint,true from q
 where x->>'status'='pending' and (n>1 or x->>'schedule'='agreement') and (x->>'amount')::numeric>0
 union all
 select 'a:'||id,title||' · '||person,
 (select min((d->>'date')::date) from dues where dues.id=acts.id and cumulative>(acts.b->>'confirmed_cents')::bigint+(acts.b->>'review_cents')::bigint),
 (b->>'pending_cents')::bigint-reserved,allow_partial from acts where (b->>'pending_cents')::bigint>reserved
$$;

create or replace function bm_pinto.check_lines_271(who uuid,items jsonb) returns jsonb language plpgsql set search_path='' as $$
declare result jsonb;
begin
 if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items) not between 1 and 100 then raise exception 'Selección no válida';end if;
 perform 1 from bm_pinto.registration_tests r join bm_pinto.registration_test_owners o on r.id=o.registration_id where o.user_id=who order by r.id for update of r;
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
 p bm_pinto.pagos_271; who uuid:=me; items jsonb; raw bytea; typ text; why text:=left(trim(data->>'reason'),500);
begin
 if op in ('admin','approve','reject','cash') and not staff then raise exception 'Sin permiso' using errcode='42501';end if;
 if op in ('home','admin') then
 return jsonb_build_object(
 'debts',coalesce((select jsonb_agg(to_jsonb(d) order by due,k) from bm_pinto.debts_271(me) d),'[]'),
 'payments',coalesce((select jsonb_agg(jsonb_build_object('id',p1.id,'status',p1.status,'method',p1.method,'submitted',p1.submitted,'reviewed',p1.reviewed,
 'original',p1.original,'lines',p1.lines,'reason',p1.reason,'email',case when op='admin' then u.email end,'reviewer',case when op='admin' then v.email end)
 order by (p1.status='review') desc,p1.submitted desc)
 from bm_pinto.pagos_271 p1 left join auth.users u on u.id=p1.actor left join auth.users v on v.id=p1.reviewer
 where p1.status<>'draft' and (op='admin' or p1.actor=me)),'[]'),
 'cash',coalesce((select jsonb_agg(jsonb_build_object('status',pay.status,'method',pay.method,'label',a.title||' · '||p2.label,'date',pay.paid_on,'cents',x.amount_cents*(case when pay.kind='refund' then -1 else 1 end)))
 from bm_pinto.activity_payments_200 pay join bm_pinto.activity_allocations_200 x on x.payment_id=pay.id join bm_pinto.activity_parties_200 p2 on p2.id=x.party_id
 join bm_pinto.activities_200 a on a.id=p2.activity_id where pay.status in('confirmed','review','rejected','awaiting_receipt') and bm_pinto.activity_scope_visible_200(p2.scope_key)),'[]'));
 end if;
 if op='download' then
 select * into strict p from bm_pinto.pagos_271 where id=(data->>'id')::bigint and (actor=me or staff) and file is not null;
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
 if op='submit' and p.actor=me and p.status='draft' then
 if bm_pinto.check_lines_271(me,p.lines)<>p.lines then raise exception 'Datos modificados';end if;
 raw:=decode(data->>'file','base64');
 typ:=case when substring(raw,1,5)=decode('255044462d','hex') then 'application/pdf'
 when substring(raw,1,3)=decode('ffd8ff','hex') then 'image/jpeg'
 when substring(raw,1,8)=decode('89504e470d0a1a0a','hex') then 'image/png' end;
 if typ is null or octet_length(raw)>5242880 then raise exception 'Justificante incorrecto';end if;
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
 if items<>p.original and coalesce(why,'')='' then raise exception 'Indica el motivo del ajuste';end if;
 update bm_pinto.pagos_271 set status='confirmed',reviewer=me,reviewed=now(),reason=why,lines=items where id=p.id;
 end if;
 else raise exception 'Operación no disponible';end if;
 return jsonb_build_object('id',p.id);
end$$;
revoke all on function public.bm_pinto_pagos_271(text,jsonb) from public,anon;
grant execute on function public.bm_pinto_pagos_271(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
