-- Dependencias desechables para probar los permisos con las operaciones reales de tienda.
-- No ejecutar en producción.
create table bm_pinto.batches(id bigint generated always as identity primary key,status text default 'open',is_test boolean default false,sent_at timestamptz,sent_by uuid,excel_object_path text,snapshot jsonb);
create table bm_pinto.receipts(id bigint generated always as identity primary key,order_id uuid,object_path text unique,mime_type text,byte_size bigint,constraint receipts_object_path_key unique(object_path));
create table bm_pinto.audit_events(id bigint generated always as identity primary key,actor_id uuid,order_id uuid,batch_id bigint,action text);
create table bm_pinto.guest_test_links(token_hash bytea primary key);
alter table bm_pinto.orders add column batch_id bigint,add column confirmed_at timestamptz,add column confirmed_by uuid;
create or replace function bm_pinto.checkout_is_test() returns boolean language sql stable as $$select false$$;
create or replace function bm_pinto.member_matches(text) returns boolean language sql stable as $$select false$$;
create or replace function bm_pinto.save_test_order(jsonb) returns jsonb language sql as $$select jsonb_build_object('fixture',true)$$;
CREATE OR REPLACE FUNCTION bm_pinto.require_admin()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if not public.bm_pinto_is_admin() then raise exception 'Acceso restringido al club' using errcode='42501'; end if;
end;$function$;
CREATE OR REPLACE FUNCTION public.bm_pinto_check_test_member(identifier text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 perform bm_pinto.require_admin();
 if length(coalesce(identifier,''))>40 then return false; end if;
 return bm_pinto.member_matches(identifier);
end;$function$;
CREATE OR REPLACE FUNCTION public.bm_pinto_close_test_batch(batch_id bigint, expected_order_ids uuid[], excel_path text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare b bm_pinto.batches; actual uuid[]; snap jsonb; next_id bigint;
begin
 perform bm_pinto.require_admin(); perform pg_advisory_xact_lock(87212601);
 select * into b from bm_pinto.batches where id=batch_id and is_test = bm_pinto.checkout_is_test() for update;
 if not found then raise exception 'Lote no encontrado'; end if;
 if b.status='sent' then return b.id; end if;
 select array_agg(o.id order by o.id) into actual from bm_pinto.orders o where o.batch_id=b.id and o.is_test = bm_pinto.checkout_is_test() and o.payment_status='confirmed';
 if actual is null then raise exception 'Lote vacío'; end if;
 if actual is distinct from (select array_agg(v order by v) from unnest(expected_order_ids) v) then raise exception 'El lote ha cambiado. Actualiza y vuelve a descargar el Excel'; end if;
 if split_part(excel_path,'/',1)<>b.id::text or not exists(select 1 from storage.objects where bucket_id='bm-pinto-lotes' and name=excel_path) then raise exception 'Falta guardar el Excel'; end if;
 select jsonb_agg(to_jsonb(o)||jsonb_build_object('lines',(select jsonb_agg(to_jsonb(l) order by l.id) from bm_pinto.order_lines l where l.order_id=o.id)) order by o.id)
 into snap from bm_pinto.orders o where o.id=any(actual);
 update bm_pinto.batches set status='sent',sent_at=now(),sent_by=auth.uid(),excel_object_path=excel_path,snapshot=snap where id=b.id;
 insert into bm_pinto.batches(is_test) values(b.is_test) returning id into next_id;
 insert into bm_pinto.audit_events(actor_id,batch_id,action) values(auth.uid(),b.id,'test_batch_sent');
 return next_id;
end;$function$;
CREATE OR REPLACE FUNCTION public.bm_pinto_confirm_test_payment(order_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare b bigint; o bm_pinto.orders;
begin
 perform bm_pinto.require_admin(); perform pg_advisory_xact_lock(87212601);
 select id into b from bm_pinto.batches where status='open' and is_test = bm_pinto.checkout_is_test() for update;
 if b is null then raise exception 'No hay lote abierto'; end if;
 select * into o from bm_pinto.orders where id=order_id and is_test = bm_pinto.checkout_is_test() for update;
 if not found then raise exception 'Pedido no encontrado'; end if;
 if o.batch_id is not null and o.batch_id<>b then raise exception 'El pedido ya fue enviado'; end if;
 if o.payment_status='confirmed' then return; end if;
 update bm_pinto.orders set payment_status='confirmed',confirmed_at=now(),confirmed_by=auth.uid(),batch_id=b where id=o.id;
 insert into bm_pinto.audit_events(actor_id,order_id,batch_id,action) values(auth.uid(),o.id,b,'test_payment_confirmed');
end;$function$;
CREATE OR REPLACE FUNCTION public.bm_pinto_create_test_order(payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform bm_pinto.require_admin();
  return bm_pinto.save_test_order(payload);
end;$function$;
CREATE OR REPLACE FUNCTION public.bm_pinto_new_guest_test_link()
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare secret text;
begin
  perform bm_pinto.require_admin();
  secret := replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-','');
  insert into bm_pinto.guest_test_links(token_hash) values (sha256(convert_to(secret,'UTF8')));
  return secret;
end;$function$;
CREATE OR REPLACE FUNCTION public.bm_pinto_register_test_receipt(order_id uuid, object_path text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare obj storage.objects; o bm_pinto.orders; mime text; bytes bigint;
begin
 perform bm_pinto.require_admin();
 select * into o from bm_pinto.orders where id=order_id and is_test = bm_pinto.checkout_is_test() for update;
 if not found or o.batch_id is not null then raise exception 'Pedido no disponible para adjuntar'; end if;
 if split_part(object_path,'/',1)<>o.id::text then raise exception 'Ruta inválida'; end if;
 select * into obj from storage.objects where bucket_id='bm-pinto-justificantes' and name=object_path;
 if not found then raise exception 'Archivo no encontrado'; end if;
 mime:=obj.metadata->>'mimetype'; bytes:=(obj.metadata->>'size')::bigint;
 if mime is null or bytes is null or bytes not between 1 and 10485760 then raise exception 'Archivo inválido'; end if;
 insert into bm_pinto.receipts(order_id,object_path,mime_type,byte_size) values(o.id,object_path,mime,bytes)
 on conflict on constraint receipts_object_path_key do nothing;
 update bm_pinto.orders set payment_status='receipt_received' where id=o.id and payment_status<>'confirmed';
 insert into bm_pinto.audit_events(actor_id,order_id,action) values(auth.uid(),o.id,'test_receipt_registered');
end;$function$;
CREATE OR REPLACE FUNCTION public.bm_pinto_test_panel()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result jsonb;
begin
 perform bm_pinto.require_admin();
 select jsonb_build_object(
 'batch',(select to_jsonb(b) from bm_pinto.batches b where status='open' and is_test = bm_pinto.checkout_is_test()),
 'orders',coalesce((select jsonb_agg(to_jsonb(o)||jsonb_build_object(
   'lines',coalesce((select jsonb_agg(to_jsonb(l) order by l.id) from bm_pinto.order_lines l where l.order_id=o.id),'[]'::jsonb),
   'receipts',coalesce((select jsonb_agg(to_jsonb(r)) from bm_pinto.receipts r where r.order_id=o.id),'[]'::jsonb)) order by o.created_at desc)
  from bm_pinto.orders o left join bm_pinto.batches b on b.id=o.batch_id where o.is_test = bm_pinto.checkout_is_test() and (o.batch_id is null or b.status='open')),'[]'::jsonb),
 'archives',coalesce((select jsonb_agg(to_jsonb(b) order by b.id desc) from bm_pinto.batches b where b.status='sent' and b.is_test = bm_pinto.checkout_is_test()),'[]'::jsonb)) into result;
 return result;
end;$function$;
create policy bm_pinto_test_files_read on storage.objects for select to authenticated using(bucket_id=any(array['bm-pinto-justificantes','bm-pinto-lotes']) and public.bm_pinto_is_admin());
create policy bm_pinto_test_receipts_insert on storage.objects for insert to authenticated with check(bucket_id='bm-pinto-justificantes' and public.bm_pinto_is_admin());
create policy bm_pinto_test_batches_insert on storage.objects for insert to authenticated with check(bucket_id='bm-pinto-lotes' and public.bm_pinto_is_admin());
revoke all on bm_pinto.batches,bm_pinto.receipts,bm_pinto.audit_events,bm_pinto.guest_test_links from public,anon,authenticated;

