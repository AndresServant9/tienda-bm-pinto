// Public competition picker, FMB/iSquad, checked 04/12/2026.
// Membership in a phase is inferred ONLY from an actual event in the team feed.
// A scheduled phase in this catalog does not mean the team has qualified for it.
const catalogs={
 225821:{id:211899,category:3096,name:'Liga 1ª Cadete Masculina',groups:[['Fase Previa','Grupo Unico',1038715],['Primera Fase','Grupo A',1038716],['Primera Fase','Grupo B',1038717],['Segunda Fase','Grupo Rendimiento',1038718],['Segunda Fase','Grupo Copa',1038719],['Fase Final','Sector 1cm',1038714]]},
 225819:{id:211900,category:3096,name:'Liga 1ª Infantil Masculina',groups:[['Primera Fase','Grupo A',1038720],['Primera Fase','Grupo B',1038721],['Segunda Fase','Grupo Copa',1038722],['Segunda Fase','Grupo Rendimiento',1038723],['Fase Final','Sector 1im',1038724]]},
 225818:{id:211903,category:3097,name:'Liga 1ª Cadete Femenina',groups:[['Primera Fase','Grupo A',1038737],['Primera Fase','Grupo B',1038738],['Segunda Fase','Grupo Copa',1038739],['Segunda Fase','Grupo Rendimiento',1038740],['Fase Final','Sector 1cf',1038736]]},
 225820:{id:211904,category:3097,name:'Liga 1ª Infantil Femenina',groups:[['Primera Fase','Grupo A',1038748],['Primera Fase','Grupo B',1038749],['Segunda Fase','Grupo Rendimiento',1038750],['Segunda Fase','Grupo Copa',1038751],['Fase Final','Sector 1if',1038752]]},
 225817:{id:211902,category:3097,name:'Liga 1ª Juvenil Femenina',groups:[['Fase Previa','Previa 1jf',1038733],['Primera Fase','Grupo Unico',1038734],['Fase Final','Sector 1jf',1038735]]}
};
const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').toLowerCase().trim();
export const clubURL='https://resultadosbalonmano.isquad.es/maqueta/#v=ver&p=club&club=295&t=21&s=1&se=0&temp=2627';
export function withPhases(team,events){
 const catalog=catalogs[team];
 const enriched=events.map(e=>{const candidates=catalog?.groups.filter(g=>normalize(g[1])===normalize(e.competition))||[];
  // An ambiguous/missing group name must never be labelled as a previous phase.
  const found=candidates.length===1?candidates[0]:null;
  return {...e,phase:found?.[0]||null,group:found?.[1]||e.competition,league:found?catalog.name:null,
   official_url:found?'https://resultadosbalonmano.isquad.es/maqueta/#v=jornada&t=21&am=0&s=1&se=0&temp=2627&cat='+catalog.category+'&comp='+catalog.id+'&id='+found[2]:clubURL};
 });
 const phases=[...new Set(catalog?.groups.map(g=>g[0])||[])].map(name=>({name,published:enriched.some(e=>e.phase===name),groups:[...new Set(enriched.filter(e=>e.phase===name).map(e=>e.group))]}));
 return {events:enriched,phases,phase_note:'Las fases sin partidos para este equipo están pendientes de clasificación o publicación. No se asigna un grupo hasta que aparezca en su calendario.'};
}
