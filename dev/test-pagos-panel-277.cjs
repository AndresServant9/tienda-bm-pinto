'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
const dom=new JSDOM('<div id="pagos271" data-mode="admin"></div>',{runScripts:'outside-only',url:'http://127.0.0.1/panel#pagos'});
const w=dom.window,d=w.document,tick=()=>new Promise(r=>setImmediate(r));
const lines=[{key:'a:1',label:'Torneo',cents:3000},{key:'a:2',label:'Lotería',cents:5000}];
const p={id:36,status:'review',method:'bank',lines,original:lines,submitted:'2027-01-01'};
const saved=[];
w.ClubAuth={subscribe(){},getSession:async()=>({user:{id:'demo'}}),authorized:async(url,{op,data})=>{
 if(op==='admin')return {debts:[],payments:[p],cash:[]};
 saved.push({op,data});
}};
const button=label=>[...d.querySelectorAll('button')].find(x=>x.textContent===label);
(async()=>{
 w.eval(fs.readFileSync('pagos-271.js','utf8'));await tick();
 const pane=d.querySelector('[data-payments]'),approve=button('Confirmar ingreso');
 assert(pane.open&&approve.closest('details')===pane);
 assert.equal(pane.querySelectorAll('details[open]').length,0);
 assert.equal(button('Registrar efectivo').getAttribute('aria-haspopup'),'dialog');
 w.confirm=()=>false;
 await approve.onclick();assert.equal(saved.length,0);
 w.confirm=message=>message.includes('80,00')&&message.includes('P-00036');
 await approve.onclick();await tick();
 assert.deepEqual(JSON.parse(JSON.stringify(saved)),[{op:'approve',data:{id:36,lines:lines.map(({key,cents})=>({key,cents})),received:8000,reason:''}}]);
 console.log('PASS 277 confirmación directa, cancelación, reparto original y efectivo independiente');
})().catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>dom.window.close());
