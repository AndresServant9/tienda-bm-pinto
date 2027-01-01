'use strict';
// Ensayo privado y desechable. Única entrada: directorio de una copia verificada.
// No se usa un contexto remoto, URLs de proyecto ni credenciales del club.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..');
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8').replaceAll('\r\n','\n');
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
const folder=fs.realpathSync(process.argv[2]);
const manifest=fs.readFileSync(path.join(folder,'SHA256.txt'));
const verified=JSON.parse(fs.readFileSync(path.join(folder,'VERIFICADA.json'),'utf8'));
assert.ok(verified.verified && verified.receipt_access_verified && verified.bad_files===0);
assert.equal(digest(manifest),verified.manifest_sha256.toLowerCase());
const files=new Map(manifest.toString().trimEnd().split(/\r?\n/).map(x=>[x.slice(66),x.slice(0,64)]));
function backup(name){
 const file=path.resolve(folder,name);
 assert.ok(file.startsWith(folder+path.sep) && fs.realpathSync(file)===file);
 const buf=fs.readFileSync(file);
 assert.equal(digest(buf),files.get(name));
 return buf;
}
const sqlDump=backup('restauracion-local.sql.gz');
const sql=fs.readdirSync(path.join(root,'supabase/migrations')).filter(f=>/^(?:20270101232653|20270101232748|20270101232751|20270101232754|20270101232757)_.*\.sql$/.test(f)).sort();
assert.equal(sql.length,5);
const migrations=sql.map(f=>read('../../supabase/migrations/'+f)).join('\n');
assert.doesNotMatch(migrations,/@example\.test|pinto_local_move|pagos_local_|insert into bm_pinto.batches/i);
const id='bmp-pagos-'+crypto.randomUUID().slice(0,8), live=[];
const images={postgres:'postgres:17.12.0.012',rest:'postgrest:v16.8',storage:'storage-api:v1.112.34'};
const wait=ms=>Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,ms);
function docker(args,input){
 const result=cp.spawnSync('docker',args,{input,encoding:'utf8',timeout:110000,maxBuffer:16000000});
 if(result.status!==0)throw Error('Docker '+args[0]+': '+(result.stderr||result.error||'sin respuesta').toString().split('\n').filter(l=>!l.startsWith('NOTICE:')).slice(0,3).join(' ').slice(0,270));
 return result.stdout.trim();
}
function launch(kind,options,cmd=[]){
 const name=id+'-'+kind;
 const cid=docker(['run','--rm','--pull','never','-d','--name',name,'--network',kind==='postgres'?'none':'container:'+id+'-postgres',
  '--tmpfs','/tmp:rw,mode=1777,size='+(kind==='postgres'?'1200m':'64m'),...options,'public.ecr.aws/supabase/'+images[kind],...cmd]);
 assert.match(cid,/^[a-f0-9]{64}$/);live.push(cid);
}
const exec=(args,input)=>docker(['exec','-i',id+'-postgres',...args],input);
const shell=(cmd,input)=>exec(['bash','-ec','set -o pipefail; '+cmd],input);
const db=(name,body)=>exec(['psql','-h','/tmp','-p',name==='lab'?'5433':'5432','-d',name,'-AtXq','-v','ON_ERROR_STOP=1','-v','VERBOSITY=terse'],body);
const lab=body=>db('lab',body);
function until(f){
 let last;
 for(let i=0;i<50;i++){try{if(f())return;}catch(e){last=e;}wait(400);}
 throw last||Error('El servicio no arrancó');
}
const b64=obj=>Buffer.from(JSON.stringify(obj)).toString('base64url');
const secret=crypto.randomBytes(40).toString('hex');
function jwt(role){
 const body=b64({alg:'HS256',typ:'JWT'})+'.'+b64({role,iss:'local',exp:Math.floor(Date.now()/1000)+3600});
 return body+'.'+crypto.createHmac('sha256',secret).update(body).digest('base64url');
}
const env=entries=>Object.entries(entries).flatMap(([k,v])=>['-e',k+'='+v]);
const fake=read('cuentas.sql')+'\n'+read('../pagos-demo-271.sql');
function baseline(){
 assert.match(docker(['context','inspect','--format','{{.Endpoints.docker.Host}}']),/^(npipe|unix):/);
 assert.ok(!process.env.DOCKER_HOST||/^(npipe|unix):/.test(process.env.DOCKER_HOST));
 launch('postgres',['--read-only','--shm-size=96m','--user','postgres','--entrypoint','/bin/bash'],
  ['-ec','initdb -D /tmp/pg -U postgres --auth-local=trust --auth-host=reject --locale=C.UTF-8 -E UTF8 >/tmp/initlog; exec postgres -D /tmp/pg -k /tmp -c listen_addresses= -c log_min_error_statement=panic -c log_error_verbosity=terse -c shared_buffers=32MB -c max_wal_size=150MB -c min_wal_size=32MB -c jit=off']);
 assert.equal(docker(['inspect',id+'-postgres','--format','{{.HostConfig.NetworkMode}}']),'none');
 until(()=>exec(['pg_isready','-h','/tmp','-U','postgres']).includes('accepting'));
 shell('createdb -h /tmp original; gzip -dc | psql -h /tmp -Xq -d original -v ON_ERROR_STOP=1 -v VERBOSITY=terse >/tmp/out; createdb -h /tmp -T original ensayo',sqlDump);
 const before=read('previo.sql')+'\n', after=read('posterior.sql');
 const test='begin;\n'+before+migrations+'\n'+after+'\n';
 db('ensayo',test+'rollback;');
 assert.equal(db('ensayo',"select to_regclass('bm_pinto.pagos_271') is null"),'t');
 console.log('Reversión atómica OK. Comprobación de datos',db('ensayo',test+'commit;'));
 const base=db('original',read('huellas.sql')).split('\n');
 const next=db('ensayo',read('huellas.sql')).split('\n');
 const added=['bm_pinto.pagos_271','bm_pinto.payment_changes_275'];
 assert.deepEqual(next.filter(row=>!added.includes(row.split('|')[0])),base);
 assert.equal(next.length,base.length+added.length);
 console.log('Todos los registros conservados en',base.length,'tablas.');
 shell('pg_dump -h /tmp -Fc -f /tmp/ensayo.dump ensayo; createdb -h /tmp recuperada; pg_restore -h /tmp --exit-on-error -d recuperada /tmp/ensayo.dump 2>/tmp/restore-errors || { head -c 190 /tmp/restore-errors >&2; exit 1; }');
 assert.deepEqual(db('recuperada',read('huellas.sql')).split('\n'),next);
 for(const name of ['ensayo','recuperada']){
   const checks=db(name,read('perfiles.sql')).split('\n');
   assert.equal(checks.length,5);
   assert.ok(checks.every((line,i)=>i===2?Number(line)>0:/^t(\|t)*$/.test(line)));
 }
 const objects=db('recuperada',"select id,metadata->>'size' from storage.objects order by id").split('\n').filter(Boolean);
 for(const row of objects){
   const [key,size]=row.split('|');assert.match(key,/^[a-f0-9-]{36}$/);
   const bytes=backup('storage/'+key);assert.equal(bytes.length,Number(size));
   const stored=shell("umask 077; cat > /tmp/"+key+"; sha256sum /tmp/"+key,bytes);
   assert.equal(stored.slice(0,64),digest(bytes));
 }
 assert.equal(objects.length,verified.files);
 console.log('Restauración posterior OK',next.length,'tablas,',objects.length,'ficheros, perfiles de administrador y familia.');
 shell('createdb -h /tmp -T ensayo test279');
 db('test279',fake);
 for(const name of ['pagos-271','pagos-275','pedidos-jugadores-272','revisiones-278']){
   db('test279',read('../test-'+name+'.sql'));
   console.log('OK',name);
 }
}
function scenario(step) {
 const action=step==='backup'?'backup/'+lab("select id from storage.objects where name like 'pago/%'"):'move';
 assert.match(action,/^(move|backup\/[0-9a-f-]{36})$/);
 const stamp=Number(lab("select trunc(extract(epoch from now()))::bigint"));
 const ticket=lab("select bm_pinto.ticket_244('"+action+"',"+stamp+")");
 const pre='const {step,action,stamp,ticket}='+JSON.stringify({step,action,stamp,ticket})+';\n';
 const src=read('../../supabase/functions/archivos-privados/worker.mjs')+'\n'+pre+read('archivos.mjs');
 const out=docker(['exec','-i',id+'-storage','node','--input-type=module','-'],src);
 if(step==='backup'){
   // Los únicos bytes enviados a este servicio son el PDF ficticio.
   assert.match(out,/^[a-f0-9]{64}$/);return out;
 }
 console.log(out);
}
function serviceTest(){
 // El PostgreSQL con los datos del respaldo no tiene TCP. El segundo clúster recibe solo el esquema.
 shell('initdb -D /tmp/labdata -U postgres --auth-local=trust --auth-host=trust --locale=C.UTF-8 -E UTF8 >/tmp/initlab; pg_ctl -D /tmp/labdata -l /tmp/lab.log -o "-h 127.0.0.1 -p 5433 -k /tmp -c shared_buffers=24MB -c jit=off -c log_min_error_statement=panic -c log_error_verbosity=terse -c max_wal_size=150MB -c min_wal_size=32MB" start; createdb -h /tmp -p 5433 lab; pg_dump -h /tmp -s -N storage -f /tmp/schema.sql original; pg_dump -h /tmp -s -n storage original |grep "^CREATE POLICY " >/tmp/policies.sql');
 lab(read('servicios.sql'));
 launch('storage',env({ANON_KEY:jwt('anon'),SERVICE_KEY:jwt('service_role'),AUTH_JWT_SECRET:secret,DATABASE_URL:'postgres://supabase_storage_admin@127.0.0.1:5433/lab',FILE_SIZE_LIMIT:'5242880',STORAGE_BACKEND:'file',STORAGE_FILE_BACKEND_PATH:'/tmp/storage',STORAGE_S3_BUCKET:'local',STORAGE_S3_REGION:'local',TENANT_ID:'local',S3_PROTOCOL_ENABLED:'false',VECTOR_ENABLED:'false',IMAGE_TRANSFORMATION_ENABLED:'false',DB_POOL_SIZE:'4',DB_POOL_MAX:'4',ENABLE_QUEUE_EVENTS:'false'}));
 const ping=port=>docker(['exec',id+'-storage','node','-e',"fetch('http://127.0.0.1:"+port+"/').then(()=>console.log('up')).catch(()=>process.exit(1))"])==='up';
 until(()=>ping(5000));
 shell('sed -e "/^CREATE SCHEMA auth;/d" -e "/^CREATE SCHEMA extensions;/d" -e "s/^CREATE FUNCTION auth.uid()/CREATE OR REPLACE FUNCTION auth.uid()/" /tmp/schema.sql | psql -h /tmp -p 5433 -d lab -Xq -1 -v ON_ERROR_STOP=1 -v VERBOSITY=terse');
 lab(read('storage.sql'));
 lab('begin;\n'+migrations+'\ncommit;');
 lab(fake);
 launch('rest',env({PGRST_DB_URI:'postgres://authenticator@127.0.0.1:5433/lab',PGRST_DB_ANON_ROLE:'anon',
   PGRST_DB_SCHEMAS:'public',PGRST_SERVER_HOST:'127.0.0.1',PGRST_JWT_SECRET:secret,PGRST_LOG_LEVEL:'warn'}));
 until(()=>ping(3000));
 scenario('shop');
 scenario('submit');
 scenario('interrupt');
 lab("do $$begin if not exists(select from bm_pinto.file_queue_245 q join bm_pinto.pagos_271 p on q.object_path='pago/'||p.file_key where q.attempts=1 and p.file is not null) then raise exception 'Reintento no programado';end if;end$$;\nupdate bm_pinto.file_queue_245 set due_at=now() where object_path like 'pago/%' and attempts=1;");
 scenario('retry');
 const expected=scenario('backup');
 lab(read('archivo.sql'));
 shell('pg_dump -h /tmp -p 5433 -Fc -f /tmp/lab.dump lab; createdb -h /tmp -p 5433 restaurada; pg_restore -h /tmp -p 5433 --exit-on-error -d restaurada /tmp/lab.dump 2>/tmp/errors || { head -c 190 /tmp/errors >&2; exit 1; }');
 const proof=docker(['exec',id+'-storage','node','-e',"process.stdout.write(require('fs').readFileSync('/tmp/prueba.pdf').toString('base64'))"]);
 assert.equal(digest(Buffer.from(proof,'base64')),expected);
 const checks=exec(['psql','-h','/tmp','-p','5433','-d','restaurada','-XAtq','-v','ON_ERROR_STOP=1'],
  "select count(*) from bm_pinto.pagos_271 p join storage.objects o on o.bucket_id='bm-pinto-privados' and o.name='pago/'||p.file_key where p.status='confirmed' and p.file is null and p.digest=sha256(decode('"+proof+"','base64')) and p.mime=o.metadata->>'mimetype';");
 assert.equal(checks,'1');
 console.log('OK copia, restauración del justificante, estado de salud y archivo sin retiradas.');
}
try{
 baseline();
 serviceTest();
}finally{
 for(const cid of live.reverse()){
   if(docker(['ps','-q','--no-trunc','--filter','id='+cid])===cid)docker(['stop','-t','5',cid]);
 }
}
