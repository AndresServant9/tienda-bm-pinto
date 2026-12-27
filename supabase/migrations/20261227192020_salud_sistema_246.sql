-- Aggregate only. Never return paths, tokens, SQL commands, or raw error text.
create function bm_pinto.system_health_246() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
 files jsonb; queue jsonb; jobs jsonb;
begin
 if auth.uid() is null or public.bm_pinto_is_admin() is not true or not exists (
   select from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null
 ) then raise exception 'Solo para administradores' using errcode='42501'; end if;

 with refs(bucket,path,required) as (
   select 'bm-pinto-justificantes',object_path,true from bm_pinto.receipts
   union all select 'bm-pinto-lotes',excel_object_path,true from bm_pinto.batches
   union all select 'bm-pinto-plantillas-socios',object_name,true from bm_pinto.membership_card_templates_193
   union all select 'bm-pinto-actividades',receipt_path,status::text not in ('awaiting_receipt','cancelled','rejected') from bm_pinto.activity_payments_200
   union all select 'bm-pinto-privados','cuota/'||file_key,contents is null from bm_pinto.registration_test_receipts
   union all select 'bm-pinto-privados','socio/'||file_key,receipt is null from bm_pinto.membership_test_requests
   union all select 'bm-pinto-privados','foto/'||file_key,image is null from bm_pinto.family_player_photos
 ), links as (
   select bucket,path,bool_or(required) required from refs where nullif(path,'') is not null group by bucket,path
 ), totals as (
   select coalesce(o.bucket_id,l.bucket) bucket,count(o.id) objects,
     coalesce(sum((o.metadata->>'size')::bigint),0) bytes,
     count(*) filter(where o.id is not null and o.metadata->>'size' is null) unknown_size,
     count(*) filter(where l.required and o.id is null) missing,
     count(*) filter(where l.path is null and o.created_at < now()-interval '24 hours'
       and o.bucket_id in ('bm-pinto-justificantes','bm-pinto-lotes','bm-pinto-plantillas-socios','bm-pinto-actividades','bm-pinto-privados')) unlinked
   from storage.objects o full join links l on l.bucket=o.bucket_id and l.path=o.name
   group by 1
 )
 select coalesce(jsonb_agg(to_jsonb(t) order by bytes desc),'[]') into files from totals t;

 select jsonb_build_object('total',count(*),'due',count(*) filter(where due_at<=now()),
   'retry',count(*) filter(where attempts>1 or (attempts=1 and due_at<=now())),'repeated',count(*) filter(where attempts>=3),
   'late',count(*) filter(where due_at<now()-interval '5 minutes'),
   'next',min(due_at) filter(where attempts>0))
 into queue from bm_pinto.file_queue_245;

 if to_regclass('cron.job') is not null and to_regclass('cron.job_run_details') is not null then
   with expected(name,minutes) as (values ('archivos-privados-244',1),('recordatorios-inscripcion',5),('carnes-socios-vitalicios',10))
   select jsonb_agg(jsonb_build_object('name',e.name,'active',j.active,'schedule',j.schedule,
       'last',d.start_time,'status',d.status,'stale',d.start_time<now()-make_interval(mins=>3*e.minutes)) order by e.minutes)
   into jobs from expected e left join cron.job j on j.jobname=e.name and j.username=current_user
   left join lateral (select start_time,status from cron.job_run_details where jobid=j.jobid
       order by start_time desc limit 1) d on true;
 end if;
 return jsonb_build_object('checked',now(),'database',pg_database_size(current_database()),'files',files,'queue',queue,'jobs',jobs);
end $$;
revoke all on function bm_pinto.system_health_246() from public,anon,authenticated,service_role;
grant execute on function bm_pinto.system_health_246() to authenticated;
create function public.bm_pinto_system_health_246() returns jsonb
language sql stable security invoker set search_path=''
return bm_pinto.system_health_246();
revoke all on function public.bm_pinto_system_health_246() from public,anon,authenticated,service_role;
grant execute on function public.bm_pinto_system_health_246() to authenticated;
