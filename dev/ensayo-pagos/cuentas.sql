begin;
do $$begin if current_database() not in ('test279','lab') or exists(select from auth.users where email like '%@example.test') then raise exception 'Se requiere una copia aislada';end if;end$$;
insert into auth.users(id,email,email_confirmed_at) values
 ('00000279-0000-4000-8000-000000000001','admin@example.test',now()),
 ('00000279-0000-4000-8000-000000000002','familia@example.test',now()),
 ('00000279-0000-4000-8000-000000000003','entrenador@example.test',now());
insert into bm_pinto.club_admins(user_id) values('00000279-0000-4000-8000-000000000001');
insert into bm_pinto.membership_test_requests(id,season,identifier_hash,kind,profile,receipt,mime,approved_at)
values('00000279-0000-4000-8000-000000000004','2026/2027',repeat('0',64),'new','{}',''::bytea,'application/pdf',now());
grant usage on schema auth,storage to authenticated,anon;
grant select,insert on storage.objects to authenticated;
commit;
