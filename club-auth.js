/* Sesión del club compartida por las aplicaciones del mismo origen. */
(() => {
  'use strict';
  const isolated=typeof document!=='undefined'&&document.currentScript?.dataset?.scope==='stats';
  let localEpoch='';
  const base = 'https://dfwnzfznhnkcqrdcydnx.supabase.co';
  const key = 'sb_publishable_U3568BhgdgCt7ysDU5l1CA_1CenKkjU';
  const storageKey = 'bm-pinto-club-session-v1';
  const epochKey = storageKey + '-logout';
  let memory = null, refreshing = null;
  let emailLinkTask = null, emailLinkStatus = null;
  const listeners = new Set();
  const pendingReads = new Map(), sharedReadPaths = new Set(['/rest/v1/rpc/bm_pinto_is_admin','/rest/v1/rpc/bm_pinto_my_club_roles']);
  function read() {
    if(isolated)return memory;
    let raw;
    try { raw=localStorage.getItem(storageKey); } catch { return memory; }
    if (!raw) return null;
    try {
      const session=JSON.parse(raw);
      if (typeof session?.access_token!=='string' || typeof session?.refresh_token!=='string' ||
          typeof session?.user?.id!=='string' || typeof session?.user?.email!=='string' ||
          !Number.isFinite(Number(session.expires_at))) throw Error('Sesión incompleta');
      return session;
    } catch {
      memory=null;
      try { localStorage.removeItem(storageKey); } catch {}
      return null;
    }
  }
  function epoch() { if(isolated)return localEpoch; try { return localStorage.getItem(epochKey) || ''; } catch { return ''; } }
  function notify() { for (const listener of listeners) Promise.resolve().then(() => listener(read())).catch(() => {}); }
  function write(session) {
    memory = session;
    if(isolated){notify();return}
    try { if (session) localStorage.setItem(storageKey, JSON.stringify(session)); else localStorage.removeItem(storageKey); } catch {}
    notify();
  }
  async function request(path, body, token, method = 'POST') {
    const headers = {apikey:key, 'Content-Type':'application/json'};
    if (token) headers.Authorization = 'Bearer ' + token;
    const response = await fetch(base + path, {method, headers, cache:'no-store',
      ...(body === undefined ? {} : {body:JSON.stringify(body)}), signal:AbortSignal.timeout(20000)});
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = Error(response.status === 429 ? 'Demasiados intentos. Espera un minuto.' :
        response.status === 400 || response.status === 401 ? 'Correo o contraseña incorrectos. Si todavía no tienes cuenta, pulsa «Crear cuenta». Si acabas de registrarte, verifica tu correo.' : 'No se pudo conectar con el club. Inténtalo de nuevo.');
      error.status = response.status; error.code = data.code; error.serverMessage = data.message; throw error;
    }
    if (path === '/rest/v1/rpc/bm_pinto_player_dossier' && data?.photo?.object_path) {
      try { await readPrivate(data.photo,'base64',token); }
      catch { data.photo.base64 = ''; } // A failed photo must not hide the rest of the dossier.
    } else if (data?.object_path && (path === '/rest/v1/rpc/bm_pinto_download_registration_test_receipt' ||
        (path === '/rest/v1/rpc/bm_pinto_pagos_271' && body?.op==='download') ||
        (path === '/rest/v1/rpc/bm_pinto_review_membership_test' && !body?.p_approve))) {
      await readPrivate(data,'file',token);
    }
    return data;
  }
  async function readPrivate(item,field,token) {
    if (!token || !/^(cuota|socio|foto|pago)\/[a-f0-9-]{36}$/.test(item.object_path)) throw Error('Archivo no disponible');
    const r = await fetch(base+'/storage/v1/object/authenticated/bm-pinto-privados/'+item.object_path,{
      headers:{apikey:key,Authorization:'Bearer '+token},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(45000)
    });
    if (!r.ok || r.headers.get('content-type')?.split(';')[0] !== item.mime) throw Error('No se pudo descargar el archivo.');
    const blob = await r.blob();
    if (!blob.size || blob.size>5242880) throw Error('Archivo no disponible');
    item[field] = await new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result.split(',')[1]);
      reader.onerror=reader.onabort=()=>reject(Error('No se pudo leer el archivo.'));
      reader.readAsDataURL(blob);
    });
  }
  function normalize(data, user) {
    if (!data?.access_token || !data?.refresh_token || !user?.id || !user.email_confirmed_at) throw Error('Verifica el correo para acceder a tu cuenta.');
    return {access_token:data.access_token, refresh_token:data.refresh_token,
      expires_at:Number(data.expires_at) || Math.floor(Date.now()/1000) + Number(data.expires_in || 3600), user};
  }
  async function acceptSession(data) {
    const before = epoch();
    const user = await request('/auth/v1/user', undefined, data.access_token, 'GET');
    if (epoch() !== before) throw Error('La sesión se ha cerrado. Vuelve a entrar.');
    const session = normalize(data, user); write(session); return session;
  }
  async function signIn(email, password) {
    const before = epoch();
    const data = await request('/auth/v1/token?grant_type=password', {email:email.trim().toLowerCase(),password});
    if (epoch() !== before) throw Error('La sesión se ha cerrado. Vuelve a entrar.');
    return acceptSession(data);
  }
  async function refresh() {
    const session = read();
    if (!session?.access_token) return null;
    if (session.expires_at > Date.now()/1000 + 60) return session;
    if (!session.refresh_token) { write(null); return null; }
    const before = epoch();
    try {
      const data = await request('/auth/v1/token?grant_type=refresh_token', {refresh_token:session.refresh_token});
      if (epoch() !== before || read()?.refresh_token !== session.refresh_token) return read();
      const next = normalize(data, data.user); write(next); return next;
    } catch (error) {
      if ([400,401,403].includes(error.status) && read()?.refresh_token === session.refresh_token) write(null);
      throw error;
    }
  }
  async function getSession() {
    if (emailLinkTask) await emailLinkTask;
    if (navigator.locks) return navigator.locks.request(storageKey, refresh);
    if (!refreshing) refreshing = refresh().finally(() => { refreshing = null; });
    return refreshing;
  }
  async function signOut({returnToStore=false}={}) {
    try { return await endSession(); }
    finally {
      if(returnToStore && !isolated) {
        try {
          sessionStorage.removeItem('club.navigation.session217');
          sessionStorage.removeItem('club.navigation.pending217');
        } catch {}
        history.scrollRestoration='manual';
        location.replace('/');
      }
    }
  }
  async function endSession() {
    const session = read();
    if(isolated)localEpoch=crypto.randomUUID();else try { localStorage.setItem(epochKey, crypto.randomUUID()); } catch {}
    write(null);
    if (!session?.access_token) return true;
    try { await request('/auth/v1/logout?scope=local', undefined, session.access_token); return true; } catch { return false; }
  }
  async function authorized(path, body, method = 'POST') {
    const session = await getSession();
    if (!session) throw Error('Inicia sesión con tu cuenta del club.');
    const share = method === 'POST' && sharedReadPaths.has(path) && (body === undefined || (body && Object.keys(body).length === 0));
    const requestKey = share ? session.access_token + '|' + path : null;
    if (share && pendingReads.has(requestKey)) return pendingReads.get(requestKey);
    const task = request(path, body, session.access_token, method);
    if (share) pendingReads.set(requestKey, task);
    try { return await task; }
    catch (error) { if (error.status === 401 && read()?.access_token === session.access_token) write(null); throw error; }
    finally { if (share && pendingReads.get(requestKey) === task) pendingReads.delete(requestKey); }
  }
  async function isAdmin() {
    try { return await authorized('/rest/v1/rpc/bm_pinto_is_admin', {}) === true; } catch { return false; }
  }
  async function acceptEmailLink() {
    const fragment = new URLSearchParams(location.hash.slice(1));
    const query = new URLSearchParams(location.search);
    const type = fragment.get('type') || query.get('type');
    if (type === 'recovery') {
      if (!location.pathname.startsWith('/recuperar-cuenta')) location.replace('/recuperar-cuenta' + location.search + location.hash);
      return;
    }
    if (!fragment.has('access_token') && !query.has('token_hash') && !fragment.has('error') && !query.has('error')) return;
    history.replaceState(null, '', location.pathname + (location.pathname === '/' ? '#mis-pedidos' : ''));
    try {
      if (fragment.has('error') || query.has('error')) throw Error('El enlace ha caducado, ya se ha utilizado o no es válido. Si ya verificaste el correo, inicia sesión. Si no, solicita un código nuevo desde la pantalla donde creaste la cuenta.');
      if (type && !['signup','email','magiclink'].includes(type)) throw Error('Este enlace no corresponde a la verificación de una cuenta.');
      let data;
      if (query.get('token_hash')) data = await request('/auth/v1/verify', {type:'email', token_hash:query.get('token_hash')});
      else data = {access_token:fragment.get('access_token'),refresh_token:fragment.get('refresh_token'),expires_in:fragment.get('expires_in')};
      if (!data.access_token || !data.refresh_token) throw Error('No se pudo recuperar la sesión del enlace. Inicia sesión con tu correo y contraseña.');
      const session = await acceptSession(data);
      const identifier = session.user.user_metadata?.club_identifier_pending;
      let needsIdentifier = false;
      if (identifier) {
        try {
          await request('/rest/v1/rpc/bm_pinto_save_customer_identifier', {identifier}, session.access_token);
          await request('/auth/v1/user', {data:{club_identifier_pending:null}}, session.access_token, 'PUT');
        } catch { needsIdentifier = true; }
      }
      emailLinkStatus = {ok:true,email:session.user.email,needsIdentifier};
    } catch (error) {
      emailLinkStatus = {ok:false,message:error.message};
      // Un enlace de un solo uso puede fallar aunque otra apertura ya haya
      // completado el acceso. No basta con fiarse de los datos del navegador:
      // se consulta de nuevo al servidor antes de ofrecer continuar.
      let existing;
      try {
        existing = await refresh();
        if (existing) {
          const session = await acceptSession(existing);
          emailLinkStatus = {ok:false,sessionActive:true,email:session.user.email};
        }
      } catch (verificationError) {
        if (existing && read()?.access_token === existing.access_token &&
            ([401,403].includes(verificationError.status) || verificationError.message === 'Verifica el correo para acceder a tu cuenta.')) write(null);
      }
    }
    window.dispatchEvent(new Event('hashchange'));
    window.dispatchEvent(new Event('club-email-verified'));
  }
  if(!isolated){
  window.addEventListener('focus', () => { getSession().catch(() => {}); });
  window.addEventListener('pageshow', () => { getSession().then(notify).catch(notify); });
  setInterval(() => { if (document.visibilityState === 'visible') getSession().catch(() => {}); }, 45000);
  window.addEventListener('storage', event => { if ([storageKey,epochKey].includes(event.key) || event.key === null) notify(); });
  }
  async function roles(){return authorized('/rest/v1/rpc/bm_pinto_my_club_roles',{});}
  async function canManageClub(){return (await roles()).manage_club===true;}
  async function canManageStore(){return (await roles()).manage_store===true;}
  window.ClubAuth = {getSession, signIn, signOut, acceptSession, authorized, isAdmin, roles, canManageClub, canManageStore, emailVerification:()=>emailLinkStatus,
    current:read, subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); }};
  if(isolated)window.ClubAuth.restoreProfile=session=>{localEpoch=crypto.randomUUID();memory=session};
  if (!isolated && typeof location !== 'undefined' && /access_token|token_hash|(?:^|[?#&])error=/.test(location.hash + location.search)) emailLinkTask = acceptEmailLink();
})();
