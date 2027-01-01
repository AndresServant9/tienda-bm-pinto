-- Docker. Aislar el ensayo de los pagos que ya haya registrado la familia.
begin;
do $$begin
 if not exists(select from auth.users where email='familia@example.test') then raise exception 'Solo demo';end if;
 update bm_pinto.pagos_271 set status='reversed' where actor=(select id from auth.users where email='familia@example.test') and status in('review','confirmed');
end$$;
do $$
declare u uuid; other_user uuid; a jsonb;f jsonb; g jsonb; fam uuid; player uuid; p jsonb; lines jsonb;
 r uuid:='00000271-0000-4000-8000-000000000001'; q text:='q:'||r||':standard:3';
 t text:='a:00000271-0000-4000-8000-000000000002'; l text:='a:00000271-0000-4000-8000-000000000003';
 x text; block boolean; plan jsonb; first_id bigint; path text; draft_owner jsonb;
begin
 select id,jsonb_build_object('sub',id,'email',email,'role','authenticated') into strict u,f from auth.users where email='familia@example.test';
 select id,jsonb_build_object('sub',id,'email',email,'role','authenticated') into strict other_user,g from auth.users where email='entrenador@example.test';
 select jsonb_build_object('sub',id,'email',email,'role','authenticated') into strict a from auth.users where email='admin@example.test';
 assert exists(select from bm_pinto.registration_test_owners where registration_id=r and user_id=u);
 select id,'pago/'||file_key into first_id,path from bm_pinto.pagos_271 where actor=u and file_key is not null and file is null limit 1;
 if path is not null then
  perform set_config('request.jwt.claims',f::text,true);
  assert bm_pinto.payment_read_275(path);
  perform set_config('request.jwt.claims',g::text,true);
  assert not bm_pinto.payment_read_275(path);
  block:=false;begin perform public.bm_pinto_pagos_271('download',jsonb_build_object('id',first_id));exception when insufficient_privilege then block:=true;end;assert block;
 end if;
 perform set_config('request.jwt.claims',a::text,true);
 lines:=jsonb_build_array(jsonb_build_object('key',q,'cents',6000),jsonb_build_object('key',t,'cents',2000));
 p:=public.bm_pinto_pagos_271('cash',jsonb_build_object('who',u,'lines',lines));
 perform set_config('request.jwt.claims',f::text,true);
 foreach x in array array['reverse','refund','correct','lookup'] loop
  block:=false;begin perform public.bm_pinto_pagos_271(x,p);exception when insufficient_privilege then block:=true;end;assert block;
 end loop;
 perform set_config('request.jwt.claims',a::text,true);
 block:=false;begin perform public.bm_pinto_pagos_271('reverse',p||'{"revision":0,"received":0}');exception when raise_exception then block:=true;end;assert block;
 block:=false;begin insert into bm_pinto.registration_test_agreements(registration_id,on_demand) values(r,false);exception when raise_exception then block:=true;end;assert block;
 assert (select cents from bm_pinto.debts_271(u) where k=q)=10000;
 lines:=jsonb_build_array(jsonb_build_object('key',q,'cents',5000),jsonb_build_object('key',t,'cents',3000));
 perform public.bm_pinto_pagos_271('correct',p||jsonb_build_object('revision',0,'lines',lines,'received',8000,'reason','Ajuste de reparto'));
 assert (select cents from bm_pinto.debts_271(u) where k=q)=11000;
 block:=false;begin perform public.bm_pinto_pagos_271('reverse',p||'{"revision":0,"reason":"otra ventana","received":0}');exception when raise_exception then block:=true;end;assert block;
 lines:=jsonb_build_array(jsonb_build_object('key',q,'cents',5000));
 perform public.bm_pinto_pagos_271('refund',p||jsonb_build_object('revision',1,'lines',lines,'received',5000,'reason','Devueltos 30'));
 assert (select cents from bm_pinto.debts_271(u) where k=t)=7000;
 perform public.bm_pinto_pagos_271('reverse',p||'{"revision":2,"reason":"Duplicado","received":0}');
 assert (select count(*) from bm_pinto.payment_changes_275 where payment=(p->>'id')::bigint)=3;
 assert (select cents from bm_pinto.debts_271(u) where k=q)=16000;
 raise notice 'OK permisos, reparto, caja, motivo, conflicto, devolución, reversión e historial';
 begin
  perform set_config('request.jwt.claims',f::text,true);
  p:=public.bm_pinto_pagos_271('draft',jsonb_build_object('lines',lines));
  perform public.bm_pinto_pagos_271('submit',p||'{"file":"JVBERi0xLjU="}');
  draft_owner:=public.bm_pinto_pagos_271('draft',jsonb_build_object('lines',lines));
  block:=false;
  begin
   perform public.bm_pinto_pagos_271('submit',draft_owner||'{"file":"JVBERi0xLjU="}');
  exception when raise_exception then
   block:=position('P-'||lpad(p->>'id',5,'0') in sqlerrm)>0 and position('50,00' in sqlerrm)>0;
  end;
  assert block;
  perform set_config('request.jwt.claims',a::text,true);
  perform public.bm_pinto_pagos_271('approve',p||jsonb_build_object('lines',lines,'received',5000));
  perform public.bm_pinto_pagos_271('reverse',p||'{"revision":0,"reason":"Ensayo","received":0}');
  perform set_config('request.jwt.claims',f::text,true);
  perform public.bm_pinto_pagos_271('submit',draft_owner||'{"file":"JVBERi0xLjU="}');
  raise exception using errcode='Z0275';
 exception when sqlstate 'Z0275' then raise notice 'OK duplicado identificado y justificante reutilizable tras reversión';
 end;
 insert into bm_pinto.registration_test_agreements(registration_id,on_demand,demand_balance) values(r,true,160);
 x:='q:'||r||':demand:0';
 assert (select cents from bm_pinto.debts_271(u) where k=x)=16000;
 p:=public.bm_pinto_pagos_271('cash',jsonb_build_object('who',u,'lines',jsonb_build_array(jsonb_build_object('key',x,'cents',7000))));
 assert (select cents from bm_pinto.debts_271(u) where k=x)=9000;
 perform public.bm_pinto_pagos_271('reverse',p||'{"revision":0,"reason":"Ensayo demanda","received":0}');
 delete from bm_pinto.registration_test_agreements where registration_id=r;
 raise notice 'OK pago a demanda y restauración del plan';
 insert into bm_pinto.families(name) values('Prueba local 275') returning id into fam;
 insert into bm_pinto.family_players(family_id,full_name,birth,identity_key,profile) values(fam,'Demo 275','2013-04-02','demo-275','{}') returning id into player;
 insert into bm_pinto.family_registration_players values(r,0,player)
 on conflict (registration_id,player_index) do update set player_id=excluded.player_id;
 begin
  lines:=jsonb_build_array(jsonb_build_object('key',q,'cents',16000));
  perform set_config('request.jwt.claims',f::text,true);
  draft_owner:=public.bm_pinto_pagos_271('draft',jsonb_build_object('lines',lines));
  perform set_config('request.jwt.claims',g::text,true);
  assert not exists(select from bm_pinto.debts_271(other_user) where k=q);
  insert into bm_pinto.family_accounts(user_id,family_id) values(other_user,fam) on conflict(user_id) do update set family_id=excluded.family_id;
  assert exists(select from jsonb_array_elements(public.bm_pinto_pagos_271('home')->'debts') d where d->>'k'=q and d->>'cents'='16000');
  assert not bm_pinto.payable_registration_275(other_user,r,'[{},{}]');
  p:=public.bm_pinto_pagos_271('draft',jsonb_build_object('lines',lines));
  delete from bm_pinto.family_accounts where user_id=other_user;
  block:=false;begin perform public.bm_pinto_pagos_271('submit',p||'{"file":"JVBERi0xLjU="}');exception when raise_exception then block:=true;end;assert block;
  insert into bm_pinto.family_accounts(user_id,family_id) values(other_user,fam);
  perform public.bm_pinto_pagos_271('submit',p||'{"file":"JVBERi0xLjU="}');
  perform set_config('request.jwt.claims',f::text,true);
  assert not exists(select from bm_pinto.debts_271(u) where k=q);
  block:=false;begin perform public.bm_pinto_pagos_271('submit',draft_owner||'{"file":"JVBERi0xLjQ="}');exception when raise_exception then block:=true;end;assert block;
  perform set_config('request.jwt.claims',a::text,true);
  perform public.bm_pinto_pagos_271('approve',p||jsonb_build_object('lines',lines,'received',16000));
  assert (bm_pinto.registration_membership_payment_plan(r)->>'confirmed')::numeric=360;
  assert not exists(select from bm_pinto.debts_271(other_user) where k=q);
  raise exception using errcode='Z0275';
 exception when sqlstate 'Z0275' then raise notice 'OK cuota familiar compartida, revocación, protección de hermanos y doble pago';
 end;
 p:=public.bm_pinto_pagos_271('cash',jsonb_build_object('who',u,'lines',jsonb_build_array(jsonb_build_object('key',q,'cents',16000))));
 perform public.bm_pinto_withdraw_player_214(player,null,current_date,'Ensayo local',false,0);
 assert exists(select from bm_pinto.player_withdrawals_214 where player_key='p:'||player);
 assert (bm_pinto.registration_membership_payment_plan(r)->>'confirmed')::numeric=360;
 insert into bm_pinto.membership_test_child_discounts(season,child_key,request_id,registration_id,target,amount)
 select '2026/2027','demo-275',id,r,'installment',10 from bm_pinto.membership_test_requests where approved_at is not null limit 1;
 plan:=bm_pinto.registration_membership_payment_plan(r);
 assert (plan->>'credit')::numeric=10 and (plan->>'confirmed')::numeric=360;
 perform public.bm_pinto_pagos_271('refund',p||jsonb_build_object('revision',0,'lines',jsonb_build_array(jsonb_build_object('key',q,'cents',15000)),'received',15000,'reason','Abonado descuento'));
 assert (bm_pinto.registration_membership_payment_plan(r)->>'credit')::numeric=0;
 raise notice 'OK baja deportiva, descuento posterior y saldo a favor';
 update bm_pinto.activity_parties_200 set family_id=fam,account_id=null,scope_key='f:'||fam where id=substr(l,3)::uuid;
 insert into bm_pinto.family_accounts(user_id,family_id) values(u,fam) on conflict(user_id) do update set family_id=excluded.family_id;
 assert not exists(select from bm_pinto.debts_271(other_user) where k=l);
 insert into bm_pinto.family_accounts(user_id,family_id) values(other_user,fam) on conflict(user_id) do update set family_id=excluded.family_id;
 assert (select cents from bm_pinto.debts_271(other_user) where k=l)=5000;
 p:=public.bm_pinto_pagos_271('cash',jsonb_build_object('who',u,'lines',jsonb_build_array(jsonb_build_object('key',l,'cents',2000))));
 assert (select cents from bm_pinto.debts_271(other_user) where k=l)=3000;
 perform set_config('request.jwt.claims',g::text,true);
 assert not exists(select from bm_pinto.debts_271(other_user) where k in(q,t));
 assert not exists(select from jsonb_array_elements(public.bm_pinto_pagos_271('home')->'payments') j where j->>'id'=p->>'id');
 if path is not null then assert not bm_pinto.payment_read_275(path);end if;
 delete from bm_pinto.family_accounts where user_id=other_user;
 assert not exists(select from bm_pinto.debts_271(other_user) where k=l);
 raise notice 'OK dos cuentas, baja del vínculo, saldo común y movimientos privados';
end$$;
rollback;
