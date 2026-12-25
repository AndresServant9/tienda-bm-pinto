'use strict';
// Control sin conexión. Se distinguen el último respaldo y las versiones
// cotejadas con el historial de Supabase después de ese respaldo.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {applied:backup,snapshot,confirmedAfterSnapshot={},confirmedAt} = require('./migraciones-verificadas.json');
if(Object.keys(confirmedAfterSnapshot).some(file=>Object.hasOwn(backup,file))) {
  throw Error('Una versión está repetida en los dos registros de verificación.');
}
const applied = {...backup,...confirmedAfterSnapshot};

function hash(text) {
  const sql = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\n+$/, '');
  return createHash('sha256').update(sql, 'utf8').digest('hex');
}

function check(root = path.resolve(__dirname, '..')) {
  const folder = path.join(root, 'supabase', 'migrations');
  const files = fs.readdirSync(folder).filter(n => /\.sql$/i.test(n)).sort();
  const copies = fs.readdirSync(path.join(root, 'sql'));
  const versions = new Set(), names = new Set(), ids = new Set(), pending = [];
  const existing = Object.keys(applied).sort();
  if (!existing.length) throw Error('El historial de referencia está vacío.');
  const latest = existing.at(-1).slice(0,14);
  let paired = 0;
  for (const file of files) {
    const parts = /^(\d{14})_([a-z0-9_]+)\.sql$/.exec(file);
    if (!parts) throw Error('Nombre inválido en migraciones. Revisa '+file);
    const [,version,name] = parts;
    const id = /_(\d+)$/.exec(name)?.[1];
    if (versions.has(version) || names.has(name) || (id && ids.has(id))) {
      throw Error('Versión, nombre o número de actualización repetido en '+file);
    }
    versions.add(version);
    names.add(name);
    if (id) ids.add(id);
    const sql = fs.readFileSync(path.join(folder,file),'utf8');
    const digest = hash(sql);
    if (!sql.trim()) throw Error('Archivo sin contenido en '+file);
    if (Object.hasOwn(applied,file)) {
      if (applied[file] !== digest) throw Error('Cambió el SQL registrado en '+file);
    } else {
      if (version <= latest) throw Error('Versión intercalada en el historial aplicado. Revisa '+file);
      pending.push(file);
    }
    if (!id) continue;
    const numbered = copies.filter(n => n.startsWith(id+'-') && n.endsWith('.sql'));
    if (numbered.length > 1) throw Error('Más de una copia numerada para '+file);
    if (!numbered.length) continue;
    const source = fs.readFileSync(path.join(root,'sql',numbered[0]),'utf8').replace(/\r\n/g,'\n');
    const header = '-- Copia numerada de supabase/migrations/'+file+'\n';
    const body = source.startsWith(header) ? source.slice(header.length) : source;
    if (hash(body) !== digest) throw Error('La copia '+numbered[0]+' difiere de '+file);
    paired++;
  }
  for (const file of existing) {
    if (!files.includes(file)) throw Error('Falta una versión ya aplicada. Revisa '+file);
  }
  return {snapshot,verified:existing.length,paired,pending};
}

module.exports={check};
if (require.main === module) {
  try {
    const result = check();
    console.log('Respaldo de referencia',result.snapshot);
    if(confirmedAt)console.log('Última comprobación adicional en Supabase',confirmedAt);
    console.log('Versiones verificadas',result.verified,'· Copias numeradas coincidentes',result.paired);
    console.log('Archivos pendientes de verificar',result.pending.length);
    for(const file of result.pending) console.log('  '+file);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
