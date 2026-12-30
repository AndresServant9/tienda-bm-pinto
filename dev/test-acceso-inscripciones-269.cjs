const fs=require('fs'),{JSDOM}=require('jsdom'),assert=require('node:assert/strict');
(async()=>{
 const dom=new JSDOM(fs.readFileSync('inscripciones.html','utf8'),{url:'https://example.test/inscripciones',runScripts:'outside-only'});
 const w=dom.window;let session,listener,loads=0;
 w.ClubAuth={subscribe:f=>listener=f,current:()=>session,getSession:async()=>session};
 w.ClubCampaign={load:async()=>{loads++;return {registration:{open:false,season:'2026/2027'}}}};
 w.eval(fs.readFileSync('inscripcion.js','utf8'));await new Promise(r=>setImmediate(r));
 assert.equal(loads,0);assert(w.document.querySelector('#registration').closest('[hidden]'));
 session={access_token:'token',user:{id:'ficticio'}};listener(session);await new Promise(r=>setImmediate(r));
 assert.equal(loads,1);assert(!w.document.querySelector('#registrationContent'));assert(w.document.querySelector('#registrationAccess').hidden);
 console.log('PASS invitado sin formulario ni carga, acceso tras iniciar sesión');dom.window.close();
})()
