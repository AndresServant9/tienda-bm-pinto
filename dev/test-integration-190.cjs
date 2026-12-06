'use strict';
// Cada prueba arranca con su propia base ficticia: no comparte inscripciones.
const {spawn}=require('node:child_process'),path=require('node:path');
const root=path.resolve(__dirname,'..');
async function run(name){
 const env={...process.env,BM_PINTO_DEVELOPMENT_PORT:'8140',BM_PINTO_DEVELOPMENT_DATA:'integration190-'+name+'-'+Date.now(),BM_PINTO_MATCHES_DEMO:'1',BM_PINTO_PERFORMANCE_DEMO:'1'};
 const server=spawn(process.execPath,['dev/server.cjs'],{cwd:root,env,windowsHide:true,stdio:['ignore','pipe','pipe']});
 try{
  await new Promise((resolve,reject)=>{
   let output='';const timer=setTimeout(()=>reject(Error('Servidor local sin iniciar')),30000);
   server.stdout.on('data',data=>{output+=data;if(output.includes('Pruebas aisladas:')){clearTimeout(timer);resolve();}});
   server.stderr.on('data',data=>process.stderr.write(data));
   server.once('error',error=>{clearTimeout(timer);reject(error);});server.once('exit',code=>{clearTimeout(timer);reject(Error('Servidor terminado: '+code));});
  });
  await new Promise((resolve,reject)=>{const child=spawn(process.execPath,['dev/'+name+'.cjs'],{cwd:root,env,windowsHide:true,stdio:'inherit'});child.once('error',reject);child.once('exit',code=>code===0?resolve():reject(Error(name+': '+code)));});
 }finally{if(server.exitCode===null){const exited=new Promise(resolve=>server.once('exit',resolve));server.kill();await exited;}}
}
(async()=>{for(const name of ['test-form','test-http','test-hub-http-188','test-panel-http-189'])await run(name);})().catch(error=>{console.error(error.stack);process.exitCode=1;});
