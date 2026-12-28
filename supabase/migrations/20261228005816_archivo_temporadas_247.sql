-- Registro de cierre independiente de los datos contables.
create schema archivo;
revoke all on schema archivo from public,anon,authenticated,service_role;
create table archivo.cierres(
 inicio int primary key check(inicio between 2000 and 2100),
 cerrado boolean not null default false
);
create table archivo.documentos(
 id uuid primary key default gen_random_uuid(), inicio int references archivo.cierres,
 tipo text not null, referencia text not null, bucket text not null, ruta text not null,
 conciliado boolean not null, retenido boolean not null default false,
 unique(bucket,ruta), unique(tipo,referencia)
);
create table archivo.lotes(
 sello text primary key check(sello ~ '^[0-9a-f]{64}$'),
 inicio int not null references archivo.cierres, preparado timestamptz not null default now(),
 aprobado timestamptz,actor uuid, check((aprobado is null)=(actor is null))
);
create table archivo.copias(
 lote text references archivo.lotes, documento uuid references archivo.documentos,
 objeto uuid not null, huella text not null, bytes bigint not null check(bytes>0),
 estado text not null default 'copiado' check(estado in ('copiado','retirando','archivado','repuesto')),
 primary key(lote,documento)
);
create unique index archivo_unico on archivo.copias(documento) where estado<>'repuesto';
create table archivo.eventos(
 lote text references archivo.lotes, documento uuid references archivo.documentos,
 accion text not null, fecha timestamptz not null default now(), actor uuid
);
-- Solo puede confirmar un administrador verificado del club.
create function archivo.aprobar(s text) returns void language plpgsql security invoker set search_path='' as $$
begin
 if auth.uid() is null or public.bm_pinto_is_admin() is not true or
 not exists(select from auth.users where id=auth.uid() and email_confirmed_at is not null)
 then raise exception 'Se requiere administrador verificado'; end if;
 update archivo.lotes l set aprobado=now(),actor=auth.uid() from archivo.cierres c
 where l.sello=s and l.inicio=c.inicio and c.cerrado and l.aprobado is null
 and (now() at time zone 'Europe/Madrid')::date>=make_date(c.inicio+1,10,1);
 if not found then raise exception 'Lote no autorizable'; end if;
 insert into archivo.eventos(lote,accion,actor) values(s,'aprobado',auth.uid());
end $$;
revoke all on function archivo.aprobar(text) from public;
create view archivo.estado as
 select d.tipo,d.referencia,case when c.estado='archivado' then 'Archivado en el club'
 when c.estado='retirando' then 'En proceso de archivo'
 when o.id is null then 'Revisar documento' else 'Descargar' end etiqueta
 from archivo.documentos d left join archivo.copias c on c.documento=d.id and c.estado<>'repuesto'
 left join storage.objects o on o.bucket_id=d.bucket and o.name=d.ruta;
revoke all on all tables in schema archivo from public,anon,authenticated,service_role;
create table archivo.asignaciones(tipo text,referencia text,inicio int not null check(inicio between 2000 and 2100),actor uuid not null,fecha timestamptz default now(),primary key(tipo,referencia));
create view archivo.fuentes as
with fuentes(tipo,referencia,inicio,bucket,ruta,ok) as (
 select 'Inscripciones',r.registration_id||':'||r.schedule||':'||r.installment,
 case when d.details->'privacy'->>'version' ~ '^[0-9]{4}-' then bm_pinto.registration_year_190(r.registration_id) end,
 'bm-pinto-privados','cuota/'||r.file_key,p.confirmed_at is not null and r.contents is null
 from bm_pinto.registration_test_receipts r left join bm_pinto.registration_test_payment_reviews p using(registration_id,schedule,installment)
 left join bm_pinto.registration_test_details d using(registration_id) where r.file_key is not null
 union all select 'Socios',id::text,case when season ~ '^20[0-9]{2}/20[0-9]{2}$' then case when right(season,4)::int=left(season,4)::int+1 then left(season,4)::int end end,
 'bm-pinto-privados','socio/'||file_key,approved_at is not null and rejected_at is null and not awaiting_receipt and receipt is null
 from bm_pinto.membership_test_requests where file_key is not null
 union all select 'Tienda',r.id::text,null,'bm-pinto-justificantes',r.object_path,o.payment_status='confirmed' and o.confirmed_at is not null
 from bm_pinto.receipts r join bm_pinto.orders o on o.id=r.order_id
 union all select 'Pedidos',id::text,null,'bm-pinto-lotes',excel_object_path,status='sent' and sent_at is not null
 from bm_pinto.batches where excel_object_path is not null
 union all select 'Actividades',p.id::text,case when count(distinct a.season)=1 and min(a.season) ~ '^20[0-9]{2}/20[0-9]{2}$' then case when right(min(a.season),4)::int=left(min(a.season),4)::int+1 then left(min(a.season),4)::int end end,
 'bm-pinto-actividades',p.receipt_path,p.status='confirmed' and count(distinct a.season)=1
 from bm_pinto.activity_payments_200 p left join bm_pinto.activity_allocations_200 x on x.payment_id=p.id
 left join bm_pinto.activity_parties_200 z on z.id=x.party_id left join bm_pinto.activities_200 a on a.id=z.activity_id
 where p.receipt_path is not null group by p.id
)
select f.tipo,f.referencia,coalesce(f.inicio,a.inicio) inicio,f.bucket,f.ruta,
 coalesce(f.ok,false) and count(*) over(partition by bucket,ruta)=1 and not exists(select from bm_pinto.file_queue_245 q where q.object_path=f.ruta) conciliado
 from fuentes f left join archivo.asignaciones a using(tipo,referencia);

create view archivo.vigentes as
 select d.id,f.inicio,d.tipo,d.referencia,d.bucket,d.ruta,
 coalesce(f.conciliado,false) and f.inicio=d.inicio as conciliado,d.retenido
 from archivo.documentos d left join archivo.fuentes f using(tipo,referencia,bucket,ruta);

create function public.bm_pinto_archivo_estados_247() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_array(d.tipo,case when d.tipo in ('Tienda','Pedidos') then d.ruta else d.referencia end,c.estado)),'[]')
 from archivo.documentos d join archivo.copias c on c.documento=d.id
 where c.estado in ('archivado','retirando') and auth.uid() is not null and (
 public.bm_pinto_is_admin()
 or (d.tipo in ('Inscripciones','Socios') and public.bm_pinto_can_manage_club_204())
 or (d.tipo in ('Tienda','Pedidos') and public.bm_pinto_can_manage_store_204())
 or (d.tipo='Inscripciones' and exists(select from bm_pinto.registration_test_owners o where o.user_id=auth.uid() and o.registration_id::text=split_part(d.referencia,':',1)))
 or (d.tipo='Actividades' and exists(select from bm_pinto.activity_payments_200 p where p.id::text=d.referencia and (p.actor=auth.uid() or bm_pinto.activity_scope_visible_200(p.scope_key)))))
$$;
revoke all on function public.bm_pinto_archivo_estados_247() from public,anon;
grant execute on function public.bm_pinto_archivo_estados_247() to authenticated;

-- Las cuentas del club no pueden ejecutar la retirada. La aprobación no escribe en Storage.
alter table archivo.lotes add column revocado timestamptz;
alter table archivo.copias add column version_objeto text;
create function archivo.permitido(y integer) returns boolean language sql stable set search_path='' as $$
 select coalesce((select y<least(registration_year,membership_year)
   and (now() at time zone 'Europe/Madrid')::date>=make_date(y+1,10,1)
   from bm_pinto.campaign_ui_control_190),false)
$$;
create view archivo.inventario as
 select d.id,f.inicio,d.tipo,d.referencia,d.bucket,d.ruta,f.conciliado,d.retenido,
 o.id objeto,o.version::text version_objeto,o.metadata->>'mimetype' mime,(o.metadata->>'size')::bigint bytes
 from archivo.documentos d join archivo.fuentes f using(tipo,referencia,bucket,ruta,inicio)
 left join storage.objects o on o.bucket_id=d.bucket and o.name=d.ruta
 where f.conciliado and not d.retenido and d.tipo in ('Inscripciones','Socios','Tienda','Pedidos','Actividades');

create function public.bm_pinto_archivo_panel_247(accion text default 'listar', datos jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare y int;s text:=datos->>'sello'; n int;
begin
 if auth.uid() is null or public.bm_pinto_is_admin() is not true or not exists(select from auth.users where id=auth.uid() and email_confirmed_at is not null)
 then raise exception 'Solo administradores verificados' using errcode='42501';end if;
 if accion in ('asignar','cerrar') then
   y:=(datos->>'inicio')::int;
   if archivo.permitido(y) is not true then raise exception 'Temporada protegida';end if;
   if accion='asignar' then
     insert into archivo.asignaciones(tipo,referencia,inicio,actor)
      select tipo,referencia,y,auth.uid() from archivo.fuentes where tipo=datos->>'tipo' and referencia=datos->>'referencia'
       and inicio is null and conciliado and tipo in ('Inscripciones','Pedidos','Tienda');
     if not found then raise exception 'Documento no disponible'; end if;
   else
     insert into archivo.cierres values(y,true) on conflict(inicio) do update set cerrado=true;
     insert into archivo.eventos(accion,actor) values('cierre '||y,auth.uid());
   end if;
 elsif accion='confirmar' then
   perform 1 from archivo.lotes where sello=s for update;
   select count(*) into n from archivo.copias where lote=s;
   if n=0 or (datos->>'texto') is distinct from ('RETIRAR '||n||' '||left(s,8))
    or not exists(select from archivo.lotes where sello=s and archivo.permitido(inicio))
    or exists(select from archivo.copias c left join archivo.inventario i on i.id=c.documento where c.lote=s
     and (c.estado not in ('copiado','archivado','retirando') or c.estado='copiado' and (i.objeto is distinct from c.objeto or i.version_objeto is distinct from c.version_objeto)))
    or not exists(select from archivo.copias where lote=s and estado in ('copiado','retirando'))
   then raise exception 'Confirmación inválida o lote modificado';end if;
   update archivo.lotes set aprobado=null,actor=null,revocado=null where sello=s;
   perform archivo.aprobar(s);
 elsif accion='revocar' then
    update archivo.lotes set revocado=now() where sello=s;
    insert into archivo.eventos(lote,accion,actor) values(s,'revocado',auth.uid());
 elsif accion<>'listar' then raise exception 'Acción desconocida';end if;
 return jsonb_build_object(
 'limite',(select least(registration_year,membership_year) from bm_pinto.campaign_ui_control_190),
 'temporadas',coalesce((select jsonb_agg(t order by inicio desc) from (
 select f.inicio,archivo.permitido(f.inicio) permitida,coalesce(c.cerrado,false) cerrada,count(*) total,
 count(*) filter(where not f.conciliado) pendientes from archivo.fuentes f left join archivo.cierres c using(inicio)
 where f.inicio is not null group by f.inicio,c.cerrado)t),'[]'),
 'pendientes',(select count(*) from archivo.fuentes where inicio is null),
 'asignables',coalesce((select jsonb_agg(t) from (select f.tipo,f.referencia,coalesce(o.reference,f.referencia) etiqueta
 from archivo.fuentes f left join bm_pinto.receipts r on f.tipo='Tienda' and r.id::text=f.referencia
 left join bm_pinto.orders o on o.id=r.order_id where f.inicio is null and f.conciliado and f.tipo in ('Inscripciones','Pedidos','Tienda'))t),'[]'),
 'lotes',coalesce((select jsonb_agg(t order by preparado desc) from (
 select l.sello,l.inicio,l.preparado,l.revocado is null and l.aprobado>now()-interval '30 minutes' autorizado,
 count(*) total,count(*) filter(where k.estado='archivado') archivados,count(*) filter(where k.estado='repuesto') restaurados,
 jsonb_agg(jsonb_build_object('tipo',d.tipo,'ref',d.referencia,'bytes',k.bytes,'estado',k.estado) order by d.tipo,d.referencia) documentos
 from archivo.lotes l join archivo.copias k on l.sello=k.lote join archivo.documentos d on k.documento=d.id group by l.sello)t),'[]'));
end $$;
revoke all on function public.bm_pinto_archivo_panel_247(text,jsonb) from public,anon,service_role;
grant execute on function public.bm_pinto_archivo_panel_247(text,jsonb) to authenticated;

-- Proceso privado en el PC. No tiene ninguna operación para aprobar.
create function public.bm_pinto_archivo_operar_247(accion text,datos jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare y int:=(datos->>'inicio')::int;s text:=datos->>'sello';r jsonb;v archivo.inventario%rowtype;
 k archivo.copias%rowtype; l archivo.lotes%rowtype; siguiente text;
begin
 if not exists(select from archivo.cierres where inicio=y and cerrado) then raise exception 'Falta cierre';end if;
 if accion not in ('reponer','repuesto') and archivo.permitido(y) is not true then raise exception 'Temporada protegida';end if;
 if accion='inventario' then
  insert into archivo.documentos(inicio,tipo,referencia,bucket,ruta,conciliado)
   select inicio,tipo,referencia,bucket,ruta,true from archivo.fuentes where inicio=y and conciliado
   on conflict(tipo,referencia) do update set ruta=excluded.ruta,bucket=excluded.bucket,inicio=excluded.inicio
   where not exists(select from archivo.copias c where c.documento=archivo.documentos.id and c.estado<>'repuesto');
  return coalesce((select jsonb_agg(i order by i.id) from archivo.inventario i where i.inicio=y and
   not exists(select from archivo.copias c where c.documento=i.id and c.estado<>'repuesto')),'[]');
 elsif accion='registrar' then
  if coalesce(jsonb_array_length(datos->'archivos'),0)=0 then raise exception 'Sin documentos';end if;
  insert into archivo.lotes(sello,inicio) values(s,y);
  for r in select value from jsonb_array_elements(datos->'archivos') loop
   select * into strict v from archivo.inventario where id=(r->>'id')::uuid and inicio=y;
   if v.objeto is null or v.version_objeto is null or (r-'sha') is distinct from to_jsonb(v) or (r->>'sha')!~'^[a-f0-9]{64}$' then raise exception 'Origen cambiado';end if;
   insert into archivo.copias(lote,documento,objeto,huella,bytes,version_objeto) values(s,v.id,v.objeto,r->>'sha',v.bytes,v.version_objeto);
  end loop;
  insert into archivo.eventos(lote,accion) values(s,'verificado');
  return 'true';
 end if;
 select * into strict l from archivo.lotes where sello=s and inicio=y for update;
 select * into strict k from archivo.copias where lote=s and documento=(datos->>'id')::uuid for update;
 if k.huella is distinct from datos->>'sha' then raise exception 'Huella incorrecta';end if;
 if accion in ('reponer','repuesto') then
   if k.estado='repuesto' then return '"repuesto"';end if;
   if k.estado not in ('copiado','retirando','archivado') then raise exception 'No archivado';end if;
   update archivo.lotes set revocado=now() where sello=s;
   if accion='reponer' then return '"reponer"';end if;
   if not exists(select from archivo.documentos d join storage.objects o on o.name=d.ruta and o.bucket_id=d.bucket where d.id=k.documento and (o.metadata->>'size')::bigint=k.bytes) then raise exception 'Falta original';end if;
   siguiente:='repuesto';
 else
   if l.revocado is not null or l.aprobado is null or l.aprobado<=now()-interval '30 minutes' or not exists(select from bm_pinto.club_admins a join auth.users u on u.id=a.user_id where a.user_id=l.actor and u.email_confirmed_at is not null) then raise exception 'Falta aprobación vigente'; end if;
   select * into strict v from archivo.inventario where inicio=y and id=k.documento;
   if k.estado='archivado' and v.objeto is null then return '"archivado"';end if;
   if k.estado='retirando' and v.objeto is null then siguiente:='archivado';
   elsif k.estado in ('copiado','retirando') and v.objeto=k.objeto and v.version_objeto=k.version_objeto and v.bytes=k.bytes then
     if accion='comprobar' then return '"copiado"';end if;
     if accion<>'retirar' then raise exception 'Original aún presente';end if;
     siguiente:='retirando';
   else raise exception 'El original ha cambiado';end if;
 end if;
 update archivo.copias set estado=siguiente where lote=s and documento=k.documento;
 insert into archivo.eventos(lote,documento,accion,actor) values(s,k.documento,siguiente,l.actor);
 return to_jsonb(siguiente);
end $$;
revoke all on function public.bm_pinto_archivo_operar_247(text,jsonb) from public,anon,authenticated;
grant execute on function public.bm_pinto_archivo_operar_247(text,jsonb) to service_role;
revoke all on all tables in schema archivo from public,anon,authenticated,service_role;
revoke all on all functions in schema archivo from public,anon,authenticated,service_role;

-- Aggregate only. Never return paths, tokens, SQL commands, or raw error text.
create or replace function bm_pinto.system_health_246() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
 files jsonb; queue jsonb; jobs jsonb;
begin
 if auth.uid() is null or public.bm_pinto_is_admin() is not true or not exists (
   select from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null
 ) then raise exception 'Solo para administradores' using errcode='42501'; end if;

 with refs(bucket,path,required) as (
   select 'bm-pinto-justificantes',object_path,true from bm_pinto.receipts
   union all select 'bm-pinto-lotes',excel_object_path,true from bm_pinto.batches
   union all select 'bm-pinto-plantillas-socios',object_name,true from bm_pinto.membership_card_templates_193
   union all select 'bm-pinto-actividades',receipt_path,status::text not in ('awaiting_receipt','cancelled','rejected') from bm_pinto.activity_payments_200
   union all select 'bm-pinto-privados','cuota/'||file_key,contents is null from bm_pinto.registration_test_receipts
   union all select 'bm-pinto-privados','socio/'||file_key,receipt is null from bm_pinto.membership_test_requests
   union all select 'bm-pinto-privados','foto/'||file_key,image is null from bm_pinto.family_player_photos
 ), links as (
   select bucket,path,bool_or(required) required from refs where nullif(path,'') is not null group by bucket,path
 ), totals as (
   select coalesce(o.bucket_id,l.bucket) bucket,count(o.id) objects,
     coalesce(sum((o.metadata->>'size')::bigint),0) bytes,
     count(*) filter(where o.id is not null and o.metadata->>'size' is null) unknown_size,
     count(*) filter(where l.required and o.id is null and ar.estado is null) missing,
 count(*) filter(where o.id is null and ar.estado='archivado') archived,
 count(*) filter(where ar.estado='retirando') processing,
     count(*) filter(where l.path is null and o.created_at < now()-interval '24 hours'
       and o.bucket_id in ('bm-pinto-justificantes','bm-pinto-lotes','bm-pinto-plantillas-socios','bm-pinto-actividades','bm-pinto-privados')) unlinked
   from storage.objects o full join links l on l.bucket=o.bucket_id and l.path=o.name
   left join (select d.bucket,d.ruta,c.estado from archivo.documentos d join archivo.copias c on d.id=c.documento
       where c.estado in ('archivado','retirando')) ar on ar.bucket=l.bucket and ar.ruta=l.path
   group by 1
 )
 select coalesce(jsonb_agg(to_jsonb(t) order by bytes desc),'[]') into files from totals t;

 select jsonb_build_object('total',count(*),'due',count(*) filter(where due_at<=now()),
   'retry',count(*) filter(where attempts>1 or (attempts=1 and due_at<=now())),'repeated',count(*) filter(where attempts>=3),
   'late',count(*) filter(where due_at<now()-interval '5 minutes'),
   'next',min(due_at) filter(where attempts>0))
 into queue from bm_pinto.file_queue_245;

 if to_regclass('cron.job') is not null and to_regclass('cron.job_run_details') is not null then
   with expected(name,minutes) as (values ('archivos-privados-244',1),('recordatorios-inscripcion',5),('carnes-socios-vitalicios',10))
   select jsonb_agg(jsonb_build_object('name',e.name,'active',j.active,'schedule',j.schedule,
       'last',d.start_time,'status',d.status,'stale',d.start_time<now()-make_interval(mins=>3*e.minutes)) order by e.minutes)
   into jobs from expected e left join cron.job j on j.jobname=e.name and j.username=current_user
   left join lateral (select start_time,status from cron.job_run_details where jobid=j.jobid
       order by start_time desc limit 1) d on true;
 end if;
 return jsonb_build_object('checked',now(),'database',pg_database_size(current_database()),'files',files,'queue',queue,'jobs',jobs);
end $$;
revoke all on function bm_pinto.system_health_246() from public,anon,authenticated,service_role;
grant execute on function bm_pinto.system_health_246() to authenticated;
create or replace function public.bm_pinto_system_health_246() returns jsonb
language sql stable security invoker set search_path=''
return bm_pinto.system_health_246();
revoke all on function public.bm_pinto_system_health_246() from public,anon,authenticated,service_role;
grant execute on function public.bm_pinto_system_health_246() to authenticated;

notify pgrst,'reload schema';
