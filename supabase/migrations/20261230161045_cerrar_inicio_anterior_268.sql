-- Solo después de comprobar el inicio firmado de la tienda.
revoke execute on function public.bm_pinto_start_guest_checkout() from public,anon,authenticated;
