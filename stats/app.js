'use strict';
const $=id=>document.getElementById(id),view=$('view'),auth=window.ClubAuth;
let operations=0;
const say=t=>$('msg').textContent=t;
const fail=t=>{throw new Error(t)};
function el(root,tag,text){const n=document.createElement(tag);if(text!=null)n.textContent=text;root.append(n);return n}
function btn(root,label,fn,primary=false){
 const b=el(root,'button',label);b.type='button';if(primary)b.className='primary';
 b.onclick=async()=>{b.disabled=true;operations++;say('');try{await fn()}catch(err){say(err.message||'Operación no disponible.')}finally{operations--;b.disabled=false}};return b
}
function field(root,label,type='text'){
 const n=el(el(root,'label',label),type==='select'?'select':'input');if(type!=='select')n.type=type;return n
}
const rpc=(name,args={})=>auth.authorized('/rest/v1/rpc/bm_pinto_'+name,args);
function network(){$('net').textContent=navigator.onLine?'Con red':'Sin conexión'}
network();addEventListener('offline',network);addEventListener('online',()=>{network();retry()});
let installEvent;
function showInstall(){
 const standalone=!!(window.matchMedia?.('(display-mode: standalone)').matches||navigator.standalone);
 const android=/Android/.test(navigator.userAgent);
 const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 const installing=location.hash==='#instalar';
 $('instalar').hidden=!installing;
 $('install').hidden=installing||(!standalone&&!installEvent);
 $('install').textContent=installEvent?'Instalar':'Cómo instalar';
 $('installNow').hidden=!installEvent;
 $('chromeLink').hidden=!android||!standalone;
 $('copyStats').hidden=!standalone;
 $('chromeLink').href='intent://'+location.host+'/stats/#Intent;scheme=https;package=com.android.chrome;end';
 $('installTip').textContent='Si el menú solo ofrece crear un acceso directo, elígelo para tener el icono de Stats en la pantalla de inicio. Abre el icono con internet antes del primer partido.';
 if(installEvent)$('installHint').textContent='Pulsa el botón para confirmar la instalación en el navegador.';
 else if(apple){
  $('installHint').textContent=(standalone?'Copia el enlace y pégalo en Safari. ':'En Safari, ')+'Pulsa Compartir, elige «Añadir a pantalla de inicio» y confirma con «Añadir». Si aparece «Abrir como app web», actívalo.';
  $('installTip').textContent='Abre el icono con internet y descarga tu equipo antes del primer partido.'
 }else if(android){
  $('installHint').textContent=(standalone?'Si has entrado desde la app del club, abre Stats en Chrome para añadir su propio icono. Si no se abre, copia el enlace y pégalo en Chrome. ':'')+'En Chrome, toca ⋮ y elige «Instalar y crear acceso directo» o «Añadir a pantalla de inicio». Selecciona «Instalar» si aparece.'
 }else $('installHint').textContent=(standalone?'Copia el enlace y ábrelo en una pestaña del navegador. ':'')+'En el menú del navegador, elige instalar BM Pinto Stats o crear un acceso directo.'
}
$('copyStats').onclick=async()=>{
 const url=location.origin+'/stats/';
 try{await navigator.clipboard.writeText(url);$('installTip').textContent='Enlace copiado. Pégalo en la barra de direcciones del navegador.'}
 catch{$('manualUrl').hidden=false;$('manualUrl').value=url;$('manualUrl').select()}
};
async function promptInstall(){
 const event=installEvent;if(!event){location.hash='instalar';return}
 installEvent=null;
 $('installNow').hidden=true;$('install').hidden=true;
 try{
  await event.prompt();
  const choice=await event.userChoice;
  if(choice.outcome==='accepted')return
 }catch{}
 if(location.hash!=='#instalar')location.hash='instalar';
 $('installHint').textContent='Instalación pendiente. Puedes volver a intentarlo desde el menú del navegador o continuar usando Stats.'
}
$('install').onclick=$('installNow').onclick=promptInstall;
$('skipInstall').onclick=()=>{history.replaceState(null,'','/stats/');showInstall();window.scrollTo(0,0)};
addEventListener('hashchange',showInstall);
addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e;showInstall()});
addEventListener('appinstalled',()=>{
 installEvent=null;$('install').hidden=true;$('installNow').hidden=true;
 $('installHint').textContent='BM Pinto Stats se ha instalado en este dispositivo.'
});
showInstall();
async function prepare(){
 try{
  const reg=await navigator.serviceWorker.register('/stats/sw.js',{scope:'/stats/'});
  if(reg.active&&reg.active.state!=='activated')await navigator.serviceWorker.ready;
  if(!reg.active)await new Promise((ok,no)=>{
   const sw=reg.installing||reg.waiting;if(!sw)return no();
   sw.addEventListener('statechange',()=>{if(sw.state==='activated')ok();if(sw.state==='redundant')no()})
  });
  $('offline').textContent='✓ Aplicación disponible sin conexión'
 }catch{$('offline').textContent='Sin confirmar el modo sin conexión. Abre con red antes del partido.'}
}
prepare();
const bytes=n=>crypto.getRandomValues(new Uint8Array(n)),enc=new TextEncoder();
const encode=b=>btoa(Array.from(new Uint8Array(b),v=>String.fromCharCode(v)).join(''));
const decode=t=>Uint8Array.from(atob(t),c=>c.charCodeAt(0));
async function derive(pass,salt){
 const raw=await crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',salt:decode(salt),iterations:600000,hash:'SHA-256'},raw,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
async function seal(value,key,salt){
 const iv=bytes(12);
 return {format:'BMPS1',salt,iv:encode(iv),data:encode(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(JSON.stringify(value))))}
}
async function unseal(data,key){
 try{return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(data.iv)},key,decode(data.data))))}
 catch{fail('Clave incorrecta o datos dañados.')}
}
let backupTimer,backing=false,again=false,backupNotice='';
const secretKey=secret=>crypto.subtle.importKey('raw',decode(secret),'AES-GCM',false,['encrypt','decrypt']);
const when=t=>new Date(t).toLocaleString('es-ES');
const newSecret=()=>({id:crypto.randomUUID(),secret:encode(bytes(32)),cloud:false});
const cleanCode=t=>t.toUpperCase().replace(/[-\s]/g,'');
const snapshotOf=(s,name)=>({v:1,id:s.recovery.id,name,owner:s.owner,teams:s.teams,games:s.games});
const validPin=v=>/^[0-9]{6,10}$/.test(v);
function pinInput(a,title){
 const n=field(a,title,'password');n.inputMode='numeric';n.autocomplete='off';n.maxLength=10;n.className='pinInput';return n
}
const makeDeviceKey=()=>crypto.subtle.generateKey({name:'HMAC',hash:'SHA-256'},false,['sign']);
async function localKey(value,sl,deviceKey){
 if(!deviceKey)return derive(value,sl);
 const bound=await crypto.subtle.sign('HMAC',deviceKey,enc.encode(value));
 return derive(encode(bound),sl)
}
const ownerTag=async id=>id?encode(await crypto.subtle.digest('SHA-256',enc.encode('bm-stats:'+id))):null;
async function record(s,k,sl,name,deviceKey=null){
 const result={...await seal(s,k,sl),name,deviceKey,ownerTag:await ownerTag(s.owner)};
 const r=s.recovery;
 if(r){
  const payload=await seal(snapshotOf(s,name),await secretKey(r.secret),'');
  result.rescue={id:r.id,wrap:r.wrap,cloud:r.cloud,payload}
 }
 return result
}
function report(text){
 backupNotice=text;
 if($('cloudState'))$('cloudState').textContent=text
}
function scheduleBackup(){
 if(!store?.recovery?.cloud)return;
 if(!navigator.onLine){report('Copia pendiente de conexión.');return}
 if(!backupTimer)backupTimer=setTimeout(()=>{backupTimer=null;backup()},2500)
}
async function backup(force=false){
 const r=store?.recovery;
 if(!r?.cloud)return;
 if(backing){again=true;return}
 if(!navigator.onLine||changing||error||pending){
  report('Copia pendiente. Comprueba la red y el guardado local.');
  if(navigator.onLine&&!error)scheduleBackup();return
 }
 if(!store.owner||auth.current()?.user?.id!==store.owner){report('Inicia sesión con tu cuenta del club para actualizar la copia.');return}
 backing=true;
 try{
  const data=await tx();
  if(data?.rescue?.id!==r.id)throw Error();
  let stamp;try{stamp=JSON.parse(localStorage.getItem('bm-last-'+r.id)||'null')}catch{}
  if(!force&&stamp?.iv===data.rescue.payload.iv){report('Última copia · '+when(stamp.date));return}
  report('Guardando copia cifrada…');
  const date=await rpc('backup_213',{p_device:r.id,p_label:data.name,p_secret:r.secret,p_payload:data.rescue.payload});
  if(!Number.isFinite(Date.parse(date)))throw Error();
  try{localStorage.setItem('bm-last-'+r.id,JSON.stringify({date,iv:data.rescue.payload.iv}))}catch{}
  report('Última copia · '+when(date))
 }catch{report('No se pudo actualizar la copia. Reintenta con sesión y conexión activas.')}
 finally{backing=false;if(again){again=false;scheduleBackup()}}
}
addEventListener('online',scheduleBackup);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')scheduleBackup()});
setInterval(()=>{if(document.visibilityState==='visible'&&navigator.onLine)scheduleBackup()},90000);
function showProtection(){
 view.replaceChildren();say('');
 const a=el(view,'article'),r=store.recovery;
 el(a,'h2','Recuperación y copias');
 el(a,'p',r?.wrap?'Código sin conexión activo. Si generas otro, el anterior dejará de funcionar.':'Genera un código para recuperar esta tablet sin internet. Guárdalo fuera del dispositivo.');
 el(a,'p','La copia automática guarda la última versión de tus equipos y partidos, incluidos los borradores. La clave de recuperación queda protegida en Supabase Vault. No se envían tu clave local ni tu sesión. El histórico solo cambia cuando sincronizas.');
 const current=profileDeviceKey?pinInput(a,'Confirma tu PIN'):field(a,'Confirma tu clave local','password');current.autocomplete='off';
 async function verify(fn){
  if(changing||busy||pending||backing||error||operations>1)fail('Espera al guardado y vuelve a intentarlo.');
  changing=true;a.inert=true;
  try{
   const data=await tx();await unseal(data,await localKey(current.value,data.salt,data.deviceKey));
   const recovery=structuredClone(store.recovery||newSecret());
   const done=await fn(recovery);
   await tx(await record({...store,recovery},key,salt,profileName,profileDeviceKey));
   store.recovery=recovery;done()
  }finally{changing=false;a.inert=false;scheduleBackup()}
 }
 btn(a,r?.wrap?'Generar otro código':'Generar código sin conexión',()=>verify(async rec=>{
  const code=Array.from(bytes(16),x=>x.toString(16).padStart(2,'0')).join('').toUpperCase();
  const sl=encode(bytes(16));rec.wrap=await seal(rec.secret,await derive(code,sl),sl);
  return ()=>{
   view.replaceChildren();const card=el(view,'article');el(card,'h2','Guarda tu código');
   el(card,'p','Anótalo fuera de la tablet. Solo se muestra ahora. Quien tenga el código y acceso a la tablet podrá abrir tus datos.');
   el(card,'code',code.match(/.{4}/g).join('-')).className='rescueCode';
   btn(card,'Ya lo he guardado',showProtection,true)
  }
 }),true);
 if(r?.cloud){
  el(a,'p',backupNotice||'Copia automática activa.').id='cloudState';
  btn(a,'Crear copia ahora',()=>backup(true));
  btn(a,'Desactivar copias en esta tablet',()=>verify(async rec=>{
   if(!confirm('¿Pausar las copias y la recuperación por cuenta en esta tablet? Se conserva la última copia de la nube. Puedes gestionarla al cambiar de perfil.'))fail('Sin cambios.');
   rec.cloud=false;
   return ()=>{report('');showProtection()}
  }))
 }else{
  el(a,'p',store.owner&&auth.current()?.user?.id===store.owner?'Cuenta de destino · '+auth.current().user.email:'Inicia sesión en el club desde la pantalla principal para activar la recuperación por cuenta.');
  btn(a,'Activar recuperación por cuenta y copias',async()=>{
   if(!store.owner||account()!==store.owner)fail('Primero inicia sesión en el club.');
   await verify(async rec=>{rec.cloud=true;return showProtection});
   await backup(true)
  }).disabled=!store.owner||auth.current()?.user?.id!==store.owner
 }
 btn(a,'Volver',home)
}
function newPassword(a){
 el(a,'p','Usa un PIN de 6 a 10 cifras o una clave de al menos 8 caracteres.');
 const pass=field(a,'Nueva clave local','password'),repeat=field(a,'Repite la nueva clave','password');
 for(const i of [pass,repeat])i.autocomplete='new-password';
 return async()=>{
  if(!validPin(pass.value)&&pass.value.length<8||pass.value!==repeat.value)fail('Comprueba la longitud y repite el mismo PIN o clave.');
  const sl=encode(bytes(16)),dk=validPin(pass.value)?await makeDeviceKey():null;return {sl,dk,k:await localKey(pass.value,sl,dk)}
 }
}
function recoveryLogin(a){
 const email=field(a,'Correo del club','email'),pass=field(a,'Contraseña del club','password');
 pass.autocomplete='off';
 return async()=>{
  const password=pass.value;pass.value='';
  if(!navigator.onLine)fail('Conecta la tablet a internet.');
  await auth.signIn(email.value,password);
  return auth.current().user.id
 }
}
async function withRecovery(a,fn){
 if(changing||operations>1)return;
 changing=true;a.inert=true;
 try{await fn()}finally{auth.restoreProfile(null);changing=false;a.inert=false}
}
async function recoverLocal(p,online=false){
 const data=await tx(null,p.id),r=data.rescue;
 view.replaceChildren();const a=el(view,'article');el(a,'h2','Recuperar · '+p.name);
 if(!r?.wrap&&!r?.cloud){
  el(a,'p','Este perfil aún no tiene recuperación activada. Necesitas la clave original para abrirlo. Si tienes una copia en la nube puedes restaurarla como otro perfil.');
  btn(a,'Volver',()=>picker(false));return
 }
 if(!r.wrap)online=true;
 el(a,'p','Se conservarán los partidos de esta tablet, también los que aún no se han enviado. La sesión del club se cerrará.');
 const login=online?recoveryLogin(a):null,code=online?null:field(a,'Código de recuperación','password');
 const credentials=newPassword(a);
 btn(a,'Restablecer clave',()=>withRecovery(a,async()=>{
  const {sl,k,dk}=await credentials();let secret,owner;
  if(online){
   owner=await login();
   secret=(await rpc('recover_213',{p_device:r.id})).secret
  }else{
   try{secret=await unseal(r.wrap,await derive(cleanCode(code.value),r.wrap.salt))}
   catch{fail('Código de recuperación incorrecto.')}
  }
  const value=await unseal(r.payload,await secretKey(secret));
  if(value.id!==r.id||value.v!==1||owner&&owner!==value.owner)fail('La copia no corresponde a este perfil.');
  const {teams,games}=value;
  const next={teams,games,owner:value.owner,recovery:{id:r.id,secret,wrap:r.wrap,cloud:r.cloud}};
  await tx(await record(next,k,sl,p.name,dk),p.id);
  profiles=await listProfiles();picker(false,p.id);
  say('Clave restablecida. Desbloquea el perfil con la nueva clave.')
 }),true);
 if(r.cloud&&r.wrap)btn(a,online?'Usar código sin conexión':'Usar cuenta del club',()=>recoverLocal(p,!online));
 btn(a,'Volver',()=>picker(false))
}
function restoreScreen(){
 view.replaceChildren();say('');
 const a=el(view,'article');el(a,'h2','Copias del club');
 el(a,'p','Identifícate de nuevo. La restauración crea un perfil distinto y conserva los que ya existen. No se enviará ningún partido al histórico.');
 const login=recoveryLogin(a),slot=el(a,'div');
 btn(a,'Buscar mis copias',()=>withRecovery(a,async()=>{
  slot.replaceChildren();const id=await login(),list=await rpc('recover_213',{p_device:null});
  if(!list.length){el(slot,'p','No hay copias en esta cuenta.');return}
  const choice=field(slot,'Copia de seguridad','select');
  for(const x of list)el(choice,'option',x.label+' · '+when(x.date)+' · '+x.id.slice(0,6)).value=x.id;
  const name=field(slot,'Nombre del nuevo perfil');name.maxLength=40;
  name.value=list[0].label;
  choice.onchange=()=>name.value=list[choice.selectedIndex].label;
  const credentials=newPassword(slot);
  el(slot,'p','Vuelve a escribir la contraseña del club para confirmar la operación.');
  btn(slot,'Restaurar como perfil nuevo',()=>withRecovery(a,async()=>{
   const title=name.value.trim();validName(title);
   const {sl,k,dk}=await credentials();
   if(await login()!==id)fail('Usa la misma cuenta.');
   const result=await rpc('recover_213',{p_device:choice.value});
   const s=await unseal(result.payload,await secretKey(result.secret));
   if(s.id!==choice.value||s.owner!==id||s.v!==1)fail('La copia no corresponde a esta cuenta.');
   const next={owner:id,teams:s.teams,games:s.games.map(g=>({...g,queued:false})),recovery:{...newSecret(),cloud:true}};
   const local=crypto.randomUUID();
   await tx(await record(next,k,sl,title,dk),local);
   profiles=await listProfiles();picker(false,local);
   say('Perfil restaurado. Entra en el club para reanudar las copias y genera un nuevo código sin conexión.')
  }),true);
  btn(slot,'Eliminar copia de la nube',()=>withRecovery(a,async()=>{
   if(!confirm('¿Eliminar la copia '+choice.selectedOptions[0].textContent+' y su clave de recuperación en la nube? No se puede deshacer. Si la tablet original sigue activa volverá a generar copias.'))return;
   if(await login()!==id)fail('Usa la misma cuenta.');
   if(!await rpc('recover_213',{p_device:choice.value,p_remove:true}))fail('No se encontró la copia.');
   restoreScreen();say('Copia eliminada.')
  }))
 }),true);
 btn(a,'Volver',()=>profiles.length?picker(false):clubLogin())
}

let db,key,salt,store,chain=Promise.resolve(),pending=0,error=false,editing=false,busy=false;
function tx(data,id=profileId,remove=false){
 return new Promise((ok,no)=>{
  const t=db.transaction('vault',data||remove?'readwrite':'readonly'),v=t.objectStore('vault');
  const req=remove?v.delete(id):data?v.put(data,id):v.get(id);
  t.oncomplete=()=>ok(req.result);t.onabort=()=>no(Error('No se pudo acceder al almacenamiento de esta tablet.'))
 })
}
const status=()=>error?'ERROR al guardar. Exporta una copia antes de salir.':pending?'Guardando…':'✓ Guardado en esta tablet';
function persist(){
 const snapshot=structuredClone(store);pending++;
 chain=chain.then(async()=>{
  try{await tx(await record(snapshot,key,salt,profileName,profileDeviceKey));error=false;scheduleBackup()}
  catch{error=true;say('No hay espacio o permiso para guardar. Exporta una copia.')}
  finally{pending--;if($('localStatus'))$('localStatus').textContent=status()}
 });return chain
}
addEventListener('beforeunload',e=>{if(pending||error){e.preventDefault();e.returnValue=''}});
let profileDeviceKey=null,profileId,profileName,changing=false,profiles=[];
const normal=n=>n.trim().normalize('NFC').toLocaleLowerCase('es');
function validName(name,id){
 if(!name||name.length>40)fail('Escribe un nombre de hasta 40 caracteres.');
 if(profiles.some(p=>p.id!==id&&normal(p.name)===normal(name)))fail('Ese nombre ya está en uso. Elige otro.');
}
function listProfiles(){
 return new Promise((ok,no)=>{
  const t=db.transaction('vault'),r=t.objectStore('vault').openCursor(),rows=[];
  r.onsuccess=()=>{const c=r.result;if(c){rows.push({id:c.key,name:c.value.name||'Mi perfil anterior',pin:!!c.value.deviceKey,tag:c.value.ownerTag});c.continue()}};
  t.oncomplete=()=>ok(rows);t.onabort=no
 })
}
async function boot(){
 const r=indexedDB.open('pinto-stats',1);
 r.onupgradeneeded=()=>r.result.createObjectStore('vault');
 db=await new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=no});
 profiles=await listProfiles();
 if(profiles.length)picker(false);else clubLogin()
}
function clubLogin(){
 view.replaceChildren();say('');
 const a=el(view,'article');el(a,'h2',profiles.length?'Añadir entrenador':'Entra con tu cuenta del club');
 el(a,'p','La primera vez necesitas internet. Después podrás entrar con tu PIN, incluso sin conexión.');
 const email=field(a,'Correo del club','email'),password=field(a,'Contraseña del club','password');
 email.autocomplete='username';password.autocomplete='current-password';
 const go=btn(a,'Iniciar sesión',async()=>{
  if(changing)return;
  if(!navigator.onLine)fail('Conecta el dispositivo para iniciar sesión por primera vez.');
  if(!email.value.trim()||!password.value)fail('Escribe tu correo y contraseña del club.');
  changing=true;a.inert=true;
  try{
   const pass=password.value;password.value='';
   await auth.signIn(email.value,pass);
   await rpc('coach_teams_182');
   const session=auth.current(),u=session.user,tag=await ownerTag(u.id);
   profiles=await listProfiles();
   const existing=profiles.find(p=>p.tag===tag);
   if(existing){
    picker(false,existing.id,session);
    say('Ya tienes un perfil en este dispositivo. Desbloquéalo para conservar tus partidos.');return
   }
   const meta=u.user_metadata||{};
   const base=String(meta.full_name||meta.name||u.email.split('@')[0]).trim().slice(0,34)||'Entrenador';
   let name=base;
   for(let i=2;profiles.some(p=>normal(p.name)===normal(name));i++)name=base+' '+i;
   setupPin(session,name)
  }finally{auth.restoreProfile(null);changing=false;a.inert=false}
 },true);
 password.onkeydown=e=>{if(e.key==='Enter')go.click()};
 if(profiles.length)btn(a,'Volver',()=>picker(false));
 else{
  btn(a,'Restaurar o gestionar copias del club',restoreScreen);
  btn(a,'Crear perfil solo local',()=>picker(true))
 }
}
function setupPin(session,name){
 view.replaceChildren();say('');
 const a=el(view,'article');el(a,'h2','Configura tu PIN');
 el(a,'p',name+' · '+session.user.email);
 el(a,'p','Elige entre 6 y 10 cifras. Este PIN solo sirve en este dispositivo. Evita fechas y números fáciles de adivinar.');
 const pin=pinInput(a,'PIN del dispositivo'),again=pinInput(a,'Repite el PIN');
 const go=btn(a,'Guardar PIN y entrar',async()=>{
  if(changing)return;
  if(!validPin(pin.value)||pin.value!==again.value)fail('Introduce dos PIN iguales de 6 a 10 cifras.');
  changing=true;a.inert=true;
  try{
   const id=crypto.randomUUID(),sl=encode(bytes(16)),dk=await makeDeviceKey(),k=await localKey(pin.value,sl,dk);
   const next={owner:session.user.id,session,teams:[],games:[]};
   const data=await record(next,k,sl,name,dk);
   await tx(data,id);
   profiles.push({id,name,pin:true,tag:data.ownerTag});
   profileId=id;profileName=name;salt=sl;key=k;profileDeviceKey=dk;
   store=next;auth.restoreProfile(session);navigator.storage?.persist?.().catch(()=>{});
   home();refreshAssigned();say('Perfil creado. Activa Recuperación y copias para proteger tus partidos.')
  }finally{changing=false;a.inert=false}
 },true);
 again.onkeydown=e=>{if(e.key==='Enter')go.click()};
 btn(a,'Cancelar',()=>profiles.length?picker(false):clubLogin())
}
function picker(create,selectedId,session){
 view.replaceChildren();say('');
 const card=el(view,'article');el(card,'h2',create?'Crear perfil':'¿Quién va a entrenar?');
 let name,select;
 if(create){
  el(card,'p','El nombre se verá en esta tablet. Usa un alias y una clave privada de al menos 8 caracteres. Después de entrar, activa las opciones de recuperación.');
  name=field(card,'Nombre del perfil');name.maxLength=40;name.autocomplete='off'
 }else{
  select=field(card,'Perfil de entrenador','select');
  for(const [i,p] of profiles.entries())el(select,'option',p.name).value=i;
  if(profiles.some(p=>!p.pin))el(card,'p','¿Ya tenías perfil? Entra con tu clave habitual y cambia a PIN desde Mi perfil para conservar tus partidos.');
  if(profiles.some(p=>p.id===1&&p.name==='Mi perfil anterior'))el(card,'p','Tu espacio anterior conserva la misma clave local. Puedes cambiar su nombre en Mi perfil.')
 }
 if(select&&selectedId)select.selectedIndex=profiles.findIndex(p=>p.id===selectedId);
 const pass=field(card,'Clave local','password');pass.autocomplete='off';
 function update(){
  const p=profiles[select.selectedIndex];pass.value='';
  pass.parentNode.firstChild.nodeValue=p.pin?'PIN del dispositivo':'Clave local';
  pass.inputMode=p.pin?'numeric':'text';pass.classList.toggle('pinInput',!!p.pin);
  if(p.pin)pass.maxLength=10;else pass.removeAttribute('maxlength');
  say('')
 }
 if(select){select.onchange=update;update();if(profiles.length===1){select.parentNode.hidden=true;card.querySelector('h2').textContent=profiles[0].name}}
 const repeat=create?field(card,'Repite la clave','password'):null;
 if(repeat)repeat.autocomplete='off';
 const enter=btn(card,create?'Crear perfil':'Desbloquear',async()=>{
  if(changing)return;
  changing=true;card.inert=true;
  try{
   const chosen=create?{name:name.value.trim(),id:crypto.randomUUID()}:profiles[select.selectedIndex];
   if(create)validName(chosen.name);
   if(chosen.pin&&!validPin(pass.value))fail('Introduce un PIN de 6 a 10 cifras.');
   if(!chosen.pin&&(pass.value.length<8||repeat&&repeat.value!==pass.value))fail('Comprueba la longitud y que las claves coincidan.');
   const data=create?null:await tx(null,chosen.id);
   if(!create&&!data)fail('Vuelve a abrir la aplicación para actualizar la lista de perfiles.');
   if(data?.until>Date.now())fail('Demasiados intentos. Espera '+Math.ceil((data.until-Date.now())/1000)+' segundos.');
   const nextSalt=data?.salt||encode(bytes(16)),nextKey=await localKey(pass.value,nextSalt,data?.deviceKey);
   let next;
   try{next=data?await unseal(data,nextKey):{owner:null,teams:[],games:[]}}
   catch(e){
    if(!data?.deviceKey)throw e;
    pass.value='';data.misses=(data.misses||0)+1;
    if(data.misses>=5)data.until=Date.now()+Math.min(900000,30000*2**(data.misses-5));
    await tx(data,chosen.id);fail(data.until>Date.now()?'PIN incorrecto. Espera '+Math.ceil((data.until-Date.now())/1000)+' segundos.':'PIN incorrecto.')
   }
   profileDeviceKey=data?.deviceKey||null;
   if(session&&session.user.id===next.owner)next.session=session;
   if(data&&(data.misses||session||next.owner&&!data.ownerTag))await tx(await record(next,nextKey,nextSalt,chosen.name,profileDeviceKey),chosen.id);
   if(create){
    await tx({...await seal(next,nextKey,nextSalt),name:chosen.name},chosen.id);
    profiles.push(chosen)
   }
   profileId=chosen.id;profileName=chosen.name;salt=nextSalt;key=nextKey;
   if(next.session?.user?.id!==next.owner)delete next.session;
   auth.restoreProfile?.(next.session||null);
   store=next;
   navigator.storage?.persist?.().catch(()=>{});
   home()
  }finally{changing=false;card.inert=false}
  retry();scheduleBackup();refreshAssigned()
 },true);
 if(!create){
  btn(card,'Añadir entrenador',clubLogin);
  btn(card,'Crear perfil solo local',()=>picker(true))
 }
 else btn(card,'Volver',()=>profiles.length?picker(false):clubLogin());
 if(!create)btn(card,profiles.some(p=>p.pin)?'He olvidado el PIN o la clave':'He olvidado mi clave',()=>recoverLocal(profiles[select.selectedIndex]));
 btn(card,'Restaurar o gestionar copias del club',restoreScreen);
 if(location.hostname==='tienda-bm-pinto.pages.dev'){
  const help=el(card,'details');help.open=true;el(help,'summary','Stats tiene una nueva dirección');
  el(help,'p','Tus datos locales siguen aquí. Antes de cambiar, desbloquea tu perfil y comprueba la fecha de la última copia en Recuperación y copias. También puedes exportar tus archivos .bmpinto. En la nueva app elige Restaurar o gestionar copias del club.');
  el(help,'a','Abrir la nueva aplicación').href='https://stats.tienda-bm-pinto.pages.dev/stats/';
 }
 (repeat||pass).onkeydown=e=>{if(e.key==='Enter')enter.click()}
}
function settings(){
 view.replaceChildren();const a=el(view,'article');
 el(a,'h2','Mi perfil · '+profileName);
 el(a,'p','Solo se modifica esta tablet. La contraseña del club es independiente.');
 const name=field(a,'Nombre del perfil');name.value=profileName;name.maxLength=40;
 el(a,'p','Para activar o cambiar el PIN, escribe de 6 a 10 cifras y repítelas. Deja ambos campos vacíos para mantener el acceso actual.');
 const current=profileDeviceKey?pinInput(a,'PIN actual'):field(a,'Clave local actual','password'),next=profileDeviceKey?pinInput(a,'Nuevo PIN'):field(a,'Nueva clave · opcional','password'),repeat=profileDeviceKey?pinInput(a,'Repite el nuevo PIN'):field(a,'Repite la nueva clave','password');
 for(const i of [current,next,repeat])i.autocomplete='off';
 async function apply(remove){
  if(operations>1||changing||busy||pending||error||backing)fail('Espera a que termine el guardado o la sincronización.');
  if(!remove){
   validName(name.value.trim(),profileId);
   if(next.value!==repeat.value||next.value&&!validPin(next.value)&&(profileDeviceKey||next.value.length<8))fail('Repite el mismo PIN de 6 a 10 cifras o conserva tu clave actual.')
  }
  changing=true;a.inert=true;
  try{
   const data=await tx();await unseal(data,await localKey(current.value,data.salt,data.deviceKey));
   if(remove){
    if(!confirm('¿Eliminar el perfil «'+profileName+'» de esta tablet? Se perderán sus '+store.teams.length+' plantillas y '+store.games.length+' partidos locales, incluidos los cambios sin enviar. No se puede deshacer. Los otros perfiles, las copias en la nube y el histórico del club se conservan.'))return;
    await tx(null,profileId,true);store=null;key=null;auth.restoreProfile?.(null);view.replaceChildren();location.reload();return
   }
   const dk=next.value?(validPin(next.value)?await makeDeviceKey():null):profileDeviceKey;
   const newSalt=next.value?encode(bytes(16)):salt,newKey=next.value?await localKey(next.value,newSalt,dk):key;
   const newName=name.value.trim();
   await tx(await record(store,newKey,newSalt,newName,dk));profileDeviceKey=dk;scheduleBackup();
   key=newKey;salt=newSalt;profileName=newName;
   profiles.find(p=>p.id===profileId).name=newName;
   home();say('Perfil actualizado.')
  }finally{changing=false;a.inert=false}
 }
 btn(a,'Guardar cambios',()=>apply(false),true);btn(a,'Recuperación y copias',showProtection);btn(a,'Volver',home);
 const danger=el(a,'details');el(danger,'summary','Eliminar mi perfil');
 el(danger,'p','Exporta primero los partidos pendientes. Escribe arriba la clave local actual para confirmar tu identidad.');
 btn(danger,'Eliminar perfil de esta tablet',()=>apply(true)).className='danger'
}
async function lock(){
 if(operations>1||changing||busy)fail('Espera a que termine la operación.');
 await chain;
 if(error)fail('Revisa el guardado antes de bloquear.');
 view.replaceChildren();store=null;key=null;auth.restoreProfile?.(null);location.reload()
}

auth.subscribe?.(session=>{
 if(!store||changing||!store.owner)return;
 if(session&&session.user.id!==store.owner)return;
 if((store.session?.access_token||null)===(session?.access_token||null))return;
 store.session=session;persist();if(!session&&$('games')&&!editing)home()
});
const issue=()=>say('No se pudo abrir la memoria local. Usa una ventana normal y permite el almacenamiento.');
if(navigator.locks)navigator.locks.request('bm-stats-tab',{ifAvailable:true},async lock=>{
 if(!lock)return say('BM Pinto Stats está abierta en otra pestaña. Ciérrala y vuelve a cargar.');
 await boot();await new Promise(()=>{})
}).catch(issue);else boot().catch(issue);
const isText=(v,n=200)=>typeof v==='string'&&v.trim().length>0&&v.length<=n;
const safe=k=>isText(k)&&!(k in Object.prototype);
const check=v=>{if(!v)fail('El archivo contiene datos incompatibles con BM Pinto Stats.')};
function validate(t,game){
 check(t&&safe(t.key)&&isText(t.name)&&Number.isInteger(t.season)&&t.season>=2020&&t.season<2100&&Number.isSafeInteger(t.fid)&&t.fid>=0);
 check(Array.isArray(t.players)&&t.players.length>0&&t.players.length<=500);
 const ids=new Set();
 for(const p of t.players){check(safe(p.key)&&isText(p.name)&&!ids.has(p.key)&&(p.dorsal==null||/^\d{1,3}$/.test(String(p.dorsal))));ids.add(p.key)}
 const fixture=f=>check(isText(f.id)&&isText(f.home)&&isText(f.away)&&/^\d{4}-\d\d-\d\d$/.test(f.date)&&Number.isFinite(Date.parse(f.date))&&f.date>=t.season+'-07-01'&&f.date<=(t.season+1)+'-06-30');
 if(!game){check(Array.isArray(t.fixtures)&&t.fixtures.length<=500);t.fixtures.forEach(fixture);return}
 fixture(t);
 const s=t.state;check(window.BMStats.validLive(s));check(s&&[1,2].includes(s.period)&&s.roles?.constructor===Object&&s.minutes?.constructor===Object&&Array.isArray(s.events)&&s.events.length<=5000);
 for(const [k,v] of Object.entries(s.roles))check(ids.has(k)&&[1,2].includes(v));
 for(const [k,v] of Object.entries(s.minutes))check(ids.has(k)&&s.roles[k]&&Number.isInteger(v)&&v>=0&&v<=120);
 for(const a of s.events)check(Array.isArray(a)&&a.length===3&&ids.has(a[0])&&s.roles[a[0]]&&Number.isInteger(a[1])&&a[1]>=0&&a[1]<=9&&(a[1]<8||s.roles[a[0]]===2)&&[1,2].includes(a[2]))
}
function normalized(t,game){
 validate(t,game);
 const {key,name,season,fid}=t,players=t.players.map(({key,name,dorsal})=>({key,name,dorsal}));
 const basic={key,name,season,fid,players},fixture=({id,date,home,away})=>({id,date,home,away});
 if(!game)return {...basic,fixtures:t.fixtures.map(fixture)};
 const {roles,events,period,minutes}=t.state;
 return {...basic,...fixture(t),state:{roles,events,period,minutes,size:t.state.size,finished:t.state.finished,portero:t.state.portero,rivals:t.state.rivals,enabled:t.state.enabled,mode:t.state.mode,log:t.state.log,live:t.state.live}}
}
const same=(a,b)=>a.fid===b.fid&&a.season===b.season&&a.key===b.key;
const findGame=t=>store.games.find(g=>same(g,t)&&g.id===t.id);
async function addTeam(t){
 const team=normalized(t,false),i=store.teams.findIndex(x=>same(x,t));
 if(i>=0&&!confirm('¿Actualizar esta plantilla? Se conservarán las fichas de los partidos ya abiertos.'))return;
 if(i>=0)store.teams[i]=team;else store.teams.unshift(team);
 await persist();home();if(!error)say('Plantilla disponible sin conexión.')
}
function transfer(item,game){
 view.replaceChildren();const a=el(view,'article');el(a,'h2',item?'Exportar '+(game?'partido':'plantilla'):'Importar plantilla o partido');
 const file=item?null:field(a,'Archivo .bmpinto','file');
 if(file)file.accept='.bmpinto,.json,application/json';
 const pass=field(a,'Clave del archivo · mínimo 8 caracteres','password');pass.autocomplete='off';
 if(item)el(a,'p','La clave protege esta copia. Usa una distinta a la de la tablet y compártela por separado.');
 const repeat=item?field(a,'Repite la clave','password'):null;
 btn(a,item?'Preparar copia cifrada':'Importar',async()=>{
  if(pass.value.length<8||repeat&&repeat.value!==pass.value)fail('Comprueba la clave del archivo.');
  if(item){
   if(game&&item.state.live?.run)fail('Pausa el reloj antes de exportar.');
   const salt=encode(bytes(16)),pack=await seal({type:game?'partido':'plantilla',item:normalized(item,game)},await derive(pass.value,salt),salt);
   const link=el(a,'a','Descargar archivo');link.download=(game?'Partido-'+item.date:'Plantilla-'+item.season)+'-'+item.fid+'.bmpinto';
   link.href=URL.createObjectURL(new Blob([JSON.stringify(pack)],{type:'application/json'}));link.click();setTimeout(()=>{URL.revokeObjectURL(link.href);link.remove()},120000);return
  }
  const f=file.files[0];if(!f||f.size>2000000)fail('Selecciona un archivo de BM Pinto de hasta 2 MB.');
  let pack;try{pack=JSON.parse(await f.text());check(pack.format==='BMPS1'&&decode(pack.salt).length===16)}catch{fail('Archivo no reconocido.')}
  const data=await unseal(pack,await derive(pass.value,pack.salt));
  if(data.type==='plantilla')return addTeam(data.item);
  check(data.type==='partido');const g=normalized(data.item,true);
  if(findGame(g))fail('Ya hay una ficha de ese partido en la tablet. Se conserva la existente.');
  if(!confirm('¿Importar '+g.date+' · '+g.home+' – '+g.away+'?'))return;
  store.games.unshift({...g,revision:0,dirty:true});await persist();home();if(!error)say('Partido importado. Revísalo antes de sincronizar.')
 },true);btn(a,'Volver',home)
}
function account(){
 const id=auth.current()?.user?.id;
 if(!id)fail('Inicia sesión con tu cuenta de entrenador.');
 if(store.owner&&store.owner!==id)fail('Este espacio pertenece a otra cuenta del club. Vuelve a entrar con la cuenta original.');
 return id
}
async function connect(){
 const id=account(),data=await rpc('coach_teams_182');
 if(account()!==id)fail('La sesión ha cambiado.');
 if(!store.owner){store.owner=id;await persist()}
 return data
}
async function assignedVariants(t){
 const info=await rpc('coach_matches_185',{p_team_key:t.key});
 const variants=info.groups.find(x=>x.key===t.key)?.teams;
 if(!Array.isArray(variants))fail('No se pudieron consultar los equipos.');
 return variants.length?variants:[{id:0,name:t.name}]
}
async function rosterFor(t){
 const players=[];
 for(;;){
  const page=await rpc('coach_roster_182',{p_team_key:t.key,p_offset:players.length,p_limit:50});
  players.push(...page.players.map(p=>({key:p.key,name:p.name,dorsal:p.dorsal_status==='assigned'?p.dorsal:null})));
  if(players.length>=page.total)break;
  if(!page.players.length)fail('Plantilla incompleta.')
 }
 if(!players.length)fail('La plantilla todavía está vacía.');
 return players
}
async function teamData(t,team,players,year){
 const season=parseInt(year),fid=Number(team.id);
 const info={name:t.name+(team.variant?' · '+team.variant:''),key:t.key,players,fixtures:[],fid,season};
 if(fid){
  try{
   const res=await fetch('/api/partidos?equipo='+fid,{cache:'no-store',signal:AbortSignal.timeout(15000)});
   if(!res.ok)throw Error();
   const feed=await res.json();check(feed.season===year&&Number(feed.team)===fid);
   info.fixtures=feed.events.filter(f=>f.status!=='cancelled'&&f.date>=season+'-07-01'&&f.date<=(season+1)+'-06-30').map(f=>({id:String(f.id),date:f.date,home:f.home,away:f.away}));
   return normalized(info,false)
  }catch{
   info.fixtures=store?.teams.find(x=>same(x,info))?.fixtures||[];
   return {...normalized(info,false),stale:true}
  }
 }
 return normalized(info,false)
}
let refreshing=false,teamNotice='';
async function refreshAssigned(){
 if(refreshing||!store?.owner||!navigator.onLine||auth.current()?.user?.id!==store.owner)return;
 const owner=store.owner,local=store,active=()=>store===local&&auth.current()?.user?.id===owner;
 const notice=text=>{teamNotice=text;if($('teamNotice'))$('teamNotice').textContent=text};
 refreshing=true;notice('Actualizando plantillas y calendarios…');
 const updates=[],issues=[],original=local.teams.slice();
 try{
  const data=await rpc('coach_teams_182');
  const queue=data.teams.slice();
  async function worker(){
   while(queue.length&&active()){
    const t=queue.shift();
    try{
     const variants=await assignedVariants(t),players=await rosterFor(t);
     for(const team of variants){
      if(!active())return;
      const item=await teamData(t,team,players,data.season);
      updates.push(item);if(item.stale)issues.push(item.name+' (calendario)')
     }
    }catch{issues.push(t.name)}
   }
  }
  await Promise.all([worker(),worker(),worker()]);
  if(!active()||changing)return;
  for(const item of updates.sort((a,b)=>a.name.localeCompare(b.name,'es'))){
   const old=original.find(x=>same(x,item)),i=local.teams.findIndex(x=>same(x,item));
   if(old!==local.teams[i])continue;
   if(i<0)local.teams.push(item);else local.teams[i]=item
  }
  if(updates.length)await persist();
  if(!active())return;
  notice(error?'No se ha podido guardar la actualización.':(data.teams.length?'Equipos actualizados: '+updates.length+'.':'No tienes equipos asignados esta temporada.')+(issues.length?' Pendiente de actualizar: '+issues.join(', ')+'.':''));
  if($('teamPanel')&&!editing&&!changing)renderTeams($('teamPanel'))
 }catch{if(active())notice('No se pudieron actualizar los equipos. Se conservan las copias locales.')}
 finally{refreshing=false}
}
async function download(){
 const data=await connect();
 view.replaceChildren();const a=el(view,'article');el(a,'h2','Descargar · '+data.season);
 const choice=field(a,'Plantilla del club','select');
 for(const t of data.teams)el(choice,'option',t.name).value=t.key;
 const results=el(a,'div');
 choice.onchange=()=>results.replaceChildren();
 btn(a,'Consultar equipos',async()=>{
  const t=data.teams.find(x=>x.key===choice.value);if(!t)fail('Selecciona un equipo.');
  account();const teams=await assignedVariants(t);
  if(choice.value!==t.key)return;
  results.replaceChildren();
  for(const team of teams)btn(results,'Descargar '+team.name,async()=>{
   account();const item=await teamData(t,team,await rosterFor(t),data.season);
   account();await addTeam(item);
   if(item.stale)say('No se pudo actualizar el calendario. Reintenta con conexión.')
  },true)
 },true);btn(a,'Volver',home)
}
function friendly(t){
 const d=el(view,'dialog');d.className='bmStats';d.onclose=()=>d.remove();
 el(d,'h2','Nuevo amistoso');el(d,'p',t.name+' · '+t.season+'/'+(t.season+1));
 const rival=field(d,'Nombre del rival'),day=field(d,'Fecha del partido','date');
 rival.maxLength=100;day.min=t.season+'-07-01';day.max=(t.season+1)+'-06-30';
 const today=new Date().toLocaleDateString('sv-SE');if(today>=day.min&&today<=day.max)day.value=today;
 const note=el(d,'p');note.setAttribute('role','alert');
 btn(d,'Cancelar',()=>d.close());
 const start=btn(d,'Crear amistoso',async()=>{
  const away=rival.value.trim().replace(/\s+/g,' '),date=day.value;
  if(!away||!date||!day.checkValidity()){note.textContent='Escribe el rival y una fecha de esta temporada.';return}
  const id='amistoso:'+date+':'+normal(away);
  const old=findGame({...t,id});
  if(old&&!confirm('Ya existe este amistoso. ¿Abrir el partido guardado?'))return;
  d.close();
  await openGame(t,old||{id,date,home:'Amistoso - BM Pinto '+t.name.replaceAll(' · ',' '),away})
 },true);
 rival.onkeydown=e=>{if(e.key==='Enter')start.click()};
 d.showModal()
}
async function upload(g){
 const args={p_team:g.key,p_season:g.season,p_federation:g.fid,p_fixture:g.id};
 account();
 const result=await rpc('stats_210',args);if(result.blocked)fail('Ya hay otra estadística subida y cerrada. Se conserva tu copia local.');const remote=result.matches[0];
 if(remote&&JSON.stringify(canonical(remote.state))===JSON.stringify(canonical(g.state))){
  g.revision=remote.revision
 }else{
  if((remote?.revision||0)!==g.revision)fail('Ya hay otra estadística subida para este partido. No se ha sobrescrito ningún dato. Exporta una copia para revisarla.');
  account();
  const rev=await rpc('save_stats_210',{...args,p_day:g.date,p_title:g.home+' · '+g.away,p_state:g.state,p_revision:g.revision});
  if(!Number.isInteger(rev)||rev<1)fail('Ya hay otra estadística subida para este partido. Revisa el histórico.');
  g.revision=rev
 }
 g.dirty=false;g.queued=false;g.problem=''
}
function canonical(s){
 const sort=v=>Array.isArray(v)?v.map(sort):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,sort(v[k])])):v;
 return sort(s)
}
async function retry(){
 if(!store||changing||editing||busy||!navigator.onLine||!store.games.some(g=>g.queued))return;
 busy=true;
 try{
  for(const g of store.games.filter(x=>x.queued)){
   try{await connect();await upload(g)}
   catch(e){g.problem=e.message||'Revisa la conexión y la sesión.'}
   await persist()
  }
 }finally{busy=false;if(!editing&&$('games'))home()}
}
async function openGame(t,f){
 if(busy)return say('Espera a que termine la sincronización.');
 let g=findGame({...t,id:f.id});
 if(navigator.onLine&&!auth.current()?.user?.id&&!g&&!confirm('Sin sesión del club no se puede comprobar si ya existe el partido. ¿Abrir sin conexión?'))return;
 if(navigator.onLine&&auth.current()?.user?.id){
  busy=true;
  try{
   const user=account(),session=store;
   const result=await rpc('stats_210',{p_team:t.key,p_season:t.season,p_federation:t.fid,p_fixture:f.id});if(result.blocked)return say('Este partido ya está registrado y cerrado para tu cuenta.');const remote=result.matches[0];
   if(session!==store||user!==account())return;
   if(remote){
    const done=remote.state.finished||remote.state.live?.finished;
    if(g?.dirty&&g.revision!==remote.revision){
     say('Ya hay otra versión en el club. Se conserva tu copia local. Exporta la copia antes de quitarla para recuperar la del club.');
     return window.BMStats.review(remote,t.season)
    }
    if(done)return window.BMStats.review(remote,t.season);
    if(!g?.dirty){
     const players=[...t.players,...remote.players.filter(p=>!t.players.some(x=>x.key===p.key))];
     const loaded=normalized({...t,...f,players,state:remote.state},true);
     if(!g){g={};store.games.unshift(g)}
     Object.assign(g,loaded,{revision:remote.revision,dirty:false,queued:false,problem:''});await persist()
    }
   }
  }catch(e){if(!confirm('No se pudo comprobar el partido en el club. ¿Abrir una copia sin conexión?'))return}
  finally{busy=false}
 }

 if(!g){
  g=normalized({...t,...f,state:{roles:{},events:[],period:1,minutes:{}}},true);
  Object.assign(g,{revision:0,dirty:true});store.games.unshift(g);persist()
 }
 editing=true;
 const pref=g.key+'|'+g.fid;
 window.BMStats.tablet(g,{state:g.state,status,preferences:store.panels?.[pref],remember:p=>{(store.panels??={})[pref]=p;persist()},save:s=>{
  g.state=s;g.queued=false;g.problem='';g.dirty=true;persist()
 },close:()=>{editing=false;home();retry()}})
}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')retry()});
const clocks=new Map();
function updateClocks(){
 if(!store||editing||changing||!clocks.size)return;
 let changed=false;
 for(const [g,node] of clocks){
  if(!node.isConnected){clocks.delete(g);continue}
  const l=g.state.live;
  if(l?.run&&window.BMStats.elapsed(l)>=l.limit){
   l.ms=l.limit;l.run=0;changed=true
  }
  const [kind,label]=window.BMStats.clockStatus(g.state);
  if(node.textContent!==label){node.textContent=label;node.dataset.kind=kind}
 }
 if(changed)persist()
}
setInterval(updateClocks,500);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)updateClocks()});
function home(){
 clocks.clear();
 view.replaceChildren();
 const profile=el(view,'div');profile.className='profile';
 el(profile,'strong',profileName);btn(profile,'Mi perfil',settings);if(!profileDeviceKey)btn(profile,'Configurar PIN',settings);
 const safety=el(view,'div');safety.className='safety';
 btn(safety,'Recuperación y copias',showProtection);
 el(safety,'span',store.recovery?.wrap?'Código activo':'Sin código de recuperación');
 if(store.recovery?.cloud)el(safety,'span',backupNotice||'Comprobando copia…').id='cloudState';
 else el(safety,'span','Copia automática desactivada');
 const toolbar=el(view,'div');toolbar.className='line';
 btn(toolbar,'Descargar equipo',download,true);
 btn(toolbar,'Importar archivo',()=>transfer(null));
 btn(toolbar,'Bloquear y cambiar perfil',lock);
 if(!auth.current()?.user?.id||store.owner&&store.owner!==auth.current()?.user?.id){
  const login=el(view,'details');el(login,'summary','Iniciar sesión en el club para descargar o sincronizar');
  const email=field(login,'Correo','email'),pass=field(login,'Contraseña del club','password');email.autocomplete='off';pass.autocomplete='off';
  btn(login,'Entrar',async()=>{const secret=pass.value;pass.value='';
   try{await auth.signIn(email.value,secret);await connect()}
   catch(e){auth.restoreProfile?.(null);throw e}
   store.session=auth.current();await persist();home();retry();refreshAssigned()},true)
 }else{
  const p=el(view,'p','Sesión del club · '+(auth.current().user.email||'Conectada'));
  btn(p,'Cerrar sesión del club',async()=>{if(busy)return;await auth.signOut();delete store.session;await persist();home()})
 }
 const grid=el(view,'div');grid.className='split';
 const games=el(grid,'article');games.id='games';el(games,'h2','Mis partidos');
 if(!store.games.length)el(games,'p','Abre un encuentro desde tu plantilla o importa un partido de otra tablet.');
 const kind=store.games.length?field(games,'Tipo de partido','select'):null;
 if(kind){
  for(const [key,label] of [['','Todos'],['official','Oficiales'],['friendly','Amistosos']])el(kind,'option',label).value=key;
  kind.onchange=()=>{for(const card of games.querySelectorAll('[data-type]'))card.hidden=!!kind.value&&kind.value!==card.dataset.type}
 }
 for(const g of store.games){
  const card=el(games,'article');card.dataset.type=g.id.startsWith('amistoso:')?'friendly':'official';
  el(card,'div',g.date.split('-').reverse().join('/')+' · '+(g.queued?'PENDIENTE DE ENVÍO':g.dirty?'EN TABLET':'SINCRONIZADO')).className='tag';
  el(card,'p',g.name);el(card,'h3',g.home+' · '+g.away);
  const clock=el(card,'div');clock.className='gameClock';clocks.set(g,clock);
  const count=i=>g.state.events.filter(a=>a[1]===i).length;
  el(card,'p','Pinto '+count(0)+' – '+count(9)+' Rival · '+Object.keys(g.state.roles).length+' convocados');
  if(g.problem)el(card,'p',g.problem);
  btn(card,'Abrir',()=>openGame(g,g),true);
  btn(card,'Exportar partido',()=>transfer(g,true));
  if(g.dirty)btn(card,g.queued?'Reintentar envío':'Sincronizar',async()=>{
   if(g.state.live?.run)fail('Pausa el reloj antes de sincronizar.');
   if(!Object.keys(g.state.roles).length)fail('Selecciona la convocatoria antes de sincronizar.');
   if(busy)return;
   if(!store.owner&&!auth.current()?.user?.id)fail('Inicia sesión antes de vincular el envío a tu cuenta.');
   account();if(!store.owner){if(!navigator.onLine)fail('Conecta una vez la cuenta del club para activar la cola de envíos.');await connect()}
   g.queued=true;g.problem='';await persist();home();await retry()
  });
  if(!g.queued)btn(card,'Quitar de la tablet',async()=>{
   if(busy||editing||pending||error)fail('Espera a que termine el guardado y comprueba la copia local.');
   if(!confirm('¿Eliminar la copia local de '+g.home+' · '+g.away+' ('+g.date+')? '+(g.dirty?'Perderás los cambios sin enviar. ':'')+'No se puede deshacer. Se conservan la plantilla, el calendario y los datos de Supabase.'))return;
   const index=store.games.indexOf(g);if(index<0)return;
   store.games.splice(index,1);await persist();
   if(error){store.games.splice(index,0,g);return}
   home();say('Copia local eliminada. La plantilla y el calendario se conservan.')
  });
  if(g.queued)btn(card,'Cancelar envío',async()=>{if(busy)return;g.queued=false;g.problem='';await persist();home()})
 }
 updateClocks();
 const teams=el(grid,'article');teams.id='teamPanel';renderTeams(teams)
}
function renderTeams(teams){
 teams.replaceChildren();el(teams,'h2','Plantillas y calendario');
 if(store.owner&&auth.current()?.user?.id===store.owner){
  el(teams,'p',teamNotice).id='teamNotice';
  btn(teams,'Actualizar mis equipos',async()=>{if(!navigator.onLine)fail('Conecta el dispositivo para actualizar.');await refreshAssigned()})
 }
 if(!store.teams.length)el(teams,'p','Descarga una plantilla con internet o usa un archivo .bmpinto. Los partidos del calendario estarán disponibles aquí.');
 for(const t of store.teams){
  const card=el(teams,'article');el(card,'div',t.season+'/'+(t.season+1)+' · '+t.players.length+' JUGADORES').className='tag';
  el(card,'h3',t.name);
  btn(card,'Nuevo amistoso',()=>friendly(t));
  if(t.fixtures.length){
   const f=field(card,'Partido del calendario','select');
   const today=new Date().toLocaleDateString('sv-SE');
   for(const e of [...t.fixtures].sort((a,b)=>a.date.localeCompare(b.date)))el(f,'option',e.date.split('-').reverse().join('/')+' · '+e.home+' / '+e.away).value=e.id;
   const next=[...f.options].find(o=>t.fixtures.find(e=>e.id===o.value).date>=today);if(next)f.value=next.value;
   btn(card,'Abrir partido',()=>openGame(t,t.fixtures.find(e=>e.id===f.value)),true)
  }else el(card,'p',t.fid?'Sin encuentros disponibles. Actualiza el calendario con conexión.':'Sin calendario federativo. Puedes registrar amistosos.');
  if(auth.current()?.user?.id===store.owner&&store.owner)btn(card,'Histórico del club',()=>window.BMStats.teamHistory(t.key));
  btn(card,'Exportar plantilla',()=>transfer(t,false));
  btn(card,'Quitar equipo',async()=>{
   if(busy||editing||pending||error)fail('Espera a que termine el guardado y comprueba la copia local.');
   if(!confirm('¿Quitar '+t.name+' ('+t.season+'/'+(t.season+1)+') de esta tablet? Se retirarán su plantilla y su calendario. Se conservan los partidos guardados, los envíos pendientes y el histórico del club.'))return;
   const index=store.teams.indexOf(t);
   if(index<0)return;
   store.teams.splice(index,1);
   await persist();
   if(error){store.teams.splice(index,0,t);return}
   home();say('Equipo retirado de la tablet. Puedes volver a descargarlo o importar su plantilla.')
  });
  const roster=el(card,'details');el(roster,'summary','Ver plantilla');
  for(const p of t.players)el(roster,'p',(p.dorsal!=null?'#'+p.dorsal+' · ':'')+p.name)
 }
}
