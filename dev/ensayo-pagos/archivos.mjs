// Ejecutar solo en el contenedor desechable del ensayo. El orquestador incluye el worker real.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHmac,createHash} from 'node:crypto';
assert.equal(process.env.DATABASE_URL,'postgres://supabase_storage_admin@127.0.0.1:5433/lab');
assert.equal(process.env.TENANT_ID,'local');
const b64=obj=>Buffer.from(JSON.stringify(obj)).toString('base64url');
function user(n,name) {
 const body=b64({alg:'HS256',typ:'JWT'})+'.'+b64({role:'authenticated',sub:'00000279-0000-4000-8000-00000000000'+n,
   email:name+'@example.test',exp:Math.floor(Date.now()/1000)+300});
 return body+'.'+createHmac('sha256',process.env.AUTH_JWT_SECRET).update(body).digest('base64url');
}
const family=user(2,'familia'),admin=user(1,'admin'),other=user(3,'entrenador');
const bytes=Buffer.from('%PDF-1.4\n% Justificante ficticio. Ensayo de pagos agrupados.\n%%EOF\n');
const headers=(key)=>({Authorization:'Bearer '+key});
const nativeFetch=globalThis.fetch;
const base='http://127.0.0.1';
const rpc=async (key,op,data={},deny=false)=>{
 const res=await nativeFetch(base+':3000/rpc/bm_pinto_pagos_271',{method:'POST',
  headers:{...headers(key),'Content-Type':'application/json'},body:JSON.stringify({op,data})});
 if(deny){
   if(res.ok)throw Error('Acceso indebido '+op);
   const {code}=await res.json();
   if(code!=='42501'||res.status!==403)throw Error('Denegación inesperada '+res.status+' '+code);
   console.log('Denegación',op,res.status,code);
   return;
 }
 if(!res.ok)throw Error('RPC '+op+' '+res.status+' '+(await res.json()).message);
 return res.json();
};
const byId=async()=> (await rpc(admin,'admin')).payments.find(p=>p.method==='bank');
const download=(token,path)=>nativeFetch(base+':5000/object/authenticated/bm-pinto-privados/'+path,{headers:headers(token)});
const lines=[{key:'q:00000271-0000-4000-8000-000000000001:standard:3',cents:16000},
 {key:'a:00000271-0000-4000-8000-000000000002',cents:4000}];
const sum=async()=> (await rpc(family,'home')).debts.reduce((n,d)=>n+d.cents,0);
if(step==='submit'){
 assert.equal(await sum(),28000);
 const drafts=await Promise.all([rpc(family,'draft',{lines}),rpc(family,'draft',{lines})]);
 const submitted=await Promise.allSettled(drafts.map(draft=>rpc(family,'submit',{id:draft.id,file:bytes.toString('base64')})));
 assert.equal(submitted.filter(r=>r.status==='fulfilled').length,1);
 const failure=submitted.find(r=>r.status==='rejected');
 assert.match(failure.reason.message,/Actualiza los saldos|ya figura/);
 const draft=drafts[submitted.findIndex(r=>r.status==='fulfilled')];
 assert.equal(await sum(),8000);
 assert.equal((await byId()).status,'review');
 await rpc(other,'download',{id:draft.id},true);
 await rpc(family,'admin',{},true);
 console.log('OK: 280 - 200 = 80. Descarga ajena y gestión bloqueadas');
}
let simulated=false;
globalThis.fetch=async (url,options)=>{
 assert.ok(url.startsWith(base+'/rest/v1/')||url.startsWith(base+'/storage/v1/'));
 const target=url.replace(base+'/rest/v1/',base+':3000/').replace(base+'/storage/v1/',base+':5000/');
 const r=await nativeFetch(target,options);
 if (!r.ok && ![400,409].includes(r.status)) console.log('Fallo interno',r.status,(await r.clone().json()).message);
 if(step==='interrupt' && target.includes('/object/authenticated/') && r.ok){
   simulated=true;
   return new Response(new Uint8Array([0]));
 }
 return r;
};
if(['interrupt','retry','backup'].includes(step)){
 const run=worker(base,process.env.SERVICE_KEY);
 const response=await run(new Request(base,{method:'POST',headers:{'x-action':action,'x-ticket':ticket,'x-stamp':String(stamp)}}));
 assert.equal(response.status,200);
 if(step==='backup'){
   const copy=Buffer.from(await response.arrayBuffer());
   assert.deepEqual(copy,bytes);
   fs.writeFileSync('/tmp/prueba.pdf',copy,{flag:'wx',mode:0o600});
   console.log(createHash('sha256').update(copy).digest('hex'));
 }else{
   const failed=step==='interrupt';
   assert.equal(simulated,failed);
   assert.deepEqual(await response.json(),failed?{moved:0,deferred:1}:{moved:1,deferred:0});
   const {id}=await byId();
   const saved=await rpc(family,'download',{id});
   if(failed){
    assert.deepEqual(Buffer.from(saved.file,'base64'),bytes);
    console.log('OK lectura incompleta simulada, se conserva el original en PostgreSQL');
   }else{
    assert.match(saved.object_path,/^pago\/[a-f0-9-]{36}$/);
    for(const key of [family,admin]){
      const r=await download(key,saved.object_path);
      assert.equal(r.status,200);
      assert.deepEqual(Buffer.from(await r.arrayBuffer()),bytes);
    }
    for(const key of [other,process.env.ANON_KEY])assert.ok([400,401,403,404].includes((await download(key,saved.object_path)).status));
    await rpc(admin,'approve',{id,lines,received:20000,reason:''});
    assert.equal((await byId()).status,'confirmed');
    assert.equal(await sum(),8000);
    console.log('OK reintento sin duplicado, acceso del remitente y Gestión, protección de terceros y confirmación');
   }
 }
}
if(step==='shop'){
 const order='00000279-0000-4000-8000-000000000005';
 const route=order+'/00000279-0000-4000-8000-000000000006.pdf';
 const upload=token=>nativeFetch(base+':5000/object/bm-pinto-justificantes/'+route,{
   method:'POST',headers:{...headers(token),'Content-Type':'application/pdf','x-upsert':'false'},body:bytes});
 const attach=token=>nativeFetch(base+':3000/rpc/bm_pinto_attach_order_272',{method:'POST',
   headers:{...headers(token),'Content-Type':'application/json'},body:JSON.stringify({p_order:order,p_path:route})});
 const foreign=await upload(other);
 assert.ok([400,401,403].includes(foreign.status));
 const file=await upload(family);
 if(!file.ok)throw Error('Storage tienda '+file.status+' '+(await file.json()).message);
 assert.equal((await attach(other)).status,403);
 const result=await attach(family);
 if(!result.ok)throw Error('Tienda '+result.status+' '+(await result.json()).message);
 assert.equal((await attach(family)).status,403);
 console.log('OK justificante de tienda, titular verificado, reenvío duplicado y terceros bloqueados');
}
