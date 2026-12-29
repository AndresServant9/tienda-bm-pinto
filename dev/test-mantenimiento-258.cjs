const assert=require('node:assert/strict'),fs=require('node:fs'),{JSDOM}=require('jsdom');
(async()=>{
 const dom=new JSDOM(fs.readFileSync('panel.html','utf8'),{runScripts:'outside-only'}),w=dom.window,d=w.document;
 const date='2026-12-29T10:00:00Z';
 const local={checked_at:date,snapshot_at:date,restored_at:date,backup_ok:true,diagram_ok:true,load_at:date,load_ok:true,p95_ms:800,migration_version:'257'};
 const m={local,latest:'257',teams:0,security:0,duplicates:0,undated:0,dorsals:0,archive:0,constraints:0};
 d.getElementById('tabHealth').hidden=false;d.getElementById('healthPane').hidden=false;
 w.ClubAuth={authorized:async()=>({checked:date,maintenance:m,files:[],jobs:[{active:true,status:'succeeded',last:date}],queue:{total:0},database:1})};
 w.eval(fs.readFileSync('salud-sistema.js','utf8'));
 const read=async()=>{await w.ClubHealth.refresh();return d.getElementById('healthReport').textContent};
 assert.match(await read(),/Sin incidencias/);
 m.local=null;assert.match(await read(),/primer control/);
 m.local={...local,checked_at:'2026-12-26',load_ok:false,backup_ok:false};m.security=1;m.teams=5;
 const report=await read();
 for(const re of [/36 horas/,/última copia/,/Revisa Docker/,/Protección de tablas · 1/,/sin entrenador · 5/])assert.match(report,re);
 m.local={...local,p95_ms:2500};m.latest='258';assert.match(await read(),/posteriores a la copia/);assert.match(await read(),/2 segundos/);
 w.ClubAuth.authorized=async()=>{throw {code:'42501'}};assert.equal(await read(),'');dom.window.close();
 console.log('OK estados, caducidad, carga, permisos, alertas y limpieza');
})().catch(e=>{console.error(e.message.slice(0,200));process.exitCode=1});
