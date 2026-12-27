import { worker } from './worker.mjs'
Deno.serve(worker(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!))
