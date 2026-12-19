const fs=require('fs'),http=require('http'),assert=require('assert/strict'),{chromium}=require('playwright-core');
const server=http.createServer((req,res)=>{
 let path=req.url.split('?')[0];if(path==='/stats/')path+='/index.html';
 path=path.replace('//','/');
 if(path==='/init')return res.end('<html></html>');
 if(path==='/api/partidos')return res.end(JSON.stringify({team:123,season:'2026/2027',events:[{home:'A',away:'Rival',id:'test',date:'2027-01-10'}]}));
 if(!/^\/(stats\/[a-z0-9.-]+|estadisticas\.(css|js)|club-auth.js)$/.test(path)||!fs.existsSync('.'+path)){res.statusCode=404;return res.end()}
 res.setHeader('content-type',({html:'text/html',js:'application/javascript',css:'text/css',webmanifest:'application/manifest+json',png:'image/png'})[path.split('.').pop()]);
 res.end(fs.readFileSync('.'+path))
});
server.listen(0,'127.0.0.1',async()=>{
 let browser;
 try{
 browser=await chromium.launch({channel:'chrome',headless:true});
 const c=await browser.newContext(),p=await c.newPage(),host='http://127.0.0.1:'+server.address().port;
 p.setDefaultTimeout(5000);p.on('pageerror',e=>console.error(e.message));
 await p.goto(host+'/init');
 await p.evaluate(async()=>{
  localStorage.setItem('bm-pinto-club-session-v1','store-only');
  const enc=new TextEncoder(),b64=b=>btoa(String.fromCharCode(...new Uint8Array(b)));
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  const raw=await crypto.subtle.importKey('raw',enc.encode('previous-key'),'PBKDF2',false,['deriveKey']);
  const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},raw,{name:'AES-GCM',length:256},false,['encrypt']);
  const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(JSON.stringify({teams:[{key:'test',fid:123,season:2026,name:'Original A',players:[{name:'Alex',key:'pl1'}],fixtures:[{home:'A',away:'Rival',id:'test',date:'2027-01-10'}]}],games:[],owner:'a'})));
  await new Promise(ok=>{const r=indexedDB.open('pinto-stats',1);r.onupgradeneeded=()=>r.result.createObjectStore('vault');r.onsuccess=()=>{const t=r.result.transaction('vault','readwrite');t.objectStore('vault').put({format:'BMPS1',salt:b64(salt),iv:b64(iv),data:b64(data)},1);t.oncomplete=ok}})
 });
 await p.route('https://*.supabase.co/**',async route=>{
  const req=route.request(),url=req.url(),id=req.headers().authorization?.split(' ')[1];
  let json={};if(url.includes('grant_type=password'))json={access_token:req.postDataJSON().email[0],refresh_token:'refresh',expires_in:3600};
  if(url.endsWith('/user'))json={id,email:id+'@example.test',email_confirmed_at:'ok'};
  if(url.endsWith('bm_pinto_stats_210'))json={matches:[]};
  if(url.endsWith('coach_teams_182'))json={season:'2026/2027',teams:[{key:'test',name:'Test'}]};
  await route.fulfill({json,headers:{'access-control-allow-origin':'*'}})
 });
 const button=name=>p.getByRole('button',{name,exact:true}),click=n=>button(n).click(),fill=(n,v)=>p.getByLabel(n,{exact:true}).fill(v),see=t=>p.getByText(t,{exact:!t.startsWith('Sesión del club')}).first().waitFor();
 const unlock=async pass=>{await fill('Clave local',pass);await click('Desbloquear')};
 const login=async id=>{await p.getByText('Iniciar sesión en el club para descargar o sincronizar').click();await fill('Correo',id+'@example.test');await fill('Contraseña del club','fake');await click('Entrar');await see('Sesión del club · '+id+'@example.test')};
 const lock=async()=>{await click('Bloquear y cambiar perfil');await button('Desbloquear').waitFor()};
 await p.goto(host+'/stats/');await unlock('previous-key');await see('Original A');await login('a');
 await click('Abrir partido');await click('Convocar a todos');await click('En juego');await click('Gol · 0');await see('✓ Guardado en esta tablet');await click('Cerrar');
 await click('Mi perfil');await fill('Nombre del perfil','Primero');await fill('Clave local actual','previous-key');await fill('Nueva clave · opcional','741852');await fill('Repite la nueva clave','741852');await click('Guardar cambios');await see('Perfil actualizado.');await lock();
 await fill('PIN del dispositivo','123456');await click('Desbloquear');await see('PIN incorrecto.');await click('Crear perfil solo local');
 await fill('Nombre del perfil','Segundo');await fill('Clave local','second-key');await fill('Repite la clave','second-key');await click('Crear perfil');await see('Segundo');
 assert.equal(await button('Abrir partido').count(),0);assert.equal(await button('Abrir').count(),0);await login('b');await lock();
 await c.setOffline(true);
 await p.getByLabel('Perfil de entrenador').selectOption({label:'Segundo'});await unlock('second-key');await see('Sesión del club · b@example.test');
 await click('Mi perfil');await p.getByText('Eliminar mi perfil',{exact:true}).click();await fill('Clave local actual','wrong-key');await click('Eliminar perfil de esta tablet');await see('Clave incorrecta o datos dañados.');
 await fill('Clave local actual','second-key');p.once('dialog',d=>d.accept());await click('Eliminar perfil de esta tablet');await button('Desbloquear').waitFor();assert.equal(await p.locator('option').count(),1);
 await fill('PIN del dispositivo','741852');await click('Desbloquear');await see('Sesión del club · a@example.test');await see('Original A');await click('Abrir');await see('Gol · 1');
 assert.equal(await p.evaluate(()=>localStorage.getItem('bm-pinto-club-session-v1')),'store-only');
 console.log('PASS legacy, isolated sessions, offline key rotation, deletion and retained match');
 }catch(e){console.error(e.message);for(const c of browser?.contexts()||[])for(const p of c.pages())console.error((await p.locator('body').innerText()).slice(0,480));process.exitCode=1}
 finally{await browser?.close();server.close()}
})
