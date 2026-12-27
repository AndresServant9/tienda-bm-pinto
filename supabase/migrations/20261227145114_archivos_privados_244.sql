-- Files stay readable in Postgres until Storage has returned the exact bytes.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('bm-pinto-privados','bm-pinto-privados',false,5242880,array['image/png','image/jpeg','application/pdf']);

alter table bm_pinto.registration_test_receipts
 alter column contents drop not null, add column file_key uuid, add column file_hash bytea;
create unique index cuota_file_key_244 on bm_pinto.registration_test_receipts(file_key) where file_key is not null;
create function bm_pinto.prepare_cuota_244() returns trigger language plpgsql set search_path='' as $$
begin
 if new.contents is not null then
   new.file_key:=case when octet_length(new.contents)>0 then gen_random_uuid() end;
   new.file_hash:=sha256(new.contents);
 end if;
 return new;
end $$;
revoke all on function bm_pinto.prepare_cuota_244() from public,anon,authenticated;
create trigger prepare_cuota_244 before insert or update of contents on bm_pinto.registration_test_receipts
 for each row execute function bm_pinto.prepare_cuota_244();
update bm_pinto.registration_test_receipts set contents=contents where octet_length(contents)>0;
alter table bm_pinto.registration_test_receipts add constraint cuota_location_244 check
 (contents is not null or (file_key is not null and file_hash is not null and octet_length(file_hash)=32));

alter table bm_pinto.membership_test_requests
 alter column receipt drop not null, add column file_key uuid, add column file_hash bytea;
create unique index socio_file_key_244 on bm_pinto.membership_test_requests(file_key) where file_key is not null;
create function bm_pinto.prepare_socio_244() returns trigger language plpgsql set search_path='' as $$
begin
 if new.receipt is not null then
   new.file_key:=case when octet_length(new.receipt)>0 then gen_random_uuid() end;
   new.file_hash:=sha256(new.receipt);
 end if;
 return new;
end $$;
revoke all on function bm_pinto.prepare_socio_244() from public,anon,authenticated;
create trigger prepare_socio_244 before insert or update of receipt on bm_pinto.membership_test_requests
 for each row execute function bm_pinto.prepare_socio_244();
update bm_pinto.membership_test_requests set receipt=receipt where octet_length(receipt)>0;
alter table bm_pinto.membership_test_requests add constraint socio_location_244 check
 (receipt is not null or (file_key is not null and file_hash is not null and octet_length(file_hash)=32));

alter table bm_pinto.family_player_photos
 alter column image drop not null, add column file_key uuid, add column file_hash bytea;
create unique index foto_file_key_244 on bm_pinto.family_player_photos(file_key) where file_key is not null;
create function bm_pinto.prepare_foto_244() returns trigger language plpgsql set search_path='' as $$
begin
 if new.image is not null then
   new.file_key:=case when octet_length(new.image)>0 then gen_random_uuid() end;
   new.file_hash:=sha256(new.image);
 end if;
 return new;
end $$;
revoke all on function bm_pinto.prepare_foto_244() from public,anon,authenticated;
create trigger prepare_foto_244 before insert or update of image on bm_pinto.family_player_photos
 for each row execute function bm_pinto.prepare_foto_244();
update bm_pinto.family_player_photos set image=image where octet_length(image)>0;
alter table bm_pinto.family_player_photos add constraint foto_location_244 check
 (image is not null or (file_key is not null and file_hash is not null and octet_length(file_hash)=32));

-- Preserve every existing authorization check and response field.
do $patch$
declare f text; old text; new text; body text;
begin
 for f,old,new in select * from (values
 ('public.bm_pinto_download_registration_test_receipt(uuid,text,integer)', $a$'file', encode(r.contents, 'base64')$a$, $a$'file', encode(r.contents, 'base64'),'object_path',case when r.contents is null then 'cuota/'||r.file_key end$a$),
 ('public.bm_pinto_review_membership_test(uuid,boolean)', $a$'file', encode(receipt, 'base64')$a$, $a$'file', encode(receipt, 'base64'),'object_path',case when receipt is null then 'socio/'||file_key end$a$),
 ('public.bm_pinto_player_dossier(uuid)', $a$'base64',replace(encode(image,$a$, $a$'object_path',case when image is null then 'foto/'||file_key end,'base64',replace(encode(image,$a$),
 ('public.bm_pinto_submit_membership_test(uuid,text,text,jsonb,text)', 'and receipt = file)', 'and (receipt = file or (receipt is null and file_hash = sha256(file))))')
 ) changes loop
 body:=pg_get_functiondef(f::regprocedure);
 if strpos(body,old)=0 then raise exception 'Revisar función %',f; end if;
 execute replace(body,old,new);
 end loop;
end $patch$;

-- Same checks as the three corresponding RPCs, including verified family users.
create function bm_pinto.private_read_244(path text) returns boolean language plpgsql stable security definer set search_path='' as $$
declare k uuid; actor uuid;
begin
 if auth.uid() is null or path !~ '^(cuota|socio|foto)/[0-9a-f-]{36}$' then return false; end if;
 k:=split_part(path,'/',2)::uuid;
 if path='cuota/'||k then
   return exists(select from bm_pinto.registration_test_receipts r where r.file_key=k and r.contents is null and
   (public.bm_pinto_can_manage_club_204() or exists(select from bm_pinto.registration_test_owners o where o.registration_id=r.registration_id and o.user_id=auth.uid())));
 elsif path='socio/'||k then
   return public.bm_pinto_can_manage_club_204() and exists(select from bm_pinto.membership_test_requests where file_key=k and receipt is null and not awaiting_receipt and rejected_at is null);
 elsif path='foto/'||k then
   actor:=bm_pinto.verified_family_user();
   return actor is not null and exists(select from bm_pinto.family_player_photos f join bm_pinto.family_players p on p.id=f.player_id
    where f.file_key=k and f.image is null and (public.bm_pinto_can_manage_club_204() or p.personal_account=actor or
    (p.birth>(now() at time zone 'Europe/Madrid')::date-interval '18 years' and exists(select from bm_pinto.family_accounts a where a.family_id=p.family_id and a.user_id=actor))));
 end if;
 return false;
exception when insufficient_privilege or invalid_text_representation then return false;
end $$;
revoke all on function bm_pinto.private_read_244(text) from public,anon;
grant execute on function bm_pinto.private_read_244(text) to authenticated;
create policy private_read_244 on storage.objects for select to authenticated
 using (bucket_id='bm-pinto-privados' and bm_pinto.private_read_244(name));

-- Only the worker can claim a file. Tickets are scoped to one action and expire within two minutes.
do $$ begin perform vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'pinto_worker_244'); end $$;
create function bm_pinto.ticket_244(action text,stamp bigint) returns text language sql stable security definer set search_path='' as $$
 select encode(extensions.hmac(action||':'||stamp,decrypted_secret,'sha256'),'hex') from vault.decrypted_secrets where name='pinto_worker_244'
$$;
revoke all on function bm_pinto.ticket_244(text,bigint) from public,anon,authenticated,service_role;

create function bm_pinto.worker_244(action text,stamp bigint,ticket text,path text,digest text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare obj record; n int; k uuid;
begin
 if action is null or stamp is null or abs(extract(epoch from now())-stamp)>120 or ticket is null
 or ticket is distinct from bm_pinto.ticket_244(action,stamp) then raise insufficient_privilege; end if;
 if action like 'backup/%' then
   select bucket_id,name into strict obj from storage.objects where id=substr(action,8)::uuid and bucket_id='bm-pinto-privados';
   return jsonb_build_object('path',obj.name);
 end if;
 if action<>'move' then raise insufficient_privilege; end if;
 if path is null then
   select * into obj from (
    select 'cuota/'||file_key as key,mime,contents as bytes,file_hash from bm_pinto.registration_test_receipts where file_key is not null and contents is not null
    union all
    select 'socio/'||file_key as key,mime,receipt as bytes,file_hash from bm_pinto.membership_test_requests where file_key is not null and receipt is not null
    union all
    select 'foto/'||file_key as key,mime,image as bytes,file_hash from bm_pinto.family_player_photos where file_key is not null and image is not null
   ) pending limit 1;
   if not found then return '{}'::jsonb; end if;
   return jsonb_build_object('path',obj.key,'mime',obj.mime,'hash',encode(obj.file_hash,'hex'),'data',encode(obj.bytes,'base64'));
 end if;
 k:=split_part(path,'/',2)::uuid;
 select metadata into strict obj from storage.objects where bucket_id='bm-pinto-privados' and name=path;
 if path='cuota/'||k then
   update bm_pinto.registration_test_receipts set contents=null where file_key=k and file_hash=decode(digest,'hex')
   and octet_length(contents)=(obj.metadata->>'size')::int and mime=obj.metadata->>'mimetype';
 elsif path='socio/'||k then
   update bm_pinto.membership_test_requests set receipt=null where file_key=k and file_hash=decode(digest,'hex')
   and octet_length(receipt)=(obj.metadata->>'size')::int and mime=obj.metadata->>'mimetype';
 elsif path='foto/'||k then
   update bm_pinto.family_player_photos set image=null where file_key=k and file_hash=decode(digest,'hex')
   and octet_length(image)=(obj.metadata->>'size')::int and mime=obj.metadata->>'mimetype';
 else raise insufficient_privilege; end if;
 get diagnostics n=row_count;
 return jsonb_build_object('moved',n);
end $$;
revoke all on function bm_pinto.worker_244(text,bigint,text,text,text) from public,anon,authenticated;
grant execute on function bm_pinto.worker_244(text,bigint,text,text,text) to service_role;
create function public.bm_pinto_worker_244(action text,stamp bigint,ticket text,path text default null,digest text default null) returns jsonb
language sql security invoker set search_path='' as $$select bm_pinto.worker_244(action,stamp,ticket,path,digest)$$;
revoke all on function public.bm_pinto_worker_244(text,bigint,text,text,text) from public,anon,authenticated;
grant execute on function public.bm_pinto_worker_244(text,bigint,text,text,text) to service_role;
-- Local stacks without cron run the worker explicitly.
do $setup$
begin
 if exists(select from pg_extension where extname='pg_cron') and exists(select from pg_extension where extname='pg_net')
 and exists(select from vault.decrypted_secrets where name='pinto_gateway_244') then
 perform cron.schedule('archivos-privados-244','* * * * *',$job$
 select net.http_post(
 url:='https://dfwnzfznhnkcqrdcydnx.supabase.co/functions/v1/archivos-privados',
 headers:=jsonb_build_object('Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='pinto_gateway_244'),
 'x-action','move','x-stamp',t::text,'x-ticket',bm_pinto.ticket_244('move',t)),
 body:='{}'::jsonb,timeout_milliseconds:=50000)
 from (select extract(epoch from now())::bigint t) clock
 where exists(select from bm_pinto.registration_test_receipts where file_key is not null and contents is not null)
 or exists(select from bm_pinto.membership_test_requests where file_key is not null and receipt is not null)
 or exists(select from bm_pinto.family_player_photos where file_key is not null and image is not null)
 $job$);
 end if;
end $setup$;
