begin;
do $$declare u uuid; m uuid; r uuid:='00000271-0000-4000-8000-000000000001';a uuid:='00000271-0000-4000-8000-000000000002';b uuid:='00000271-0000-4000-8000-000000000003';
begin
select id into strict u from auth.users where email='familia@example.test';
select id into strict m from auth.users where email='admin@example.test';
if exists(select from bm_pinto.registration_tests where id=r) then return;end if;
insert into bm_pinto.registration_tests(id,received_at,summary) values(r,'2026-07-01','{"payment":"split","total":360,"players":[{"name":"Lucas de prueba","category":"Infantil","payments":[200,0,160]}]}');
insert into bm_pinto.registration_test_owners values(r,u);
insert into bm_pinto.registration_test_payment_reviews(registration_id,schedule,installment,confirmed_at) values(r,'standard',1,now());
insert into bm_pinto.activities_200(id,season,title,mode,status,price_cents,created_by,due_dates)
values(a,'2026/2027','Torneo de prueba','registration','published',7000,m,array[date '2027-01-15']),
(b,'2026/2027','Lotería de prueba','material','published',500,m,array[date '2027-01-25']);
insert into bm_pinto.activity_parties_200(id,activity_id,scope_key,account_id,label) select v,v,'u:'||u,u,'Familia de prueba' from unnest(array[a,b]) v;
insert into bm_pinto.activity_entries_200(party_id,participant_key,name,price_cents,actor) values(a,'u:'||u,'Vera de prueba',7000,u);
insert into bm_pinto.activity_movements_200(party_id,delta,kind,actor) values(b,10,'delivery',m);
end$$;commit;
