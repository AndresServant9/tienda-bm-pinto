/* El texto común coincide en las versiones archivadas de ambas campañas. */
(() => {
 'use strict';
 const version=new URLSearchParams(location.search).get('version');
 if(['2026-2027-v3','2027-2028-v3'].includes(version))document.getElementById('privacyVersion').textContent=version;
})();
