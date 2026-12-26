'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const source = name => fs.readFileSync(path.resolve(__dirname, '..', name), 'utf8');
const wait = () => new Promise(resolve => setTimeout(resolve, 10));

async function test(role) {
  const dom = new JSDOM(source('panel.html'),{url:'https://example.test/panel', runScripts:'outside-only'});
  const w = dom.window, $ = id => w.document.getElementById(id);
  let exported;
  w.URL.createObjectURL = blob => { exported=blob;return 'blob:test'; };
  w.URL.revokeObjectURL = ()=>{};
  w.HTMLAnchorElement.prototype.click=()=>{};
  w.Blob=Blob;
  let onSession, held, fail, calls = 0;
  const manager = ['admin','management'].includes(role);
  const names = ['Inés Ejemplo', '<img src=x>', 'Otro ejemplo'];
  w.ClubCampaign = {load: async () => ({membership:{season:'2026/2027',membershipFee:35}})};
  w.ClubAuth = {
    subscribe: fn => onSession = fn,
    getSession: async () => role === 'guest' ? null : {user:{id:role},access_token:role},
    isAdmin:async () => role === 'admin', canManageClub:async () => manager,
    authorized:async (route,args) => {
      if (route.endsWith('admin_registration_page_189')) return {version:189,page:1,limit:20,total:0,rows:[],totals:{confirmed:0,in_review:0,pending:0},tasks:{review:0,overdue:0,unlinked:0},options:{teams:[],categories:[]},kits:{total:0,exportable:0,fitted:0},has_installments:false};
      if (route.endsWith('admin_member_page_189')) return {version:189,page:1,limit:20,total:0,rows:[],counts:{total:0,active:0,pending:0,approved:0,awaiting:0,rejected:0,card_issue:0}};
      assert.ok(route.endsWith('bm_pinto_member_directory_238'));
      calls++;
      if (held) await held;
      if (fail) throw {code:'42501'};
      const rows = names.map((name,i)=>({name,lifetime:i===0,shared:i!==0,ending:'01X'}))
        .filter(row => (!args.p_search || row.name.includes(args.p_search)) && (args.p_filter==='all'||row[args.p_filter]));
      if(args.p_export)return {rows:Array(23).fill(names).map((_,i)=>({name:'Persona '+i})),matches:23,season:'2026/2027',as_of:'2026-12-26'};
      return {as_of:'2026-12-26',season:args.p_season||'2026/2027',current:'2026/2027',seasons:['2026/2027','2025/2026'],rows,
        page:args.p_page,pages:2,total:23,matches:args.p_search?rows.length:23,archive:args.p_season==='2025/2026'};
    }
  };
  try {
    w.eval(source('panel.js'));
    await wait();
    assert.equal($('panel').hidden,!manager);
    $('tabMembers').click();
    assert.equal(calls,0);
    $('memberViewRoster').click();
    await wait();
    if (!manager) {assert.equal(calls,0);assert.equal($('directoryRows').childElementCount,0);return;}
    assert.equal(calls,1);
    assert.ok($('requestsDirectory').hidden);
    assert.equal($('directoryRows').childElementCount,3);
    assert.equal($('directoryRows').querySelector('img'),null);
    assert.equal($('directoryRows').querySelectorAll('.lifetime').length,1);
    await $('directoryExport').onclick();
    assert.match(await exported.text(),/Persona 22/);
    $('directoryFilter').value='vote';await $('directoryFilter').onchange();
    assert.match($('voteInfo').textContent,/26\/12\/2026/);
    $('directoryNext').click();await wait();
    assert.equal($('directoryPage').textContent,'2 de 2');
    $('directorySeason').value='2025/2026';await $('directorySeason').onchange();
    assert.equal($('directoryPage').textContent,'1 de 2');
    assert.equal($('directoryArchive').hidden,false);
    $('directoryFilter').value='shared';await $('directoryFilter').onchange();
    assert.equal($('directoryRows').childElementCount,2);
    $('directorySearch').value='1234';$('directorySearch').oninput();
    assert.equal($('directoryRows').childElementCount,0);
    $('directorySearch').value='Otro';$('directoryForm').requestSubmit();await wait();
    assert.equal($('directoryRows').childElementCount,1);
    $('memberViewRequests').click();
    assert.equal($('requestsDirectory').hidden,false);
    assert.equal($('directoryRows').childElementCount,0);
    fail=true;$('memberViewRoster').click();await wait();
    assert.match($('directoryStatus').textContent,/no tiene acceso/);
    fail=false;
    let release;held=new Promise(resolve=>release=resolve);
    $('directoryForm').requestSubmit();
    await onSession(null);
    release();await wait();
    assert.equal($('directoryRows').childElementCount,0);
    assert.equal($('directorySearch').value,'');
    assert.ok($('memberDirectory').hidden);
    assert.ok($('panel').hidden);
  } finally { w.close(); }
}

(async()=>{
  for (const role of ['guest','family','coach','store','management','admin']) await test(role);
  console.log('PASS 238: roles, filtros, consulta, paginación, acceso revocado y respuesta tras salir.');
})().catch(error=>{console.error(error);process.exitCode=1;});
