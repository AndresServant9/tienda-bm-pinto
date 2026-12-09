'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom'),root=path.resolve(__dirname,'..'),tick=()=>new Promise(r=>setTimeout(r,0));
const membership={identifier_linked:true,is_member:true,season:'2026/2027',seasons:[{season:'2026/2027',current:true}]};
(async()=>{
 for(const filename of ['mi-club.html','mis-inscripciones.html']){
  const dom=new JSDOM(fs.readFileSync(path.join(root,filename),'utf8'),{url:'https://example.test/'+filename,runScripts:'outside-only'}),w=dom.window,d=w.document;let changed,session={access_token:'own',user:{id:'own',email:'familia@example.test'}};
  w.ClubAuth={getSession:async()=>session,subscribe:fn=>changed=fn,authorized:async name=>{
   if(name.endsWith('bm_pinto_my_club_summary_196'))return {version:188,admin:false,registrations:[],members:[],orders:[],players:[],rejections:[],account_membership:membership};
   if(name.endsWith('bm_pinto_account_membership_196'))return membership;
   if(name.endsWith('bm_pinto_my_registration_test_membership_discount'))return null;
   return [];
  }};
  try{
   for(const f of ['cuenta-socio.js','calendario-cuotas.js',filename.replace('.html','.js')])w.eval(fs.readFileSync(path.join(root,f),'utf8'));
   for(let i=0;i<8;i++)await tick();
   const card=d.getElementById(filename==='mi-club.html'?'hubMembership':'ownMembership');assert.match(card.textContent,/Socio activo/);assert.match(card.textContent,/2026\/2027/);assert.equal(d.querySelectorAll('#hubMembers article,#membershipRequests article').length,0,'El socio importado no se convierte en solicitud de alta');
   session=null;await changed(null);for(let i=0;i<3;i++)await tick();assert.equal(card.textContent,'','Cerrar sesión elimina el estado de socio de la pantalla');
  }finally{dom.window.close();}
 }
 console.log('PASS 196 socio propio: padrón importado visible en Mi club y Mis inscripciones, sin solicitud duplicada y sin datos al salir.');
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
