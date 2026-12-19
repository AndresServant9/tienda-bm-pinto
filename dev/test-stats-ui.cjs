const fs=require('fs'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
(async()=>{
const w=new JSDOM('<section id="coachMatchesSection" hidden></section>',{runScripts:'outside-only',url:'https://example.test'}).window,d=w.document;
w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
w.HTMLDialogElement.prototype.close=function(){this.open=false;this.remove()};
let saved;
const players=[{key:'one',name:'Ana'},{key:'two',name:'Alex'}];
w.ClubAuth={current:()=>({user:{id:'test'}}),authorized:async(path,p)=>{
 if(path.includes('roster'))return {players,total:2};
 if(path.includes('save_stats')){saved={title:p.p_title,state:p.p_state,revision:1,players,date:p.p_day,fid:1,team:'A',mine:true};return 1}
 return {current:2026,seasons:[2026,2025],matches:saved&&p.p_season!==2025?[saved,...(p.p_fixture?[]:[{...saved,fixture:'amistoso:2026-12-10:test',title:'Amistoso - Pinto · Test',state:{...saved.state,events:[...saved.state.events,...saved.state.events]}}])]:[]}
}};
w.eval(fs.readFileSync('estadisticas.js','utf8'));
w.dispatchEvent(new w.CustomEvent('coach:select-team',{detail:{team:{key:'test'}}}));
d.querySelector('section').hidden=false;
w.BMStats.attach(d.body,{home:'Club',away:'Rival',date:'2026-12-10',id:'1'},{id:1});
const click=async t=>{const b=[...d.querySelectorAll('button')].find(x=>x.textContent.startsWith(t));assert(b&&!b.disabled,t);b.click();await new Promise(r=>setTimeout(r,5))};
await click('Estadísticas');await click('Convocar a todos');await click('En juego');await click('Gol ·');await click('Guardar partido');
assert(saved);await click('Cerrar');w.sessionStorage.clear();await click('Estadísticas');assert.match(d.querySelector('.score').textContent,/1 – 0/);
await click('Cerrar');await click('Histórico');const selects=d.querySelectorAll('select');
assert.equal(d.querySelector('.grid strong').textContent,'3');selects[3].value='friendly';selects[3].onchange();assert.equal(d.querySelector('.grid strong').textContent,'2');selects[3].value='official';selects[3].onchange();
selects[2].value='two';selects[2].onchange();assert.equal(d.querySelector('.grid strong').textContent,'0');
selects[2].value='one';selects[2].onchange();assert.equal(d.querySelector('.grid strong').textContent,'1');
await selects[0].onchange.call(Object.assign(selects[0],{value:'2025'}));assert.match(d.body.textContent,/Todavía/);
console.log('PASS UI 210');w.close()
})().catch(e=>{console.error(e);process.exitCode=1})
