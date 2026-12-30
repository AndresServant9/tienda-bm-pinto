import nodemailer from 'npm:nodemailer@7';
import {randomInt} from 'node:crypto';

const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'apikey, content-type',
  'Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'};
const reply=(status:number,id:string|null=null)=>Response.json({id},{status,headers});
Deno.serve(async req=>{
  if(req.method==='OPTIONS')return new Response(null,{headers});
  if(req.method!=='POST'||!req.headers.get('content-type')?.startsWith('application/json'))return reply(400);
  const base=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const user=Deno.env.get('ORDER_SMTP_USER'),pass=Deno.env.get('ORDER_SMTP_PASSWORD');
  if(!base||!key||!user||!pass)return reply(503);
  try{
    const {email,doc}=await req.json();
    if(typeof email!=='string'||email.length>254||!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email)
      || typeof doc!=='string'||!/^(?:[0-9]{8}|[XYZ][0-9]{7})[A-Z]$/.test(doc))return reply(400);
    const code=String(randomInt(10000000,100000000));
    // La emisión no consulta el padrón. Solo se envía al correo indicado, sin datos personales.
    const response=await fetch(base+'/rest/v1/rpc/bm_pinto_issue_signup_266',{
      method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},
      body:JSON.stringify({p_mail:email,p_doc:doc,p_code:code}),signal:AbortSignal.timeout(6000)
    });
    if(!response.ok)return reply(503);
    const id=await response.json();
    if(!id)return reply(429);
    const smtp=nodemailer.createTransport({host:'smtp.gmail.com',port:465,secure:true,
      auth:{user,pass},connectionTimeout:8000,socketTimeout:10000});
    await smtp.sendMail({from:{name:'Club Balonmano Pinto',address:user},to:email,
      subject:'Confirma tu correo para el alta de socio',
      text:'Introduce el código '+code+' en el formulario del club. Caduca en 10 minutos. No lo compartas. Si no has solicitado el alta, ignora el mensaje.'});
    return reply(200,id);
  }catch{return reply(503);}
});
