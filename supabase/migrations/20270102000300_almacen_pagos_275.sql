-- Comparte la cola, los reintentos, los permisos del servicio y el contenedor privado de 244/245.
-- No modifica el horario ni la dirección de la tarea de traslado.
do $pre$
begin
 if not exists (select from storage.buckets where id='bm-pinto-privados' and not public) then
  raise exception 'Se requiere el contenedor privado de archivos';
 end if;
end $pre$;

create or replace function bm_pinto.payment_year_275(items jsonb) returns integer
language sql stable set search_path='' as $$
 select case when count(y)=count(*) then max(y) end from (
 select case when l->>'key' like 'q:%' then bm_pinto.registration_year_190(split_part(l->>'key',':',2)::uuid)
 when l->>'key' like 'a:%' then (select left(a.season,4)::int from bm_pinto.activity_parties_200 z
 join bm_pinto.activities_200 a on a.id=z.activity_id where z.id=substr(l->>'key',3)::uuid and a.season~'^[0-9]{4}/[0-9]{4}$') end y
 from jsonb_array_elements(items) l) years
$$;
revoke all on function bm_pinto.payment_year_275(jsonb) from public,anon,authenticated,service_role;

create function bm_pinto.payment_file_275() returns trigger language plpgsql set search_path='' as $$
begin
 if new.file is not null then
  new.file_key:=gen_random_uuid();
 end if;
 return new;
end $$;
revoke all on function bm_pinto.payment_file_275() from public,anon,authenticated,service_role;
create trigger payment_file_275 before insert or update of file on bm_pinto.pagos_271
 for each row execute function bm_pinto.payment_file_275();

-- Se conservan las comprobaciones del ticket y del hash del trabajador de la base de destino.
-- Si no coinciden los puntos de ampliación, se detiene el despliegue.
do $patch$
declare src text; fragment text;
begin
 src:=pg_get_functiondef('bm_pinto.sync_file_queue_245()'::regprocedure);
 fragment:=$s$elsif tg_argv[0]='foto' then$s$;
 if cardinality(string_to_array(src,fragment))<>2 then raise exception 'Revisar el disparador de archivos'; end if;
 execute replace(src,fragment,$s$elsif tg_argv[0]='pago' then
     if new.file is null then return null; end if;
   $s$||fragment);

 src:=pg_get_functiondef('bm_pinto.worker_244(text,bigint,text,text,text)'::regprocedure);
 fragment:=$s$select 'foto/'||file_key as key,mime,image as bytes,file_hash$s$;
 if cardinality(string_to_array(src,fragment))<>2 or strpos(src,'file_queue_245')=0 then
    raise exception 'Revisar la reserva de archivos';
 end if;
 src:=replace(src,fragment,$s$select 'pago/'||file_key as key,mime,file as bytes,pay.digest as file_hash
     from bm_pinto.pagos_271 pay where file_key is not null and file is not null
     union all
     $s$||fragment);
 fragment:=$s$elsif path='foto/'||k then$s$;
 if cardinality(string_to_array(src,fragment))<>2 then raise exception 'Revisar la verificación de archivos';end if;
 execute replace(src,fragment,$s$elsif path='pago/'||k then
   update bm_pinto.pagos_271 pay set file=null
   where pay.file_key=k and pay.file is not null and pay.digest=decode($5,'hex') and pay.digest=sha256(pay.file)
     and octet_length(pay.file)=(obj.metadata->>'size')::int and pay.mime=obj.metadata->>'mimetype';
 $s$||fragment);

 src:=pg_get_functiondef('bm_pinto.system_health_246()'::regprocedure);
 fragment:=$s$union all select 'bm-pinto-privados','foto/'||file_key$s$;
 if cardinality(string_to_array(src,fragment))<>2 then raise exception 'Revisar el panel de salud';end if;
 execute replace(src,fragment,$s$union all select 'bm-pinto-privados','pago/'||file_key,file is null
     from bm_pinto.pagos_271 where file_key is not null
   $s$||fragment);
end $patch$;
create trigger enqueue_payment_275 after insert or update of file or delete on bm_pinto.pagos_271
 for each row execute function bm_pinto.sync_file_queue_245('pago');
update bm_pinto.pagos_271 set file=file where file is not null and file_key is null;

-- Solo el remitente verificado y Gestión pueden recuperar el justificante.
create function bm_pinto.payment_read_275(path text) returns boolean language sql stable security definer set search_path='' as $$
 select case when path ~ '^pago/[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' then exists(
 select from bm_pinto.pagos_271 p where p.file_key=substr(path,6)::uuid and p.file is null and p.status<>'draft'
 and (p.actor=bm_pinto.activity_actor_200() or public.bm_pinto_can_manage_club_204())) else false end
$$;
revoke all on function bm_pinto.payment_read_275(text) from public,anon,service_role;
grant execute on function bm_pinto.payment_read_275(text) to authenticated;
create policy payment_read_275 on storage.objects for select to authenticated using
 (bucket_id='bm-pinto-privados' and bm_pinto.payment_read_275(name));

-- Nunca archivar antes de la última temporada afectada ni sin confirmar el ingreso.
do $archive$
declare src text:=rtrim(pg_get_viewdef('archivo.fuentes'::regclass),E'; \n\t\r');
begin
 if strpos(src,'Pagos agrupados')>0 then raise exception 'Revisar las fuentes del archivo';end if;
 execute 'create or replace view archivo.fuentes as '||src||$s$
 union all select 'Pagos agrupados',p.id::text,bm_pinto.payment_year_275(p.original),
 'bm-pinto-privados','pago/'||p.file_key,p.status='confirmed' and p.file is null
 from bm_pinto.pagos_271 p where p.file_key is not null$s$;
end $archive$;
revoke all on archivo.fuentes from public,anon,authenticated,service_role;
notify pgrst,'reload schema';
