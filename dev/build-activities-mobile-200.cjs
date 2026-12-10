const fs=require('node:fs/promises'),path=require('node:path'),{seedActivities}=require('./seed-activities-200.cjs'),{users}=require('./test-activities-200.cjs');
(async()=>{const env=await seedActivities(),{db,as,q,home,detail}=env;try{
 const data={};for(const role of ['family','coach','admin']){await as(users[role]);const h=await home(),details={},bills={};for(const a of h.activities){details[a.id]=await detail(a.id);for(const p of details[a.id].parties)if(p.own||h.admin)bills[p.id]=(await q('select public.bm_pinto_activity_bill_200($1) data',[p.id]))[0].data;}data[role]={home:h,details,bills};}
 await as(users.admin);data.directory=(await q("select public.bm_pinto_activity_directory_200('ejemplo') data"))[0].data;
 const root=path.resolve(__dirname,'..'),out=path.join(root,'.dev-data/mobile-200');await fs.mkdir(out,{recursive:true});
 let html=await fs.readFile(path.join(root,'actividades.html'),'utf8');html=html.replace('club-auth.js?v=187','demo-actividades-auth.js?v=200').replace('<script src="club-shell.js?v=200" defer></script>','').replace('<link rel="manifest" href="/manifest.webmanifest">','').replace('actividades.js?v=200','demo-actividades-ui.js?v=200').replace('actividades.css?v=200','demo-actividades.css?v=200').replace('<title>Actividades','<meta http-equiv="Content-Security-Policy" content="connect-src &apos;none&apos;; form-action &apos;none&apos;"><title>Vista previa · Actividades');
 const script='window.ACTIVITY_DEMO_DATA='+JSON.stringify(data)+';\n'+await fs.readFile(path.join(__dirname,'activities-mobile-auth-200.js'),'utf8');
 if(/@(gmail|hotmail|outlook)\./i.test(script))throw Error('La demo solo puede contener correos ficticios');
 const ui=(await fs.readFile(path.join(root,'actividades.js'),'utf8')).replace('https://dfwnzfznhnkcqrdcydnx.supabase.co','https://preview.invalid').replace('sb_publishable_U3568BhgdgCt7ysDU5l1CA_1CenKkjU','demo-no-api-key');
 for(const [file,body]of [['demo-actividades.html',html],['demo-actividades-auth.js',script],['demo-actividades-ui.js',ui],['demo-actividades.css',await fs.readFile(path.join(root,'actividades.css'),'utf8')]])await fs.writeFile(path.join(out,file),body);
 console.log(JSON.stringify({folder:out,files:4,bytes:script.length,roles:Object.keys(data).filter(x=>x!=='directory')}));
}finally{await db.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
