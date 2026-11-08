-- Emula, no PGlite dos testes, o que o Supabase já entrega num projeto real.
-- NUNCA entra em migração: no Supabase o esquema auth, os papéis e auth.uid() já existem.

create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema auth;

create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create function auth.uid() returns uuid
language sql stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

grant usage on schema public to anon, authenticated, service_role;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;

-- Como no Supabase: tudo novo em public é concedido aos papéis de API; o RLS decide.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;

-- Papel do GoTrue no Supabase real: só consegue inserir em auth.users. Os testes cadastram
-- usuários com ele para provar que o gatilho (security definer) cria org/perfil/vínculo
-- mesmo quando quem insere não tem nenhum privilégio em public.
create role supabase_auth_admin nologin;
grant usage on schema auth to supabase_auth_admin;
grant insert on auth.users to supabase_auth_admin;

-- No Supabase real a service_role lê auth.users (usada pelo admin para e-mails).
grant select on auth.users to service_role;
