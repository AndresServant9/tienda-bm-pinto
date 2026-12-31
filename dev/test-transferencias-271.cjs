const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const {window:w} = new JSDOM(fs.readFileSync('mis-inscripciones.html','utf8'), {
  runScripts:'outside-only', url:'https://demo.example.test/'
});
w.ClubAuth={subscribe(){},getSession:async()=>null};
try {
  for(const file of ['transferencias.js','mis-inscripciones.js']) w.eval(fs.readFileSync(file,'utf8'));
  const {concept}=w.ClubTransfers;
  const person='Ángela Sáenz';
  assert.equal(concept({kind:'SOCIO',name:person,season:'2026/2027'}),'SOCIO ANGELA SAENZ');
  for(const [title,expected] of [
    ['Venta de lotería','LOTERIA'],['Calendario del club','CALENDARIO'],
    ['Torneo Semana Santa','TORNEO SEMANA SANTA'],['Campus Navidad','CAMPUS NAVIDAD'],
    ['Torneo de balonmano playa · Pinto','TORNEO DE BALONMANO PLAYA PINTO'],
    ['Viaje León','VIAJE LEON']
  ]) assert.equal(concept({parties:[{title,transfer_name:person}]}),expected+' ANGELA SAENZ');
  assert.equal(concept({parties:[{title:'Lotería',transfer_name:'adulto+test@example.test',label:'María'}]}),'LOTERIA MARIA');
  assert.equal(concept({parties:[{title:'Lotería',label:'demo@example.test'}]}),'LOTERIA FAMILIA');
  assert.equal(concept({parties:[]}), '');
  assert.equal(concept({parties:[{title:'Lotería',transfer_name:'Ana, Leo'},{title:'Calendario del club',transfer_name:'Ana'}]}),'LOTERIA + CALENDARIO ANA + LEO');
  assert.ok(concept({parties:[{title:'Actividad '.repeat(16),transfer_name:'Nombre '.repeat(30)}]}).length<=140);
  function card(mode,installments) {
    const row={id:'demo',categories:['Alevín'],payments:{mode,player_names:[person,'Leo'],total:200,confirmed:0,in_review:0,pending:200,installments}};
    return w.enrollment(row,[]);
  }
  const due={amount:100,status:'pending',due_on:'2027-01-20',schedule:'standard',installment:1};
  const skip={amount:0,status:'not_applicable'};
  const split=card('split',[due,skip,{...due,installment:3}]);
  const descriptions=split.querySelectorAll('.transfer-details');
  assert.equal(split.querySelector('a[href*="pago="]').search,'?pago=q%3Ademo%3Astandard%3A3');
  assert.equal(descriptions.length,1);
  descriptions.forEach((box,i)=>assert.equal(box.querySelector('dd:last-child').textContent,'CUOTA '+(i+1)+' ANGELA SAENZ + LEO'));
  assert.equal(card('single',[due]).querySelector('dd:last-child').textContent,'CUOTA UNICA ANGELA SAENZ + LEO');
  console.log('PASS 271 cuotas, socios, actividades, pagos conjuntos y nombres sin correo');
} finally { w.close(); }
