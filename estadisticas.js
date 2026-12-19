(()=>{
 const labels=['Gol','Fallo','Asistencia','Recuperación','Pérdida','7 m a favor','7 m en contra','Exclusión','Parada','Gol rival'];
 const more=['Gol de 7 m','Gol de contraataque','Falta en ataque','Bloqueo','Robo','Error defensivo','Amarilla','Roja','Parada de 7 m','Parada de contraataque','Tiro a puerta vacía','Exclusión rival','Fallo de 7 m','Gol de 7 m rival','Gol de 1ª oleada','Gol de 2ª oleada','Gol rival de 1ª oleada','Gol rival de 2ª oleada'];
 const all=[...labels,...more],baseIndex=i=>i<10?i:[0,0,-1,-1,3,-1,-1,-1,8,8,-1,-1,1,9,0,0,9,9][i-10];
 const fmt=ms=>{const s=Math.floor(ms/1000);return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')};
 const elapsed=l=>Math.min(l.limit, l.ms+(l.run?Math.max(0,Date.now()-l.run):0));
 function clockStatus(state){
  const l=state.live;
  if(state.finished)return ['done','Finalizado'];
  if(!l)return ['idle',state.events.length||Object.values(state.minutes).some(Boolean)?'Registro manual':'Sin comenzar'];
  if(!l.started)return ['idle','Sin comenzar · 00:00'];
  const ms=elapsed(l),time=state.period+'ª · '+fmt(ms);
  if(l.finished)return ['done','Finalizado · '+fmt(l.offset+ms)];
  if(ms>=l.limit)return state.period===1?['break','Descanso · '+time]:['done','Fin de la 2ª parte · '+fmt(l.offset+ms)];
  if(l.timeout)return ['pause','Tiempo muerto '+(l.timeout.team?'rival':'Pinto')+' · '+time];
  if(l.run)return ['running','En juego · '+time];
  if(state.period===2&&ms===0)return ['break','Descanso · 2ª por empezar · '+fmt(l.offset)+' jugados'];
  return ['pause','Pausado · '+time]
 }
 const moment=l=>l.offset+elapsed(l);
 const lineup=l=>l.changes.at(-1)?.[1]||[];
 const exclude=(log,t)=>log.filter(e=>[7,21].includes(e[1])&&e[3]<=t&&t<e[3]+120000);
 function times(l,k,end=moment(l)){
  const a=[0,0,0];
  l.changes.forEach(([at,slots],i)=>{
   const d=Math.max(0,Math.min(end,l.changes[i+1]?.[0]??end)-at);
   for(const pair of slots)pair.forEach((v,j)=>{if(!k||k===v)a[pair.length===1?0:j+1]+=d})
  });
  return a
 }
 const sum=a=>a.reduce((n,x)=>n+x,0);
 const breakdown=a=>'Completo '+fmt(a[0])+' · Ataque '+fmt(a[1])+' · Defensa '+fmt(a[2])+' · Total activo '+fmt(sum(a));
 const dorsal=n=>Number.isInteger(n)&&n>=0&&n<=99;
 function opponentTotals(log,key){
  const map=new Map();
  for(const [k,i,part,,,,num] of log){
   if(baseIndex(i)!==9||key&&k!==key)continue;
   const id=dorsal(num)?num:100;
   if(!map.has(id))map.set(id,[0,0,0,0,0,0]);
   const a=map.get(id);a[part-1]++;a[5]++;
   if(i===23)a[2]++;if(i===26)a[3]++;if(i===27)a[4]++
  }
  return [...map].sort(([a],[b])=>a-b).map(([id,a])=>[id===100?'Sin identificar':'#'+id,...a])
 }
 function opponentLines(s,key){
  if(!s.rivals?.active&&!s.log?.some(e=>dorsal(e[6])))return [];
  const data=opponentTotals(s.log||[],key);
  return data.length?['Goleadores rivales · 1ª parte / 2ª parte',...data.map(([n,x,y,,,,total])=>n+' · '+x+' / '+y+' · Total '+total)]:[]
 }
 function extraText(log,k){
  return more.map((label,j)=>{const n=log.filter(e=>e[1]===j+10&&(!k||j!==11&&k===e[0])).length;return n?label+' '+n:''}).filter(Boolean).join(' · ')
 }
 function liveReport(s,byKey,situations=new Map()){
  const l=s.live,log=s.log||[],end=moment(l),result=[],name=k=>byKey.get(k)?.name||'—';
  const groups=new Map(),parts=new Map();
  function add(map,label,d,goal){
   const rec=map.get(label)||[0,0,0];rec[0]+=d;if(goal)rec[goal>0?1:2]++;map.set(label,rec)
  }
  const stamps=new Set([0,end,...l.changes.map(c=>c[0]),...log.flatMap(e=>[7,21].includes(e[1])?[e[3],e[3]+120000]:[])]);
  const order=[...stamps].filter(t=>t<=end).sort((a,b)=>a-b);
  function segment(t,d,goal,slots){
   const active=exclude(log,t),diff=active.filter(e=>e[1]===21).length-active.filter(e=>e[1]===7).length;
   add(situations,diff===0?'Igualdad':diff>0?'Superioridad':'Inferioridad',d,goal);
   if(slots.length)add(groups,slots.map(p=>p.map(name).join(' / ')).join(' · '),d,goal)
  }
  order.slice(0,-1).forEach((t,i)=>segment(t,order[i+1]-t,0,l.changes.filter(x=>x[0]<=t).at(-1)?.[1]||[]));
  let a=0,b=0;
  for(const [k,i,part,t,idx,,num] of log){
   const n=baseIndex(i);if(n!==0&&n!==9)continue;
   n===0?a++:b++;
   const start=part===1?0:l.offset,bin=Math.floor(Math.max(0,t-start-1)/300000)*300000;
   add(parts,part+'ª · '+fmt(bin)+'–'+fmt(Math.min(l.limit,bin+300000)),0,n===0?1:-1);
   segment(t,0,n===0?1:-1,l.changes[idx]?.[1]||[]);
   result.push(part+'ª '+fmt(t-start)+' · '+a+'–'+b+' · '+(n===0?name(k):dorsal(num)?'Rival #'+num:'Rival'))
  }
  const out=['Evolución del marcador',...result];
  for(const [title,group] of [['Parciales con gol',parts],['Balance por exclusiones',situations],['Combinaciones · ataque / defensa',groups]]){
   out.push(title);for(const [label,[d,x,y]] of group)out.push(label+' · '+(d?fmt(d)+' · ':'')+x+'–'+y+' ('+(x-y>0?'+':'')+(x-y)+')')
  }
  return out
 }
 // A4 vectorial sin conexión. Todo el flujo PDF es ASCII, incluido el texto hexadecimal.
 function matchPDF(match,state,rows,counts,pct,situations){
  const navy='132440',red='B51236',gray='50627B',light='EFF3F8',white='FFFFFF',green='086957';
  const l=state.live,pages=[],ctx=document.createElement('canvas').getContext('2d');
  let stream='';
  const color=c=>c.match(/../g).map(x=>(parseInt(x,16)/255).toFixed(3)).join(' ');
  function rect(x,y,w,h,c){stream+=color(c)+' rg '+x+' '+(842-y-h)+' '+w+' '+h+' re f\n'}
  function text(x,y,value,size=9,bold=false,c=navy,w=540,align='left'){
   let s=String(value).normalize('NFC').replace(/[–—]/g,'-').replace(/[^\x20-\x7e\xa0-\xff]/gu,'?');
   ctx.font=(bold?'bold ':'')+size+'px Arial';
   const measure=()=>ctx.measureText(s).width;
   while(s.length&&measure()>w*.98)s=s.slice(0,-1);
   if(s.length<String(value).normalize('NFC').length)s=s.slice(0,-3)+'...';
   const dx=align==='left'?0:(w-measure())/(align==='center'?2:1);
   const hex=Array.from(s,ch=>ch.charCodeAt(0).toString(16).padStart(2,'0')).join('');
   stream+='BT /F'+(bold?2:1)+' '+size+' Tf '+color(c)+' rg '+(x+dx).toFixed(2)+' '+(842-y)+' Td <'+hex+'> Tj ET\n'
  }
  const date=match.date.split('-').reverse().join('/'),mode=l?'EN VIVO':'BÁSICO';
  const title=match.home+'   /   '+match.away;
  function header(section){
   rect(0,0,595,6,red);rect(0,6,595,49,navy);
   text(28,36,'BM PINTO',16,true,white);text(120,36,'STATS',16,true,'F992A5');
   text(202,35,section+'    /    '+mode+'    /    '+date,9,true,white,365,'right')
  }
  function finish(){
   rect(28,803,539,1,light);text(28,820,title,8,true,gray,422);
   text(455,820,'BM PINTO   /   '+(pages.length+1),8,true,red,112,'right');
   pages.push(stream);stream=''
  }
  function heading(y,s,note=''){
   rect(28,y-10,3,12,red);text(37,y,s,11,true);text(235,y,note,8,false,gray,332,'right')
  }
  function table(y,heads,data,total=null,h=15,x=28,width=539,first=147){
   const col=(width-first)/(heads.length-1);
   function row(values,bg,fg,bold){
    rect(x,y,width,h,bg);
    values.forEach((v,i)=>text(x+(i?first+(i-1)*col:0)+3,y+h*.5+3,v,8.5,bold||!i,fg,(i?col:first)-6,i?'center':'left'));
    y+=h
   }
   row(heads,navy,white,true);
   data.forEach((v,i)=>row(v,i%2?white:'F5F7FA',navy,false));
   if(total)row(total,'E1E9F3',navy,true);
   return y
  }
  const c=counts[0],signed=n=>n>0?'+'+n:String(n);
  header('RESUMEN DE PARTIDO');
  text(28,82,title,title.length>46?11:15,true,navy,535);
  text(28,99,[match.name,match.season?match.season+'/'+(+match.season+1):'',rows.length+' convocados',l&&!l.finished?'Partido sin finalizar':null].filter(Boolean).join('   ·   '),9,false,gray);
  rect(28,111,539,62,light);
  const score=a=>a[0]+' - '+a[9];
  const metrics=[['PINTO / RIVAL',score(c)],['1ª PARTE',score(counts[1])],['2ª PARTE',score(counts[2])],['ACIERTO',pct(c[0],c[1])],['PARADAS',pct(c[8],c[9])]];
  metrics.forEach(([a,b],i)=>{
   const x=28+i*108;
   if(i)rect(x,122,1,40,'D4DEEC');
   text(x,131,a,8,true,gray,108,'center');text(x,157,b,i?17:21,true,i?navy:red,108,'center')
  });
  const halves=r=>[1,2].map(n=>state.events.filter(([k,i,p])=>k===r.key&&i===0&&p===n).length).join('/');
  const field=rows.filter(r=>!r.gk||r.a.slice(0,8).some(Boolean)),goal=rows.filter(r=>r.gk);
  const minutes=r=>l?fmt(sum(r.time)):r.m||'-';
  const totals=list=>c.map((_,i)=>sum(list.map(r=>r.a[i])));
  const keeper=([,,,,,,,,s,b],a,goals)=>[s,b,a,goals,pct(s,b)];
  const player=([g,f,a,r,p,u,v,x])=>[g,f,a,pct(g,f),r,p,x,u,v];
  const h=Math.min(17,Math.floor(356/(field.length+goal.length+4)));
  heading(197,'Portería','Paradas sobre el total de lanzamientos a portería');
  const g=totals(goal);
  let y=table(206,['Portero',l?'Tiempo':'Min','Paradas','Recibidos','Asist.','Goles 1ª/2ª','Eficacia'],goal.map(r=>[r.name,minutes(r),...keeper(r.a,r.a[2],halves(r))]),['Total','',...keeper(g,g[2],g[0])],h);
  heading(y+22,'Jugadores de campo','1ª/2ª = goles en cada parte');
  y=table(y+31,['Jugador',l?'Tiempo':'Min','1ª/2ª','Gol','Fallo','Asist.','Acierto','Rec.','Pérd.','Excl.','7 m +','7 m -'],field.map(r=>[r.name,minutes(r),halves(r),...player(r.a)]),['Total campo','','',...player(totals(field))],h,28,539,126);
  heading(y+22,'Clasificación MVP','Valoración normalizada a 50 minutos'+(l?' de configuración activa':''));
  const rank=rows.filter(r=>r.m).sort((a,b)=>b.rating-a.rating);
  const half=Math.ceil(rank.length/2);
  y+=31;
  if(!half){text(28,y+14,'Introduce los minutos de juego para calcular la clasificación.',9,false,gray);y+=24}
  else{
   const rh=Math.min(16,Math.floor((745-y)/(half+1)));
   for(let j=0;j<2;j++){
    const data=rank.slice(j*half,(j+1)*half).map((r,i)=>[(j*half+i+1)+'.  '+r.name,minutes(r),r.base,r.rating.toFixed(1).replace('.',',')]);
    if(data.length)table(y,['Jugador',l?'Tiempo':'Min','Ptos.','Val.'],data,null,rh,28+j*275,264,139)
   }
   y+=rh*(half+1)
  }
  text(28,y+17,'Rec. = recuperaciones    ·    Pérd. = pérdidas    ·    Excl. = exclusiones    ·    7 m + / - = a favor / en contra',8,false,gray);
  text(28,y+32,l?'Tiempo activo = completo + ataque + defensa. Cada integrante de la pareja acumula el tramo íntegro.':'Los minutos se introducen a mano. Sin minutos registrados, el jugador queda fuera de la clasificación.',8,false,gray);
  finish();
  if(l){
   header('ANÁLISIS DEL PARTIDO');
   heading(82,'Tiempo por función',fmt(moment(l))+' de juego   ·   Tiempos muertos   '+l.tm.join(' / ')+'   (Pinto / rival)');
   y=table(94,['Jugador','Completo','Ataque','Defensa','Activo','Balance'],rows.map(r=>[r.name,...r.time.map(fmt),minutes(r),signed(r.diff)]),null,16,28,539,170);
   text(28,y+16,'Balance = goles de Pinto menos goles rivales durante cada configuración. Las parejas comparten el balance.',8,false,gray);
   heading(y+44,'Evolución del marcador');
   text(394,y+44,'BM PINTO',9,true,red);text(491,y+44,'RIVAL',9,true,navy);
   const end=moment(l)||1,top=Math.max(c[0],c[9],1),base=y+179;
   const X=t=>51+505*t/end,Y=n=>base-110*n/top;
   for(const n of new Set([0,Math.floor(top/2),top])){
    rect(51,Y(n),505,1,light);text(28,Y(n)+3,n,8,false,gray)
   }
   if(l.offset&&X(l.offset)>100&&X(l.offset)<501){rect(X(l.offset),base-110,1,110,'B9C9DF');text(X(l.offset)-20,base+14,'Descanso',8,false,gray)}
   text(45,base+14,'00:00',8,false,gray);text(532,base+14,fmt(end),8,false,gray);
   for(const [id,col] of [[9,navy],[0,red]]){
    let n=0,path='51 '+(842-base)+' m ';
    for(const [,i,,t] of state.log)if(baseIndex(i)===id){
     path+=X(t)+' '+(842-Y(n))+' l '+X(t)+' '+(842-Y(++n))+' l '
    }
    stream+=color(col)+' RG 1.8 w '+path+'556 '+(842-Y(n))+' l S\n'
   }
   y=base+42;
   heading(y,'Parciales de cinco minutos','Marcador de cada tramo en orden Pinto / rival');
   for(const part of [1,2]){
    const duration=part===1?(state.period===2?l.offset:moment(l)):elapsed(l);
    if(part===2&&state.period!==2)continue;
    const bins=Array.from({length:Math.max(1,Math.ceil(duration/300000))},()=>[0,0]);
    for(const [,i,p,t] of state.log){
     const n=baseIndex(i);
     if(p===part&&(n===0||n===9))bins[Math.min(bins.length-1,Math.floor(Math.max(0,t-(part===1?0:l.offset)-1)/300000))][n===0?0:1]++
    }
    const width=539/bins.length;
    y+=12;
    bins.forEach(([a,b],j)=>{
     const x=28+width*j;
     rect(x,y,width-2,39,light);
     text(x,y+13,part+'ª / '+fmt(Math.min(duration,(j+1)*300000)),bins.length>9?7:8,false,gray,width,'center');
     text(x,y+30,a+' - '+b,10,true,a>b?green:a<b?red:navy,width,'center')
    });y+=39
   }
   const balance=Array.from(situations,([label,[d,a,b]])=>label+' · '+fmt(d)+' · '+a+'-'+b+' ('+signed(a-b)+')');
   if(balance.length){
    heading(y+32,'Balance por exclusiones','Duración, goles a favor y en contra, y diferencia');
    balance.forEach((v,i)=>text(28+180*i,y+52,v,8.5,true,navy,177))
   }
   finish()
  }
  const rivals=opponentTotals(state.log);
  const showNumbers=state.rivals?.active||state.log.some(e=>dorsal(e[6]));
  const waves=rows.map(r=>{
   const own=state.log.filter(e=>e[0]===r.key);
   const goals=i=>own.filter(e=>e[1]===i).length;
   return [r.name,goals(24),goals(25),goals(10),r.a[0]]
  }).filter(r=>r[4]);
  const detail=state.log.some(e=>e[1]>=24)||state.enabled.some(i=>i>=24);
  if(detail||showNumbers&&rivals.length){
   header('DETALLE DE GOLES');
   y=84;
   const total=data=>['Total',...data[0].slice(1).map((_,i)=>sum(data.map(row=>row[i+1])))];
   if(detail&&waves.length){
    heading(y,'Goles de Pinto','El total incluye todos los tipos de gol');
    y=table(y+12,['Jugador','1ª oleada','2ª oleada','7 m','Total'],waves,total(waves),17,28,539,200)+28
   }
   if((showNumbers||detail)&&rivals.length){
    const totals=total(rivals);
    do{
     if(y>718){finish();header('DETALLE DE GOLES');y=84}
     heading(y,'Goles rivales','Los goles sin dorsal se incluyen en el total');
     const block=rivals.splice(0,Math.floor((790-y-12)/17)-2);
     y=table(y+12,['Dorsal','1ª parte','2ª parte','7 m','1ª oleada','2ª oleada','Total'],block,rivals.length?null:totals,17,28,539,117)+28
    }while(rivals.length)
   }
   if(y===84)text(28,y,'Todavía no hay goles registrados.');
   finish()
  }
  // Índices de objetos y desplazamientos en bytes.
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(5+i*2)+' 0 R').join(' ')+'] >>',
   ...['Helvetica','Helvetica-Bold'].map(font=>'<< /Type /Font /Subtype /Type1 /BaseFont /'+font+' /Encoding /WinAnsiEncoding >>')];
  pages.forEach((s,i)=>objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents '+(6+i*2)+' 0 R >>','<< /Length '+s.length+' >>\nstream\n'+s+'endstream'));
  let pdf='%PDF-1.4\n',xref='xref\n0 '+(objects.length+1)+'\n0000000000 65535 f \n';
  objects.forEach((o,i)=>{xref+=String(pdf.length).padStart(10,'0')+' 00000 n \n';pdf+=(i+1)+' 0 obj\n'+o+'\nendobj\n'});
  return new Blob([pdf,xref,'trailer\n<< /Size '+(objects.length+1)+' /Root 1 0 R >>\nstartxref\n'+pdf.length+'\n%%EOF\n'],{type:'application/pdf'})
 }
 function validLive(s){
  if(s.size!==undefined&&![5,7].includes(s.size))return false;
  if(s.portero!==undefined&&s.roles[s.portero]!==2)return false;
  const r=s.rivals;
  if(r!==undefined&&(!r||typeof r.active!=='boolean'||!Array.isArray(r.numbers)||r.numbers.length>100||!r.numbers.every(dorsal)||new Set(r.numbers).size!==r.numbers.length))return false;
  const has=k=>typeof k==='string'&&Object.hasOwn(s.roles,k);
  if(s.enabled&&(!Array.isArray(s.enabled)||!s.enabled.every(i=>Number.isInteger(i)&&i>=0&&i<all.length)))return false;
  const l=s.live;
  if(l&&(!Number.isInteger(l.limit)||l.limit<60000||l.limit>3600000||![l.offset,l.ms,l.run].every(t=>Number.isSafeInteger(t)&&t>=0)||l.ms>l.limit||l.offset>l.limit||!Array.isArray(l.changes)||!Array.isArray(l.tm)||l.tm.length!==2||!l.tm.every(v=>Number.isInteger(v)&&v>=0&&v<=3)||!Array.isArray(s.log)))return false;
  if(l)for(const [i,[at,pairs]] of l.changes.entries()){
   if(!Number.isInteger(at)||at<0||at>2*l.limit||i&&at<l.changes[i-1][0]||!Array.isArray(pairs)||pairs.length>(s.size||7)||!pairs.every(p=>Array.isArray(p)&&[1,2].includes(p.length)&&p.every(has))||new Set(pairs.flat()).size!==pairs.flat().length)return false
  }
  if(s.log){
   if(!Array.isArray(s.log)||s.log.length>5000||!s.log.every(e=>Array.isArray(e)&&(e[6]==null||baseIndex(e[1])===9&&dorsal(e[6]))&&has(e[0])&&Number.isInteger(e[1])&&e[1]>=0&&e[1]<all.length&&[1,2].includes(e[2])&&Number.isInteger(e[3])&&e[3]>=0&&(!l||Number.isInteger(e[4])&&e[4]>=0&&e[4]<l.changes.length)))return false;
   if(JSON.stringify(s.log.filter(e=>baseIndex(e[1])>=0).map(e=>[e[0],baseIndex(e[1]),e[2]]))!==JSON.stringify(s.events))return false
  }
  return true
 }
 let teamKey,modal,version=0;
 function reset(){version++;modal?.remove();modal=null;teamKey=null}
 window.addEventListener('coach:clear',reset);
 window.addEventListener('coach:leave-team',e=>{if(!e.defaultPrevented)reset()});
 window.addEventListener('coach:select-team',e=>{if(!e.defaultPrevented){reset();teamKey=e.detail.team.key}});
 function el(parent,tag,text){
  const n=document.createElement(tag);n.textContent=text??'';parent.append(n);return n
 }
 function button(parent,text,fn,active=false){
  const b=el(parent,'button',text);b.type='button';b.onclick=fn;
  if(active)b.className='chosen';return b
 }
 const rpc=(name,args)=>window.ClubAuth.authorized('/rest/v1/rpc/bm_pinto_'+name+'_210',args);
 async function history(){
  const token=++version,key=teamKey;
  modal?.remove();
  const box=modal=el(document.body,'dialog');box.className='bmStats';box.setAttribute('aria-label','Histórico de estadísticas');
  box.onclose=()=>box.remove();box.showModal();
  const top=el(box,'header');button(top,'Cerrar',()=>box.close());el(top,'h2','Histórico de estadísticas');
  const body=el(box,'section');
  async function load(year){
   body.replaceChildren();el(body,'p','Consultando temporada…');
   let data;
   try{data=await rpc('stats',{p_team:key,p_season:year})}
   catch{body.replaceChildren();el(body,'p','No se ha podido consultar el histórico.');button(body,'Reintentar',()=>load(year));return}
   if(token!==version||!box.open)return;
   body.replaceChildren();
   function filter(title,options,fn){
    const select=el(el(body,'label',title),'select');
    for(const [v,l] of options)el(select,'option',l).value=v;
    select.onchange=()=>fn(select.value);return select
   }
   filter('Temporada',data.seasons.map(y=>[y,y+'/'+(y+1)]),v=>load(+v)).value=year||data.current;
   if(!data.matches.length){el(body,'p','Todavía no hay partidos guardados en esta temporada.');return}
   const teams=new Map(data.matches.map(m=>[String(m.fid),m.team||(m.fid===0?'Sin federar':String(m.fid))]));
   const squad=filter('Equipo',[['','Todos'],...teams],refresh);
   const person=filter('Jugador',[['','Toda la plantilla']],draw);
   const kind=filter('Tipo de partido',[['','Todos'],['official','Oficiales'],['friendly','Amistosos']],draw);
   const friendly=m=>String(m.fixture).startsWith('amistoso:');
   const panel=el(body,'div');
   function visible(){return data.matches.filter(m=>!squad.value||String(m.fid)===squad.value)}
   function refresh(){
    person.length=1;
    const people=new Map();
    for(const m of visible())for(const p of m.players)if(!people.has(p.key))people.set(p.key,p.name+(p.dorsal!=null?' · #'+p.dorsal:''));
    for(const [k,n] of [...people].sort((a,b)=>a[1].localeCompare(b[1],'es')))el(person,'option',n).value=k;
    person.value='';draw()
   }
   function draw(){
    const k=person.value,rows=visible().filter(m=>(!kind.value||friendly(m)===(kind.value==='friendly'))&&(!k||m.players.some(p=>p.key===k)));
    panel.replaceChildren();
    if(!rows.length&&kind.value){el(panel,'p','No hay partidos de este tipo para la selección actual.');return}
    const total=Array(10).fill(0),list=document.createElement('div');
    let minutes=0;const split=[0,0,0],logs=[];
    for(const m of rows){
     const score=[0,0],a=Array(10).fill(0);
     for(const [who,i] of m.state.events){
      if(i===0)score[0]++;if(i===9)score[1]++;
      if(!k||k===who){a[i]++;total[i]++}
     }
     const mins=k?m.state.minutes[k]||0:Object.values(m.state.minutes).reduce((x,y)=>x+y,0);
     minutes+=mins;
     if(m.state.live)times(m.state.live,k).forEach((n,i)=>split[i]+=n);
     for(const e of m.state.log||[])logs.push(e);
     const item=el(list,'details');
     el(item,'summary',m.date.split('-').reverse().join('/')+' · '+m.title+' · Pinto '+score.join(' – ')+' Rival'+(m.mine?'':' · Compartido'));
     if(m.state.live)el(item,'p',breakdown(times(m.state.live,k)));
     for(const line of opponentLines(m.state,k))el(item,'p',line);
     button(item,'Ver partido y descargar PDF',()=>review(m,year||data.current,()=>history()),true);
     el(item,'p',extraText(m.state.log||[],k));
     el(item,'p',(m.state.live?'':mins+' min · ')+labels.map((l,i)=>l+' '+a[i]).join(' · '))
    }
    el(panel,'h3',rows.length+(k?' convocatorias':' partidos')+' · '+(rows.some(m=>m.state.live)?fmt(sum(split)+minutes*60000)+' acumulados':minutes+' min acumulados'));
    if(rows.some(m=>m.state.live))el(panel,'p',breakdown(split)+(minutes?' · Manual '+minutes+' min':''));
    if(extraText(logs,k))el(panel,'p',extraText(logs,k));
    const grid=el(panel,'div');grid.className='grid';
    labels.forEach((l,i)=>{const tile=el(grid,'div',l);el(tile,'strong',total[i])});
    const pct=(x,y)=>x+y?Math.round(100*x/(x+y))+'%':'—';
    el(panel,'p','Acierto '+pct(total[0],total[1])+' · Paradas '+pct(total[8],total[9]));
    el(panel,'h3','Detalle por partido');panel.append(list)
   }
   refresh()
  }
  await load(null)
 }
 const section=document.getElementById('coachMatchesSection');
 if(section){
  const access=document.createElement('div');access.className='coach-surface';section.before(access);access.hidden=true;
  button(access,'Histórico de estadísticas',history);
  new MutationObserver(()=>access.hidden=section.hidden).observe(section,{attributes:true,attributeFilter:['hidden']})
 }

 function review(m,season,close){
  const [home,...away]=m.title.split(' · ');
  return start({id:m.fixture,date:m.date,home,away:away.join(' · '),season},{},m.players,{state:structuredClone(m.state),review:true,status:()=> 'Histórico · Solo lectura',save:()=>{},close})
 }
 async function start(match,team,demo,device){
  const token=++version, key=teamKey;
  modal?.remove();
  const box=modal=el(document.body,'dialog');box.className='bmStats';
  box.setAttribute('aria-label','Estadísticas del partido');
  box.onclose=()=>{box.remove();device?.close()};box.showModal();
  const status=el(box,'p','Cargando plantilla…');button(box,'Cerrar',()=>box.close());
  try{
   const players=demo||[];
   if(!demo){
    for(;;){
     const page=await window.ClubAuth.authorized('/rest/v1/rpc/bm_pinto_coach_roster_182',{p_team_key:key,p_offset:players.length,p_limit:50});
     if(token!==version||!box.open)return;
     players.push(...page.players);
     if(players.length>=page.total)break;
     if(!page.players.length)throw Error()
    }
   }
   if(!players.length){status.textContent='No hay jugadores en esta plantilla.';return}
   const id=JSON.stringify(['bmStats1',demo?'demo':window.ClubAuth.current().user.id,key,team.id,match.id]);
   let state={roles:{},minutes:{},events:[],period:1},warning='';
   let revision=0,dirty=false,saving=false,season,notice='';
   if(!demo){
    const data=await rpc('stats',{p_team:key,p_federation:Number(team.id),p_fixture:String(match.id)});
    if(token!==version||!box.open)return;
    if(data.blocked){status.textContent="Este partido ya está registrado y cerrado para tu cuenta.";return}
    const remote=data.matches[0];season=data.current;
    revision=remote?.revision||0;
    if(remote){state=remote.state;if(state.finished||state.live?.finished){return review(remote,season)}for(const p of remote.players)if(!players.some(x=>x.key===p.key))players.push(p)}
    notice=remote?'Partido recuperado de Supabase.':'Sin guardar en Supabase.';
   }
   try{
    const local=device?{state:device.state,dirty:true}:JSON.parse(sessionStorage.getItem(id));
    if(local&&(device||revision===local.revision||!revision&&!local.revision)&&(local.dirty||local.roles)){
     state=local.state||local;dirty=true
    }else if(local?.dirty)warning='Hay un borrador anterior en esta pestaña. Se muestra la última versión de Supabase.'
   }catch{warning='Sin almacenamiento local.'}
   function cache(){
    if(device){device.save(state);return}
    try{sessionStorage.setItem(id,JSON.stringify({revision,dirty,state}))}catch{warning='Sin copia local.'}
   }
   async function upload(){
    if(saving||token!==version)return;if(state.live?.run){alert('Pausa el reloj antes de guardar en el club.');return}
    saving=true;notice='Guardando…';render();
    const snapshot=JSON.stringify(state);
    try{
     const rev=await rpc('save_stats',{p_team:key,p_federation:Number(team.id),p_fixture:String(match.id),p_season:season,
      p_day:match.date,p_title:match.home+' · '+match.away,p_revision:revision,p_state:JSON.parse(snapshot)});
     if(token!==version)return;
     if(!rev)notice='Ya hay otra estadística de este partido en el club. Exporta tu resumen y vuelve a abrir el partido.';
     else{revision=rev;dirty=snapshot!==JSON.stringify(state);notice='Guardado en Supabase.';cache()}
    }catch{notice='No se pudo guardar. Revisa la conexión y la plantilla y vuelve a intentarlo.'}
    finally{saving=false;if(token===version&&box.open)render()}
   }
   const byKey=new Map(players.map(p=>[p.key,p]));
   if(Object.keys(state.roles).some(k=>!byKey.has(k))){status.textContent='La plantilla ha cambiado. No se puede retomar este borrador.';return}
   const readonly=()=>device?.review||state.finished||state.live?.finished;
   let tab=readonly()?2:Object.keys(state.roles).length?1:0,selected,keeper;
   const name=p=>(p.dorsal!=null?'#'+p.dorsal+' · ':'')+p.name;
   const basic=labels.map((_,i)=>i);

   const preset=device?.preferences;
   state.log??=state.events.map(e=>[...e,0,0]);
   state.enabled??=(preset?.enabled||basic);
   state.rivals??={active:!!preset?.trackRivals,numbers:[]};
   state.size??=preset?.size===5?5:7;
   const initial=()=>state.size===5?'Cinco inicial':'Siete inicial';
   const setup=()=>({ms:0,run:0,limit:(preset?.length||30)*60000,offset:0,tm:[0,0],changes:[],started:false,finished:false});
   if(!state.mode&&!state.log.length&&!Object.values(state.minutes).some(Boolean)&&preset?.mode==='live')state.live=setup();
   state.mode=state.live?'live':'manual';
   let floating=false,scrollPlayers=0,scrollActions=0,refreshClock;
   const compact=p=>(p.dorsal!=null?'#'+p.dorsal+' ':'')+p.name.split(' ').slice(0,2).join(' ');
   function stop(l){l.ms=elapsed(l);l.run=0}
   function change(l,slots){l.changes.push([moment(l),slots.map(p=>p.slice())])}
   function disqualified(k){return state.log.some(e=>e[0]===k&&e[1]===17)||state.log.filter(e=>e[0]===k&&e[1]===7).length>=3}
   function rivalPicker(parent,onGoal){
    const r=state.rivals;
    const field=el(parent,'form');field.className='numberEntry';
    const input=el(field,'input');input.type='text';input.inputMode='numeric';input.placeholder='Dorsal';input.setAttribute('aria-label','Dorsal rival');
    const add=el(field,'button',onGoal?'Anotar gol':'Añadir dorsal');add.type='submit';add.className='chosen';
    const note=el(parent,'small');note.setAttribute('role','alert');
    const chips=el(parent,'div');chips.className='rivalChips';
    function paint(){
     chips.replaceChildren();
     for(const n of r.numbers){
      button(chips,'#'+n+(onGoal?'':' ×'),()=>{
       if(onGoal)return onGoal(n);
       r.numbers=r.numbers.filter(x=>x!==n);paint();dirty=true;cache()
      })
     }
    }
    field.onsubmit=e=>{
     e.preventDefault();
     const value=input.value.trim();
     if(!/^[0-9]{1,2}$/.test(value)){note.textContent='Introduce un dorsal del 0 al 99.';return}
     const n=Number(value);
     if(!r.numbers.includes(n)){r.numbers.push(n);r.numbers.sort((a,b)=>a-b)}
     if(onGoal)return onGoal(n);
     dirty=true;cache();paint();note.textContent='';input.value='';input.focus()
    };
    paint()
   }
   function chooseScorer(i,commit){
    const d=el(box,'dialog');d.className='bmStats rivalDialog';d.onclose=()=>d.remove();
    el(d,'h2',all[i]+' · ¿Quién ha marcado?');
    button(d,'Sin identificar',()=>{d.close();commit()});
    button(d,'Cancelar',()=>d.close());
    rivalPicker(d,n=>{d.close();commit(n)});
    d.showModal()
   }
   function configure(roster){
    const l=state.live,card=el(box,'section');card.className='configure';
    const locked=!!(l?.started||state.log.length||Object.values(state.minutes).some(Boolean));
    const mode=el(card,'div');mode.className='modeButtons';
    for(const [title,live] of [['Básico',false],['En vivo',true]])button(mode,title,()=>{
     if(!!l===live)return;
     state.live=live?setup():null;state.mode=live?'live':'manual';state.period=1;save()
    },!!l===live).disabled=locked;
    const format=el(el(card,'label','Formato'),'select');for(const [size,title] of [[7,'Pista completa · 6 + 1'],[5,'Minibalonmano · 4 + 1']])el(format,'option',title).value=size;format.value=state.size;format.disabled=locked;format.onchange=()=>{state.size=+format.value;if(l)l.changes=[];save()};
    el(card,'p',l?'Selecciona una portería y '+(state.size-1)+' jugadores de campo. Cada pareja acumula el tiempo íntegro de su función.':'Registro manual de minutos. Puedes personalizar las acciones.');
    if(l){
     const n=el(el(card,'label','Minutos por parte'),'input');n.type='number';n.min=1;n.max=60;n.value=l.limit/60000;n.disabled=l.started;
     n.onchange=()=>{if(n.value&&n.checkValidity()){l.limit=+n.value*60000;save()}else n.reportValidity()};
     button(card,l.started?'Cambios y parejas':'Elegir '+initial().toLowerCase(),()=>editSlots(roster),true).disabled=!roster.length||l.finished
    }
    const d=el(card,'details');el(d,'summary','Personalizar estadísticas · '+state.enabled.length);
    el(d,'p','Los goles y paradas específicos también suman al total. Los robos cuentan como recuperaciones.');
    const config=el(d,'div');config.className='choices';
    const track=el(el(config,'label','Registrar dorsales rivales'),'input');track.type='checkbox';track.checked=state.rivals.active;
    const rivals=el(d,'div');rivals.hidden=!track.checked;
    el(rivals,'p','Añade los dorsales de este partido o escríbelos al recibir un gol. Toca × para quitarlos de la lista.');
    rivalPicker(rivals);
    track.onchange=()=>{state.rivals.active=track.checked;rivals.hidden=!track.checked;dirty=true;cache()};
    el(d,'p','Elige el tipo de gol al anotarlo. Cada oleada suma un solo gol al marcador.');
    const list=el(d,'div');list.className='choices';
    all.forEach((text,i)=>{
     const check=el(el(list,'label',text),'input');check.type='checkbox';check.checked=state.enabled.includes(i);
     check.disabled=i===0||i===9;
     check.onchange=()=>{state.enabled=check.checked?[...state.enabled,i]:state.enabled.filter(x=>x!==i);dirty=true;cache();d.querySelector('summary').textContent='Personalizar estadísticas · '+state.enabled.length}
    });
    if(device?.remember)button(d,'Recordar para este equipo',()=>{device.remember({size:state.size,mode:state.mode,trackRivals:state.rivals.active,enabled:[...state.enabled],length:l?.limit/60000||30});el(d,'p','Preferencias guardadas para nuevos partidos.')});
   }
   const maxRoster=16;
   function playerButton(parent,p,active,click){
    const b=button(parent,name(p),click,active);
    b.classList.add('playerPick');b.setAttribute('aria-pressed',String(active));return b
   }
   function callUp(roster,l){
    const full=roster.length>=maxRoster,locked=!!l?.started;
    const used=new Set(state.log.map(e=>e[0]));
    const protectedPlayer=p=>used.has(p.key)||!!state.minutes[p.key];
    function commit(changedKey){
     if(l&&lineup(l).some(([k])=>!state.roles[k]||k===changedKey))l.changes=[];
     save()
    }

    function remove(k){if(state.portero===k)delete state.portero;delete state.roles[k];delete state.minutes[k]}
    const head=el(box,'div');head.className='callHead';
    el(head,'strong',roster.length+' / '+maxRoster+' convocados');
    const actions=el(head,'div');
    button(actions,'Convocar a todos',()=>{
     if(players.length>maxRoster||locked)return;
     for(const p of players)state.roles[p.key] ||= 1;
     commit()
    }).disabled=locked||players.length>maxRoster||roster.length===players.length;
    button(actions,'Desconvocar a todos',()=>{
     for(const p of roster)remove(p.key);
     commit()
    }).disabled=locked||!roster.length||roster.some(protectedPlayer);
    el(box,'p',locked?'Partido iniciado. Usa Cambios y parejas para modificar la alineación.':
     roster.some(protectedPlayer)?'Los jugadores con acciones o minutos registrados se mantienen convocados.':
     full?'Máximo de 16. Toca un convocado para dejar una plaza libre.':
     'Toca un nombre para convocar o desconvocar. Toca Campo para cambiar a Portería.'+(players.length>maxRoster?' Elige hasta 16 de la plantilla.':''));
    const grid=el(box,'div');grid.className='callGrid';
    for(const p of players){
     const k=p.key,role=state.portero&&state.roles[k]?(state.portero===k?2:1):state.roles[k],row=el(grid,'div');row.className='callRow';
     playerButton(row,p,!!role,()=>{
      if(role)remove(k);else if(!full)state.roles[k]=1;
      commit()
     }).disabled=locked||protectedPlayer(p)||(!role&&full);
     if(role){
      const label=role===2?'Portería':'Campo';
      const toggle=button(row,label,()=>{state.roles[k]=role===2?1:2;commit(k)});
      toggle.className='roleToggle';toggle.setAttribute('aria-label',label+' · '+name(p)+' · Cambiar puesto');
      toggle.disabled=locked||used.has(k)||!!state.portero
     }
    }
   }
   function pickSeven(d,l,roster){
    el(d,'h2',initial());
    const goal=k=>state.portero?state.portero===k:state.roles[k]===2;
    const chosen=new Set(lineup(l).flat());
    const grid=el(d,'div');grid.className='callGrid';
    const picks=roster.map(p=>{
     const k=p.key;
     const b=playerButton(grid,p,false,()=>{
      if(chosen.has(k))chosen.delete(k);else chosen.add(k);
      refresh()
     });
     if(goal(k))b.textContent='POR · '+name(p);
     return [k,b]
    });
    const footer=el(d,'footer'),count=el(footer,'strong');count.setAttribute('role','status');
    button(footer,'Cancelar',()=>d.close());
    const ok=button(footer,'Confirmar cambios',()=>{
     l.changes=[];change(l,[...chosen].map(k=>[k]));d.close();floating=false;save()
    },true);
    function refresh(){
     const keepers=[...chosen].filter(goal).length,field=chosen.size-keepers;
     count.textContent='Campo '+field+'/'+(state.size-1)+' · Portería '+keepers+'/1';
     if(!roster.some(p=>goal(p.key)))count.textContent+=' · Marca una portería en Convocatoria.';
     else if(roster.filter(p=>!goal(p.key)).length<state.size-1)count.textContent+=' · Faltan jugadores de campo en Convocatoria.';
     ok.disabled=keepers!==1||field!==state.size-1||roster.length>maxRoster;
     for(const [k,b] of picks){
      const active=chosen.has(k);
      b.classList.toggle('chosen',active);b.setAttribute('aria-pressed',String(active));
      b.disabled=!active&&(goal(k)?keepers>=1:field>=state.size-1)
     }
    }
    refresh();d.showModal()
   }
   function editSlots(roster,focus=-1){
    const l=state.live,d=el(box,'dialog');d.className='bmStats subs';d.onclose=()=>d.remove();
    if(!l.started)return pickSeven(d,l,roster);
    el(d,'h2','Cambios y parejas');
    el(d,'p','El cambio se registra al confirmar. Para volver a juego completo, deja solo un jugador en la fila.');
    const rows=[],start=lineup(l);
    const bench=exclude(state.log,moment(l)).filter(e=>e[1]===7);
    function pick(parent,text,value){
     const s=el(el(parent,'label',text),'select');el(s,'option','—').value='';
     for(const p of roster){
      const o=el(s,'option',((state.portero?state.portero===p.key:state.roles[p.key]===2)?'POR · ':'')+name(p));o.value=p.key;
      o.disabled=disqualified(p.key)||bench.some(e=>e[0]===p.key);if(o.disabled)o.textContent+=disqualified(p.key)?' · Descalificado':' · Exclusión'
     }
     s.value=value||'';return s
    }
    for(let i=0;i<state.size;i++){
     const line=el(d,'div');line.className='slotLine';
     const a=pick(line,(i+1)+' · '+'Completo / ataque',start[i]?.[0]);
     const b=pick(line,'Defensa',start[i]?.[1]);
     if(b)button(line,'⇄',()=>{const v=a.value;a.value=b.value;b.value=v;update()}).title='Intercambiar funciones';
     rows.push([a,b])
    }
    const update=()=>{
     const used=rows.flat().filter(Boolean).map(s=>s.value).filter(Boolean);
     for(const sel of rows.flat().filter(Boolean))for(const opt of sel.options){
      if(opt.value)opt.hidden=opt.value!==sel.value&&used.includes(opt.value)
     }
    };
    d.onchange=update;update();
    const note=el(d,'p');note.setAttribute('role','alert');
    const footer=el(d,'footer');
    button(footer,'Cancelar',()=>d.close());
    button(footer,'Confirmar cambios',()=>{
     const slots=rows.map(([a,b])=>[a.value,b?.value].filter(Boolean)).filter(p=>p.length),ids=slots.flat();
     if(new Set(ids).size!==ids.length){note.textContent='Un jugador está repetido. Revisa las posiciones.';return}
     if(ids.some(k=>disqualified(k)||bench.some(e=>e[0]===k))||slots.length>state.size-bench.length){note.textContent='Revisa las exclusiones activas y las plazas disponibles.';return}
     if(slots.some(p=>p.length===2&&p.some(k=>state.portero?state.portero===k:state.roles[k]===2))){note.textContent='La portería ocupa una posición individual.';return}
     change(l,slots);d.close();floating=false;save()
    },true);
    d.showModal();if(focus>=0)rows[focus][0].focus()
   }
   function clockControls(parent,l,roster){
    const bar=el(parent,'div');bar.className='liveBar';
    const read=el(bar,'strong');
    const ready=lineup(l).length===state.size;
    const play=button(bar,l.finished?'Finalizado':l.timeout?'Fin TM':l.run?'Pausa':l.started?'Reanudar':'Empezar partido',()=>{
     if(l.timeout){l.timeout=null;l.run=Date.now()}
     else if(l.run)stop(l);
     else{l.started=true;l.run=Date.now()}
     save()
    },true);
    play.disabled=l.finished||(!l.started&&!ready)||elapsed(l)>=l.limit;
    button(bar,l.started?'Cambios · A/D':initial(),()=>editSlots(roster)).disabled=l.finished;
    for(const i of [0,1])button(bar,'TM '+(i?'rival':'Pinto')+' '+l.tm[i]+'/3',()=>{
     stop(l);l.tm[i]++;l.timeout={at:Date.now(),team:i};save()
    }).disabled=!l.run||l.tm[i]>=3;
    if(l.started&&!l.run&&!l.timeout&&!l.finished){
     button(bar,'Corregir reloj',()=>{
      const v=prompt('Tiempo transcurrido en esta parte (mm:ss)',fmt(l.ms));if(v===null)return;
      const m=/^(\d{1,2}):([0-5]\d)$/.exec(v),t=m?(+m[1]*60 + +m[2])*1000:-1;
      const min=Math.max(0,(l.changes.at(-1)?.[0]||0)-l.offset,(state.log.at(-1)?.[3]||0)-l.offset);
      if(t<min||t>l.limit)return alert('Tiempo válido entre '+fmt(Math.ceil(min/1000)*1000)+' y '+fmt(l.limit));
      l.ms=t;save()
     });
     button(bar,state.period===1?'Segunda parte':'Finalizar',()=>{
      if(!confirm(state.period===1?'¿Cerrar la primera parte y preparar la segunda?':'¿Finalizar el partido y cerrar el cronómetro?'))return;
      if(state.period===1){l.offset=l.ms;l.ms=0;state.period=2}
      else{l.finished=true;tab=2}
      save()
     })
    }
    const timers=el(parent,'div');timers.className='penalty';
    refreshClock=()=>{
     const t=elapsed(l);
     read.textContent=state.period+'ª · '+fmt(t)+(l.timeout?' · TM '+(l.timeout.team?'rival':'Pinto')+' '+fmt(Math.max(0,60000-(Date.now()-l.timeout.at))):'');
     const penalties=exclude(state.log,moment(l));
     timers.textContent=penalties.map(e=>(e[1]===7?compact(byKey.get(e[0])):'Rival')+' · '+fmt(120000+e[3]-moment(l))).join(' | ');
     const banned=roster.filter(p=>disqualified(p.key));if(banned.length)timers.textContent+=' · Descalificación: '+banned.map(compact).join(', ');
     if(l.started&&lineup(l).length+penalties.filter(e=>e[1]===7).length<state.size&&!l.finished)timers.textContent+=' · Plaza disponible en Cambios'
    };
    refreshClock()
   }
   function requestExit(){
    const l=state.live;
    if(!l?.run){box.close();return}
    if(elapsed(l)>=l.limit){stop(l);cache();box.close();return}
    if(box.querySelector('dialog[open]'))return;
    const d=el(box,'dialog');d.className='bmStats exitMatch';
    d.setAttribute('aria-label','El partido sigue en marcha');
    el(d,'h2','El partido sigue en marcha');
    const info=el(d,'strong',clockStatus(state)[1]);
    el(d,'p','Si continúas, el reloj y los tiempos de los jugadores avanzarán hasta el final de esta parte, aunque cierres la aplicación.');
    const timer=setInterval(()=>{
     info.textContent=clockStatus(state)[1];
     if(!l.run||elapsed(l)>=l.limit)d.close()
    },300);
    d.onclose=()=>{clearInterval(timer);d.remove()};
    button(d,'Pausar y salir',()=>{stop(l);dirty=true;cache();d.close();box.close()},true);
    button(d,'Continuar en segundo plano',()=>{d.close();box.close()});
    button(d,'Volver al partido',()=>d.close());
    d.showModal()
   }
   box.oncancel=e=>{if(state.live?.run){e.preventDefault();requestExit()}};
   const tick=setInterval(()=>{
    if(!box.open||!box.isConnected){clearInterval(tick);return}
    const l=state.live;if(!l||device?.review)return;
    if(l.run&&elapsed(l)>=l.limit){stop(l);const open=box.querySelector('dialog[open]');if(open){cache();open.addEventListener('close',()=>save(),{once:true})}else save()}
    if(tab===1)refreshClock?.();
    if(tab===2&&l.run){
     for(const node of box.querySelectorAll('[data-timing]'))node.textContent=breakdown(times(l,node.dataset.timing))
    }
   },300);

   function save(){
    dirty=true;notice='';cache();
    render()
   }
   function render(){
    const live=state.live;
    if(tab!==1)floating=false;
    box.classList.toggle('matchPlay',tab===1);
    const isKeeper=k=>state.portero?state.portero===k:state.roles[k]===2;
    const roster=players.filter(p=>state.roles[p.key]),gks=roster.filter(p=>isKeeper(p.key));
    if(!roster.includes(selected))selected=roster.find(p=>!gks.includes(p))||roster[0];
    if(!gks.includes(keeper))keeper=gks[0];
    const counts=Array.from({length:3},()=>Array(10).fill(0)),stats=new Map(roster.map(p=>[p.key,Array(10).fill(0)]));
    for(const [k,a,t] of state.events){counts[0][a]++;counts[t][a]++;stats.get(k)[a]++}
    const score=c=>c[0]+' – '+c[9];
    const y=box.scrollTop;box.replaceChildren();
    const top=el(box,'header');button(top,'Cerrar',requestExit);
    el(top,'small',device?'BM PINTO STATS · TABLET':demo?'BM PINTO   /   DEMOSTRACIÓN':'BM PINTO   /   ENTRENADORES');
    el(top,'h2',match.home+' · '+match.away);
    el(top,'div','Pinto   '+score(counts[0])+'   Rival').className='score';
    el(top,'small','1.ª parte   '+score(counts[1])+'     |     2.ª parte   '+score(counts[2]));
    const nav=el(box,'nav');
    ['Convocatoria','En juego','Resumen'].forEach((l,i)=>button(nav,l,()=>{tab=i;render();box.scrollTop=0},i===tab).disabled=readonly()?i!==2:i>0&&!roster.length);
    if(!demo)button(box,'Guardar partido',upload,true).disabled=saving||!roster.length||(!dirty&&revision>0);
    if(device)el(box,'p',device.status()).id='localStatus';else el(box,'p',[warning,notice,dirty?'Cambios pendientes de guardar.':''].filter(Boolean).join(' ')).setAttribute('role','status');
    if(live?.run&&tab!==1){
     const pause=button(box,'Pausar reloj',()=>{stop(live);save()},true);
     pause.title='El tiempo sigue corriendo mientras consultas esta pantalla'
    }
    if(tab===0){
     configure(roster);
     callUp(roster,live);
     button(box,'Ir al partido',()=>{tab=1;save();box.scrollTop=0},true).disabled=!roster.length
    }else if(tab===1){
     const l=state.live;
     if(l)clockControls(box,l,roster);
     const bar=el(box,'div');bar.className='actionBar';
     if(!l)for(const i of [1,2])button(bar,i+'.ª parte',()=>{state.period=i;save()},state.period===i);
     const last=state.log.at(-1);
     button(bar,'Deshacer',()=>{
      if(last[5]){
       if(l.changes.length===last[4]+2)l.changes.pop();else if(!confirm('Se anulará la sanción conservando los cambios posteriores. Revisa la alineación.'))return
      }
      state.log.pop();if(baseIndex(last[1])>=0)state.events.pop();save()
     }).disabled=!last||!!l?.finished;
     el(bar,'span',last?'Última · '+all[last[1]]+(last[1]===21?'':' · '+compact(byKey.get(last[0])))+(dorsal(last[6])?' · Rival #'+last[6]:''):'Elige jugador y acción.');
     const slots=l?lineup(l):[...gks,...roster.filter(p=>!gks.includes(p))].map(p=>[p.key]);
     const on=slots.flat().map(k=>byKey.get(k));
     if(!on.includes(selected))selected=on.find(p=>!gks.includes(p))||on[0];
     if(!on.includes(keeper))keeper=on.find(p=>gks.includes(p));
     const court=el(box,'div');court.className='court';
     const left=el(court,'div'),right=el(court,'div');left.className='playerSide';right.className='actionSide'+(floating?' shown':'');
     const grid=el(left,'div');grid.className='grid players';
     if(on.length&&(!l||l.started&&!l.finished)){
      button(left,'Cambiar portero',()=>{
       const d=el(box,'dialog');d.className='bmStats subs';d.onclose=()=>d.remove();
       el(d,'h2','¿Quién se pone en portería?');
       el(d,'p','El portero anterior pasa a campo. Para incorporar a alguien del banquillo, haz primero el cambio.');
       const grid=el(d,'div');grid.className='callGrid';
       for(const pair of slots)if(pair.length===1){
        const k=pair[0];playerButton(grid,byKey.get(k),keeper?.key===k,()=>{
         state.portero=k;state.roles[k]=2;keeper=selected=byKey.get(k);floating=false;d.close();save()
        })
       }
       button(d,'Cancelar',()=>d.close());d.showModal()
      })
     }
     if(!on.length)el(left,'p','Pulsa '+initial()+' para seleccionar la alineación.');
     for(const [idx,pair] of slots.entries()){
      const wrap=el(grid,'div');wrap.className=pair.length===2?'duo':'single';
      pair.forEach((k,j)=>{
       const p=byKey.get(k),role=pair.length===2?(j?'DEF':'ATQ'):gks.includes(p)?'POR':'';
       const b=button(wrap,(role?role+' · ':'')+compact(p),()=>{selected=p;if(gks.includes(p))keeper=p;floating=true;scrollActions=0;render()},selected===p);
       b.title=name(p);b.dataset.position=role
      });
      if(pair.length===2)button(wrap,'⇄',()=>editSlots(roster,idx)).title='Modificar pareja'
     }
     function recordAction(p,i){
      const k=p.key,t=l?moment(l):0,idx=l?l.changes.length-1:0,n=baseIndex(i);
      if(l&&(!l.started||l.finished||l.timeout))return;
      const penalty=l&&[7,17].includes(i);
      if(penalty){
       const old=lineup(l),slot=old.findIndex(pair=>pair.includes(k));
       if(slot<0)return;
       const next=old.filter((_,j)=>j!==slot);
       change(l,next)
      }
      function commit(num){
       const entry=[k,i,state.period,t,idx,!!penalty];
       if(dorsal(num))entry.push(num);
       state.log.push(entry);
       if(n>=0)state.events.push([k,n,state.period]);
       floating=false;save()
      }
      if(n===9&&state.rivals.active)chooseScorer(i,commit);else commit()
     }
     function actions(p,indices){
      const group=el(right,'div');group.className='grid';
      for(const i of indices.filter(i=>state.enabled.includes(i))){
       const count=i<10?stats.get(p.key)[i]:state.log.filter(e=>(i===21||e[0]===p.key)&&e[1]===i).length;
       const b=button(group,all[i]+' · '+count,()=>recordAction(p,i),i===0||i===8);
       b.dataset.action=i;b.disabled=!!l&&(!l.started||l.finished||!!l.timeout)
      }
     }
     if(selected){
      const dismiss=button(right,'Cerrar acciones',()=>{floating=false;render()});dismiss.className='dismiss';
      el(right,'h3',name(selected));
      if(gks.includes(selected))actions(selected,[8,9,26,27,18,19,23]);
      actions(selected,[0,24,25,1,2,3,4,5,6,7,10,11,12,13,14,15,16,17,20,22,21]);
      if(keeper!==selected&&keeper){
       el(right,'h3','Portería · '+compact(keeper));
       for(const p of on.filter(x=>gks.includes(x)))button(right,compact(p),()=>{keeper=p;render()},keeper===p);
       actions(keeper,[8,9,26,27,18,19,23])
      }else if(!keeper)el(right,'p','Asigna portería para anotar paradas y goles rivales.')
     }
     left.scrollTop=scrollPlayers;right.scrollTop=scrollActions;
     left.onscroll=()=>scrollPlayers=left.scrollTop;right.onscroll=()=>scrollActions=right.scrollTop
    }else{
     const situations=new Map();
     if(!live&&!readonly())button(box,'Finalizar partido',()=>{if(confirm('¿Cerrar definitivamente las estadísticas de este partido?')){state.finished=true;save()}});
     const lines=[match.home+' · '+match.away,'Pinto '+score(counts[0])+' Rival','Parciales '+counts.slice(1).map(score).join(' / ')];
     const pct=(a,b)=>a+b?Math.round(100*a/(a+b))+'%':'—';
     const c=counts[0];
     lines.push('Acierto '+pct(c[0],c[1])+' · Paradas '+pct(c[8],c[9]));
     el(box,'h3',lines[3]);el(box,'p',live?'Tiempo por función sin ponderación. MVP por 50 minutos de configuración activa.':'MVP por 50 minutos. Introduce los minutos de juego para entrar en la clasificación.');
     if(live){
      const teamLine=breakdown(times(live,null));
      el(box,'p',teamLine).dataset.timing='';lines.push(teamLine);
      const report=el(box,'details');el(report,'summary','Parciales, combinaciones y evolución');
      for(const row of liveReport(state,byKey,situations)){el(report,'p',row);lines.push(row)}
     }
     for(const line of opponentLines(state)){el(box,'p',line);lines.push(line)}
     const teamExtras=extraText(state.log);if(teamExtras){el(box,'p',teamExtras);lines.push(teamExtras)}
     const ranking=[],reportRows=[];
     for(const p of roster){
      const a=stats.get(p.key),[g,f,h,r,l,u,v,x,s,b]=a,m=live?sum(times(live,p.key))/60000:state.minutes[p.key]||0;
      const base=(state.roles[p.key]===2?3*s-b+5*(s>=3&&s>=.6*(s+b)):0)+3*g+2*h+r+2*u-f-l-2*v-2*x+5*(g+f>=3&&g>=.6*(g+f));
      const entry={key:p.key,name:name(p),gk:state.roles[p.key]===2,a,m,base,rating:m?base*50/m:0};reportRows.push(entry);
      if(m)ranking.push([name(p),base*50/m]);
      if(live){
       const own=state.log.filter(e=>[0,9].includes(baseIndex(e[1]))&&live.changes[e[4]]?.[1].some(pair=>pair.includes(p.key)));
       const diff=own.reduce((n,e)=>n+(baseIndex(e[1])===0?1:-1),0);
       entry.diff=diff;entry.time=times(live,p.key);
       const line=name(p)+' · '+breakdown(times(live,p.key))+' · Balance en configuración '+(diff>0?'+':'')+diff;
       el(box,'h3',name(p));el(box,'p',breakdown(times(live,p.key))).dataset.timing=p.key;el(box,'p','Balance en configuración '+(diff>0?'+':'')+diff);lines.push(line)
      }else{
      const row=el(box,'label',name(p)+' · min'),input=el(row,'input');
      input.disabled=!!readonly();input.type='number';input.min=0;input.max=120;input.value=m;
      input.onchange=()=>{if(input.checkValidity()){state.minutes[p.key]=Number(input.value);save()}else input.reportValidity()};
      }
      const extras=extraText(state.log,p.key);
      const detail=a.map((n,i)=>n?labels[i]+' '+n:'').filter(Boolean).join(' · ')||'Sin acciones';
      el(box,'p',detail+(extras?' · '+extras:''));lines.push(name(p)+(live?'':' ('+m+' min)')+' '+detail+' '+extras)
     }
     ranking.sort((a,b)=>b[1]-a[1]);
     el(box,'h3','Clasificación MVP');lines.push('MVP por 50 min');
     for(const [n,v] of ranking){const line=n+' · '+v.toFixed(1);lines.push(line);el(box,'p',line)}
     function download(blob,extension){
      const a=el(box,'a');a.download='BM-Pinto-'+match.date+'-'+(live?'En-vivo':'Basico')+'.'+extension;
      a.href=URL.createObjectURL(blob);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
     }
     button(box,'Descargar resumen PDF',()=>download(matchPDF({...match,name:match.name||team.name,season:match.season||season},state,reportRows,counts,pct,situations),'pdf'),true).disabled=!!live?.run;
     button(box,'Descargar TXT',()=>download(new Blob([lines.join('\n')],{type:'text/plain;charset=utf-8'}),'txt')).disabled=!!live?.run;
     el(box,'p','Los informes incluyen nombres y estadísticas sin cifrar.');
     if(live?.run)el(box,'p','Pausa el reloj para actualizar el informe y descargarlo.')
    }
    box.scrollTop=y
   }
   render()
  }catch{status.textContent='No se pudieron cargar la plantilla o las estadísticas. Vuelve a entrar en el equipo.'}
 }
 window.BMStats={review,clockStatus,elapsed,validLive,teamHistory:k=>{teamKey=k;return history()},tablet:(m,d)=>start(m,m,m.players,d),attach:(card,e,t)=>button(card,'Estadísticas',()=>start(e,t)),demo:()=>start({id:1,date:'demo',home:'BM Pinto',away:'Equipo visitante'},{id:1},['Alex','Dani','Cris','Noa','Sol','Andrea','Martín','Lucía'].map((name,i)=>({name,key:'p'+i,dorsal:i+1})))}
})();
