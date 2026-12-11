/* Solo el servidor local de ensayo sustituye club-auth.js por este archivo. */
(() => {
 'use strict';
 const allowed=['admin','management','store','coach','family'],candidate=new URLSearchParams(location.search).get('role'),role=allowed.includes(candidate)?candidate:'management',listeners=[];
 let session={user:{id:role,email:role+'@example.test'},access_token:'demo-'+role};
 async function authorized(route,args={}){const response=await fetch(route,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer demo-'+(session?role:'guest')},body:JSON.stringify(args)});const result=await response.json();if(!response.ok){const error=Error(result.message);error.code=result.code;throw error;}return result;}
 window.ClubAuth={current:()=>session,getSession:async()=>session,subscribe:fn=>listeners.push(fn),isAdmin:async()=>role==='admin',canManageClub:async()=>session&&['admin','management'].includes(role),authorized,emailVerification:()=>null,signOut:async()=>{session=null;listeners.forEach(fn=>fn(null));},signIn:async()=>{session={user:{id:role,email:role+'@example.test'},access_token:'demo-'+role};listeners.forEach(fn=>fn(session));}};
 const notice=document.createElement('p');notice.className='form-message';notice.textContent='ENSAYO LOCAL · Personas y documentos ficticios. Rol: '+role+'. ';
 for(const r of allowed){const link=document.createElement('a');link.href='/datos-jugadores?role='+r;link.textContent=r+' ';notice.append(link);}document.querySelector('main').prepend(notice);
})();
