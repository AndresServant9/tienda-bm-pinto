const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),fs=require('fs');
const out=process.argv[2]||'../../outputs';
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
 for(const live of [false,true]){
 const page=await browser.newPage({viewport:{width:390,height:844}});
 page.setDefaultTimeout(5000);page.on('pageerror',console.error);
 await page.context().setOffline(true);
 await page.addScriptTag({path:'estadisticas.js'});
 const players=['Álex Sanz','Hugo Costa','Leo Martín','Eric Vidal','Óscar Ríos','Raúl Mena','Bruno Gil','Dani Alba','Joel Romero','Martín Ruiz','Pablo León','Iván Arias','David Vega','Nico Soler'].map((name,i)=>({name,key:'p'+i,dorsal:[1,16,3,4,5,6,7,8,9,10,11,12,14,18][i]}));
 const match={id:'sim',home:'BM Pinto Cadete',away:live?'Atlético del Valle':'Balonmano Sierra',date:live?'2026-12-13':'2026-12-06',name:'SIMULACIÓN   ·   Cadete masculino',season:2026,players};
 const key=i=>'p'+i,roles={},minutes={},log=[],events=[],changes=[];
 players.forEach(({key},i)=>{roles[key]=i<2?2:1;if(!live)minutes[key]=[25,25,32,28,34,26,30,24,28,24,22,18,18,16][i]});
 const configs=[[0,0,[2,3],4,5,6,7,8],[10,0,2,4,5,6,7,8],[15,0,[2,3],9,10,11,12,13],[22,0,3,9,10,11,12,13],[25,1,2,4,5,6,7,8],[34,1,3,4,9,10,11],[36,1,3,4,9,10,11,12],[42,1,[2,3],5,6,7,8,13]];
 for(const [t,...ids] of configs)changes.push([t*60000,ids.map(v=>[v].flat().map(key))]);
 for(let part=1;part<=2;part++){
 const [gf,ga]=live?(part===1?[12,14]:[17,11]):(part===1?[14,11]:[13,14]);
 const list=[];
 for(const [id,n] of [[0,gf],[9,ga],[1,6],[8,5],[2,8],[3,4],[4,5],[5,2],[6,1]]){
 for(let j=0;j<n;j++){
  const frac=(j+.2+((j*7+id*3)%9)/16)/n;
  const pace=id===0?frac+.087*Math.sin(frac*8+part)*Math.sin(frac*Math.PI):frac;
  list.push([Math.round(1499000*pace),id,j])
 }}
 for(const [ms,id,j] of list.sort((a,b)=>a[0]-b[0])){
 const t=ms+(part-1)*1500000,idx=changes.findLastIndex(([at])=>at<=t),slots=changes[idx][1],pool=live?slots.slice(1).map(pair=>pair[0]):players.slice(2).map(p=>p.key);
 const k=id>=8?slots[0][0]:pool[(j%4===0&&id===0?0:(j*5+part*3+id)%pool.length)];
 log.push([k,id,part,live?t:0,live?idx:0,false]);events.push([k,id,part])
 }}
 assert.deepEqual([0,9].map(n=>events.filter(e=>e[1]===n).length),live?[29,25]:[27,25]);
 if(live){log.push([key(12),7,2,2040000,4,true],[key(4),21,2,2400000,6,false]);log.sort((a,b)=>a[3]-b[3]);events.splice(log.findIndex(e=>e[1]===7),0,[key(12),7,2])}
 const extended=process.argv.includes('--dorsales');
 const state={roles,events,minutes,period:2,log,mode:live?'live':'manual',live:live?{changes,tm:[2,3],ms:1500000,offset:1500000,limit:1500000,started:true,finished:true,run:0}:null};
 if(extended){
  const numbers=[3,5,7,9,11,12,17,23,26];
  state.rivals={active:true,numbers};let against=0,own=0;
  for(const entry of log){
   if(entry[1]===9){entry[1]=[26,9,9,27,23,9,9,9][against%8];if(against!==4)entry[6]=numbers[against%numbers.length];against++}
   else if(entry[1]===0)entry[1]=[24,0,25,0,10,0,0][own++%7]
  }
 }
 await page.evaluate(async({match,state})=>{
 if(!BMStats.validLive(state))throw Error('Datos inválidos');
 await BMStats.tablet(match,{state,status:()=>'Simulación',save:()=>{}})
 },{match,state});
 const click=name=>page.getByRole('button',{name,exact:true}).click();
 await click('Resumen');const dl=page.waitForEvent('download');await click('Descargar resumen PDF');const file=await dl;
 await file.saveAs(out+'/'+(extended?'Dorsales-':'')+file.suggestedFilename());
 const data=fs.readFileSync(await file.path(),'ascii');assert(data.startsWith('%PDF'));assert.equal(data.match(/\/Type \/Page /g).length,(live?2:1)+Number(extended));
 console.log(file.suggestedFilename());await page.close()
 }
 }finally{await browser.close()}
})()
