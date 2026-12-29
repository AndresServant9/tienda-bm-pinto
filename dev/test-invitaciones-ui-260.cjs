'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
(async()=>{
 const {dispatch}=await import('../supabase/functions/invitacion-familiar/mail.mjs');
 for(const outcome of ['sent','uncertain','failed']){
  let queued=true,received;
  await dispatch(async data=>{
   if(data.job){received=data.outcome;return true}
   if(!queued)return null;
   queued=false;
   return {id:1,email:'demo@example.test'};
  },async mail=>{
   assert.equal(mail.to,'demo@example.test');assert.match(mail.text,/pages.dev\/mi-club/);
   if(outcome==='uncertain')throw Error('timeout');
   return {accepted:outcome==='sent'?[mail.to]:[]};
  });
  assert.equal(received,outcome);
 }
 for(const management of [false,true]){
  const html=read(management?'panel.html':'mi-club.html');
  assert.ok(html.indexOf('club-invitaciones.js')>html.indexOf('club-auth.js'));
  const dom=new JSDOM(html,{runScripts:'outside-only',url:'https://example.test/'});
  const w=dom.window,box=w.document.getElementById('familyInvites');
  let done=false,notify;
  w.ClubAuth={getSession:async()=>({user:{id:'demo'}}),subscribe:fn=>notify=fn,canManageClub:async()=>management,
   authorized:async(route,args)=>{
    if(route.endsWith('answer_invitation_260')){
     assert.equal(args.decision,management?'approve':'accept');done=true;return;
    }
    assert.equal(args.management,management);
    return done&&management?[]:[{id:'one',created:new Date(),expires:new Date(),status:management||done?'review':'waiting',email:'demo@example.test',family:'Prueba',players:'A, B',name:'Ejemplo'}];
   }};
  w.eval(read('club-invitaciones.js'));
  await new Promise(r=>setTimeout(r,15));
  assert.equal(box.hidden,false);
  const action=box.querySelector('article button');
  w.confirm=()=>false;await action.onclick();assert.equal(done,false);
  w.confirm=()=>true;await action.onclick();assert.equal(done,true);
  assert.match(box.textContent,management?/autorizada/:/revisará/);
  notify(null);assert.equal(box.textContent,'');assert.equal(box.hidden,true);
  w.close();
 }
 console.log('PASS 260 pantallas de familia y gestión, cierre de sesión y tres resultados de correo simulado');
})().catch(e=>{console.error(e.message,e.stack?.slice(0,320));process.exitCode=1});
