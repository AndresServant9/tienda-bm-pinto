// Las rutas públicas estáticas siguen fuera del Worker mediante _routes.json.
// Los archivos de desarrollo, SQL y código de servidor no son recursos de la app.
const privateFolders=new Set(['dev','sql','supabase','release','functions','lib','node_modules','.dev-data','.git','.github']);
const privateFiles=new Set(['package.json','package-lock.json','README.md','dev-guard.js']);
export function onRequest(context){
 let path;
 try{path=decodeURIComponent(new URL(context.request.url).pathname).replaceAll('\\','/');}
 catch{return new Response('Página no encontrada',{status:404});}
 const name=path.split('/').filter(Boolean)[0]||'';
 if(privateFolders.has(name)||privateFiles.has(name))return new Response('Página no encontrada',{
  status:404,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex'}
 });
 return context.next();
}
