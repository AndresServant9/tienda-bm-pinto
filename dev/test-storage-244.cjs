'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
(async()=>{
 const dom=new JSDOM('',{url:'https://local.test/',runScripts:'outside-only'});
 const w=dom.window;
 try{
  w.localStorage.setItem('bm-pinto-club-session-v1',JSON.stringify({user:{id:'local',email:'demo@example.test'},access_token:'local',refresh_token:'refresh',expires_at:Date.now()/1000+3600}));
  w.AbortSignal=AbortSignal;
  const id='00000000-0000-4000-8000-000000000001';
  let data,downloads=0,deny=false;
  w.fetch=async (url,options)=>{
   if(url.includes('/rest/v1/rpc/'))return {ok:true,json:async()=>structuredClone(data)};
   assert.equal(options.headers.Authorization,'Bearer local');
   assert.ok(url.endsWith('/storage/v1/object/authenticated/bm-pinto-privados/'+(data.photo||data).object_path));
   downloads++;
   return {ok:!deny,headers:{get:()=>data.photo?'image/png':'application/pdf'},blob:()=>new w.Blob(['123'])};
  };
  w.eval(fs.readFileSync(path.join(__dirname,'../club-auth.js'),'utf8'));
  const rpc=(name,body={})=>w.ClubAuth.authorized('/rest/v1/rpc/bm_pinto_'+name,body);
  data={file:'YWJj',mime:'application/pdf'};
  assert.equal((await rpc('review_membership_test')).file,'YWJj');
  assert.equal(downloads,0);
  for(const [kind,name] of [['cuota','download_registration_test_receipt'],['socio','review_membership_test']]){
   data={file:null,mime:'application/pdf',object_path:kind+'/'+id};
   assert.equal((await rpc(name)).file,'MTIz');
   deny=true;await assert.rejects(rpc(name));deny=false;
  }
  data={photo:{mime:'image/png',object_path:'foto/'+id}};
  assert.equal((await rpc('player_dossier')).photo.base64,'MTIz');
  deny=true;assert.equal((await rpc('player_dossier')).photo.base64,'');
  assert.equal(downloads,6);
  deny=false;data={mime:'application/pdf',object_path:'pago/'+id};
  assert.equal((await rpc('pagos_271',{op:'download'})).file,'MTIz');
  deny=true;await assert.rejects(rpc('pagos_271',{op:'download'}));
  await rpc('pagos_271',{op:'home'});
  assert.equal(downloads,8);
  console.log('PASS 244 almacenamiento y compatibilidad.');
 }finally{dom.window.close()}
})().catch(err=>{console.error(err.message);process.exitCode=1});
