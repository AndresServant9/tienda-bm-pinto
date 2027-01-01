begin;
\i /tmp/policies.sql
grant usage on schema bm_pinto to service_role;
grant usage on schema storage to authenticated,anon,service_role;
grant select on storage.objects to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('bm-pinto-privados','bm-pinto-privados',false,5242880,array['image/png','image/jpeg','application/pdf']);
create schema vault;
create table vault.decrypted_secrets(name text,decrypted_secret text);
insert into vault.decrypted_secrets values ('pinto_worker_244',encode(extensions.gen_random_bytes(32),'hex'));
commit;
insert into bm_pinto.campaign_rules_190 values(2026,'{"paymentDates":["07-01","09-15","12-24"]}') on conflict do nothing;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('bm-pinto-justificantes','bm-pinto-justificantes',false,10485760,array['image/png','image/jpeg','application/pdf']);
insert into bm_pinto.orders(id,reference,idempotency_key,recipient,email,phone,tariff,total_cents,is_test)
values('00000279-0000-4000-8000-000000000005','TEST-279',gen_random_uuid(),'Usuario de ensayo','familia@example.test','000000000','regular',5700,true);
