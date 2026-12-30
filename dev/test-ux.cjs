const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
const root=path.resolve(__dirname,'..'),tick=()=>new Promise(r=>setTimeout(r,10));
(async()=>{
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
 assert.ok(Buffer.byteLength(html)<200000,'HTML ligero');assert.ok(!html.includes('Socios · ejemplo'));
 const dom=new JSDOM(html,{url:'https://example.test/',runScripts:'outside-only',pretendToBeVisual:true});const w=dom.window,d=w.document;let session=null,admin=false,coach=false;const listeners=[];
 w.fetch=async()=>{throw Error('Sin red en esta prueba');};w.HTMLElement.prototype.scrollIntoView=function(){};
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
 w.ClubAuth={current:()=>session,getSession:async()=>session,isAdmin:async()=>admin,subscribe:fn=>listeners.push(fn),authorized:async(route)=>route.endsWith('my_club_roles')?{coach}:[],emailVerification:()=>null};
 try{
   vm.runInContext(fs.readFileSync(path.join(root,'club-tienda.js'),'utf8'),dom.getInternalVMContext());
   for(const file of ['transferencias.js','club-shell.js','club-store.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),dom.getInternalVMContext());
   await tick();
   assert.equal(d.querySelector('.club-navigation').hidden,true,'invitado sin pestañas privadas');
   assert.equal(d.querySelectorAll('.club-account-bar').length,1);assert.ok(d.querySelector('header .club-account-bar'));
   const cards=[...d.querySelectorAll('#grid .card')];assert.ok(cards.length>8);
   let unavailable=false;for(const card of cards){if(card.querySelector('button:disabled'))unavailable=true;else if(card.querySelector('button'))assert.equal(unavailable,false,'disponibles primero');}
   const search=d.querySelector('.club-catalog-search input');search.value='portero';search.dispatchEvent(new w.Event('input'));assert.equal(cards.filter(c=>!c.hidden).length,2);
   search.value='sin coincidencias XYZ';search.dispatchEvent(new w.Event('input'));assert.equal(cards.filter(c=>!c.hidden).length,0);assert.match(d.querySelector('.club-catalog-status').textContent,/No hay prendas/);
   search.value='';search.dispatchEvent(new w.Event('input'));
   d.querySelector('[data-product="4"]').click();assert.equal(d.querySelector('#product').open,true);assert.ok(d.querySelector('#variant [name=printName]'));
   assert.ok(!d.querySelector('#productDesc').textContent.includes('muestra pendientes'));
   assert.ok(!d.querySelector('#product a[href="/socios"]'));
   assert.ok(d.querySelector('#product .price-member strong') && d.querySelector('#product .price-note strong'));
   assert.ok(d.querySelector('#cart a[href="/socios"]') && d.querySelector('.hero a[href="/socios"]'));
   const product=d.querySelector('#productForm');
   for(const [id,names] of [[0,['sizeTop','sizeBottom']],[4,['size']]]){
     d.querySelector('[data-product="'+id+'"]').click();
     const fields=names.map(name=>product.elements.namedItem(name));
     const notices=names.map(name=>d.getElementById(name+'-error'));
     assert.ok(notices.every(note=>note.hidden));
     product.requestSubmit();
     assert.ok(notices.every(note=>!note.hidden));
     assert.equal(d.activeElement,fields[0]);
     for(const [i,field] of fields.entries()){
       assert.equal(field.getAttribute('aria-invalid'),'true');
       field.value='S';
       field.dispatchEvent(new w.Event('change',{bubbles:true}));
       assert.ok(notices[i].hidden);
       assert.equal(field.hasAttribute('aria-invalid'),false);
       if(i+1<fields.length)assert.equal(notices[i+1].hidden,false);
     }
   }
   product.querySelector('[name=printName]').value='ENSAYO';
   product.requestSubmit();
   assert.match(d.querySelector('#cartButton').textContent,/1/,'se añade al carrito local');
   session={access_token:'only-local',user:{id:'local-user',email:'persona@example.test',user_metadata:{full_name:'Persona ficticia'}}};
   for(const fn of listeners)await fn(session);await tick();
   assert.equal(d.querySelector('.club-navigation').hidden,false);assert.equal(d.querySelector('.club-admin-options').hidden,true,'usuario sin opciones admin');
   assert.equal(d.querySelector('.club-account-menu').hidden,false);
   assert.equal(d.querySelector('[data-coach-link]').hidden,true);
   coach=true;for(const fn of listeners)await fn(session);await tick();assert.equal(d.querySelector('[data-coach-link]').hidden,false);assert.equal(d.querySelector('.club-admin-options').hidden,true);
   coach=false;for(const fn of listeners)await fn(session);await tick();assert.equal(d.querySelector('[data-coach-link]').hidden,true);
   d.getElementById('checkoutForm').elements.recipient.value='Persona de compra';d.getElementById('checkoutForm').elements.recipient.dispatchEvent(new w.Event('input'));d.getElementById('transferReference').textContent='BMP-FICTICIO';await tick();const bank=d.querySelector('#checkoutTransfer .transfer-details');assert.ok(bank);assert.match(bank.textContent,/TIENDA/);assert.match(bank.textContent,/Persona de compra/);assert.match(bank.textContent,/BMP-FICTICIO/);assert.equal(d.getElementById('transferReference').textContent,'BMP-FICTICIO','Se conserva la referencia usada por el servidor');
   const headers=fs.readFileSync(path.join(root,'_headers'),'utf8');
   assert.ok(headers.includes("script-src 'self';") && !d.querySelector('script:not([src])'),'Tienda sin scripts incrustados');
   assert.equal(d.querySelector('.hero .club-motto')?.textContent,'#ContigoSomosMasGrandes');
   const assets=new Set([...fs.readFileSync(path.join(root,'club-tienda.js'),'utf8').matchAll(/\/assets\/catalogo\/(?:normalizadas\/)?[\w-]+\.(?:png|jpg|webp|svg)/g)].map(m=>m[0]));
   assert.ok(assets.size>=20,'imágenes distintas del catálogo');
   for(const asset of assets)assert.equal(fs.readFileSync(path.join(root,asset.slice(1))).toString('ascii',8,12),'WEBP',asset);
   for(const name of ['pack-recto','pack-slim'])assert.ok(assets.has('/assets/catalogo/normalizadas/'+name+'.webp'),name);
   for(const asset of assets)assert.ok(fs.statSync(path.join(root,asset.slice(1))).size>0,'imagen incluida');
   console.log('PASS UX tienda: sesión invitado/usuario, una cabecera, disponibles primero, búsqueda, portero, carrito local, imágenes y CSP.');
 }finally{dom.window.close();}
 const membership=new JSDOM(fs.readFileSync(path.join(root,'socios.html'),'utf8'),{url:'https://example.test/socios',runScripts:'outside-only'});const m=membership.window;
 try{
   m.ClubAuth={current:()=>({user:{email:'adulto@example.test',user_metadata:{full_name:'Adulto ficticio',phone:'600000000'}}}),subscribe:()=>{}};m.ClubCampaign={load:async()=>({membership:{season:'2026/2027',membershipFee:35}})};
   m.eval(fs.readFileSync(path.join(root,'socios.js'),'utf8'));
   await tick();
   m.document.querySelector('#useMemberAccount').click();const form=m.document.querySelector('#profile');assert.equal(form.elements.email.value,'adulto@example.test');assert.equal(form.elements.identifier.value,'');
   assert.equal(m.document.querySelector('#useOtherMember'),null);
   assert.match(m.document.querySelector('#useMemberAccount').textContent,/Rellenar con mis datos/);
   console.log('PASS UX socios: relleno de cuenta opcional, sin botón ambiguo ni copia de DNI.');
 }finally{membership.window.close();}
 for(const [html,script] of [['socios.html','socios.js'],['inscripciones.html','inscripcion.js']]){
   const page=new JSDOM(fs.readFileSync(path.join(root,html),'utf8'),{url:'https://example.test/'+html,runScripts:'outside-only'});
   try{
     const w=page.window;
     w.AbortSignal=AbortSignal;
     w.fetch=async()=>{throw new TypeError('Sin red en esta prueba');};
     for(const file of ['temporada-club.js',script])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),page.getInternalVMContext());
     await tick();
     const alert=w.document.querySelector('.club-load-error[role=alert]');
     assert.ok(alert,html+' muestra el recuadro de error compartido');
     assert.equal(alert.querySelector('button').textContent,'Reintentar');
     assert.equal(alert.querySelector('button').type,'button');
   }finally{page.window.close();}
 }
 for(const name of fs.readdirSync(root).filter(n=>n.endsWith('.html'))){
   const page=new JSDOM(fs.readFileSync(path.join(root,name),'utf8'),{url:'https://example.test/'+name,runScripts:'outside-only'}),w=page.window;
   if(!w.document.querySelector('header.club-header')){page.window.close();continue;}
   try{w.ClubAuth={current:()=>null,getSession:async()=>null,subscribe:()=>{}};w.eval(fs.readFileSync(path.join(root,'club-shell.js'),'utf8'));await tick();
     assert.ok(w.document.querySelector('header .club-identity h1'),'título dentro de cabecera: '+name);
     assert.equal(w.document.querySelectorAll('.club-account-bar').length,1);
     if(name==='ficha-jugador.html')assert.ok(w.document.querySelector('.club-identity #playerAvatar'));
   }finally{page.window.close();}
 }
 console.log('PASS UX cabeceras: título, cuenta y avatar conservados en todas las pantallas.');
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
