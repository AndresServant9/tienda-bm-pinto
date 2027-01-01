begin;
do $$
declare p bm_pinto.pagos_271; f record; h jsonb;
begin
 select * into strict p from bm_pinto.pagos_271 where status='confirmed';
 if p.file is not null or exists(select from bm_pinto.file_queue_245) then raise exception 'Traslado incompleto';end if;
 select * into strict f from archivo.fuentes where tipo='Pagos agrupados' and referencia=p.id::text;
 if f.ruta<>'pago/'||p.file_key or not f.conciliado or f.inicio is distinct from 2026 or archivo.permitido(f.inicio) then
  raise exception 'Vínculo o temporada incorrectos';
 end if;
 perform set_config('request.jwt.claims',(select jsonb_build_object('role','authenticated','sub',u.id,'email',u.email)::text
   from auth.users u join bm_pinto.club_admins a on a.user_id=u.id limit 1),true);
 select x into strict h from jsonb_array_elements(bm_pinto.system_health_246()->'files') x where x->>'bucket'=f.bucket;
 assert h @> '{"objects":1,"missing":0,"unlinked":0,"processing":0}';
 -- No se llama al operador de borrado. Se simula únicamente la inmovilización de la ficha.
 insert into archivo.cierres(inicio) values(f.inicio);
 insert into archivo.documentos(inicio,tipo,referencia,bucket,ruta,conciliado)
 values(f.inicio,f.tipo,f.referencia,f.bucket,f.ruta,true);
 assert exists(select from archivo.estado where tipo=f.tipo and referencia=f.referencia and etiqueta='Descargar');
 begin
  perform public.bm_pinto_pagos_271('reverse',jsonb_build_object('id',p.id,'revision',0,'reason','Prueba','received',0));
  raise exception 'Se pudo revertir un pago archivado';
 exception when raise_exception then
  if sqlerrm not like 'Este pago forma parte de un archivo%' then raise; end if;
 end;
end$$;
rollback;
