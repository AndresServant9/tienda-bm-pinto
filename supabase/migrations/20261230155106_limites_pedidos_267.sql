-- Aplicar en una transacción. Configurar CHECKOUT_SECRET_267 en Pages y Vault antes del cambio.
do $$begin
 if not exists(select from vault.decrypted_secrets where name='CHECKOUT_SECRET_267' and length(decrypted_secret)>=32)
 then raise exception 'Falta CHECKOUT_SECRET_267 en Vault'; end if;
end$$;

create table bm_pinto.checkout_starts_267(
 actor bytea not null, network bytea not null, started timestamptz not null
);
create index on bm_pinto.checkout_starts_267(actor,started);
create index on bm_pinto.checkout_starts_267(network,started);
create index on bm_pinto.checkout_starts_267(started);
alter table bm_pinto.checkout_starts_267 enable row level security;
revoke all on bm_pinto.checkout_starts_267 from public,anon,authenticated,service_role;

create function public.bm_pinto_start_checkout_267(p_session text,p_network text,p_time bigint,p_signature text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 signing_key text;actor_key bytea;network_key bytea; stamp timestamptz; cutoff timestamptz;
 oldest timestamptz; n int; secret text; actor_id uuid:=auth.uid();
begin
 select decrypted_secret into strict signing_key from vault.decrypted_secrets where name='CHECKOUT_SECRET_267';
 if coalesce(p_session,'') !~ '^[a-f0-9]{64}$' or coalesce(p_network,'') !~ '^[a-f0-9]{64}$'
    or p_time is null or abs(extract(epoch from clock_timestamp()) - p_time)>30
    or p_signature is distinct from encode(extensions.hmac(
      'start:'||p_time::text||':'||p_session||':'||p_network,signing_key,'sha256'),'hex')
 then raise exception 'Inicia el pedido desde la tienda' using errcode='42501';end if;
 -- Sonda de despliegue firmada. Nunca emite un enlace ni consume cuota.
 if p_session=repeat('0',64) then return jsonb_build_object('ready',true);end if;
 -- El identificador de cuenta lo determina PostgREST usando el token de sesión.
 actor_key:=sha256(convert_to(case when actor_id is null then 'guest:'||p_session else 'user:'||actor_id::text end,'UTF8'));
 network_key:=decode(p_network,'hex');
 -- Orden fijo de bloqueos. Una familia que agota su cupo no consume el de la red.
 perform pg_advisory_xact_lock(26701,hashtext(encode(actor_key,'hex')));
 stamp:=clock_timestamp();cutoff:=stamp-interval '60 seconds';
 select count(*),min(started) into n,oldest from bm_pinto.checkout_starts_267 where actor=actor_key and started>cutoff;
 if n>=5 then return jsonb_build_object('retry',greatest(1,ceil(extract(epoch from oldest-cutoff))::int));end if;
 perform pg_advisory_xact_lock(26702,hashtext(p_network));
 stamp:=clock_timestamp();cutoff:=stamp-interval '60 seconds';
 select count(*),min(started) into n,oldest from bm_pinto.checkout_starts_267 where network=network_key and started>cutoff;
 if n>=150 then return jsonb_build_object('retry',greatest(1,ceil(extract(epoch from oldest-cutoff))::int));end if;
 delete from bm_pinto.checkout_starts_267 where started<=cutoff;
 insert into bm_pinto.checkout_starts_267 values(actor_key,network_key,stamp);
 secret:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
 insert into bm_pinto.guest_test_links(token_hash) values(sha256(convert_to(secret,'UTF8')));
 return jsonb_build_object('code',secret);
end$$;
revoke all on function public.bm_pinto_start_checkout_267(text,text,bigint,text) from public;
grant execute on function public.bm_pinto_start_checkout_267(text,text,bigint,text) to anon,authenticated;
-- Retirar el acceso anterior con la migración 268 tras comprobar Pages.
