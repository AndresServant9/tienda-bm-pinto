-- La familia transfiere antes de enviar el pedido. Un inicio abandonado deja un hueco.
-- No se recalculan referencias ni se modifican las filas anteriores.
create sequence bm_pinto.store_payment_270 as bigint no cycle;
revoke all on sequence bm_pinto.store_payment_270 from public, anon, authenticated;
alter table bm_pinto.guest_test_links add column bank_reference text;
alter sequence bm_pinto.store_payment_270 owned by bm_pinto.guest_test_links.bank_reference;
alter table bm_pinto.guest_test_links alter column bank_reference
 set default ('T-' || to_char(nextval('bm_pinto.store_payment_270'::regclass),'FM9999999999999000000'));
create unique index store_links_reference_270 on bm_pinto.guest_test_links(bank_reference)
 where bank_reference is not null;

-- Conservar las validaciones de identidad, firma, límites, caducidad e idempotencia.
-- Si cambia la versión de origen se aborta la migración.
do $migration$
declare
 src text;
 needle text;
begin
 src:=replace(pg_get_functiondef('public.bm_pinto_start_checkout_267(text,text,bigint,text)'::regprocedure),chr(13),'');
 needle:=$old$insert into bm_pinto.guest_test_links(token_hash) values(sha256(convert_to(secret,'UTF8')));
 return jsonb_build_object('code',secret);$old$;
 if strpos(src,needle)=0 then raise exception 'Revisar inicio de pedidos 267'; end if;
 execute replace(src,needle,$new$declare ref text;
 begin
   insert into bm_pinto.guest_test_links(token_hash) values(sha256(convert_to(secret,'UTF8')))
   returning bank_reference into ref;
   return jsonb_build_object('code',secret,'payment_reference',ref);
 end;$new$);

 src:=pg_get_functiondef('public.bm_pinto_create_guest_test_order(text,jsonb)'::regprocedure);
 needle:=$old$if payload->>'transfer_reference' is distinct from 'BMP-'$old$;
 if strpos(src,needle)=0 then raise exception 'Revisar validación de referencia'; end if;
 execute replace(src,needle,$new$if (link.bank_reference is null or payload->>'transfer_reference' is distinct from link.bank_reference)
       and payload->>'transfer_reference' is distinct from 'BMP-'$new$);
end
$migration$;

-- Los lotes enviados contienen una instantánea sin justificantes.
-- Consultar sus rutas solo cuando se solicitan y solo desde gestión de tienda.
create function public.bm_pinto_store_receipts_270(p_order uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform bm_pinto.require_store_204();
 return (select coalesce(jsonb_agg(r.object_path order by r.object_path),'[]'::jsonb)
 from bm_pinto.receipts r join bm_pinto.orders o on o.id=r.order_id
 where o.id=p_order and o.is_test=bm_pinto.checkout_is_test());
end $$;
revoke all on function public.bm_pinto_store_receipts_270(uuid) from public,anon;
grant execute on function public.bm_pinto_store_receipts_270(uuid) to authenticated;
