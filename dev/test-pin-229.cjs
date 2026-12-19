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
 await p.route('https://*.supabase.co/**',async route=>{
  const req=route.request(),url=req.url(),id=req.headers().authorization?.split(' ')[1];
  let json={};if(url.includes('grant_type=password'))json={access_token:req.postDataJSON().email[0],refresh_token:'refresh',expires_in:3600};
  if(url.endsWith('/user'))json={id,email:id+'@example.test',email_confirmed_at:'ok'};
  if(url.endsWith('coach_teams_182'))json={season:'2026/2027',teams:[{key:'test',name:'Test'}]};
  if(url.endsWith('coach_matches_185'))json={groups:[{key:'test',teams:[{id:123,variant:'A',name:'Test A'}]}]};
  if(url.endsWith('coach_roster_182'))json={total:1,players:[{key:'p1',name:'Jugador'}]};
  await route.fulfill({json,headers:{'access-control-allow-origin':'*'}})
 });
 const button=name=>p.getByRole('button',{name,exact:true}),click=n=>button(n).click(),fill=(n,v)=>p.getByLabel(n,{exact:true}).fill(v),see=t=>p.getByText(t,{exact:!t.startsWith('Sesión del club')}).first().waitFor();
 const unlock=async pass=>{await fill('Clave local',pass);await click('Desbloquear')};
 const login=async id=>{await p.getByText('Iniciar sesión en el club para descargar o sincronizar').click();await fill('Correo',id+'@example.test');await fill('Contraseña del club','fake');await click('Entrar');await see('Sesión del club · '+id+'@example.test')};
 const lock=async()=>{await click('Bloquear y cambiar perfil');await button('Desbloquear').waitFor()};

 async function add(id,pin){
  await fill('Correo del club',id+'@example.test');await fill('Contraseña del club','fake');await click('Iniciar sesión');
  await fill('PIN del dispositivo',pin);await fill('Repite el PIN',pin);await click('Guardar PIN y entrar');
  await see('Sesión del club · '+id+'@example.test')
 }
 await p.goto(host+'/stats/');await see('✓ Aplicación disponible sin conexión');await add('a','165428');await button('Abrir partido').waitFor();
 await c.setOffline(true);await click('Nuevo amistoso');await fill('Nombre del rival','Rival local');await fill('Fecha del partido','2027-01-03');await click('Crear amistoso');await click('Convocar a todos');await click('Ir al partido');await click('Gol · 0');await click('Cerrar');await button('Abrir').waitFor();await c.setOffline(false);await lock();
 await click('Añadir entrenador');await add('b','729481');await lock();await c.setOffline(true);
 await p.getByLabel('Perfil de entrenador').selectOption({label:'a'});await fill('PIN del dispositivo','729481');await click('Desbloquear');await see('PIN incorrecto.');
 await fill('PIN del dispositivo','165428');await click('Desbloquear');await see('Sesión del club · a@example.test');
 await click('Recuperación y copias');await fill('Confirma tu PIN','165428');await click('Generar código sin conexión');await button('Volver').waitFor();
 await p.reload();await p.getByLabel('Perfil de entrenador').selectOption({label:'a'});await fill('PIN del dispositivo','165428');await click('Desbloquear');await see('Sesión del club · a@example.test');
 console.log('PASS PIN, shared tablet, offline and recovery');
 }catch(e){console.error(e.message);for(const c of browser?.contexts()||[])for(const p of c.pages())console.error((await p.locator('body').innerText()).slice(0,480));process.exitCode=1}
 finally{await browser?.close();server.close()}
})
