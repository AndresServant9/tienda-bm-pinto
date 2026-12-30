-- Solo en una base desechable y vacía, con datos ficticios.
do $$begin if current_database() <> 'ensayo_pinto_267b' or exists(select from auth.users where email not like '%@example.test') then raise exception 'Solo ensayo vacío'; end if;end$$;
create schema if not exists ensayo;
create table if not exists ensayo.after267(family int,status int,elapsed numeric,retry int,link_hash bytea);
insert into auth.users(id,email,email_confirmed_at,is_sso_user,is_anonymous)
select md5('user'||n)::uuid,'persona'||n||'@example.test',now(),false,false from generate_series(0,49) n on conflict (id) do nothing;
create or replace function ensayo.run267(n int,device int,net int,logged boolean) returns int language plpgsql as $$
declare t timestamptz:=clock_timestamp();s text:=encode(sha256(convert_to('s'||device,'UTF8')),'hex');
 ip text:=encode(sha256(convert_to('red'||net,'UTF8')),'hex');ts bigint:=floor(extract(epoch from t));
 k text;sig text;result jsonb;code int;
begin
 select decrypted_secret into strict k from vault.decrypted_secrets where name='CHECKOUT_SECRET_267';
 sig:=encode(extensions.hmac('start:'||ts::text||':'||s||':'||ip,k,'sha256'),'hex');
 perform set_config('request.jwt.claims',case when logged then jsonb_build_object('sub',md5('user'||n)::uuid,'email','persona'||n||'@example.test')::text else '{}' end,true);
 if logged then set local role authenticated;else set local role anon;end if;
 result:=public.bm_pinto_start_checkout_267(s,ip,ts,sig);
 reset role;
 if result->>'code' ~ '^[0-9a-f]{64}$' then code:=200;
 elsif (result->>'retry')::int between 1 and 60 then code:=429;
 else raise exception 'Respuesta inesperada';end if;
 insert into ensayo.after267 values(n,code,extract(epoch from clock_timestamp()-t)*1000,(result->>'retry')::int,sha256(convert_to(result->>'code','UTF8')));
 return code;
end$$;
revoke execute on function ensayo.run267(int,int,int,boolean) from public,anon,authenticated;

