-- Creates the Admin login (run once in Supabase > SQL Editor on a NEW project).
-- Username "admin" on the login page = email admin@shairaspaluwagan.app.
-- Replace CHANGE-ME-123 with a strong password, then change it later in Settings.
do $$
declare uid uuid := gen_random_uuid();
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current, phone_change, phone_change_token, reauthentication_token)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', 'admin@shairaspaluwagan.app',
    extensions.crypt('CHANGE-ME-123', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', '{"name":"Shaira"}', now(), now(), '', '', '', '', '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), uid, uid::text, jsonb_build_object('sub', uid::text, 'email', 'admin@shairaspaluwagan.app', 'email_verified', true), 'email', now(), now(), now());
  insert into public.admins (user_id) values (uid);
end $$;
