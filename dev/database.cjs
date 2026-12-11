'use strict';
const fs=require('node:fs'),path=require('node:path');
const {PGlite}=require('@electric-sql/pglite');
const root=path.resolve(__dirname,'..');
async function createDatabase(dataDir,options={}){
 if(options.players205)options.roles204=true;
 if(options.roles204){options.seasons203=true;options.distribution201=true;}
 if(options.seasons203)options.account202=true;
 if(options.account202){options.activities200=true;options.profile196=true;}
 if(options.activities200)options.season190=true;
 if(options.profile196)options.hub188=true;
 const db=new PGlite(dataDir);
 const fresh=!(await db.query("select to_regclass('bm_pinto.dorsal_assignments') as found")).rows[0].found;
 if(fresh){
  await db.exec(fs.readFileSync(path.join(__dirname,'base-fixtures.sql'),'utf8'));
 }
 await db.exec(fs.readFileSync(path.join(root,'sql/140-dorsales.sql'),'utf8'));
 if(fresh){
  await db.exec(fs.readFileSync(path.join(__dirname,'fixture-dorsals.sql'),'utf8'));
 }
 await db.exec(fs.readFileSync(path.join(__dirname,'demo-views.sql'),'utf8'));
 await db.exec(fs.readFileSync(path.join(__dirname,'family-fixtures.sql'),'utf8'));
 await db.exec(fs.readFileSync(path.join(root,'sql/160-familias-y-fichas.sql'),'utf8'));
 await db.exec(fs.readFileSync(path.join(root,'sql/162-contactos-familia-sin-cuenta.sql'),'utf8'));
 await db.exec(fs.readFileSync(path.join(root,'sql/163-compras-personales-adultos.sql'),'utf8'));
 await db.exec(fs.readFileSync(path.join(root,'sql/164-estado-socio-en-fichas.sql'),'utf8'));
  await db.exec("alter table auth.users add column if not exists raw_user_meta_data jsonb default '{}'::jsonb");
  await db.exec(fs.readFileSync(path.join(root,'sql/178-roles-entrenadores.sql'),'utf8'));
  await db.exec(fs.readFileSync(path.join(root,'sql/179-area-entrenadores.sql'),'utf8'));
  await db.exec(fs.readFileSync(path.join(root,'sql/180-plantillas-y-dorsales-confirmados.sql'),'utf8'));
  await db.exec(fs.readFileSync(path.join(root,'sql/181-asistencia-entrenadores.sql'),'utf8'));
  if(options.performance187)options.plans186=true;
  if(options.plans186)options.matches185=true;
  if(options.matches185)options.sessions183=true;
  if(options.sessions183)options.sessions182=true;
  if(options.sessions182)await db.exec(fs.readFileSync(path.join(root,'sql/182-sesiones-y-jugadores-habituales.sql'),'utf8'));
 if(options.sessions183)await db.exec(fs.readFileSync(path.join(root,'sql/183-jugadores-en-varios-equipos.sql'),'utf8'));
 if(options.matches185)await db.exec(fs.readFileSync(path.join(root,'sql/185-partidos-federacion.sql'),'utf8'));
 if(options.plans186)await db.exec(fs.readFileSync(path.join(root,'sql/186-sedes-convocatorias.sql'),'utf8'));
 if(options.performance187)await db.exec(fs.readFileSync(path.join(root,'sql/187-rendimiento-plantillas.sql'),'utf8'));
 if(options.season190)options.panel189=true;
 if(options.hub188||options.panel189){
  await db.exec(fs.readFileSync(path.join(__dirname,'hub-fixtures.sql'),'utf8'));
  await db.exec(fs.readFileSync(path.join(root,'sql/188-mi-club-resumen.sql'),'utf8'));
 }
 if(options.panel189){
  await db.exec(fs.readFileSync(path.join(__dirname,'panel-fixtures.sql'),'utf8'));
  await db.exec(fs.readFileSync(path.join(root,'sql/189-panel-paginado.sql'),'utf8'));
 }
 if(options.season190){
  await db.exec(fs.readFileSync(path.join(__dirname,'campaign-fixtures.sql'),'utf8'));
  await db.exec(fs.readFileSync(path.join(root,'sql/190-temporada-compartida.sql'),'utf8'));
 }
 if(options.profile196)await db.exec(fs.readFileSync(path.join(root,'sql/196-mis-datos-y-socio.sql'),'utf8'));
 if(options.activities200){
  await db.exec(fs.readFileSync(path.join(__dirname,'activity-storage-fixtures-200.sql'),'utf8'));
  await db.exec(fs.readFileSync(path.join(root,'sql/200-actividades.sql'),'utf8'));
  if(options.distribution201)await db.exec(fs.readFileSync(path.join(root,'sql/201-repartos-material.sql'),'utf8'));
 }
 if(options.account202)await db.exec(fs.readFileSync(path.join(root,'sql/202-datos-cuenta-y-conceptos.sql'),'utf8'));
 if(options.seasons203)await db.exec(fs.readFileSync(path.join(root,'sql/203-temporadas-actividades.sql'),'utf8'));
 if(options.roles204){
  await db.exec(fs.readFileSync(path.join(__dirname,'role-store-fixtures-204.sql'),'utf8'));
  await db.exec(fs.readFileSync(path.join(root,'sql/204-roles-gestion-tienda.sql'),'utf8'));
 }
 if(options.players205){await db.exec(fs.readFileSync(path.join(root,'sql/205-datos-jugadores.sql'),'utf8'));await db.exec(fs.readFileSync(path.join(root,'sql/206-datos-jugadores-anios-validos.sql'),'utf8'));}
 return db;
}
module.exports={createDatabase};
