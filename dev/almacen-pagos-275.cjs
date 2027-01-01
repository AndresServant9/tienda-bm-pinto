// Exclusivo del contenedor Storage de Pinto-Pruebas. Sin puertos ni dependencias externas.
'use strict';
const {Client}=require('pg');
const {createHash}=require('node:crypto');
const uri=new URL(process.env.DATABASE_URL);
if(uri.hostname!=='supabase_db_Pinto-Pruebas'||uri.username!=='supabase_storage_admin'||!process.env.SERVICE_KEY) throw Error('Se requiere Docker local');
const db=new Client({connectionString:uri.href});
const hash=b=>createHash('sha256').update(b).digest('hex');
const request=(path,options={})=>fetch('http://127.0.0.1:5000/object/bm-pinto-privados/pago/'+path,{
 redirect:'error',signal:AbortSignal.timeout(20000),...options,headers:{Authorization:'Bearer '+process.env.SERVICE_KEY,...options.headers}
});
async function transfer(){
 const x=(await db.query('select public.pinto_local_move_275() as file')).rows[0].file;
 if(!x)return false;
 const bytes=Buffer.from(x.body,'base64');
 if(!/^[a-f0-9-]{36}$/.test(x.key)||hash(bytes)!==x.hash)throw Error('Origen');
 const put=await request(x.key,{method:'POST',headers:{'Content-Type':x.mime,'x-upsert':'false'},body:bytes});
 if(!put.ok && ![400,409].includes(put.status))throw Error('Subida '+put.status);
 const get=await request(x.key);
 if(!get.ok||hash(Buffer.from(await get.arrayBuffer()))!==x.hash)throw Error('Lectura '+get.status);
 await db.query('select public.pinto_local_move_275($1,$2)',[x.key,x.hash]);
 console.log('Justificante privado verificado');
 return true;
}
let running=false,queued=false;
async function drain(){
 queued=true;
 if(running)return;
 running=true;
 try{while(queued){queued=false;while(await transfer()){}}}
 catch(e){if(!process.env.LISTEN_PAYMENTS)throw e;setTimeout(drain,60000)}
 finally{running=false}
}
(async()=>{
 await db.connect();
 if(process.env.LISTEN_PAYMENTS){
  if(!(await db.query('select pg_try_advisory_lock(275,1) ok')).rows[0].ok)return db.end();
  db.on('notification',drain);
  await db.query('listen pagos_local_275');
 }
 await drain();
 if(!process.env.LISTEN_PAYMENTS)await db.end();
})().catch(e=>{console.error(e.code||(/^(Origen|Subida|Lectura)/.test(e.message)?e.message:'Fallo local'));process.exit(1)});
