-- Comparar el contenido de cada tabla sin exportar datos personales.
create temporary table fingerprints(name text, rows bigint, checksum text);
do $$
declare t record;
begin
 for t in select schemaname,tablename from pg_tables
     where schemaname in('bm_pinto','bm_pinto_backup','archivo','auth','storage')
     order by 1,2
 loop
  execute format($query$
    insert into fingerprints
    select %L,count(*),encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex')
    from (select encode(sha256(convert_to((to_jsonb(x) - %L::text)::text,'UTF8')),'hex') h from %I.%I x) z
  $query$,t.schemaname||'.'||t.tablename,
    case when t.tablename='activities_200' then 'allow_partial' else '' end,t.schemaname,t.tablename);
 end loop;
end$$;
select * from fingerprints order by 1;
