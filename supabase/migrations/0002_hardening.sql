-- Supabase creates rls_auto_enable() for its event trigger; nobody needs to call it over the API.
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
