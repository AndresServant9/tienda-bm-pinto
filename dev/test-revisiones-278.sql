-- Ejecutar únicamente en Docker con las cuentas ficticias de la demo.
begin;
do $$
declare
  family uuid:=gen_random_uuid();
  other_family uuid:=gen_random_uuid();
  admin_id uuid;
  user_id_test uuid;
  contact uuid;
  email_test text:='revision-'||family||'@example.test';
  first_id uuid;
  second_id uuid;
  duplicate_key text;
  candidate jsonb;
  next_case jsonb;
  access_before bigint;
begin
  select id into strict admin_id from auth.users where email='admin@example.test';
  select id into strict user_id_test from auth.users where email='familia@example.test';
  if has_function_privilege('anon','public.bm_pinto_club_reviews_278()','execute')
     or has_function_privilege('anon','public.bm_pinto_decide_contact_278(jsonb,boolean,text)','execute') then
    raise exception 'Acceso anónimo a revisiones';
  end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',user_id_test,'email','familia@example.test','role','authenticated')::text,true);
  begin
    perform public.bm_pinto_club_reviews_278();
    raise exception 'Una familia pudo consultar la lista';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.bm_pinto_decide_contact_278('{}',true);
    raise exception 'Una familia pudo decidir';
  exception when insufficient_privilege then null;
  end;
  insert into bm_pinto.families(id,name) values(family,'Prueba 278'),(other_family,'Otra familia 278');
  insert into bm_pinto.family_players(family_id,full_name,birth,identity_key)
    values (family,'Alicia de prueba 278',current_date-3200,'prueba-278-a') returning id into first_id;
  insert into bm_pinto.family_players(family_id,full_name,birth,identity_key)
    values (other_family,'Alicia de prueba 278',current_date-3200,'prueba-278-b') returning id into second_id;
  insert into bm_pinto.family_players(family_id,full_name,birth,identity_key)
    values (family,'Pablo de prueba 278',current_date-4100,'prueba-278-c'),
           (family,'Adulto de prueba 278',current_date-11000,'prueba-278-adulto');
  insert into bm_pinto.family_contacts(family_id,full_name,email,relationship)
    values(family,'Contacto de prueba 278',email_test,'mother') returning id into contact;
  insert into bm_pinto.staff_accounts_204(user_id,management,updated_by) values (user_id_test,true,admin_id)
    on conflict(user_id) do update set management=true;
  select r into strict candidate from jsonb_array_elements(public.bm_pinto_club_reviews_278()) r where r->>'key'='contact:'||contact;
  if jsonb_array_length(candidate->'players') is distinct from 2 or candidate->>'relationship' is distinct from 'mother' then
    raise exception 'Se esperaban dos menores y su madre';
  end if;
  duplicate_key:='players:'||least(first_id,second_id)||':'||greatest(first_id,second_id);
  select r into strict next_case from jsonb_array_elements(public.bm_pinto_club_reviews_278()) r where r->>'key'=duplicate_key;
  if next_case->>'birth' is distinct from (current_date-3200)::text then raise exception 'Falta el nacimiento'; end if;
  perform public.bm_pinto_review_identity_case(duplicate_key,'distinct','Diferentes');
  if not exists(select from jsonb_array_elements(public.bm_pinto_club_reviews_278()) r where r->>'key'=duplicate_key and r->>'decision'='distinct')
    or (select count(*) from bm_pinto.family_players where id in (first_id,second_id))<>2 then
    raise exception 'Revisión incorrecta del duplicado';
  end if;
  select count(*) into access_before from bm_pinto.family_accounts;
  begin
    perform public.bm_pinto_decide_contact_278(candidate||'{"name":"Datos antiguos"}'::jsonb,true);
    raise exception 'Se aceptó un contacto que había cambiado';
  exception when sqlstate 'PT409' then null;
  end;
  perform public.bm_pinto_decide_contact_278(candidate,false,'No corresponde');
  if not exists(select from bm_pinto.family_contacts where id=contact and not confirmed)
    or not exists(select from bm_pinto.identity_reviews where case_key='contact:'||contact and decision='resolved' and actor_id=user_id_test)
    then raise exception 'Rechazo incorrecto';end if;
  begin
    perform public.bm_pinto_decide_contact_278(candidate,true);
    raise exception 'Se aceptó un caso cerrado';
  exception when sqlstate 'PT409' then null;
  end;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',admin_id,'email','admin@example.test','role','authenticated')::text,true);
  perform public.bm_pinto_review_identity_case('contact:'||contact,'review','Reabrir');
  select r into strict candidate from jsonb_array_elements(public.bm_pinto_club_reviews_278()) r where r->>'key'='contact:'||contact;
  insert into bm_pinto.family_invites_260(family_id,contact_id,email,created_by,mail_state)
    values (family,contact,email_test,admin_id,'sent');
  if exists(select from jsonb_array_elements(public.bm_pinto_club_reviews_278()) r where r->>'key'='contact:'||contact)
    then raise exception 'Se duplicó una invitación';end if;
  begin
    perform public.bm_pinto_decide_contact_278(candidate,true);
    raise exception 'Se ignoró una invitación';
  exception when sqlstate 'PT409' then null;
  end;
  delete from bm_pinto.family_invites_260 where contact_id=contact;
  perform public.bm_pinto_decide_contact_278(candidate,true,'Confirmado');
  if not exists(select from bm_pinto.family_contacts where id=contact and confirmed and account_id is null)
    or not exists(select from bm_pinto.family_contact_audit where contact_id=contact and actor_id=admin_id and action='confirm')
    or (select count(*) from bm_pinto.family_accounts)<>access_before
    or exists(select from bm_pinto.family_invites_260 where family_id=family)
    or exists(select from jsonb_array_elements(public.bm_pinto_club_reviews_278()) r where r->>'key'='contact:'||contact) then
    raise exception 'Confirmación incorrecta o se otorgó acceso';
  end if;
  perform public.bm_pinto_revoke_family_contact(contact);
  if exists(select from jsonb_array_elements(public.bm_pinto_club_reviews_278()) r where r->>'key'='contact:'||contact) then
    raise exception 'Se reabrió un vínculo revocado'; end if;
  raise notice 'OK 278: permisos, duplicados, rechazo, reapertura, invitación, confirmación sin acceso y desvinculación';
end $$;
rollback;
