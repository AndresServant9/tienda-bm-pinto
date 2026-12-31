const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const {readFileSync}=require('node:fs');
const {window:w}=new JSDOM('<div id="pagos271" data-mode="family"></div><div id="family"><div id="enrollment271"></div></div><button id="refreshEnrollments"></button>',{url:'https://demo.example.test',runScripts:'outside-only'});
async function run(){
 const debts=[160,70,50].map((n,i)=>({k:String(i),label:'Pago '+i,cents:n*100,partial:true}));
 w.ClubAuth={subscribe(){},getSession:async()=>({user:{id:'demo'}}),authorized:async()=>({debts,payments:[],cash:[]})};
 w.eval(readFileSync('pagos-271.js','utf8'));
 await new Promise(resolve=>setImmediate(resolve));
 const q=s=>w.document.querySelector(s),auto=q('input.mini');
 const [first,second]=w.document.querySelectorAll('input[type=checkbox]');
 const [apply,next]=w.document.querySelectorAll('.foot271 .main271');
 function type(value){auto.value=value;auto.dispatchEvent(new w.Event('input'))}
 first.click();second.click();assert.equal(auto.value,'230.00');
 type('200');assert(next.hidden&&next.disabled&&!apply.hidden);
 assert.match(q('.foot271 small').textContent,/Falta repartir 200/);
 apply.click();
 for(const v of ['0','','200']){
 type(v);assert(!next.hidden&&!next.disabled);
 assert.deepEqual([...w.document.querySelectorAll('.debt input[type=number]')].slice(0,2).map(x=>x.value),['160.00','40.00']);
 assert.match(q('.foot271 small').textContent,/80,00/);
 }
 type('281');assert(next.disabled&&apply.hidden);
 type('');assert(!next.disabled);
 console.log('PASS reparto 230 → 200, saldo 80, cero y borrado conservan el reparto');
}
run().finally(()=>w.close());
