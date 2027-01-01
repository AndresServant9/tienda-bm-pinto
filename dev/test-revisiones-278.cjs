'use strict';
const fs = require('node:fs'), assert = require('node:assert/strict'), { JSDOM } = require('jsdom');
const files = file => fs.readFileSync(require('node:path').join(__dirname, '..', file), 'utf8');
const dom = new JSDOM(files('panel.html'), {url:'http://127.0.0.1/panel',runScripts:'outside-only'});
const w = dom.window, d = w.document, tick = () => new Promise(resolve => setImmediate(resolve));
const el = id => d.getElementById(id);
const count = kind => el('task-'+kind).querySelector('strong').textContent;
const button = text => [...el('identityCases').querySelectorAll('button')].find(b => b.textContent===text);
w.HTMLElement.prototype.scrollIntoView = () => {};
const contact = {kind:'contact',key:'contact:test',name:'Responsable',email:'madre@example.test',relationship:'mother',
  players:[{id:'p1',name:'Ana'},{id:'p2',name:'Pablo'}]};
const duplicate = {kind:'duplicate',key:'players:1:2',name:'Alex',other_name:'Álex',player_id:'1',other_id:'2',birth:'2012-01-02'};
let rows = [contact,duplicate], pending, writes = 0;
w.ClubAuth = {authorized:async (url,args) => {
  if (url.endsWith('bm_pinto_club_reviews_278')) return pending || structuredClone(rows);
  writes++;
  if (url.endsWith('bm_pinto_decide_contact_278')) {
    assert.equal(args.p_case.key,contact.key);
    if (args.p_confirm) rows = [duplicate];
    else {contact.decision='resolved';contact.review_note=args.p_note;}
  } else {
    assert.ok(url.endsWith('bm_pinto_review_identity_case'));
    rows.find(r=>r.key===args.p_key).decision=args.p_decision;
  }
}};
w.eval(files('revisar-datos.js'));
function draw() {
  el('clubTasks').replaceChildren();
  w.ClubReviews.addTasks((n,label,click) => {
    const b=d.createElement('button');
    b.append(d.createElement('strong'),label);b.onclick=click;el('clubTasks').append(b);
    return b;
  });
}
(async () => {
  assert.doesNotMatch(files('club-shell.js'), /href="\/revisar-datos/);
  assert.match(files('revisar-datos.html'), /url=\/panel#revisiones/);
  draw();w.ClubReviews.start();await tick();
  assert.ok(el('identityContent').hidden);
  assert.equal(count('contact'),'1');assert.equal(count('duplicate'),'1');
  el('task-contact').click();await tick();
  assert.equal(el('identityCases').querySelectorAll('a').length,2);
  assert.match(el('identityCases').textContent,/Madre de/);
  w.confirm=()=>false;
  button('Confirmar relación').click();assert.equal(writes,0);
  w.confirm=()=>true;
  button('Rechazar').click();await tick();draw();
  assert.equal(count('contact'),'0');assert.ok(!el('identityHistory').hidden);
  el('identityHistory').click();button('Volver a revisar').click();await tick();
  assert.equal(count('contact'),'1');
  button('Confirmar relación').click();await tick();
  assert.equal(count('contact'),'0');assert.ok(el('identityHistory').hidden);
  el('task-duplicate').click();await tick();
  assert.equal(el('identityCases').querySelectorAll('a').length,2);
  assert.match(el('identityCases').textContent,/02\/01\/2012/);
  button('Son personas distintas').click();await tick();
  assert.equal(count('duplicate'),'0');assert.equal(writes,4);
  el('identityHistory').click();button('Volver a revisar').click();await tick();
  button('Revisado y resuelto').click();await tick();assert.equal(count('duplicate'),'0');
  let done;
  pending = new Promise(resolve=>{done=resolve;});
  el('identityRefresh').click();
  w.ClubReviews.clear();done([contact]);await tick();
  assert.ok(el('identityContent').hidden);
  assert.equal(el('identityCases').textContent,'');assert.equal(count('contact'),'Consultar');
  console.log('PASS 278 tarjetas, cancelación, rechazo, reapertura, confirmación, duplicados y cierre de sesión.');
})().catch(err=>{console.error(err);process.exitCode=1;}).finally(()=>w.close());
