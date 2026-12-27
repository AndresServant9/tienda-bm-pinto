import {worker} from '../supabase/functions/archivos-privados/worker.mjs'
import {createHash,randomUUID} from 'node:crypto'
import {strict as assert} from 'node:assert'
const data=Buffer.alloc(512*1024,65)
const hash=createHash('sha256').update(data).digest('hex')
const paths=Array.from({length:230},(_,i)=>['cuota','socio','foto'][i%3]+'/'+randomUUID())
const queue=new Set(paths),storage=new Map()
const base='https://local.invalid'
const w=worker(base,'test')
let failed=true,completed=0,deferred=0
global.fetch=async (url,opt)=>{
 assert(url.startsWith(base+'/'))
 if(url.includes('/rpc/')){
  const q=JSON.parse(opt.body)
  if(q.action.startsWith('backup/'))return Response.json({path:paths[0]})
  if(q.path){
   assert.equal(q.digest,hash)
   assert(!failed||!paths.slice(0,4).includes(q.path))
   completed++
   return Response.json({moved:1})
  }
  const key=queue.values().next().value
  if(!key)return Response.json({})
  queue.delete(key)
  return Response.json({path:key,hash,mime:'application/pdf',data:data.toString('base64')})
 }
 const key=url.split('bm-pinto-privados/')[1]
 if(opt.method==='POST'){
  if(failed&&key===paths[1])return new Response(null,{status:503})
  if(storage.has(key))return new Response(null,{status:409})
  storage.set(key,opt.body)
  return new Response()
 }
 if(failed&&key===paths[0])return new Response('incorrecto')
 if(failed&&key===paths[2])throw Error('timeout')
 if(failed&&key===paths[3])return new Response(Buffer.alloc(data.length,66))
 return new Response(storage.get(key))
}
function run(action='move'){
 return w(new Request(base,{method:'POST',headers:{'x-action':action,'x-stamp':String(Math.floor(Date.now()/1000)),'x-ticket':'1'.repeat(64)}}))
}
for(let i=0;i<29;i++){
 const response=await run()
 assert.equal(response.status,200)
 const report=await response.json()
 if(!i)assert.deepEqual(report,{moved:4,deferred:4})
 deferred+=report.deferred
}
assert.equal(deferred,4)
assert.equal(completed,226)
assert.equal(queue.size,0)
failed=false
for(const key of paths.slice(0,4))queue.add(key)
assert.deepEqual(await (await run()).json(),{moved:4,deferred:0})
assert.equal(storage.size,230)
assert.equal(completed,230)
assert.deepEqual(await (await run()).json(),{moved:0,deferred:0})
const backup=await run('backup/'+randomUUID())
assert.deepEqual(Buffer.from(await backup.arrayBuffer()),data)
console.log('PASS 230 files, 4 failures isolated and recovered, no duplicates, backup intact')
