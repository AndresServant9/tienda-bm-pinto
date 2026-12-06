const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
const root=path.resolve(__dirname,'..'),tick=()=>new Promise(r=>setTimeout(r,5));
(async()=>{const dom=new JSDOM(fs.readFileSync(path.join(root,'panel.html'),'utf8'),{url:'https://example.test/panel',runScripts:'outside-only'}),w=dom.window,d=w.document;let listener,session={user:{id:'admin'}},admin=true,delay=null,saved=false,calls=[];
w.HTMLElement.prototype.scrollIntoView=function(){};
w.ClubAuth={getSession:async()=>session,isAdmin:async()=>admin,subscribe:fn=>{listener=fn;},authorized:async(route,body)=>{
 calls.push({route,body});if(delay)return await delay;
 if(route.endsWith('set_coach')){saved=body.p_enabled;return {user_id:'person',coach:saved,role_version:1};}
 return {total:21,rows:[{user_id:'person',email:'persona@example.test',name:'<img src=x onerror=alert(1)>',verified:true,coach:saved,role_version:saved?1:0},{user_id:'unverified',email:'pendiente@example.test',name:'Pendiente',verified:false,coach:false,role_version:0}]};
}};
try{
 w.eval(fs.readFileSync(path.join(root,'entrenadores-admin.js'),'utf8'));await tick();
 const form=d.querySelector('#coachSearchForm'),submit=()=>form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
 submit();await tick();assert.equal(calls.length,0,'no enumera cuentas sin filtro');
 form.elements.query.value='persona';submit();await tick();assert.equal(d.querySelectorAll('#coachAccounts li').length,2);assert.equal(d.querySelector('#coachAccounts img'),null,'nombres como texto');
 assert.equal(d.querySelectorAll('#coachAccounts button')[1].disabled,true,'sin verificar no se concede');assert.equal(d.querySelector('#coachNext').disabled,false);
 d.querySelector('#coachAccounts button').click();assert.equal(d.querySelector('#coachConfirmation').hidden,false);assert.equal(calls.filter(c=>c.route.endsWith('set_coach')).length,0);
 d.querySelector('#coachCancel').click();assert.equal(d.querySelector('#coachConfirmation').hidden,true);
 d.querySelector('#coachAccounts button').click();d.querySelector('#coachConfirm').click();await tick();await tick();assert.equal(saved,true);assert.match(d.querySelector('#coachStatus').textContent,/concedido/);
 d.querySelector('#coachNext').click();await tick();assert.equal(calls.at(-1).body.p_offset,20);
 let finish;delay=new Promise(resolve=>{finish=resolve;});form.elements.query.value='otra';submit();await tick();session=null;await listener(null);finish({total:1,rows:[{user_id:'private',email:'oculto@example.test'}]});await tick();
 assert.equal(d.querySelector('#coachAccounts').children.length,0,'cierre de sesión descarta respuesta pendiente');assert.equal(d.querySelector('#coachSearchForm button').disabled,true);
 admin=false;session={user:{id:'user'}};await listener(session);let before=calls.length;submit();await tick();assert.equal(calls.length,before,'usuario normal no consulta cuentas');assert.match(d.querySelector('#coachStatus').textContent,/Solo un administrador/);
 console.log('PASS entrenadores UI: búsqueda mínima, confirmación/cancelación, cuenta verificada, XSS, paginación, guardado y descarte al salir.');
}finally{dom.window.close();}})().catch(e=>{console.error(e.stack);process.exitCode=1;});
