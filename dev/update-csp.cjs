/* Mantiene los hashes de los scripts inline sin permitir unsafe-inline. */
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto'),{JSDOM}=require('jsdom');
const root=path.resolve(__dirname,'..'),hashes=new Set();
for(const name of fs.readdirSync(root).filter(n=>n.endsWith('.html'))){
 const dom=new JSDOM(fs.readFileSync(path.join(root,name),'utf8'));
 for(const script of dom.window.document.scripts)if(!script.src&&script.textContent.trim())hashes.add("'sha256-"+createHash('sha256').update(script.textContent).digest('base64')+"'");
 dom.window.close();
}
const target=path.join(root,'_headers');
fs.writeFileSync(target,fs.readFileSync(target,'utf8').replace(/script-src [^;]+;/,["script-src","'self'",...hashes].join(' ')+';'));
console.log('CSP: '+hashes.size+' scripts inline autorizados por hash.');
