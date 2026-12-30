// Pages es el único emisor de sesiones de invitado. La clave nunca se sirve al cliente.
const encoder=new TextEncoder();
const hex=bytes=>Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
const cookie='__Host-pinto-compra';
const headers={'Cache-Control':'private, no-store','Content-Type':'application/json'};

export async function onRequestPost({request,env}) {
  const origin=new URL(request.url).origin;
  if(request.headers.get('Origin')!==origin || request.headers.get('X-Pinto-Checkout')!=='1')
    return new Response(null,{status:403,headers});
  const ip=request.headers.get('CF-Connecting-IP');
  const {CHECKOUT_SECRET_267:secret,SUPABASE_URL:base,SUPABASE_PUBLISHABLE_KEY:apikey}=env;
  const probe=request.headers.get('X-Pinto-Probe')==='1';
  const unavailable=stage=>new Response(null,{status:503,headers:probe?{...headers,'X-Pinto-Stage':stage}:headers});
  if(!ip || !secret || secret.length<32 || !base || !apikey)return unavailable('configuration');
  let stage='signature',timer;
  try {
    const key=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
    const sign=async text=>hex(await crypto.subtle.sign('HMAC',key,encoder.encode(text)));
    const value=(request.headers.get('Cookie')||'').split(';').map(c=>c.trim()).find(c=>c.startsWith(cookie+'='))?.slice(cookie.length+1);
    let id;
    if(/^[a-f0-9]{64}\.[a-f0-9]{64}$/.test(value)){
      const [candidate,mac]=value.split('.');
      if(await crypto.subtle.verify('HMAC',key,Uint8Array.from(mac.match(/../g),b=>parseInt(b,16)),encoder.encode('cookie:'+candidate)))id=candidate;
    }
    const responseHeaders=new Headers(headers);
    if(!id){
      id=hex(crypto.getRandomValues(new Uint8Array(32)));
      responseHeaders.set('Set-Cookie',cookie+'='+id+'.'+await sign('cookie:'+id)+'; Secure; HttpOnly; SameSite=Lax; Path=/');
    }
    if(probe) id='0'.repeat(64);
    const network=await sign('network:'+ip);
    const time=Math.floor(Date.now()/1000);
    const auth=request.headers.get('Authorization');
    stage='connection';
    const controller=new AbortController();
    timer=setTimeout(()=>controller.abort(),10000);
    const rpc=await fetch(new URL('/rest/v1/rpc/bm_pinto_start_checkout_267',base).href,{
      method:'POST',redirect:'manual',signal:controller.signal,
      headers:{apikey,'Content-Type':'application/json',...(auth?{Authorization:auth}:{})},
      body:JSON.stringify({p_session:id,p_network:network,p_time:time,
        p_signature:await sign('start:'+time+':'+id+':'+network)})
    });
    if(!rpc.ok && probe)return unavailable('upstream-'+rpc.status);
    if(!rpc.ok)return new Response(null,{status:rpc.status===401?401:503,headers:responseHeaders});
    stage='response';
    const result=await rpc.json();
    if(probe) return new Response(null,{status:result.ready===true?204:503,headers});
    if(Number.isInteger(result.retry)&&result.retry>0){
      responseHeaders.set('Retry-After',String(result.retry));
      return new Response(null,{status:429,headers:responseHeaders});
    }
    if(!/^[a-f0-9]{64}$/.test(result.code))throw Error();
    if(/^T-\d{6,19}$/.test(result.payment_reference)) responseHeaders.set('X-Pinto-Payment',result.payment_reference);
    return new Response(JSON.stringify(result.code),{headers:responseHeaders});
  }catch{return unavailable(stage);}
  finally{clearTimeout(timer);}
}
