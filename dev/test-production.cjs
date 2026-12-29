'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{JSDOM}=require('jsdom');
const root=path.resolve(__dirname,'..');
for(const file of fs.readdirSync(root).filter(x=>x.endsWith('.html'))){
 const html=fs.readFileSync(path.join(root,file),'utf8'),dom=new JSDOM(html);
 assert.equal(dom.window.document.querySelectorAll('script[src="dev-guard.js"]').length,0,'guarda de demostracion en '+file);
 for(const element of dom.window.document.querySelectorAll('script[src],link[rel=stylesheet]')){
  const value=element.getAttribute('src')||element.getAttribute('href');
  if(!value||/^(https?:|data:|\/\/)/.test(value))continue;
  assert.ok(fs.existsSync(path.join(root,value.split('?')[0].replace(/^\//,''))),'recurso ausente '+file+' '+value);
 }
 const doc=dom.window.document;
 if(file==='index.html'){
  const scripts=[...doc.scripts].map(el=>el.getAttribute('src')?.split('?')[0]);
  assert.equal(scripts.filter(src=>src==='/club-tienda.js').length,1);
  assert.ok(scripts.indexOf('/club-store.js')>scripts.indexOf('/club-tienda.js'));
  for(const id of ['grid','productForm','cart','checkoutForm','checkoutSubmit','cartButton']){
   assert.equal(doc.querySelectorAll('#'+id).length,1,id);
  }
 }
 for(const script of doc.scripts)assert.ok(script.src||!script.textContent.trim(),'Script incrustado en '+file);
 dom.window.close();
}
const headers=fs.readFileSync(path.join(root,'_headers'),'utf8');
assert.match(headers,/connect-src 'self' https:\/\/dfwnzfznhnkcqrdcydnx\.supabase\.co;/);
assert.match(headers,/frame-ancestors 'none'/);assert.match(headers,/object-src 'none'/);
assert.ok(headers.includes("script-src 'self';"),'Solo se permiten scripts locales');
console.log('PASS: recursos publicados, estructura de tienda y CSP de producción.');
