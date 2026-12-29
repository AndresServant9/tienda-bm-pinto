export async function dispatch(rpc,send){
  for(let n=0;n<5;n++){
    const job=await rpc({});
    if(!job)return;
    let outcome='failed';
    if(/^[^\s,;@<>"]+@[^\s,;@<>"]+\.[^\s,;@<>"]+$/.test(job.email)){
      try{
        const result=await send({
          to:job.email,
          subject:'Invitación familiar · Club Balonmano Pinto',
          text:'Te han indicado como responsable en una inscripción del Club Balonmano Pinto. Si reconoces esta solicitud, inicia sesión o crea una cuenta con este mismo correo y entra en Mi club para aceptarla o rechazarla.\n\nhttps://tienda-bm-pinto.pages.dev/mi-club\n\nLa invitación dura 14 días desde la inscripción. El club revisará la relación antes de conceder acceso. Si no reconoces la solicitud, puedes ignorar este mensaje.'
        });
        if(result.accepted?.some(address=>String(address).toLowerCase()===job.email))outcome='sent';
      }catch{outcome='uncertain';}
    }
    if(!await rpc({job:job.id,outcome}))throw Error('No se pudo registrar el envío');
  }
}
