-- Docker con demo cargada. Todos los cambios de datos se revierten al finalizar.
-- Un cambio de etiqueta (p. ej. al vincular a los hijos) no modifica los importes del justificante.
begin;
do $$
declare
 f jsonb; a jsonb; p jsonb; reparto jsonb; distinto jsonb;
 torneo text:='a:00000271-0000-4000-8000-000000000002';
 loteria text:='a:00000271-0000-4000-8000-000000000003';
begin
 select jsonb_build_object('sub',id,'email',email,'role','authenticated') into strict f from auth.users where email='familia@example.test';
 select jsonb_build_object('sub',id,'email',email,'role','authenticated') into strict a from auth.users where email='admin@example.test';
 update bm_pinto.pagos_271 set status='reversed' where actor=(f->>'sub')::uuid and status in('review','confirmed');
 perform set_config('request.jwt.claims',f::text,true);
 reparto:=jsonb_build_array(jsonb_build_object('key',loteria,'cents',5000),jsonb_build_object('key',torneo,'cents',3000));
 distinto:=jsonb_build_array(jsonb_build_object('key',loteria,'cents',4000),jsonb_build_object('key',torneo,'cents',4000));
 p:=public.bm_pinto_pagos_271('draft',jsonb_build_object('lines',reparto));
 perform public.bm_pinto_pagos_271('submit',p||'{"file":"JVBERi0xLjQ="}'::jsonb);
 perform set_config('request.jwt.claims',a::text,true);
 update bm_pinto.activities_200 set title='Lotería actualizada' where id=substr(loteria,3)::uuid;
 begin
  perform public.bm_pinto_pagos_271('reject',p||'{"reason":" "}'::jsonb);
  raise exception 'Rechazo sin motivo';
 exception when raise_exception then if sqlerrm<>'Indica el motivo' then raise;end if;end;
 begin
  perform public.bm_pinto_pagos_271('approve',p||jsonb_build_object('lines',distinto,'received',8000,'reason',''));
  raise exception 'Cambio de reparto sin motivo con el mismo total';
 exception when raise_exception then if sqlerrm<>'Indica el motivo del ajuste' then raise;end if;end;
 perform public.bm_pinto_pagos_271('approve',p||jsonb_build_object('lines',reparto,'received',8000,'reason',''));
 assert exists(select from bm_pinto.pagos_271 where id=(p->>'id')::bigint and status='confirmed' and lines=original and reason='');
 raise notice 'OK confirmación directa tras renombrar, motivo obligatorio al redistribuir o rechazar';
end$$;
rollback;
begin;
do $$begin
 if not exists(select from auth.users where email='familia@example.test') then raise exception 'Solo demo';end if;
 update bm_pinto.pagos_271 set status='reversed' where actor=(select id from auth.users where email='familia@example.test') and status in('review','confirmed');
end$$;
do $$
declare u uuid; m uuid; f jsonb; a jsonb; b jsonb; lines jsonb; res jsonb; plan jsonb;
 r uuid:='00000271-0000-4000-8000-000000000001'; q text:='q:'||r||':standard:3';
 t text:='a:00000271-0000-4000-8000-000000000002'; l text:='a:00000271-0000-4000-8000-000000000003';
 x text; paid jsonb; adj jsonb; fail boolean;
begin
 select id,jsonb_build_object('sub',id,'email',email,'role','authenticated') into strict u,f from auth.users where email='familia@example.test';
 select id,jsonb_build_object('sub',id,'email',email,'role','authenticated') into strict m,a from auth.users where email='admin@example.test';
 perform set_config('request.jwt.claims',f::text,true);
 lines:=jsonb_build_array(jsonb_build_object('key',q,'cents',16000),jsonb_build_object('key',t,'cents',7000),jsonb_build_object('key',l,'cents',5000));
 adj:=jsonb_build_array(jsonb_build_object('key',q,'cents',16000),jsonb_build_object('key',t,'cents',2000),jsonb_build_object('key',l,'cents',2000));
 foreach x in array array['admin','approve','cash','reject'] loop
 fail:=false;begin perform public.bm_pinto_pagos_271(x);exception when insufficient_privilege then fail:=true;end;assert fail;end loop;
 fail:=false;begin perform public.bm_pinto_pagos_271('draft',jsonb_build_object('lines',lines||lines));exception when raise_exception then fail:=true;end;assert fail;
 update bm_pinto.activities_200 set allow_partial=false where id=substr(t,3)::uuid;
 fail:=false;begin perform public.bm_pinto_pagos_271('draft',jsonb_build_object('lines',adj));exception when raise_exception then fail:=true;end;assert fail;
 update bm_pinto.activities_200 set allow_partial=true where id=substr(t,3)::uuid;
 res:=public.bm_pinto_pagos_271('draft',jsonb_build_object('lines',lines));
 b:=public.bm_pinto_pagos_271('draft',jsonb_build_object('lines',lines));
 perform public.bm_pinto_pagos_271('submit',res||'{"file":"JVBERi0xLjQ="}'::jsonb);
 assert not exists(select from bm_pinto.debts_271(u) where k in(q,t,l));
 fail:=false;begin perform public.bm_pinto_pagos_271('submit',b||'{"file":"JVBERi0xLjU="}'::jsonb);exception when raise_exception then fail:=true;end;assert fail;
 perform set_config('request.jwt.claims',a::text,true);
 assert public.bm_pinto_pagos_271('download',res)->>'mime'='application/pdf';
 perform public.bm_pinto_pagos_271('reject',res||'{"reason":"Prueba"}'::jsonb);
 assert (select sum(cents) from bm_pinto.debts_271(u) where k in(q,t,l))=28000;
 perform set_config('request.jwt.claims',f::text,true);
 perform public.bm_pinto_pagos_271('submit',b||'{"file":"JVBERi0xLjQ="}'::jsonb);
 perform set_config('request.jwt.claims',a::text,true);
 perform public.bm_pinto_pagos_271('approve',b||jsonb_build_object('lines',adj,'received',20000,'reason','Importe corregido'));
 assert (select cents from bm_pinto.debts_271(u) where k=t)=5000;
 assert (select cents from bm_pinto.debts_271(u) where k=l)=3000;
 assert not exists(select from bm_pinto.debts_271(u) where k=q);
 assert exists(select from bm_pinto.pagos_271 where id=(b->>'id')::bigint and reviewer=m and reviewed is not null and pagos_271.lines<>original);
 perform public.bm_pinto_pagos_271('cash',jsonb_build_object('who',u,'lines',jsonb_build_array(jsonb_build_object('key',t,'cents',1000))));
 assert (select cents from bm_pinto.debts_271(u) where k=t)=4000;
 raise notice 'OK permisos, parciales, duplicados, rechazo, descarga, ajuste de 280 a 200, banco y efectivo';
end$$;
rollback;
begin;
do $$begin
 if not exists(select from auth.users where email='familia@example.test') then raise exception 'Solo demo';end if;
 update bm_pinto.pagos_271 set status='reversed' where actor=(select id from auth.users where email='familia@example.test') and status in('review','confirmed');
end$$;
do $$declare u uuid; r uuid:='00000271-0000-4000-8000-000000000001';plan jsonb;begin
 select id into u from auth.users where email='familia@example.test';
 perform set_config('request.jwt.claims',(select jsonb_build_object('sub',id,'email',email,'role','authenticated')::text from auth.users where email='admin@example.test'),true);
 perform public.bm_pinto_pagos_271('cash',jsonb_build_object('who',u,'lines',jsonb_build_array(jsonb_build_object('key','q:'||r||':standard:3','cents',6000))));
 plan:=bm_pinto.registration_membership_payment_plan(r);
 assert (plan->>'pending')::numeric=100 and (plan->>'confirmed')::numeric=260;
 assert exists(select from bm_pinto.registration_reminder_candidates('2026-12-17') where registration_id=r and amount=100 and due_on='2026-12-24');
 raise notice 'OK recordatorio por el saldo restante con vencimiento original';
end$$;
rollback;

begin;
do $$begin
 if not exists(select from auth.users where email='familia@example.test') then raise exception 'Solo demo';end if;
 update bm_pinto.pagos_271 set status='reversed' where actor=(select id from auth.users where email='familia@example.test') and status in('review','confirmed');
end$$;
do $$declare u uuid; r uuid:='00000271-0000-4000-8000-000000000001';plan jsonb;begin
 select id into u from auth.users where email='familia@example.test';
 perform set_config('request.jwt.claims',(select jsonb_build_object('sub',id,'email',email,'role','authenticated')::text from auth.users where email='admin@example.test'),true);
 insert into bm_pinto.registration_test_agreements(registration_id,on_demand) values(r,false);
 insert into bm_pinto.registration_test_agreement_payments(registration_id,installment,amount,due_on) values(r,1,90,'2027-01-21'),(r,2,70,'2027-02-20');
 perform public.bm_pinto_pagos_271('cash',jsonb_build_object('who',u,'lines',jsonb_build_array(jsonb_build_object('key','q:'||r||':agreement:1','cents',2000))));
 plan:=bm_pinto.registration_membership_payment_plan(r);
 assert (plan->>'pending')::numeric=140 and (plan->>'confirmed')::numeric=220;
 assert exists(select from bm_pinto.debts_271(u) where due='2027-01-21' and cents=7000 and k='q:'||r||':agreement:1');
 assert exists(select from bm_pinto.registration_test_agreement_payments where registration_id=r and amount=90 and due_on='2027-01-21');
 raise notice 'OK acuerdo personalizado y vencimientos intactos';
end$$;
rollback;
