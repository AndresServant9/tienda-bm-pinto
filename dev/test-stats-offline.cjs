const fs=require('fs'),http=require('http'),assert=require('assert/strict'),{chromium}=require('playwright-core');
let saved,requests=0;
const server=http.createServer((req,res)=>{
 let path=req.url.split('?')[0];if(path==='/stats/')path+='index.html';
 if(path==='/api/partidos')return res.end(JSON.stringify({team:123,season:'2026/2027',events:[{home:'Pinto',away:'Visitante',id:'match-test',date:'2027-01-10'}]}));
 if(path==='/stub'){
  let data='';req.on('data',x=>data+=x);req.on('end',()=>{saved=JSON.parse(data);requests++;res.end('1')});return
 }
 if(!/^\/(stats\/[a-z0-9.-]+|estadisticas\.(css|js)|club-auth.js)$/.test(path)||!fs.existsSync('.'+path)){res.statusCode=404;return res.end()}
 res.setHeader('content-type',({html:'text/html',js:'application/javascript',css:'text/css',webmanifest:'application/manifest+json',png:'image/png'})[path.split('.').pop()]);
 if(path==='/club-auth.js')return res.end(`window.ClubAuth={current:()=>({user:{id:'localtest'}}),authorized:async(path,p)=>{
 if(path.endsWith('coach_teams_182'))return {season:'2026/2027',teams:[{key:'test',name:'Test'}]};
 if(path.endsWith('coach_matches_185'))return {groups:[{key:'test',teams:[{id:123,name:'Test A',variant:'A'}]}]};
 if(path.endsWith('coach_roster_182'))return {total:2,players:[{name:'Alex',key:'pl1'},{name:'Dani',key:'pl2'}]};
 if(path.endsWith('save_stats_210'))return (await fetch('/stub',{method:'POST',body:JSON.stringify(p)})).json();
 return {matches:[]}
 }}`);
 res.end(fs.readFileSync('.'+path))
});
server.listen(0,'127.0.0.1',async()=>{
 let browser;
 try{
 browser=await chromium.launch({channel:'chrome',headless:true});
 const url='http://127.0.0.1:'+server.address().port+'/stats/';
 async function device(){
 const c=await browser.newContext({viewport:{width:1024,height:768}}),page=await c.newPage();
 page.setDefaultTimeout(4500);page.on('pageerror',e=>console.error(e.message));
 const button=name=>page.getByRole('button',{name,exact:true}),click=name=>button(name).click(),password=async()=>{for(const n of await page.locator('input[type=password]').all())await n.fill('testing123')};
 await page.goto(url);await button('Crear perfil').waitFor();await page.getByLabel('Nombre del perfil').fill('Entrenador A');await password();await click('Crear perfil');
 await page.getByText('✓ Aplicación disponible sin conexión').waitFor();await button('Importar archivo').waitFor();
 return {page,c,button,click,password}
 }
 const a=await device(),{page,c,click,password}=a;
 await click('Descargar equipo');await click('Consultar equipos');await click('Descargar Test A');
 await a.button('Abrir partido').waitFor();await c.setOffline(true);
 async function exportFile(name){
 await click(name);await password();const event=page.waitForEvent('download');await click('Preparar copia cifrada');const file=await (await event).path();assert(!fs.readFileSync(file,'utf8').includes('Alex'));await click('Volver');return file}
 const squad=await exportFile('Exportar plantilla');
 await click('Abrir partido');await click('Convocar a todos');await page.locator('dialog select').first().selectOption({index:2});await click('En juego');await click('Gol · 0');await click('Parada · 0');
 await page.getByText('✓ Guardado en esta tablet').waitFor();
 await page.reload();await page.getByText('Desbloquear',{exact:true}).waitFor();await password();await click('Desbloquear');await click('Abrir');await page.getByText('Parada · 1',{exact:true}).waitFor();await click('Cerrar');
 const game=await exportFile('Exportar partido');
 await click('Sincronizar');await page.getByText(/PENDIENTE DE ENVÍO/).waitFor();assert.equal(requests,0);
 await c.setOffline(false);await page.getByText(/SINCRONIZADO/).waitFor();assert.equal(requests,1);assert.equal(saved.p_state.events.length,2);
 page.once('dialog',d=>d.accept());await click('Quitar de la tablet');await page.getByText(/Copia local eliminada/).waitFor();
 await page.reload();await page.getByText('Desbloquear',{exact:true}).waitFor();await password();await click('Desbloquear');
 await a.button('Abrir partido').waitFor();assert.equal(await a.button('Exportar partido').count(),0);assert.equal(requests,1);
 const b=await device();await b.c.setOffline(true);b.page.on('dialog',d=>d.accept());
 for(const file of [squad,game,game]){
 await b.click('Importar archivo');await b.page.locator('input[type=file]').setInputFiles(file);await b.password();await b.click('Importar');
 await b.page.getByText(/Plantilla disponible sin conexión|Partido importado|Ya hay una ficha/).waitFor()
 }
 await b.click('Volver');await b.click('Abrir');await b.page.getByText('Parada · 1',{exact:true}).waitFor();
 await a.c.setOffline(true);
 page.once('dialog',d=>d.dismiss());await click('Quitar equipo');await a.button('Abrir partido').waitFor();
 await b.click('Cerrar');await b.click('Quitar equipo');await b.page.getByText(/Equipo retirado/).waitFor();
 await b.page.reload();await b.page.getByText('Desbloquear',{exact:true}).waitFor();await b.password();await b.click('Desbloquear');
 await b.button('Abrir').waitFor();assert.equal(await b.button('Abrir partido').count(),0);
 await b.click('Abrir');await b.page.getByText('Parada · 1',{exact:true}).waitFor();assert.equal(requests,1);
 console.log('PASS cancel and remove local team offline, game preserved after reload');
 console.log('PASS offline reload, encrypted export/import to new device, duplicate, queue + reconnect');
 }catch(e){console.error(e.message);for(const c of browser?.contexts()||[])for(const p of c.pages())console.error((await p.locator('body').innerText()).slice(0,480));process.exitCode=1}
 finally{await browser?.close();server.close()}
})
