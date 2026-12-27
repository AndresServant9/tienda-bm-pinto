-- One row per pending object. No file data or personal identifiers in the queue.
create table bm_pinto.file_queue_245 (
 object_path text primary key,
 due_at timestamptz not null default now(),
 attempts integer not null default 0 check (attempts>=0)
);
alter table bm_pinto.file_queue_245 enable row level security;
revoke all on bm_pinto.file_queue_245 from public, anon, authenticated, service_role;
create index file_queue_due_245 on bm_pinto.file_queue_245(due_at,object_path);

-- Internal triggers only. A replacement gets a new immutable key in prepare_*_244.
create function bm_pinto.sync_file_queue_245() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_op<>'INSERT' and old.file_key is not null then
   delete from bm_pinto.file_queue_245 where object_path=tg_argv[0]||'/'||old.file_key;
 end if;
 if tg_op<>'DELETE' and new.file_key is not null then
   -- PL/pgSQL evaluates only the branch for this table, without serializing the blob.
   if tg_argv[0]='cuota' then
     if new.contents is null then return null; end if;
   elsif tg_argv[0]='socio' then
     if new.receipt is null then return null; end if;
   elsif tg_argv[0]='foto' then
     if new.image is null then return null; end if;
   else raise exception 'Unknown file type'; end if;
   insert into bm_pinto.file_queue_245(object_path) values(tg_argv[0]||'/'||new.file_key);
 end if;
 return null;
end $$;
revoke all on function bm_pinto.sync_file_queue_245() from public, anon, authenticated, service_role;
create trigger enqueue_cuota_245 after insert or update of contents or delete on bm_pinto.registration_test_receipts
 for each row execute function bm_pinto.sync_file_queue_245('cuota');
insert into bm_pinto.file_queue_245(object_path)
 select 'cuota/'||file_key from bm_pinto.registration_test_receipts where file_key is not null and contents is not null;
create trigger enqueue_socio_245 after insert or update of receipt or delete on bm_pinto.membership_test_requests
 for each row execute function bm_pinto.sync_file_queue_245('socio');
insert into bm_pinto.file_queue_245(object_path)
 select 'socio/'||file_key from bm_pinto.membership_test_requests where file_key is not null and receipt is not null;
create trigger enqueue_foto_245 after insert or update of image or delete on bm_pinto.family_player_photos
 for each row execute function bm_pinto.sync_file_queue_245('foto');
insert into bm_pinto.file_queue_245(object_path)
 select 'foto/'||file_key from bm_pinto.family_player_photos where file_key is not null and image is not null;

-- Reserve before the network call. A timeout or interrupted process needs no unlock.
-- Keep ticket validation, backup, digest and metadata checks from version 244.
do $patch$
declare src text; a int; b int;
begin
 src:=pg_get_functiondef('bm_pinto.worker_244(text,bigint,text,text,text)'::regprocedure);
 a:=strpos(src,'select * into obj from (');
 b:=strpos(src,'if not found then return');
 if a=0 or b<=a or strpos(src,'pending limit 1;')=0 then raise exception 'Unexpected worker definition'; end if;
 execute left(src,a-1)||$claim$
   with candidate as (
     select object_path from bm_pinto.file_queue_245
     where due_at<=now() order by due_at,object_path limit 1 for update skip locked
   ), reserved as (
     update bm_pinto.file_queue_245 q
     set attempts=q.attempts+1,
         due_at=now()+case q.attempts when 0 then interval '1 minute'
            when 1 then interval '5 minutes' when 2 then interval '15 minutes' else interval '1 hour' end
     from candidate c where c.object_path=q.object_path
     returning q.object_path
   )
   select p.* into obj from reserved r join (
     select 'cuota/'||file_key as key,mime,contents as bytes,file_hash from bm_pinto.registration_test_receipts where file_key is not null and contents is not null
     union all
     select 'socio/'||file_key as key,mime,receipt as bytes,file_hash from bm_pinto.membership_test_requests where file_key is not null and receipt is not null
     union all
     select 'foto/'||file_key as key,mime,image as bytes,file_hash from bm_pinto.family_player_photos where file_key is not null and image is not null
   ) p on p.key=r.object_path;
   $claim$||substr(src,b);
end $patch$;

-- Retain gateway, scheduler identity, interval, and project-specific endpoint.
do $cron$
declare j record; cut int;
begin
 if exists(select from pg_extension where extname='pg_cron') then
   select jobid,command into j from cron.job where jobname='archivos-privados-244';
   if found then
     cut:=strpos(j.command,'where exists(select from bm_pinto.registration_test_receipts');
     if cut=0 then raise exception 'Unexpected cron command'; end if;
     perform cron.alter_job(j.jobid,command:=left(j.command,cut-1)||
       'where exists(select from bm_pinto.file_queue_245 where due_at<=now())');
   end if;
 end if;
end $cron$;
