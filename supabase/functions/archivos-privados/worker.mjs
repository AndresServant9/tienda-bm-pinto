// No object name or completion digest is ever accepted from the HTTP caller.
export function worker(base,key) {
 const headers={apikey:key,Authorization:'Bearer '+key}
 const fail=status=>new Response(null,{status})
 return async req=>{
  if(req.method!=='POST')return fail(405)
  const ticket=req.headers.get('x-ticket')||''
  const action=req.headers.get('x-action')||''
  const stamp=Number(req.headers.get('x-stamp'))
  if(!/^[a-f0-9]{64}$/.test(ticket)||!Number.isSafeInteger(stamp)||Math.abs(Date.now()/1000-stamp)>120||
     !/^(move|backup\/[a-f0-9-]{36})$/.test(action))return fail(403)
  const rpc=async(extra={})=>{
   const r=await fetch(base+'/rest/v1/rpc/bm_pinto_worker_244',{method:'POST',
    headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({ticket,stamp,action,...extra})})
   if(!r.ok)throw Error(r.status===403?'denied':'rpc')
   return r.json()
  }
  const storage=base+'/storage/v1/object/'
  try {
   let moved=0
   for(let i=0;i<8;i++){
    const item=await rpc()
    if(!item.path)break
    if(!/^(cuota|socio|foto)\/[a-f0-9-]{36}$/.test(item.path))return fail(409)
    const path='bm-pinto-privados/'+item.path
    const download=()=>fetch(storage+'authenticated/'+path,{headers,cache:'no-store',redirect:'error'})
    if(action.startsWith('backup/')){
     const r=await download()
     return r.ok?new Response(r.body,{headers:{'Cache-Control':'private, no-store','Content-Type':'application/octet-stream'}}):fail(502)
    }
    const bytes=Uint8Array.from(atob(item.data),c=>c.charCodeAt(0))
    const upload=await fetch(storage+path,{method:'POST',headers:{...headers,'Content-Type':item.mime,'x-upsert':'false','cache-control':'max-age=0'},body:bytes})
    if(!upload.ok&&![400,409].includes(upload.status))return fail(502)
    const r=await download()
    if(!r.ok)return fail(502)
    const copy=new Uint8Array(await r.arrayBuffer())
    if(copy.length!==bytes.length||!bytes.every((b,j)=>b===copy[j]))return fail(409)
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',copy)),b=>b.toString(16).padStart(2,'0')).join('')
    if(digest!==item.hash)return fail(409)
    const result=await rpc({path:item.path,digest})
    moved+=result.moved
   }
   return Response.json({moved})
  }catch(e){return fail(e.message==='denied'?403:502)}
 }
}
