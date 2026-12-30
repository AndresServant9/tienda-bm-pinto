// Sólo sobre la base desechable local creada sin datos reales.
const assert=require('node:assert/strict'),fs=require('node:fs'),{execFileSync}=require('node:child_process');
const db='ensayo_pinto_267b';
function docker(args,input){return execFileSync('docker',['exec','-i','supabase_db_Pinto-Pruebas',...args],{encoding:'utf8',input}).trim()}
const sql=input=>docker(['psql','-X','-qAt','-v','ON_ERROR_STOP=1','-U','postgres','-d',db],input);
sql(fs.readFileSync(require.resolve('./checkout-load-267.sql'),'utf8'));
const id=require('node:crypto').randomInt(100000,100000000);
function run(statement){
 docker(['sh','-c','cat > /tmp/ensayo267.sql'],statement+'\n');
 console.log(docker(['pgbench','-U','postgres','-n','-c','50','-j','4','-t','1','-f','/tmp/ensayo267.sql',db]));
}
run('select ensayo.run267(:client_id,'+id+'+:client_id,'+id+',(:client_id % 2)=0);');
assert.equal(sql('select count(distinct family),count(distinct link_hash) from (select * from ensayo.after267 order by ctid desc limit 50)s where status=200;'),'50|50');
run('select ensayo.run267('+id+','+id+'+:client_id,'+id+',true);');
assert.equal(sql('select count(*) filter(where status=200),count(*) filter(where status=429) from ensayo.after267 where family='+id+';'),'5|45');
assert.equal(sql('select ensayo.run267(99,'+(id+100)+','+id+',false);'),'200');
console.log('PASS 50 familias, 5 de 50 intentos de una misma cuenta y otro invitado en la misma red');

