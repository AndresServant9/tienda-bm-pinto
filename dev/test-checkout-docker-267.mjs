// Ejecutar con la estructura del club en una base desechable de Docker, sin conexión a la API.
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {onRequestPost} from '../functions/api/iniciar-pedido.js';
const sql=input=>execFileSync('docker',['exec','-i','supabase_db_Pinto-Pruebas','psql','-X','-qAt','-v','ON_ERROR_STOP=1','-U','postgres','-d','ensayo_pinto_267b'],{input,encoding:'utf8'}).trim();
const env={CHECKOUT_SECRET_267:sql("select decrypted_secret from vault.decrypted_secrets where name='CHECKOUT_SECRET_267'"),
 SUPABASE_URL:'http://127.0.0.1',SUPABASE_PUBLISHABLE_KEY:'test'};
const origin='https://club.example.test';
const ip='192.0.2.47';
globalThis.fetch=async (url,options)=>{
 url=new URL(url);
 assert.equal(options.redirect,'manual');
 assert.equal(url.origin,'http://127.0.0.1');
 assert.equal(url.pathname,'/rest/v1/rpc/bm_pinto_start_checkout_267');
 const {p_session:s,p_network:net,p_time:t,p_signature:sig}=JSON.parse(options.body);
 for(const v of [s,net,sig])assert.match(v,/^[a-f0-9]{64}$/);
 assert.ok(Number.isSafeInteger(t));
 const result=sql("begin;set local role anon;select public.bm_pinto_start_checkout_267('"+s+"','"+net+"',"+t+",'"+sig+"');commit;");
 return Response.json(JSON.parse(result));
};
const send=(cookie='',from=origin,probe='0')=>onRequestPost({env,request:new Request(origin+'/api/iniciar-pedido',{
 method:'POST',headers:{Origin:from,'X-Pinto-Probe':probe,'X-Pinto-Checkout':'1','CF-Connecting-IP':ip,Cookie:cookie}})});
assert.equal((await send('','https://other.example.test')).status,403);
assert.equal((await send('',origin,'1')).status,204);
const first=await send();
assert.equal(first.status,200);
if (sql("select exists(select from information_schema.columns where table_schema='bm_pinto' and table_name='guest_test_links' and column_name='bank_reference')")==='t') {
 const code=await first.clone().json();
 assert.match(code,/^[a-f0-9]{64}$/);
 const ref=first.headers.get('X-Pinto-Payment');
 assert.match(ref,/^T-\d{6,19}$/);
 assert.equal(ref,sql("select bank_reference from bm_pinto.guest_test_links where token_hash=sha256(convert_to('"+code+"','UTF8'))"));
}
const signed=first.headers.get('Set-Cookie');
assert.match(signed,/Secure; HttpOnly; SameSite=Lax/);
const cookie=signed.split(';')[0];
for(let i=1;i<5;i++)assert.equal((await send(cookie)).status,200);
const blocked=await send(cookie);
assert.equal(blocked.status,429);
assert.ok(Number(blocked.headers.get('Retry-After'))>0);
const other=await send(cookie.slice(0,-1)+'x');
assert.equal(other.status,200);
assert.ok(other.headers.get('Set-Cookie'));
console.log('PASS 267 Pages → Docker, cookie de sesión, rechazo de origen ajeno, sexto intento y otra familia');

