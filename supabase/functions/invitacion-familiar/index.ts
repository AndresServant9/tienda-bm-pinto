import nodemailer from 'npm:nodemailer@7';
import {dispatch} from './mail.mjs';

Deno.serve(async req=>{
  const secret=Deno.env.get('FAMILY_INVITE_CRON_SECRET');
  if(req.method!=='POST'||!secret||req.headers.get('x-family-cron')!==secret)return new Response(null,{status:403});
  const base=Deno.env.get('SUPABASE_URL'), key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const user=Deno.env.get('ORDER_SMTP_USER'),pass=Deno.env.get('ORDER_SMTP_PASSWORD');
  if(!base||!key||!user||!pass)return new Response(null,{status:503});
  const rpc=async(body:Record<string,unknown>)=>{
    const response=await fetch(base+'/rest/v1/rpc/bm_pinto_invite_mail_260',{
      method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},
      body:JSON.stringify(body),signal:AbortSignal.timeout(7000)
    });
    if(!response.ok)throw Error('Servicio no disponible');
    return await response.json();
  };
  try{
    const transport=nodemailer.createTransport({host:'smtp.gmail.com',port:465,secure:true,
      auth:{user,pass},connectionTimeout:8000,socketTimeout:12000});
    await dispatch(rpc,(mail:Record<string,string>)=>transport.sendMail({...mail,from:{name:'Club Balonmano Pinto',address:user}}));
    return new Response(null,{status:204});
  }catch{return new Response(null,{status:503});}
});
