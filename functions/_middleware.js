// Solo las vistas previas de esta rama usan datos ficticios. No requiere secrets.
export async function onRequest(context){
 const host=new URL(context.request.url).hostname;
 if(!host.endsWith('.tienda-bm-pinto.pages.dev'))return context.next();
 const response=await context.next();
 if(!response.headers.get('content-type')?.includes('text/html'))return response;
 const transformed=new HTMLRewriter().on('html',{element(element){element.prepend('<script src="/vista-previa.js?v=166"></script>',{html:true});}}).transform(response);
 const safe=new Response(transformed.body,transformed);safe.headers.set('Cache-Control','no-store');safe.headers.set('X-Robots-Tag','noindex, nofollow');
 const csp=safe.headers.get('Content-Security-Policy')||"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'self'; form-action 'self'";
 safe.headers.set('Content-Security-Policy',/connect-src[^;]*/.test(csp)?csp.replace(/connect-src[^;]*/,"connect-src 'self'"):csp+"; connect-src 'self'");return safe;
}
