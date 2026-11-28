// Preparada para despliegue posterior: genera el PDF autorizado, sin enviar correo.
import {PDFDocument,StandardFonts,rgb} from 'npm:pdf-lib@1.17.1';
Deno.serve(async request=>{
 const origin=request.headers.get('origin')||'',allowed=origin==='https://tienda-bm-pinto.pages.dev',headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin',...(allowed?{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info','Access-Control-Allow-Methods':'POST,OPTIONS'}:{})};
 const reply=(status:number,message:string)=>new Response(JSON.stringify({message}),{status,headers});
 if(request.method==='OPTIONS')return new Response(null,{status:allowed?204:403,headers});
 if(request.method!=='POST'||!allowed)return reply(403,'Origen no permitido.');
 const authorization=request.headers.get('authorization'),apikey=request.headers.get('apikey'),url=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 if(!authorization||!apikey)return reply(401,'Inicia sesión.');if(!url||!key)return reply(503,'Descarga no configurada.');
 try{
  const {id}=await request.json();if(typeof id!=='string'||!/^[0-9a-f-]{36}$/i.test(id))return reply(400,'Solicitud incorrecta.');
  const check=await fetch(url+'/rest/v1/rpc/bm_pinto_member_card_for_download',{method:'POST',headers:{authorization,apikey,'Content-Type':'application/json'},body:JSON.stringify({p_id:id})});
  if(!check.ok)return reply(403,'Carné no disponible para esta cuenta.');const card=await check.json();if(!/^20\d\d\/20\d\d$/.test(card.season))throw Error();
  const template=await fetch(url+'/storage/v1/object/authenticated/bm-pinto-plantillas-socios/plantilla-carne-socio-'+card.season.slice(0,4)+'-oficial.pdf',{headers:{apikey:key,authorization:'Bearer '+key}});if(!template.ok)return reply(503,'La plantilla de esta temporada todavía no está disponible.');
  const pdf=await PDFDocument.load(await template.arrayBuffer()),page=pdf.getPage(0),font=await pdf.embedFont(StandardFonts.HelveticaBold),validity=new Intl.DateTimeFormat('es-ES',{dateStyle:'long',timeZone:'UTC'}).format(new Date(card.valid_until+'T12:00:00Z'));
  const safe=(value:string)=>[...String(value).slice(0,120)].map(c=>{try{font.encodeText(c);return c;}catch{return '?';}}).join('');
  for(const [text,baseline] of [[safe(card.name),323],['DOCUMENTO REGISTRADO',352],[validity,382]] as const){const size=Math.min(12,222/font.widthOfTextAtSize(text,1));page.drawText(text,{font,size,x:543-font.widthOfTextAtSize(text,size)/2,y:page.getHeight()-baseline,color:rgb(.13,.13,.13)});}
  const bytes=await pdf.save();let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.slice(i,i+8192));return new Response(JSON.stringify({mime:'application/pdf',season:card.season,file:btoa(binary)}),{headers});
 }catch{return reply(503,'No se pudo preparar el carné. Vuelve a intentarlo.');}
});
