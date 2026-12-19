const fs=require('fs'),http=require('http'),assert=require('assert/strict'),{chromium}=require('playwright-core');
let rosterSize=12,saved,requests=0;
const server=http.createServer((req,res)=>{
 let path=req.url.split('?')[0];if(path==='/stats/')path+='index.html';
 if(path==='/api/partidos')return res.end(JSON.stringify({team:123,season:'2026/2027',events:[{home:'Pinto',away:'Visitante',id:'match-test',date:'2027-01-10'}]}));
 if(path==='/history')return res.end(JSON.stringify({current:2026,seasons:[2026],matches:saved?[{state:saved.p_state,players:Array.from({length:12},(_,i)=>({key:'p'+i,name:'Test '+i})),team:'A',fid:123,title:'Test',date:'2027-01-10',mine:true}]:[]}));
 if(path==='/stub'){
  let data='';req.on('data',x=>data+=x);req.on('end',()=>{saved=JSON.parse(data);requests++;res.end('1')});return
 }
 if(!/^\/(stats\/[a-z0-9.-]+|estadisticas\.(css|js)|club-auth.js)$/.test(path)||!fs.existsSync('.'+path)){res.statusCode=404;return res.end()}
 res.setHeader('content-type',({html:'text/html',js:'application/javascript',css:'text/css',webmanifest:'application/manifest+json',png:'image/png'})[path.split('.').pop()]);
 if(path==='/club-auth.js')return res.end(`window.ClubAuth={current:()=>({user:{id:'localtest'}}),authorized:async(path,p)=>{
 if(path.endsWith('coach_teams_182'))return {season:'2026/2027',teams:[{key:'test',name:'Test'}]};
 if(path.endsWith('coach_matches_185'))return {groups:[{key:'test',teams:[{id:123,name:'Test A',variant:'A'}]}]};
 if(path.endsWith('coach_roster_182'))return {total:${rosterSize},players:Array.from({length:${rosterSize}},(_,i)=>({key:'p'+i,name:'Test '+i}))};
 if(path.endsWith('save_stats_210'))return (await fetch('/stub',{method:'POST',body:JSON.stringify(p)})).json();
 return (await fetch('/history')).json()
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
 await page.goto(url);await click('Crear perfil solo local');await page.getByLabel('Nombre del perfil').fill('Entrenador A');await password();await click('Crear perfil');
 await page.getByText('✓ Aplicación disponible sin conexión').waitFor();await button('Importar archivo').waitFor();
 return {page,c,button,click,password}
 }
 const a=await device(),{page,c,click,password}=a;
 await click('Descargar equipo');await click('Consultar equipos');await click('Descargar Test A');
 await a.button('Abrir partido').waitFor();await c.setOffline(true);
 await page.evaluate(()=>{let now=Date.now();Date.now=()=>now;window.advance=ms=>now+=ms});
 const advance=ms=>page.evaluate(ms=>window.advance(ms),ms);
 await click('Abrir partido');await click('Convocar a todos');await page.locator('.roleToggle').first().click();
 await click('En vivo');
 await page.locator('.configure summary').click();
 for(const opt of ['Registrar dorsales rivales','Gol de 1ª oleada','Gol de 2ª oleada','Gol rival de 2ª oleada','Gol de 7 m rival'])await page.getByLabel(opt,{exact:true}).check();
 await page.getByLabel('Dorsal rival').fill('12');await click('Añadir dorsal');
 await click('Elegir siete inicial');
 for(let i=0;i<7;i++)await page.locator('.subs .playerPick').nth(i).click();
 assert(await page.locator('.subs .playerPick').nth(7).isDisabled());
 await page.locator('.subs .playerPick').nth(6).click();assert(await a.button('Confirmar cambios').isDisabled());
 await page.locator('.subs .playerPick').nth(6).click();
 await click('Confirmar cambios');await click('Ir al partido');await click('Empezar partido');
 const pair=async val=>{await click('Cambios · A/D');await page.locator('.slotLine').nth(1).locator('select').nth(1).selectOption({index:val});await click('Confirmar cambios')};
 await pair(8);await click('Cerrar');await click('Volver al partido');await click('Cerrar');await click('Continuar en segundo plano');
 await page.getByText('En juego · 1ª · 00:00',{exact:true}).waitFor();await advance(5000);
 await page.getByText('En juego · 1ª · 00:05',{exact:true}).waitFor();await click('Abrir');await click('Cerrar');await click('Pausar y salir');
 await page.getByText('Pausado · 1ª · 00:05',{exact:true}).waitFor();await advance(10000);await click('Abrir');await click('Reanudar');await advance(595000);await click('TM Pinto 0/3');await advance(60000);await click('Fin TM');await pair(0);await advance(300000);await pair(8);
 await page.setViewportSize({width:390,height:844});await page.locator('.players button').filter({hasText:'ATQ'}).click();await click('Gol · 0');assert(!(await a.button('Gol · 1').isVisible()));
 const player=()=>page.locator('.players button').filter({hasText:'ATQ'}).click();
 await player();await click('Gol de 1ª oleada · 0');
 await player();await click('Gol de 2ª oleada · 0');
 await player();await click('Gol rival · 0');await click('Cancelar');await click('Gol rival · 0');await click('Sin identificar');await click('Deshacer');
 await player();await click('Gol rival de 2ª oleada · 0');await advance(4000);await click('#12');
 await player();await click('Gol de 7 m rival · 0');await page.getByLabel('Dorsal rival').fill('100');await click('Anotar gol');await page.getByRole('alert').waitFor();
 await page.getByLabel('Dorsal rival').fill('7');await click('Anotar gol');
 await advance(416000);await click('Pausa');await advance(20000);await click('Resumen');
 await page.getByText('Completo 05:00 · Ataque 17:00 · Defensa 00:00 · Total activo 22:00',{exact:false}).waitFor();
 await page.getByText('Completo 00:00 · Ataque 00:00 · Defensa 17:00 · Total activo 17:00',{exact:false}).waitFor();
 await click('En juego');await page.setViewportSize({width:844,height:390});
 assert(await a.button('Gol · 3').isVisible());await click('Reanudar');await click('Exclusión · 0');await click('Deshacer');await click('Pausa');page.once('dialog',d=>d.accept());await click('Segunda parte');await click('Cerrar');await page.getByText(/Descanso · 2ª/).waitFor();await click('Abrir');await click('Reanudar');await advance(12000);await click('Pausa');await click('Cerrar');
 await page.getByText(/EN TABLET/).waitFor();await page.reload();await a.button('Desbloquear').waitFor();await password();await click('Desbloquear');await click('Abrir');await click('Resumen');
 await page.getByText('Completo 05:00 · Ataque 17:12 · Defensa 00:00 · Total activo 22:12',{exact:false}).waitFor();
 await click('Cerrar');await click('Sincronizar');await page.getByText(/PENDIENTE DE ENVÍO/).waitFor();await c.setOffline(false);await page.getByText(/SINCRONIZADO/).waitFor();
 assert.equal(saved.p_state.live.offset,1320000);assert.equal(saved.p_state.live.ms,12000);assert.deepEqual(saved.p_state.events.map(e=>e[1]),[0,0,0,9,9]);
 assert.deepEqual(saved.p_state.rivals,{active:true,numbers:[7,12]});
 assert.deepEqual(saved.p_state.log.slice(1).map(e=>e[1]),[24,25,27,23]);assert.equal(saved.p_state.log[3][3],900000);assert.equal(saved.p_state.log[3][6],12);
 await click('Histórico del club');await page.getByRole('combobox',{name:'Jugador',exact:true}).selectOption({label:'Test 1'});
 await page.getByText('Completo 05:00 · Ataque 17:12 · Defensa 00:00 · Total activo 22:12',{exact:false}).first().waitFor();
 await click('Cerrar');await click('Exportar partido');await password();const evt=page.waitForEvent('download');await click('Preparar copia cifrada');const file=await (await evt).path();
 const b=await device();await b.c.setOffline(true);b.page.on('dialog',d=>d.accept());await b.click('Importar archivo');await b.page.locator('input[type=file]').setInputFiles(file);await b.password();await b.click('Importar');await b.click('Abrir');await b.click('Resumen');await b.page.getByText('Completo 05:00 · Ataque 17:12 · Defensa 00:00 · Total activo 22:12',{exact:false}).waitFor();
 await b.page.getByText('#12 · 1 / 0 · Total 1').waitFor();await b.page.getByText('#7 · 1 / 0 · Total 1').waitFor();
 rosterSize=18;
 const t=await device();await t.page.setViewportSize({width:360,height:740});
 await t.click('Descargar equipo');await t.click('Consultar equipos');await t.click('Descargar Test A');await t.click('Abrir partido');
 await t.button('Reanudar').waitFor();
 await t.click('Cambiar portero');await t.page.locator('.subs .playerPick').last().click();
 await t.page.getByRole('button',{name:'POR · Test 6'}).waitFor();
 await t.click('Cerrar');saved=null;await t.c.setOffline(true);
 const fresh=await device();await fresh.click('Descargar equipo');await fresh.click('Consultar equipos');await fresh.click('Descargar Test A');await fresh.click('Abrir partido');
 assert(await fresh.button('Convocar a todos').isDisabled());
 const names=fresh.page.locator('.callRow .playerPick');
 for(let i=0;i<16;i++)await names.nth(i).click();
 assert(await names.nth(16).isDisabled());await names.first().click();await names.nth(17).click();
 assert.equal(await fresh.page.locator('.roleToggle').count(),16);
 await fresh.click('Desconvocar a todos');assert.equal(await t.page.locator('.roleToggle').count(),0);
 console.log('PASS 10+5+7, pair, timeout, mobile, undo exclusion, second half, offline persistence and sync');
 }catch(e){console.error(e.message);for(const c of browser?.contexts()||[])for(const p of c.pages())console.error((await p.locator('body').innerText()).slice(-540));process.exitCode=1}
 finally{await browser?.close();server.close()}
})
