(() => {
  'use strict';
  const MB = 1024 * 1024;
  function failure(message) {
    const error = new Error(message);
    error.name = 'ReceiptError';
    return error;
  }
  async function validate(file, limit = 5) {
    if (!file || !file.size) throw failure('Selecciona un justificante PDF, JPG o PNG. El archivo no puede estar vacío.');
    let bytes;
    try { bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer()); }
    catch { throw failure('No se pudo leer el archivo. Vuelve a seleccionarlo desde tu dispositivo.'); }
    const begins = signature => signature.every((value,index) => bytes[index] === value);
    if (begins([0x25,0x50,0x44,0x46,0x2d])) {
      if (file.size > limit * MB) throw failure('El PDF supera los ' + limit + ' MB.');
      return 'application/pdf';
    }
    if (file.size > 15 * MB) throw failure('La foto supera los 15 MB. Selecciona un archivo más pequeño.');
    if (begins([0xff,0xd8,0xff])) return 'image/jpeg';
    if (begins([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a])) return 'image/png';
    throw failure('Formato no admitido. Usa un PDF, JPG o PNG. Si la foto está en HEIC, guárdala o expórtala como JPG antes de adjuntarla.');
  }
  async function prepare(file, limit = 5, requiredType = '') {
    const type = await validate(file, limit);
    if (file.type && file.type !== type) throw failure('El contenido del archivo no coincide con su formato.');
    const original = file.type === type ? file : new File([file],file.name,{type});
    if (type === 'application/pdf' || file.size <= 200 * 1024) return original;
    let image, canvas;
    try {
      image = await createImageBitmap(original, {imageOrientation:'from-image'});
      const scale = Math.min(1, 2000 / Math.max(image.width,image.height));
      canvas = document.createElement('canvas');
      canvas.width = Math.max(1,Math.round(image.width*scale));
      canvas.height = Math.max(1,Math.round(image.height*scale));
      const ctx = canvas.getContext('2d',{alpha:false});
      ctx.fillStyle = '#fff';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image,0,0,canvas.width,canvas.height);
      const output = requiredType === 'image/png' && type === 'image/png' ? 'image/png' : 'image/jpeg';
      const blob = await new Promise(resolve=>canvas.toBlob(resolve,output,0.88));
      if (blob?.size && blob.type === output && blob.size < file.size && blob.size <= limit*MB) {
        return new File([blob],output==='image/jpeg'?'justificante.jpg':'justificante.png',{type:output});
      }
    } catch {
      // Si el navegador no puede convertir la imagen, aún puede admitir el original.
    } finally {
      image?.close?.();
      if (canvas) canvas.width = canvas.height = 0;
    }
    if (file.size > limit*MB) throw failure('No se pudo reducir la foto a '+limit+' MB. Prueba con una imagen más pequeña.');
    return original;
  }
  async function read(file) {
    file = await prepare(file);
    return new Promise((resolve,reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const data = String(reader.result || '').split(',')[1];
        if (data) resolve(data);
        else reject(failure('No se pudo leer el justificante. Vuelve a seleccionarlo.'));
      };
      reader.onerror = reader.onabort = () => reject(failure('No se pudo leer el justificante. Vuelve a seleccionarlo.'));
      reader.readAsDataURL(file);
    });
  }
  const api = Object.freeze({validate,prepare,read});
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.ClubReceipts = api;
})();
